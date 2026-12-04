import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_client.dart';
import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../widgets/kit.dart';

(String, TagTone) bookingStatus(Booking b) => switch (b.status) {
      'PENDING' => (tr('Chờ tư vấn viên tiếp nhận', 'Waiting for the consultant'), TagTone.warn),
      'ACCEPTED' => (tr('Đã xác nhận', 'Confirmed'), TagTone.brand),
      'DECLINED' => (tr('Tư vấn viên từ chối', 'Declined'), TagTone.danger),
      'CANCELLED' => (tr('Đã hủy', 'Cancelled'), TagTone.neutral),
      'COMPLETED' => (tr('Đã hoàn tất', 'Completed'), TagTone.neutral),
      _ => (b.status, TagTone.neutral),
    };

String bookingTime(Booking b) => '${formatTime(b.startsAt)} – ${formatTime(b.endsAt)}, ${formatDate(b.startsAt)}';

class ConsultationsScreen extends ConsumerStatefulWidget {
  const ConsultationsScreen({super.key});
  @override
  ConsumerState<ConsultationsScreen> createState() => _ConsultationsScreenState();
}

class _ConsultationsScreenState extends ConsumerState<ConsultationsScreen> {
  String? _busy;

  Future<void> _run(String key, Future<void> Function() work) async {
    if (_busy != null) return;
    setState(() => _busy = key);
    try {
      await work();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      ref.invalidate(consultationOrdersProvider);
      if (mounted) setState(() => _busy = null);
    }
  }

  void _pay(ConsultationOrder order) {
    final id = order.paymentOrderId;
    if (id == null) throw ApiException(tr('Đơn này chưa có thông tin thanh toán.', 'This order has no payment details.'));
    context.push('/pay/$id');
  }

  Future<void> _buy(ConsultationService s) async {
    final go = await showActionSheet<bool>(context,
        title: s.name,
        body: tr('${s.sessions} buổi tư vấn 60 phút. Tổng ${money(s.price)}, thanh toán qua SePay.', '${s.sessions} sessions of 60 minutes. ${money(s.price)} in total, paid with SePay.'),
        actions: [Builder(builder: (c) => BigButton(label: tr('Thanh toán ${money(s.price)}', 'Pay ${money(s.price)}'), onPressed: () => Navigator.of(c).pop(true)))]);
    if (go != true) return;
    await _run(s.id, () async {
      final order = await ref.read(repositoryProvider).createConsultationOrder(s.id);
      if (mounted) _pay(order);
    });
  }

  Future<void> _cancelOrder(ConsultationOrder o) async {
    if (!await confirm(context, title: tr('Hủy đơn này?', 'Cancel this order?'), body: tr('Đơn "${o.serviceName}" chưa thanh toán sẽ bị hủy.', 'The unpaid order "${o.serviceName}" is cancelled.'), action: tr('Hủy đơn', 'Cancel order'))) return;
    await _run(o.id, () => ref.read(repositoryProvider).cancelConsultationOrder(o.id));
  }

