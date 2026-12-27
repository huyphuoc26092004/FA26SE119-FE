import 'dart:async';
import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import 'api_errors.dart';
import 'config.dart';
import 'i18n.dart';
import 'json.dart';

/// Access + refresh tokens, kept in the platform keystore.
class TokenStore {
  static const _storage = FlutterSecureStorage();
  static const _access = 'ccv_access_token';
  static const _refresh = 'ccv_refresh_token';

  String? access;
  String? refresh;

  Future<void> load() async {
    access = await _storage.read(key: _access);
    refresh = await _storage.read(key: _refresh);
  }

  Future<void> save(String accessToken, String? refreshToken) async {
    access = accessToken;
    refresh = refreshToken ?? refresh;
    await _storage.write(key: _access, value: access);
    if (refresh != null) await _storage.write(key: _refresh, value: refresh);
  }

  Future<void> clear() async {
    access = null;
    refresh = null;
    await _storage.delete(key: _access);
    await _storage.delete(key: _refresh);
  }
}

/// Readable message for any failed call.
class ApiException implements Exception {
  ApiException(this.message, {this.status, this.detail});
  final String message;
  final int? status;

  /// The backend's original English text, for callers that branch on it.
  final String? detail;

  /// The candidate ran out of AI tokens or needs a paid plan.
  bool get needsPlan =>
      detail != null && ['quota exceeded', 'A paid AI plan', 'Feature unavailable in this subscription'].any(detail!.contains);

  @override
  String toString() => message;

  static ApiException from(Object e) {
    if (e is ApiException) return e;
    if (e is! DioException) return ApiException(e.toString());
    final vi = AppLanguage.vi.value;
    final res = e.response;
    if (res == null) {
      return ApiException(switch (e.type) {
        DioExceptionType.cancel => tr('Yêu cầu đã được hủy.', 'Request cancelled.'),
        DioExceptionType.receiveTimeout || DioExceptionType.sendTimeout =>
          tr('Yêu cầu xử lý quá lâu. Vui lòng thử lại sau.', 'This is taking too long. Try again later.'),
        _ => tr('Không kết nối được hệ thống. Kiểm tra mạng rồi thử lại.', 'Cannot reach the server. Check your connection.'),
      });
    }
    if (res.statusCode == 409 && e.requestOptions.path == '/auth/register') {
      return ApiException(
        tr('Email này đã được đăng ký. Vui lòng đăng nhập hoặc dùng email khác.', 'This email already has an account.'),
        status: 409,
      );
    }
    var data = res.data;
    // Download calls ask for bytes, so their error body arrives as bytes too.
    if (data is List<int>) {
      try {
        data = jsonDecode(utf8.decode(data));
      } catch (_) {
        data = null;
      }
    }
    String? detail;
    if (data is Map) {
      final errors = data['errors'];
      if (errors is List && errors.isNotEmpty) return ApiException(errors.join('\n'), status: res.statusCode);
      detail = data['detail']?.toString();
    }
    return ApiException(
      detail == null || detail.isEmpty ? tr('Có lỗi xảy ra (${res.statusCode}).', 'Something went wrong (${res.statusCode}).') : translateApiError(detail, vi: vi),
      status: res.statusCode,
      detail: detail,
    );
  }
}

