import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/job_filter.dart';
import '../../data/models.dart';
import '../../data/vn_location.dart';
import '../../data/providers.dart';
import '../../widgets/kit.dart';

/// One job as a tappable card; shared by the home and jobs screens.
class JobCard extends StatelessWidget {
  const JobCard({super.key, required this.job, required this.onTap, this.match, this.distanceKm});
  final Job job;

  /// Shown when the list is sorted by distance.
  final double? distanceKm;
  final JobMatch? match;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => AppCard(
        onTap: onTap,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(job.title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w500, height: 1.3)),
                const SizedBox(height: 2),
                Text(job.company, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, color: AppColors.muted)),
              ]),
            ),
            SaveJobButton(job.id),
          ]),
          const SizedBox(height: 8),
          Text(formatSalary(job, vi: tr('vi', 'en') == 'vi'), style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500)),
          const SizedBox(height: 2),
          Text(
              [
                displayLocation(job.location),
                if (distanceKm != null && !locationKeys(job.location).contains('remote')) _distanceText(distanceKm!),
                relativeDate(job.postedAt),
              ].where((s) => s.isNotEmpty).join(' · '),
              maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, color: AppColors.muted)),
          if (match != null || job.skills.isNotEmpty) ...[
            const SizedBox(height: 12),
            Wrap(spacing: 6, runSpacing: 6, children: [
              if (match != null && match!.scoreAvailable != false) Tag(tr('Phù hợp ${match!.scoreText}%', '${match!.scoreText}% match'), tone: TagTone.brand),
              if (match != null && (match!.skillTotal ?? 0) > 0) Tag(tr('Kỹ năng ${match!.skillMatched ?? 0}/${match!.skillTotal}', 'Skills ${match!.skillMatched ?? 0}/${match!.skillTotal}')),
              for (final s in job.skills.take(3)) Tag(s),
            ]),
          ],
        ]),
      );
}

String _distanceText(double km) => km.isInfinite
    ? ''
    : km < 1
        ? tr('cùng tỉnh/thành', 'same province')
        : tr('cách ~${km.round()} km', '~${km.round()} km away');

class SaveJobButton extends ConsumerWidget {
  const SaveJobButton(this.jobId, {super.key});
  final String jobId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final saved = ref.watch(savedJobsProvider.select((ids) => ids.contains(jobId)));
    return IconButton(
      visualDensity: VisualDensity.compact,
      tooltip: saved ? tr('Bỏ lưu', 'Unsave') : tr('Lưu việc làm', 'Save job'),
      icon: Icon(saved ? Icons.bookmark : Icons.bookmark_border, color: saved ? AppColors.action : AppColors.muted),
      onPressed: () async {
        try {
          final notifier = ref.read(savedJobsProvider.notifier);
          final now = await notifier.toggle(jobId);
          if (!context.mounted) return;
          snack(
            context,
            now ? tr('Đã lưu việc làm.', 'Job saved.') : tr('Đã bỏ lưu việc làm.', 'Removed from saved.'),
            onUndo: () async {
              try {
                await notifier.toggle(jobId);
              } catch (_) {}
            },
          );
        } catch (e) {
          if (context.mounted) showError(context, e);
        }
      },
    );
  }
}

/// Why a matching run gave nothing, with what the person can do next.
class NoRecommendations extends StatelessWidget {
  const NoRecommendations({super.key, required this.result});
  final Recommendations result;

  @override
  Widget build(BuildContext context) => EmptyBox(
        title: tr('Chưa có việc làm được gợi ý.', 'No suggested jobs yet.'),
        detail: switch (result.semanticStatus) {
          'NO_COMPATIBLE_VECTORS' => tr('Hệ thống chưa chuẩn bị xong dữ liệu so khớp cho các việc làm. Bạn vẫn xem được tất cả việc làm.',
              'Job matching data is not ready yet. You can still browse every job.'),
          'PROVIDER_ERROR' => tr('Dịch vụ so khớp đang gián đoạn. Hãy thử lại sau.', 'The matching service is down. Try again later.'),
          _ => tr('Thử chọn CV khác, hoặc xem lại kỹ năng và mức lương mong muốn trong hồ sơ.',
              'Try another CV, or review the skills and expected salary in your profile.'),
        },
        action: result.notIndexed
            ? null
            : TextButton(onPressed: () => context.push('/account/career-profile'), child: Text(tr('Cập nhật hồ sơ', 'Update profile'))),
      );
}