  @override
  Widget build(BuildContext context) {
    final orders = ref.watch(consultationOrdersProvider);
    final list = orders.value ?? const <ConsultationOrder>[];
    final credits = list.where((o) => o.hasCredit).fold(0, (sum, o) => sum + o.sessionsRemaining);
    final unpaid = list.where((o) => o.status == 'PENDING_PAYMENT').toList();
    final legacy = ref.watch(legacyConsultationsProvider).value ?? const <LegacyConsultation>[];
    return ScreenList(
      onRefresh: () async {
        ref.invalidate(consultationOrdersProvider);
        ref.invalidate(consultationServicesProvider);
        ref.invalidate(legacyConsultationsProvider);
        ref.invalidate(bookingsProvider);
        await ref.read(bookingsProvider.future).then((_) {}, onError: (_) {});
      },
      children: [
        if (orders.hasError && !orders.isLoading)
          ErrorBox(error: orders.error!, onRetry: () => ref.invalidate(consultationOrdersProvider))
        else
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(orders.hasValue ? tr('Bạn còn $credits lượt tư vấn', 'You have $credits sessions left') : tr('Đang tải…', 'Loading…'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w500)),
              const SizedBox(height: 4),
              BodyText(
                credits > 0
                    ? tr('Mỗi lượt là một buổi 60 phút qua Google Meet.', 'Each is a 60-minute Google Meet session.')
                    : tr('Mua gói bên dưới để đặt lịch với tư vấn viên.', 'Buy a pack below to book a consultant.'),
                color: AppColors.muted,
              ),
              if (credits > 0) ...[
                const SizedBox(height: 14),
                BigButton(label: tr('Đặt lịch tư vấn', 'Book a session'), onPressed: () => context.push('/consultations/new')),
              ],
            ]),
          ),
        for (final o in unpaid)
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Expanded(child: Text(o.serviceName, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500))),
                Tag(tr('Chờ thanh toán', 'Unpaid'), tone: TagTone.warn),
              ]),
              BodyText(money(o.amount), color: AppColors.muted),
              const SizedBox(height: 12),
              Row(children: [
                Expanded(child: BigButton(label: tr('Hủy đơn', 'Cancel'), tone: ButtonTone.secondary, busy: _busy == o.id, onPressed: () => _cancelOrder(o))),
                const SizedBox(width: 10),
                Expanded(child: BigButton(label: tr('Thanh toán', 'Pay'), onPressed: o.paymentOrderId == null ? null : () => _pay(o))),
              ]),
            ]),
          ),
        SectionTitle(tr('Lịch tư vấn của bạn', 'Your sessions')),
        AsyncView(
          value: ref.watch(bookingsProvider),
          onRetry: () => ref.invalidate(bookingsProvider),
          skeletonRows: 1,
          data: (bookings) => bookings.isEmpty
              ? EmptyBox(title: tr('Bạn chưa đặt buổi nào.', 'No sessions yet.'))
              : Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  for (final b in bookings)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: AppCard(
                        onTap: () => context.push('/consultations/${b.id}'),
                        child: Row(children: [
                          Expanded(
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Text(bookingTime(b), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
                              BodyText([b.consultantName, b.targetRole].where((s) => s.isNotEmpty).join(' · '), size: 13, color: AppColors.muted),
                              const SizedBox(height: 8),
                              Tag(bookingStatus(b).$1, tone: bookingStatus(b).$2),
                            ]),
                          ),
                          const Icon(Icons.chevron_right, color: AppColors.subtle),
                        ]),
                      ),
                    ),
                ]),
        ),
        SectionTitle(tr('Mua gói tư vấn', 'Buy sessions')),
        AsyncView(
          value: ref.watch(consultationServicesProvider),
          onRetry: () => ref.invalidate(consultationServicesProvider),
          skeletonRows: 2,
          data: (services) => services.isEmpty
              ? EmptyBox(title: tr('Hiện chưa có gói nào.', 'No packs for sale right now.'))
              : Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  for (final s in services)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: AppCard(
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Row(children: [
                            Expanded(child: Text(s.name, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w500))),
                            Text(money(s.price), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w500)),
                          ]),
                          const SizedBox(height: 4),
                          BodyText(tr('${s.sessions} buổi', s.sessions == 1 ? '1 session' : '${s.sessions} sessions'), color: AppColors.muted, size: 13),
                          if (s.description.isNotEmpty) ...[const SizedBox(height: 6), BodyText(s.description)],
                          const SizedBox(height: 14),
                          BigButton(label: tr('Mua gói này', 'Buy this pack'), tone: credits > 0 ? ButtonTone.secondary : ButtonTone.primary, busy: _busy == s.id, onPressed: () => _buy(s)),
                        ]),
                      ),
                    ),
                ]),
        ),
        if (legacy.isNotEmpty) ...[
          SectionTitle(tr('Tư vấn qua tin nhắn trước đây', 'Older message consultations')),
          ListGroup(children: [
            for (final c in legacy)
              ListRowTile(icon: Icons.forum_outlined, title: c.topic, detail: [c.consultantName, formatDate(c.createdAt)].whereType<String>().join(' · '), onTap: () => context.push('/consultations/${c.id}?legacy=1')),
          ]),
        ],
      ],
    );
  }
}
