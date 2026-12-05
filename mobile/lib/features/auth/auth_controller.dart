import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api_client.dart';
import '../../core/i18n.dart';
import '../../core/json.dart';
import '../../data/models.dart';

enum AuthStatus { loading, offline, signedOut, signedIn }

typedef PendingGoogleLogin = ({
  String email,
  String idToken,
  bool codeSent,
  String? developmentCode,
});

class AuthState {
  const AuthState(this.status, [this.user]);
  final AuthStatus status;
  final AppUser? user;
}

final tokenStoreProvider = Provider<TokenStore>((ref) => TokenStore());

final apiClientProvider = Provider<ApiClient>((ref) => ApiClient(
      ref.watch(tokenStoreProvider),
      onSessionExpired: () => ref.read(authProvider.notifier).sessionExpired(),
    ));

class AuthController extends Notifier<AuthState> {
  ApiClient get _api => ref.read(apiClientProvider);
  TokenStore get _tokens => ref.read(tokenStoreProvider);

  @override
  AuthState build() {
    _restore();
    return const AuthState(AuthStatus.loading);
  }

  /// Reopens the last session if a token is stored.
  Future<void> _restore() async {
    await _tokens.load();
    if (_tokens.access == null) {
      state = const AuthState(AuthStatus.signedOut);
      return;
    }
    try {
      state = AuthState(AuthStatus.signedIn, await _loadMe());
    } on ApiException catch (e) {
      // Without a status the server was unreachable: keep the session and let the user retry.
      if (e.status == null || e.status! >= 500) {
        state = const AuthState(AuthStatus.offline);
        return;
      }
      await _tokens.clear();
      state = const AuthState(AuthStatus.signedOut);
    }
  }

  Future<void> retryRestore() async {
    state = const AuthState(AuthStatus.loading);
    await _restore();
  }

  Future<AppUser> _loadMe() async => AppUser.fromJson(asMap(await _api.get('/me')));

  /// Login only returns tokens; the role comes from GET /me.
  Future<void> login(String email, String password) async {
    final body = asMap(await _api.post('/auth/login',
        data: {'email': email.trim(), 'password': password}, auth: false));
    await _establishSession(body);
  }

  Future<PendingGoogleLogin?> loginWithGoogle(String idToken) async {
    final body = asMap(await _api.post('/auth/google',
        data: {'idToken': idToken}, auth: false));
    if (body['emailVerificationRequired'] == true) {
      final email = str(body, ['email']);
      if (email == null) {
        throw ApiException(tr('Không nhận được email cần xác minh.', 'Missing verification email.'));
      }
      return (
        email: email,
        idToken: idToken,
        codeSent: body['verificationCodeSent'] == true,
        developmentCode: str(body, ['developmentCode']),
      );
    }
    await _establishSession(body);
    return null;
  }

  Future<void> _establishSession(Map<String, dynamic> body) async {
    final access = str(body, ['accessToken']);
    if (access == null) throw ApiException('Máy chủ không trả về token');
    await _tokens.save(access, str(body, ['refreshToken']));
    try {
      state = AuthState(AuthStatus.signedIn, await _loadMe());
    } catch (_) {
      await _tokens.clear();
      rethrow;
    }
  }

  Future<void> logout() async {
    try {
      await _api.post('/auth/logout');
    } catch (_) {
      // Signing out locally is enough if the server call fails.
    }
    await _tokens.clear();
    state = const AuthState(AuthStatus.signedOut);
  }

  /// Re-reads GET /me after the profile was edited.
  Future<void> reloadUser() async {
    if (state.status != AuthStatus.signedIn) return;
    state = AuthState(AuthStatus.signedIn, await _loadMe());
  }

  /// Ends the session locally without calling /auth/logout (account deleted).
  Future<void> forget() async {
    await _tokens.clear();
    state = const AuthState(AuthStatus.signedOut);
  }

  void sessionExpired() => state = const AuthState(AuthStatus.signedOut);
}

final authProvider = NotifierProvider<AuthController, AuthState>(AuthController.new);
