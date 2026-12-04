import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../widgets/kit.dart';
import '../auth/auth_controller.dart';
import '../jobs/job_widgets.dart';

class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final name = ref.watch(authProvider.select((a) => a.user?.name)) ?? '';
    final profile = ref.watch(careerProfileProvider).value;
    final resumes = ref.watch(resumesProvider).value;
    final now = DateTime.now();
    final upcoming = (ref.watch(bookingsProvider).value ?? const <Booking>[])
        .where((b) => const ['PENDING', 'ACCEPTED'].contains(b.status) && b.endsAt.isAfter(now))
        .toList()
      ..sort((a, b) => a.startsAt.compareTo(b.startsAt));
    final hasReady = resumes?.any((r) => r.isReady) ?? true;

    return ScreenList(
      onRefresh: () async {
        ref.invalidate(careerProfileProvider);
        ref.invalidate(resumesProvider);
        ref.invalidate(bookingsProvider);
        ref.invalidate(homeMatchesProvider);
        await ref.read(homeMatchesProvider.future).then((_) {}, onError: (_) {});
      },
      children: [
        Padding(
          padding: const EdgeInsets.only(left: 4),
          child: Text(tr('Chào $name', 'Hi $name'), style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w500)),
        ),
        if (!hasReady || (profile != null && profile.completion < 100))
          ListGroup(children: [
            if (!hasReady)
              ListRowTile(
                icon: Icons.upload_file_outlined,
                title: resumes!.isEmpty ? tr('Thêm CV đầu tiên', 'Add your first CV') : tr('Xác nhận CV của bạn', 'Confirm your CV'),
                detail: tr('Cần có để gợi ý việc làm từ CV', 'Needed for job suggestions'),
                onTap: () => context.go('/resumes'),
              ),
            if (profile != null && profile.completion < 100)
              ListRowTile(
                icon: Icons.badge_outlined,
                title: tr('Hoàn thiện hồ sơ nghề nghiệp', 'Complete your career profile'),
                detail: tr('Đã xong ${profile.completion}%', '${profile.completion}% done'),
                onTap: () => context.push('/account/career-profile'),
              ),
          ]),
        if (upcoming.isNotEmpty) ...[
          SectionTitle(tr('Buổi tư vấn sắp tới', 'Next consultation')),
          AppCard(
            onTap: () => context.push('/consultations/${upcoming.first.id}'),
            child: Row(children: [
              const Icon(Icons.event_outlined, color: AppColors.action),
              const SizedBox(width: 14),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('${formatTime(upcoming.first.startsAt)}, ${formatDate(upcoming.first.startsAt)}', style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
                  BodyText(tr('với ${upcoming.first.consultantName}', 'with ${upcoming.first.consultantName}'), color: AppColors.muted),
                ]),
              ),
              const Icon(Icons.chevron_right, color: AppColors.subtle),
            ]),
          ),
        ],
        Row(children: [
          for (final (i, (icon, label, path)) in [
            (Icons.chat_bubble_outline, tr('Trợ lý AI', 'AI assistant'), '/assistant'),
            (Icons.quiz_outlined, tr('Kiểm tra', 'Skill test'), '/assessments'),
            (Icons.route_outlined, tr('Lộ trình', 'Roadmap'), '/roadmaps'),
            (Icons.mail_outline, tr('Thư', 'Letters'), '/applications'),
          ].indexed) ...[
            if (i > 0) const SizedBox(width: 8),
            Expanded(
              child: AppCard(
                padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 4),
                onTap: () => context.push(path),
                child: Column(children: [
                  Icon(icon, color: AppColors.action),
                  const SizedBox(height: 6),
                  Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5)),
                ]),
              ),
            ),
          ],
        ]),
        SectionTitle(tr('Việc làm phù hợp', 'Jobs for you'), action: tr('Tất cả việc làm', 'All jobs'), onAction: () => context.go('/jobs')),
        const _Matches(),
      ],
    );
  }
}

class _Matches extends ConsumerWidget {
  const _Matches();

  @override
  Widget build(BuildContext context, WidgetRef ref) => AsyncView(
        value: ref.watch(homeMatchesProvider),
        onRetry: () => ref.invalidate(homeMatchesProvider),
        loading: AiWaiting(tr('Đang tìm việc phù hợp với bạn…', 'Finding jobs that suit you…')),
        data: (result) {
          final matches = result.jobs.take(5).toList();
          if (matches.isEmpty) return NoRecommendations(result: result);
          return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            for (final m in matches)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: JobCard(
                  job: m.job,
                  match: m,
                  onTap: () => context.push('/jobs/${m.job.id}'),
                ),
              ),
          ]);
        },
      );
}