/// Dio with the bearer token attached and one silent refresh on 401
/// (access token lives 15 minutes, refresh token 30 days).
class ApiClient {
  ApiClient(this.tokens, {required this.onSessionExpired}) {
    dio = Dio(BaseOptions(
      baseUrl: AppConfig.apiBaseUrl,
      connectTimeout: const Duration(seconds: 15),
      receiveTimeout: const Duration(seconds: 60),
      headers: {'Content-Type': 'application/json'},
    ));
    dio.interceptors.add(InterceptorsWrapper(
      onRequest: (options, handler) {
        final t = tokens.access;
        if (t != null && options.extra['noAuth'] != true) {
          options.headers['Authorization'] = 'Bearer $t';
        }
        handler.next(options);
      },
      onError: (error, handler) async {
        final req = error.requestOptions;
        // A wrong current password on /me/password is a 401 too; it must not end the session.
        final canRetry = error.response?.statusCode == 401 &&
            req.path != '/me/password' &&
            req.extra['retried'] != true &&
            req.extra['noAuth'] != true &&
            tokens.refresh != null;
        if (!canRetry) return handler.next(error);
        try {
          await _refresh();
          req.extra['retried'] = true;
          // A multipart body can only be sent once.
          if (req.data is FormData) req.data = (req.data as FormData).clone();
          req.headers['Authorization'] = 'Bearer ${tokens.access}';
          handler.resolve(await dio.fetch(req));
        } on DioException catch (retryError) {
          // Only a rejected refresh token ends the session; a dropped connection must not sign the user out.
          final status = retryError.response?.statusCode ?? 0;
          if (retryError.requestOptions.path == '/auth/refresh' && const [400, 401, 403].contains(status)) {
            await tokens.clear();
            onSessionExpired();
          }
          handler.next(retryError);
        } catch (_) {
          handler.next(error);
        }
      },
    ));
  }

  final TokenStore tokens;
  final void Function() onSessionExpired;
  late final Dio dio;
  Future<void>? _refreshing;

  Future<void> _refresh() {
    // Several requests can 401 at once; share one refresh call.
    return _refreshing ??= () async {
      try {
        final res = await dio.post(
          '/auth/refresh',
          data: {'refreshToken': tokens.refresh},
          options: Options(extra: {'noAuth': true}),
        );
        final body = asMap(res.data);
        final access = str(body, ['accessToken']);
        if (access == null) throw ApiException('Phiên đăng nhập đã hết hạn');
        await tokens.save(access, str(body, ['refreshToken']));
      } finally {
        _refreshing = null;
      }
    }();
  }

  /// Phones drop connections when they switch network or wake up, so reads are
  /// tried again twice before the person sees an error.
  Future<dynamic> get(String path, {Map<String, dynamic>? query}) => _wrap(() async {
        for (final wait in const [500, 1500]) {
          try {
            return await dio.get(path, queryParameters: query);
          } on DioException catch (e) {
            final dropped = e.type == DioExceptionType.unknown || e.type == DioExceptionType.connectionError;
            if (e.response != null || !dropped) rethrow;
            await Future<void>.delayed(Duration(milliseconds: wait));
          }
        }
        return dio.get(path, queryParameters: query);
      });

  Future<List<int>> getBytes(String path, {Map<String, dynamic>? query, String accept = 'application/pdf'}) async =>
      List<int>.from(await _wrap(() => dio.get<List<int>>(
            path,
            queryParameters: query,
            options: Options(responseType: ResponseType.bytes, headers: {'Accept': '$accept, application/problem+json'}),
          )));

  /// POST that answers with a file (Word or PowerPoint document).
  Future<List<int>> postBytes(String path, {Object? data, Duration? timeout}) async => List<int>.from(await _wrap(() => dio.post<List<int>>(
        path,
        data: data,
        options: Options(
          responseType: ResponseType.bytes,
          contentType: data is FormData ? 'multipart/form-data' : null,
          receiveTimeout: timeout,
          headers: {'Accept': '*/*'},
        ),
      )));

  /// [timeout] overrides the 60 s receive limit for longer AI tasks.
  Future<dynamic> post(String path, {Object? data, bool auth = true, Duration? timeout}) =>
      _wrap(() => dio.post(path,
          data: data,
          options: Options(
            extra: {'noAuth': !auth},
            contentType: data is FormData ? 'multipart/form-data' : null,
            receiveTimeout: timeout,
          )));
  Future<dynamic> put(String path, {Object? data, Duration? timeout}) => _wrap(() => dio.put(path,
      data: data, options: Options(contentType: data is FormData ? 'multipart/form-data' : null, receiveTimeout: timeout, sendTimeout: timeout)));
  Future<dynamic> patch(String path, {Object? data}) => _wrap(() => dio.patch(path, data: data));
  Future<dynamic> delete(String path) => _wrap(() => dio.delete(path));

  Future<dynamic> _wrap(Future<Response> Function() call) async {
    try {
      return (await call()).data;
    } catch (e) {
      throw ApiException.from(e);
    }
  }
}
