import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../widgets/kit.dart';
import 'sepay_screen.dart';

class PaymentsScreen extends ConsumerWidget {
  const PaymentsScreen({super.key});

  static (String, TagTone) _status(String status) => switch (status) {
        'COMPLETED' => (tr('Đã thanh toán', 'Paid'), TagTone.brand),
        'PENDING' => (tr('Chờ thanh toán', 'Unpaid'), TagTone.warn),
        'FAILED' => (tr('Không thành công', 'Failed'), TagTone.danger),
        'CANCELLED' => (tr('Đã hủy', 'Cancelled'), TagTone.neutral),
        _ => (status, TagTone.neutral),
      };

  @override
  Widget build(BuildContext context, WidgetRef ref) => DetailPage(
        title: tr('Thanh toán và hóa đơn', 'Payments and invoices'),
        onRefresh: () async {
          ref.invalidate(invoicesProvider);
          ref.invalidate(paymentReportsProvider);
          ref.invalidate(paymentOrdersProvider);
          await ref.read(paymentOrdersProvider.future).then((_) {}, onError: (_) {});
        },
        children: [
          AsyncView(
            value: ref.watch(paymentOrdersProvider),
            onRetry: () => ref.invalidate(paymentOrdersProvider),
            data: (orders) => orders.isEmpty
                ? EmptyBox(title: tr('Bạn chưa có giao dịch nào.', 'No payments yet.'))
                : Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    for (final o in orders)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: AppCard(
                          onTap: () => showAppSheet<void>(context, title: o.name, builder: (_) => _OrderSheet(order: o, page: context)),
                          child: Row(children: [
                            Expanded(
                              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                Text(o.name, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
                                BodyText(formatDateTime(o.createdAt), size: 13, color: AppColors.muted),
                                const SizedBox(height: 8),
                                Tag(_status(o.status).$1, tone: _status(o.status).$2),
                              ]),
                            ),
                            Text(money(o.amount), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
                          ]),
                        ),
                      ),
                  ]),
          ),
        ],
      );
}

class _OrderSheet extends ConsumerStatefulWidget {
  const _OrderSheet({required this.order, required this.page});
  final PaymentOrder order;
  final BuildContext page;
  @override
  ConsumerState<_OrderSheet> createState() => _OrderSheetState();
}

class _OrderSheetState extends ConsumerState<_OrderSheet> {
  bool _reporting = false;
  bool _busy = false;
  final _subject = TextEditingController();
  final _text = TextEditingController();

  @override
  void dispose() {
    _subject.dispose();
    _text.dispose();
    super.dispose();
  }

  Future<void> _run(Future<void> Function() work, String done) async {
    setState(() => _busy = true);
    try {
      await work();
      if (!mounted) return;
      Navigator.of(context).pop();
      if (widget.page.mounted) toast(widget.page, done);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final o = widget.order;
    final invoice = (ref.watch(invoicesProvider).value ?? const <Invoice>[]).where((i) => i.orderId == o.id).firstOrNull;
    final reports = (ref.watch(paymentReportsProvider).value ?? const <PaymentReport>[]).where((r) => r.orderId == o.id).toList();
    final repo = ref.read(repositoryProvider);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      InfoRow(tr('Mã đơn', 'Order'), o.code),
      InfoRow(tr('Trạng thái', 'Status'), PaymentsScreen._status(o.status).$1),
      InfoRow(tr('Số tiền', 'Amount'), money(o.amount)),
      if (o.completedAt != null) InfoRow(tr('Thanh toán lúc', 'Paid at'), formatDateTime(o.completedAt)),
      if (invoice != null) ...[
        const Divider(height: 24),
        InfoRow(tr('Số hóa đơn', 'Invoice'), invoice.number_),
        InfoRow(tr('Tạm tính', 'Subtotal'), money(invoice.subtotal, invoice.currency)),
        InfoRow(tr('Thuế', 'Tax'), money(invoice.tax, invoice.currency)),
        InfoRow(tr('Tổng', 'Total'), money(invoice.total, invoice.currency)),
      ],
      for (final r in reports) ...[
        const Divider(height: 24),
        BodyText(tr('Bạn đã báo: ${r.subject}', 'You reported: ${r.subject}')),
        BodyText(r.resolution ?? tr('CCV đang xem xét.', 'CCV is looking into it.'), color: AppColors.muted),
      ],
      const SizedBox(height: 16),
      if (o.status == 'PENDING') ...[
        BigButton(
          label: tr('Thanh toán', 'Pay'),
          onPressed: _busy
              ? null
              : () {
                  Navigator.of(context).pop();
                  if (widget.page.mounted) widget.page.push('/pay/${o.id}');
                },
        ),
        const SizedBox(height: 10),
        if (o.consultationOrderId != null) ...[
          BigButton(
            label: tr('Hủy đơn', 'Cancel order'),
            tone: ButtonTone.danger,
            busy: _busy && !_reporting,
            onPressed: () async {
              if (!await confirm(context, title: tr('Hủy đơn này?', 'Cancel this order?'), body: o.name, action: tr('Hủy đơn', 'Cancel order'))) return;
              await _run(() async {
                await repo.cancelConsultationOrder(o.consultationOrderId!);
                paymentsChanged(ref);
              }, tr('Đã hủy đơn.', 'Order cancelled.'));
            },
          ),
          const SizedBox(height: 10),
        ],
      ],
      if (!_reporting)
        TextButton(onPressed: () => setState(() => _reporting = true), child: Text(tr('Báo lỗi giao dịch này', 'Report a problem')))
      else ...[
        LabeledField(label: tr('Vấn đề', 'Problem'), controller: _subject, maxLength: 255, hint: tr('Đã chuyển tiền nhưng đơn chưa cập nhật', 'Paid but the order is not updated'), onChanged: (_) => setState(() {})),
        const SizedBox(height: 12),
        LabeledField(label: tr('Chi tiết', 'Details'), controller: _text, minLines: 3, maxLines: 6, onChanged: (_) => setState(() {})),
        const SizedBox(height: 12),
        BigButton(
          label: tr('Gửi', 'Send'),
          busy: _busy,
          onPressed: _subject.text.trim().isEmpty || _text.text.trim().isEmpty
              ? null
              : () => _run(() async {
                    await repo.reportPayment(o.id, _subject.text, _text.text);
                    ref.invalidate(paymentReportsProvider);
                  }, tr('Đã gửi báo lỗi.', 'Report sent.')),
        ),
      ],
    ]);
  }
}
