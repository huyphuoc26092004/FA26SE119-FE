import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../widgets/kit.dart';

class PlansScreen extends ConsumerStatefulWidget {
  const PlansScreen({super.key, this.tokens = false});

  /// Opened from "Nạp thêm": token packs come first, right under the balance.
  final bool tokens;
  @override
  ConsumerState<PlansScreen> createState() => _PlansScreenState();
}

class _PlansScreenState extends ConsumerState<PlansScreen> {
  String? _busy;

  Future<void> _run(String key, Future<void> Function() work) async {
    if (_busy != null) return;
    setState(() => _busy = key);
    try {
      await work();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  Future<void> _checkout(String tierId, {int? months}) => _run(tierId, () async {
        final checkout = await ref.read(repositoryProvider).checkout(tierId, months: months);
        ref.invalidate(paymentOrdersProvider);
        if (mounted) await context.push('/pay/${checkout.orderId}', extra: checkout);
      });

  Future<void> _buyPlan(PlanTier plan) async {
    final months = await showAppSheet<int>(context, title: tr('Gói ${plan.name}', '${plan.name} plan'), builder: (_) => _DurationSheet(plan));
    if (months != null) await _checkout(plan.id, months: months);
  }

  Future<void> _buyTokens(TokenPack pack) async {
    final go = await showActionSheet<bool>(context,
        title: pack.name,
        body: tr('${groupDigits(pack.tokens)} token AI, không hết hạn theo gói. Thanh toán qua SePay.', '${groupDigits(pack.tokens)} AI tokens, separate from your plan. Paid with SePay.'),
        actions: [Builder(builder: (c) => BigButton(label: tr('Thanh toán ${money(pack.price)}', 'Pay ${money(pack.price)}'), onPressed: () => Navigator.of(c).pop(true)))]);
    if (go == true) await _checkout(pack.id);
  }

  Future<void> _cancel(String subscriptionId) async {
    if (!await confirm(context,
        title: tr('Hủy gói hiện tại?', 'Cancel your plan?'),
        body: tr('Quyền lợi dừng ngay và tài khoản trở về gói Miễn phí.', 'Benefits stop now and you return to the Free plan.'),
        action: tr('Hủy gói', 'Cancel plan'))) {
      return;
    }
    await _run('cancel', () async {
      await ref.read(repositoryProvider).cancelSubscription(subscriptionId);
      ref.invalidate(subscriptionProvider);
      if (mounted) toast(context, tr('Đã hủy gói.', 'Plan cancelled.'));
    });
  }

  @override
  Widget build(BuildContext context) {
    final sub = ref.watch(subscriptionProvider);
    final packs = ref.watch(tokenPacksProvider);
    final tokenSection = <Widget>[
      if (packs.value?.isNotEmpty ?? false) ...[
        SectionTitle(tr('Mua thêm token', 'Buy more tokens')),
        for (final p in packs.requireValue)
          AppCard(
            onTap: _busy == null ? () => _buyTokens(p) : null,
            child: Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(p.name, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
                  BodyText('${groupDigits(p.tokens)} token', size: 13, color: AppColors.muted),
                ]),
              ),
              Text(money(p.price), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
              const Icon(Icons.chevron_right, color: AppColors.subtle),
            ]),
          ),
      ],
    ];
    return DetailPage(
      title: tr('Gói dịch vụ và token', 'Plans and tokens'),
      onRefresh: () async {
        ref.invalidate(subscriptionProvider);
        ref.invalidate(tokenPacksProvider);
        ref.invalidate(plansProvider);
        await ref.read(plansProvider.future).then((_) {}, onError: (_) {});
      },
      children: [
        AsyncView(
          value: sub,
          onRetry: () => ref.invalidate(subscriptionProvider),
          skeletonRows: 1,
          data: (s) => AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(tr('Gói ${s.planName}', '${s.planName} plan'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w500)),
              if (s.expiresAt != null) BodyText(tr('Dùng đến ${formatDate(s.expiresAt)}', 'Until ${formatDate(s.expiresAt)}'), size: 13, color: AppColors.muted),
              const SizedBox(height: 14),
              ThinBar(value: s.usedPercent),
              InfoRow(tr('Token của gói đã dùng', 'Plan tokens used'), '${groupDigits(s.tokensUsed)} / ${groupDigits(s.tokenLimit)}'),
              InfoRow(tr('Token mua thêm', 'Extra tokens'), groupDigits(s.wallet)),
              InfoRow(tr('Còn dùng được', 'Available'), groupDigits(s.available)),
              if (s.tierCode != 'FREE' && s.subscriptionId != null)
                TextButton(
                  style: TextButton.styleFrom(foregroundColor: AppColors.danger, padding: EdgeInsets.zero),
                  onPressed: _busy == null ? () => _cancel(s.subscriptionId!) : null,
                  child: Text(tr('Hủy gói', 'Cancel plan')),
                ),
            ]),
          ),
        ),
        if (widget.tokens) ...tokenSection,
        SectionTitle(tr('Các gói', 'Plans')),
        AsyncView(
          value: ref.watch(plansProvider),
          onRetry: () => ref.invalidate(plansProvider),
          data: (plans) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            for (final p in plans)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: AppCard(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Expanded(child: Text(p.name, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w500))),
                      if (sub.value?.tierCode == p.code) Tag(tr('Đang dùng', 'Current'), tone: TagTone.brand),
                    ]),
                    const SizedBox(height: 4),
                    Text(p.price == 0 ? tr('Miễn phí', 'Free') : tr('${money(p.price)} / 30 ngày', '${money(p.price)} / 30 days'), style: const TextStyle(fontSize: 15)),
                    const SizedBox(height: 10),
                    BulletList([tr('${groupDigits(p.tokens)} token AI mỗi kỳ', '${groupDigits(p.tokens)} AI tokens per period')], icon: Icons.check, color: AppColors.action),
                    if (p.price > 0) ...[
                      const SizedBox(height: 14),
                      BigButton(
                        label: sub.value?.tierCode == p.code ? tr('Mua tiếp gói này', 'Buy again') : tr('Chọn gói ${p.name}', 'Choose ${p.name}'),
                        busy: _busy == p.id,
                        onPressed: () => _buyPlan(p),
                      ),
                    ],
                  ]),
                ),
              ),
          ]),
        ),
        if (!widget.tokens) ...tokenSection,
      ],
    );
  }
}

