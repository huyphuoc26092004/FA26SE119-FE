import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/config.dart';
import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/repository.dart';
import '../../widgets/kit.dart';

/// Plans, Token Wallet & SePay billing overview (/plans).
class PlansScreen extends ConsumerWidget {
  const PlansScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tiers = ref.watch(tiersProvider);
    final current = ref.watch(subscriptionProvider).value;
    final wallet = ref.watch(tokenWalletProvider).value;
    final packs = ref.watch(tokenPacksProvider);
    final orders = ref.watch(paymentOrdersProvider);
    final fmt = NumberFormat.decimalPattern(AppLanguage.locale);

    return Scaffold(
      appBar: AppBar(
        title: Text(tr('Gói & Ví Token', 'Plans & Token Wallet')),
        actions: [
          IconButton(
            tooltip: tr('Lịch sử AI', 'AI usage'),
            onPressed: () => context.push('/usage'),
            icon: const Icon(Icons.analytics_outlined),
          ),
        ],
      ),
      body: ScreenList(
        onRefresh: () async {
          ref.invalidate(tiersProvider);
          ref.invalidate(subscriptionProvider);
          ref.invalidate(tokenWalletProvider);
          ref.invalidate(tokenPacksProvider);
          ref.invalidate(paymentOrdersProvider);
        },
        children: [
          if (current != null)
            AppCard(
              dark: true,
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(tr('Gói hiện tại', 'Current plan'), style: TextStyle(fontSize: 13, color: Colors.white.withValues(alpha: .7))),
                const SizedBox(height: 4),
                Text(current.planName, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w500, color: Colors.white)),
                if (current.expiresAt != null) ...[
                  const SizedBox(height: 4),
                  Text(
                    '${tr('Hết hạn', 'Expires')} ${DateFormat('dd/MM/yyyy').format(current.expiresAt!)}',
                    style: TextStyle(fontSize: 13, color: Colors.white.withValues(alpha: .8)),
                  ),
                ],
                const SizedBox(height: 10),
                Text(
                  '${tr('Ví Token nạp thêm:', 'Token Wallet:')} ${fmt.format(wallet?.balance ?? 0)} tokens',
                  style: const TextStyle(fontSize: 14, color: Colors.white, fontWeight: FontWeight.w500),
                ),
              ]),
            ),
          SectionTitle(tr('Gói AI định kỳ', 'Subscription tiers')),
          ...tiers.when(
            loading: () => [const Skeleton(rows: 2)],
            error: (e, _) => [ErrorBox(error: e, onRetry: () => ref.invalidate(tiersProvider))],
            data: (list) => [
              for (final t in list)
                AppCard(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Expanded(child: Text(t.name, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w500))),
                      if (current?.planName == t.name || current?.planName == t.code) Tag(tr('Đang dùng', 'Current'), tone: TagTone.brand),
                    ]),
                    const SizedBox(height: 6),
                    Text(
                      t.monthlyPrice > 0 ? '${fmt.format(t.monthlyPrice)} ${t.currency} / ${tr('tháng', 'month')}' : tr('Miễn phí', 'Free'),
                      style: const TextStyle(fontSize: 15),
                    ),
                    if (t.tokenQuota != null) ...[
                      const SizedBox(height: 4),
                      Text('${fmt.format(t.tokenQuota)} ${tr('token AI mỗi chu kỳ', 'AI tokens per cycle')}',
                          style: const TextStyle(fontSize: 13, color: AppColors.muted)),
                    ],
                  ]),
                ),
            ],
          ),
          if ((packs.value ?? const []).isNotEmpty) ...[
            SectionTitle(tr('Gói nạp Token Wallet', 'Token Top-up Packs')),
            for (final p in packs.value!)
              AppCard(
                child: Row(children: [
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(p.name, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
                      Text('+${fmt.format(p.tokenAmount)} tokens', style: const TextStyle(fontSize: 13, color: AppColors.muted)),
                    ]),
                  ),
                  Text('${fmt.format(p.price)} VND', style: const TextStyle(fontWeight: FontWeight.w600)),
                ]),
              ),
          ],
          BigButton(
            label: tr('Thanh toán SePay trên web', 'Checkout via SePay on web'),
            onPressed: () => launchUrl(Uri.parse('${AppConfig.webUrl}/candidate/subscription'), mode: LaunchMode.externalApplication),
          ),
          if ((orders.value ?? const []).isNotEmpty) ...[
            SectionTitle(tr('Lịch sử giao dịch', 'Payment history')),
            for (final o in orders.value!.take(10))
              AppCard(
                child: Row(children: [
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text('${o.productType} • ${fmt.format(o.amount)} VND', style: const TextStyle(fontWeight: FontWeight.w500)),
                      if (o.createdAt != null)
                        Text(DateFormat('dd/MM/yyyy HH:mm').format(o.createdAt!), style: const TextStyle(fontSize: 12, color: AppColors.muted)),
                    ]),
                  ),
                  Tag(o.status, tone: o.status == 'PAID' ? TagTone.brand : TagTone.neutral),
                ]),
              ),
          ],
        ],
      ),
    );
  }
}

class UsageHistoryScreen extends ConsumerWidget {
  const UsageHistoryScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(aiUsageProvider);
    final fmt = NumberFormat.decimalPattern(AppLanguage.locale);
    return Scaffold(
      appBar: AppBar(title: Text(tr('Lịch sử dùng AI', 'AI usage history'))),
      body: ScreenList(
        onRefresh: () async => ref.invalidate(aiUsageProvider),
        children: async.when(
          loading: () => [const Skeleton(rows: 4)],
          error: (e, _) => [ErrorBox(error: e, onRetry: () => ref.invalidate(aiUsageProvider))],
          data: (list) => list.isEmpty
              ? [EmptyBox(title: tr('Chưa có lượt gọi AI nào.', 'No AI usage logs yet.'))]
              : [
                  for (final u in list)
                    AppCard(
                      child: Row(children: [
                        Expanded(
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text(u.featureCode, style: const TextStyle(fontWeight: FontWeight.w500)),
                            Text('${u.model} • ${fmt.format(u.totalTokens)} tokens${u.latencyMs != null ? ' • ${u.latencyMs}ms' : ''}',
                                style: const TextStyle(fontSize: 12, color: AppColors.muted)),
                          ]),
                        ),
                        Tag(u.status, tone: u.status == 'SUCCESS' ? TagTone.brand : TagTone.warn),
                      ]),
                    ),
                ],
        ),
      ),
    );
  }
}
