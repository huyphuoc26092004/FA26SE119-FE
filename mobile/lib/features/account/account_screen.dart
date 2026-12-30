import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../widgets/kit.dart';
import '../auth/auth_controller.dart';

class AccountScreen extends ConsumerWidget {
  const AccountScreen({super.key});

  Future<void> _delete(BuildContext context, WidgetRef ref) async {
    final yes = await confirm(
      context,
      title: tr('Xóa tài khoản?', 'Delete your account?'),
      body: tr('Tài khoản bị khóa và bạn không đăng nhập lại được bằng email này.', 'The account is locked and you cannot sign in with this email again.'),
      action: tr('Xóa tài khoản', 'Delete account'),
    );
    if (!yes) return;
    try {
      await ref.read(repositoryProvider).deleteAccount();
      await ref.read(authProvider.notifier).forget();
    } catch (e) {
      if (context.mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authProvider).user;
    final profile = ref.watch(careerProfileProvider).value;
    final sub = ref.watch(subscriptionProvider).value;

    return ScreenList(
      onRefresh: () async {
        ref.invalidate(careerProfileProvider);
        ref.invalidate(subscriptionProvider);
        await ref.read(authProvider.notifier).reloadUser().catchError((_) {});
      },
      children: [
        AppCard(
          onTap: () => context.push('/account/career-profile'),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Initials(user?.name ?? '', size: 52),
              const SizedBox(width: 14),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(user?.name ?? '', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w500)),
                  Text(user?.email ?? '', style: const TextStyle(fontSize: 13, color: AppColors.muted)),
                ]),
              ),
            ]),
            if (profile != null) ...[
              const SizedBox(height: 16),
              Row(children: [
                Expanded(child: BodyText(tr('Hồ sơ nghề nghiệp', 'Career profile'), color: AppColors.muted)),
                Text('${profile.completion}%', style: const TextStyle(fontSize: 14)),
              ]),
              const SizedBox(height: 6),
              ThinBar(value: profile.completion),
            ],
          ]),
        ),
        if (sub != null)
          AppCard(
            onTap: () => context.push('/plans'),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Expanded(child: Text(tr('Gói ${sub.planName}', '${sub.planName} plan'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w500))),
                const Icon(Icons.chevron_right, color: AppColors.subtle),
              ]),
              const SizedBox(height: 8),
              ThinBar(value: sub.usedPercent),
              const SizedBox(height: 8),
              Row(children: [
                Expanded(child: BodyText(tr('Còn ${groupDigits(sub.available)} token AI', '${groupDigits(sub.available)} AI tokens left'), color: AppColors.muted)),
                TextButton(
                  onPressed: () => context.push('/plans?section=tokens'),
                  style: TextButton.styleFrom(visualDensity: VisualDensity.compact, foregroundColor: AppColors.action),
                  child: Text(tr('Nạp thêm', 'Top up')),
                ),
              ]),
            ]),
          ),
        ListGroup(children: [
          ListRowTile(icon: Icons.badge_outlined, title: tr('Hồ sơ nghề nghiệp', 'Career profile'), onTap: () => context.push('/account/career-profile')),
          ListRowTile(icon: Icons.quiz_outlined, title: tr('Bài kiểm tra kỹ năng', 'Skill tests'), onTap: () => context.push('/assessments')),
          ListRowTile(icon: Icons.route_outlined, title: tr('Lộ trình học', 'Learning roadmaps'), onTap: () => context.push('/roadmaps')),
          ListRowTile(icon: Icons.mail_outline, title: tr('Thư ứng tuyển', 'Application letters'), onTap: () => context.push('/applications')),
          ListRowTile(icon: Icons.payments_outlined, title: tr('Ước tính lương', 'Salary estimate'), onTap: () => context.push('/salary')),
          ListRowTile(icon: Icons.content_paste_search_outlined, title: tr('So CV với JD dán tay', 'Compare a CV with a pasted JD'), onTap: () => context.push('/jd-fit')),
        ]),
        ListGroup(children: [
          ListRowTile(icon: Icons.workspace_premium_outlined, title: tr('Gói dịch vụ và token', 'Plans and tokens'), onTap: () => context.push('/plans')),
          ListRowTile(icon: Icons.receipt_long_outlined, title: tr('Thanh toán và hóa đơn', 'Payments and invoices'), onTap: () => context.push('/payments')),
          ListRowTile(icon: Icons.bar_chart, title: tr('Lịch sử dùng AI', 'AI usage'), onTap: () => context.push('/usage')),
          ListRowTile(icon: Icons.support_agent, title: tr('Hỗ trợ', 'Support'), onTap: () => context.push('/support')),
        ]),
        ListGroup(children: [
          ListRowTile(icon: Icons.person_outline, title: tr('Thông tin tài khoản', 'Account details'), onTap: () => context.push('/account/profile')),
          if (user?.authProvider != 'GOOGLE')
            ListRowTile(icon: Icons.lock_outline, title: tr('Đổi mật khẩu', 'Change password'), onTap: () => context.push('/account/password')),
          ListRowTile(icon: Icons.devices_outlined, title: tr('Phiên đăng nhập', 'Signed-in sessions'), onTap: () => context.push('/account/sessions')),
          ListRowTile(icon: Icons.translate, title: tr('Ngôn ngữ', 'Language'), detail: tr('Tiếng Việt', 'English'), onTap: () async {
            await AppLanguage.toggle();
            final current = ref.read(authProvider).user;
            if (current == null) return;
            // The backend uses this for emails and AI answers.
            await ref.read(repositoryProvider).updateMe(current, language: AppLanguage.vi.value ? 'vi' : 'en').catchError((_) {});
            await ref.read(authProvider.notifier).reloadUser().catchError((_) {});
          }),
        ]),
        ListGroup(children: [
          ListRowTile(icon: Icons.logout, title: tr('Đăng xuất', 'Sign out'), danger: true, onTap: () => ref.read(authProvider.notifier).logout()),
          ListRowTile(icon: Icons.delete_outline, title: tr('Xóa tài khoản', 'Delete account'), danger: true, onTap: () => _delete(context, ref)),
        ]),
      ],
    );
  }
}
