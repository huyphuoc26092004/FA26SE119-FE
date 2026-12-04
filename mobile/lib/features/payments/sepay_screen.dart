import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';

import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../widgets/kit.dart';

/// The signed fields as a form body, in the order the backend gave them.
String sepayFormBody(List<(String, String)> fields) =>
    fields.map((f) => '${Uri.encodeQueryComponent(f.$1)}=${Uri.encodeQueryComponent(f.$2)}').join('&');

/// `success`, `error` or `cancel` when [url] is the page SePay returns to.
String? sepayReturn(String url, String orderId) {
  final query = Uri.tryParse(url)?.queryParameters;
  return query?['orderId'] == orderId ? query!['payment'] : null;
}

/// Everything a finished payment can change.
void paymentsChanged(WidgetRef ref) {
  for (final p in [paymentOrdersProvider, subscriptionProvider, invoicesProvider, consultationOrdersProvider]) {
    ref.invalidate(p);
  }
}

/// SePay's payment page for one order, then the result read from the backend:
/// only SePay's message to the backend completes an order, never the redirect.
class SePayScreen extends ConsumerStatefulWidget {
  const SePayScreen({super.key, required this.orderId, this.checkout});
  final String orderId;

  /// Given when the order was just made; otherwise the form is asked for again.
  final SePayCheckout? checkout;
  @override
  ConsumerState<SePayScreen> createState() => _SePayScreenState();
}

class _SePayScreenState extends ConsumerState<SePayScreen> {
  WebViewController? _web;
  bool _loading = true;
  Object? _error;

  /// Set once the payment page is closed: success, error or cancel.
  String? _returned;
  PaymentOrder? _order;
  Timer? _poll;
  int _checks = 0;

  static const _maxChecks = 40;

  @override
  void initState() {
    super.initState();
    _open(widget.checkout);
  }

  @override
  void dispose() {
    _poll?.cancel();
    super.dispose();
  }

  Future<void> _open([SePayCheckout? given]) async {
    _poll?.cancel();
    setState(() {
      _loading = true;
      _error = null;
      _returned = null;
      _web = null;
      _checks = 0;
    });
    try {
      final checkout = given ?? await ref.read(repositoryProvider).resumeCheckout(widget.orderId);
      final web = WebViewController();
      await web.setJavaScriptMode(JavaScriptMode.unrestricted);
      await web.setNavigationDelegate(NavigationDelegate(
        onPageFinished: (_) {
          if (mounted) setState(() => _loading = false);
        },
        onNavigationRequest: (request) {
          final result = sepayReturn(request.url, widget.orderId);
          if (result != null) {
            _finish(result);
            return NavigationDecision.prevent;
          }
          final uri = Uri.tryParse(request.url);
          if (uri != null && !const ['http', 'https', 'about', 'data', 'blob'].contains(uri.scheme)) {
            // Bank apps open by their own link.
            launchUrl(uri, mode: LaunchMode.externalApplication).catchError((_) => false);
            return NavigationDecision.prevent;
          }
          return NavigationDecision.navigate;
        },
      ));
      await web.loadRequest(
        Uri.parse(checkout.url),
        method: LoadRequestMethod.post,
        headers: const {'Content-Type': 'application/x-www-form-urlencoded'},
        body: Uint8List.fromList(utf8.encode(sepayFormBody(checkout.fields))),
      );
      if (mounted) setState(() => _web = web);
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = e;
          _loading = false;
        });
      }
    }
  }

  void _finish(String result) {
    if (!mounted || _returned != null) return;
    setState(() => _returned = result);
    _check();
  }

  Future<void> _check() async {
    _poll?.cancel();
    _checks++;
    try {
      final order = await ref.read(repositoryProvider).paymentOrder(widget.orderId);
      if (!mounted) return;
      setState(() => _order = order);
      if (order.status != 'PENDING') {
        paymentsChanged(ref);
        return;
      }
    } catch (_) {
      // Keep checking; the payment may be done even when one check fails.
    }
    if (!mounted || _returned == 'cancel') return;
    if (_checks < _maxChecks) {
      _poll = Timer(const Duration(seconds: 3), _check);
    } else {
      setState(() {});
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_returned != null) return _status();
    return Scaffold(
      appBar: AppBar(
        title: Text(tr('Thanh toán SePay', 'SePay payment')),
        actions: [if (_web != null) TextButton(onPressed: () => _finish('success'), child: Text(tr('Tôi đã trả xong', 'I have paid')))],
        bottom: _loading ? const PreferredSize(preferredSize: Size.fromHeight(2), child: LinearProgressIndicator(minHeight: 2)) : null,
      ),
      body: _error != null
          ? ScreenList(children: [ErrorBox(error: _error!, onRetry: _open)])
          : _web == null
              ? const SizedBox.shrink()
              : SafeArea(top: false, child: WebViewWidget(controller: _web!)),
    );
  }

  Widget _status() {
    final status = _order?.status;
    final waiting = status == null || status == 'PENDING';
    final paid = status == 'COMPLETED';
    final (title, body) = paid
        ? (tr('Đã thanh toán', 'Payment received'), tr('${_order!.name} đã sẵn sàng để dùng.', '${_order!.name} is ready to use.'))
        : !waiting
            ? (tr('Đơn không được thanh toán', 'Order not paid'), tr('Bạn có thể tạo đơn mới.', 'You can create a new order.'))
            : _returned == 'cancel'
                ? (tr('Bạn chưa thanh toán', 'Not paid yet'), tr('Đơn vẫn được giữ. Bạn có thể trả sau trong mục Thanh toán và hóa đơn.', 'The order is kept. You can pay later under Payments and invoices.'))
                : _checks >= _maxChecks
                    ? (tr('Chưa nhận được xác nhận', 'No confirmation yet'), tr('Nếu bạn đã chuyển tiền, hệ thống sẽ tự cập nhật khi SePay xác nhận. Đừng trả lại lần nữa.', 'If you have paid, this updates when SePay confirms. Do not pay twice.'))
                    : (tr('Đang chờ SePay xác nhận', 'Waiting for SePay'), tr('Thường mất dưới một phút.', 'This usually takes under a minute.'));
    final checking = waiting && _returned != 'cancel' && _checks < _maxChecks;
    return DetailPage(
      title: tr('Thanh toán', 'Payment'),
      bottom: BigButton(label: tr('Xong', 'Done'), onPressed: () => context.pop(paid)),
      children: [
        const SizedBox(height: 32),
        Center(
          child: checking
              ? const SizedBox(width: 40, height: 40, child: CircularProgressIndicator(strokeWidth: 3))
              : Icon(paid ? Icons.check_circle : Icons.info_outline, size: 56, color: paid ? AppColors.action : AppColors.warning),
        ),
        Text(title, textAlign: TextAlign.center, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w500)),
        Text(body, textAlign: TextAlign.center, style: const TextStyle(fontSize: 15, height: 1.5, color: AppColors.muted)),
        if (_order != null)
          AppCard(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
            child: Column(children: [
              InfoRow(tr('Mã đơn', 'Order'), _order!.code),
              InfoRow(tr('Số tiền', 'Amount'), money(_order!.amount)),
            ]),
          ),
        if (waiting && !checking) ...[
          BigButton(label: tr('Mở lại trang thanh toán', 'Open the payment page again'), tone: ButtonTone.secondary, onPressed: _open),
          BigButton(
            label: tr('Kiểm tra lại', 'Check again'),
            tone: ButtonTone.secondary,
            onPressed: () {
              setState(() {
                _returned = 'success';
                _checks = 0;
              });
              _check();
            },
          ),
        ],
      ],
    );
  }
}