class _DurationSheet extends StatefulWidget {
  const _DurationSheet(this.plan);
  final PlanTier plan;
  @override
  State<_DurationSheet> createState() => _DurationSheetState();
}

class _DurationSheetState extends State<_DurationSheet> {
  int _months = 1;

  @override
  Widget build(BuildContext context) {
    final total = money(widget.plan.price * _months);
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      FieldLabel(tr('Thời hạn', 'Duration')),
      Wrap(spacing: 8, runSpacing: 8, children: [
        for (final m in const [1, 3, 6, 12]) Pill(label: tr('${m * 30} ngày', '${m * 30} days'), active: m == _months, onTap: () => setState(() => _months = m)),
      ]),
      const SizedBox(height: 12),
      InfoRow(tr('Tổng thanh toán', 'Total'), total),
      BodyText(tr('Gói mới bắt đầu khi thanh toán xong và thay thế gói đang dùng.', 'The new plan starts once paid and replaces your current one.'), size: 13, color: AppColors.muted),
      const SizedBox(height: 20),
      BigButton(label: tr('Thanh toán $total', 'Pay $total'), onPressed: () => Navigator.of(context).pop(_months)),
    ]);
  }
}

class UsageScreen extends ConsumerWidget {
  const UsageScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) => DetailPage(
        title: tr('Lịch sử dùng AI', 'AI usage'),
        onRefresh: () => ref.refresh(aiUsageProvider.future),
        children: [
          BodyText(tr('100 lần dùng AI gần nhất.', 'Your last 100 AI calls.'), color: AppColors.muted),
          AsyncView(
            value: ref.watch(aiUsageProvider),
            onRetry: () => ref.invalidate(aiUsageProvider),
            data: (list) => list.isEmpty
                ? EmptyBox(title: tr('Bạn chưa dùng AI lần nào.', 'No AI use yet.'))
                : ListGroup(children: [
                    for (final u in list)
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                        child: Row(children: [
                          Expanded(
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Text(u.feature, style: const TextStyle(fontSize: 15)),
                              BodyText([formatDateTime(u.createdAt), if (!u.success) tr('không thành công', 'failed')].join(' · '), size: 13, color: AppColors.muted),
                            ]),
                          ),
                          BodyText('${groupDigits(u.tokens)} token'),
                        ]),
                      ),
                  ]),
          ),
        ],
      );
}
