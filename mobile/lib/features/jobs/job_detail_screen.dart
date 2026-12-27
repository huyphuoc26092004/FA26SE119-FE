import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_client.dart';
import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/job_content.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../widgets/choice_fields.dart';
import '../../widgets/kit.dart';
import 'job_widgets.dart';
import 'salary_screen.dart';

class JobDetailScreen extends ConsumerWidget {
  const JobDetailScreen({super.key, required this.jobId, this.resumeId});
  final String jobId;
  final String? resumeId;

  Future<void> _apply(BuildContext context, WidgetRef ref, Job job) async {
    final go = await showActionSheet<bool>(
      context,
      title: tr('Mở ${job.sourceName}?', 'Open ${job.sourceName}?'),
      body: tr('Bạn nộp hồ sơ trên trang của nhà tuyển dụng. CCV ghi nhận là bạn đã mở tin này.',
          'You apply on the recruiter\'s page. CCV records that you opened this post.'),
      actions: [Builder(builder: (c) => BigButton(label: tr('Mở trang ứng tuyển', 'Open application page'), onPressed: () => Navigator.of(c).pop(true)))],
    );
    if (go != true || !context.mounted) return;
    var url = job.sourceUrl;
    try {
      final target = sourceLink(await ref.read(repositoryProvider).externalApply(job.id, resumeId: resumeId), null);
      if (target.isNotEmpty) url = target;
    } catch (e) {
      // Recording failed; the person can still apply when the post has a link.
      if (url.isEmpty) {
        if (context.mounted) showError(context, e);
        return;
      }
    }
    if (context.mounted) await openLink(context, url);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(jobProvider(jobId));
    final job = value.value;
    return DetailPage(
      title: tr('Việc làm', 'Job'),
      actions: [SaveJobButton(jobId), const SizedBox(width: 8)],
      onRefresh: () => ref.refresh(jobProvider(jobId).future),
      bottom: job == null
          ? null
          : job.status != null && job.status != 'ACTIVE'
              ? BodyText(tr('Tin này đã ngừng nhận hồ sơ.', 'This job no longer takes applications.'), color: AppColors.warning)
              : BigButton(label: tr('Ứng tuyển', 'Apply'), onPressed: () => _apply(context, ref, job)),
      children: job == null ? [AsyncView(value: value, onRetry: () => ref.invalidate(jobProvider(jobId)), data: (_) => const SizedBox.shrink())] : _content(context, ref, job),
    );
  }

  List<Widget> _content(BuildContext context, WidgetRef ref, Job job) {
    final facts = [
      (tr('Mức lương', 'Salary'), job.salary),
      (tr('Địa điểm', 'Location'), job.location),
      (tr('Hình thức', 'Type'), employmentLabel(job.type, vi: AppLanguage.vi.value)),
      (tr('Cấp bậc', 'Level'), job.level ?? ''),
      (tr('Ngày đăng', 'Posted'), formatDate(job.postedAt)),
      (tr('Hạn nộp', 'Deadline'), formatDate(job.deadline)),
    ].where((f) => f.$2.isNotEmpty).toList();
    final sections = parseJobContent(job.contentHtml, job.description);
    final lists = [
      (tr('Bạn sẽ làm gì', 'What you will do'), job.responsibilities),
      (tr('Yêu cầu ứng viên', 'Requirements'), job.requirements),
      (tr('Quyền lợi', 'Benefits'), job.benefits),
    ].where((s) => s.$2.isNotEmpty);
    final query = Uri(queryParameters: {'cvId': ?resumeId}).query;

    return [
      Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(job.title, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w500, height: 1.25)),
        const SizedBox(height: 4),
        BodyText(job.company, color: AppColors.muted, size: 15),
      ]),
      AppCard(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
        child: Column(children: [for (final f in facts) InfoRow(f.$1, f.$2)]),
      ),
      ListGroup(children: [
        ListRowTile(
          icon: Icons.insights_outlined,
          title: tr('Bạn hợp việc này đến đâu?', 'How well do you fit?'),
          detail: tr('Độ phù hợp và điểm ATS của CV', 'Match and ATS score'),
          onTap: () => context.push('/jobs/${job.id}/fit${query.isEmpty ? '' : '?$query'}'),
        ),
        ListRowTile(
          icon: Icons.payments_outlined,
          title: tr('Ước tính lương', 'Estimate salary'),
          detail: tr('Theo việc này và hồ sơ của bạn', 'For this job and your profile'),
          onTap: () => showAppSheet<void>(context, title: tr('Ước tính lương', 'Salary estimate'), builder: (_) => JobSalarySheet(jobId: job.id)),
        ),
        ListRowTile(
          icon: Icons.description_outlined,
          title: tr('Tạo CV cho việc này', 'Make a CV for this job'),
          detail: tr('AI viết lại từ CV bạn chọn', 'AI rewrites a CV you choose'),
          onTap: () => showAppSheet<void>(context, title: tr('CV cho việc này', 'CV for this job'), builder: (_) => _TargetedCvSheet(job: job, resumeId: resumeId, page: context)),
        ),
        ListRowTile(
          icon: Icons.mail_outline,
          title: tr('Viết thư ứng tuyển', 'Write an application letter'),
          onTap: () => context.push('/applications?jobId=${job.id}'),
        ),
        ListRowTile(
          icon: Icons.quiz_outlined,
          title: tr('Làm bài kiểm tra kỹ năng', 'Take a skill test'),
          onTap: () => context.push('/assessments/new?jobId=${job.id}'),
        ),
        ListRowTile(
          icon: Icons.route_outlined,
          title: tr('Tạo lộ trình học', 'Make a learning roadmap'),
          onTap: () => _roadmap(context, ref, job),
        ),
        ListRowTile(
          icon: Icons.chat_bubble_outline,
          title: tr('Hỏi trợ lý AI', 'Ask the AI assistant'),
          onTap: () async {
            try {
              final chat = await ref.read(repositoryProvider).createConversation(title: job.title, jobId: job.id, resumeId: resumeId);
              ref.invalidate(conversationsProvider);
              if (context.mounted) await context.push('/assistant/${chat.id}');
            } catch (e) {
              if (context.mounted) showError(context, e);
            }
          },
        ),
      ]),
      if (job.skills.isNotEmpty)
        Section(title: tr('Kỹ năng cần có', 'Skills'), children: [Wrap(spacing: 6, runSpacing: 6, children: [for (final s in job.skills) Tag(s)])]),
      if (sections.isNotEmpty)
        for (final s in sections)
          Section(title: s.title ?? tr('Mô tả công việc', 'Job description'), children: [for (final b in s.blocks) _block(b)])
      else
        for (final s in lists) Section(title: s.$1, children: [BulletList(s.$2)]),
      if (job.sourceUrl.isNotEmpty)
        TextButton(onPressed: () => openLink(context, job.sourceUrl), child: Text(tr('Xem tin gốc trên ${job.sourceName}', 'View the original on ${job.sourceName}'))),
    ];
  }

  Widget _block(JobBlock b) => switch (b.kind) {
        BlockKind.heading => Padding(padding: const EdgeInsets.only(top: 8, bottom: 4), child: Text(b.text, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600))),
        BlockKind.paragraph => Padding(padding: const EdgeInsets.only(bottom: 6), child: BodyText(b.text)),
        BlockKind.bullet => BulletList([b.text]),
      };

  Future<void> _roadmap(BuildContext context, WidgetRef ref, Job job) async {
    final yes = await showActionSheet<bool>(
      context,
      title: tr('Tạo lộ trình học cho việc này?', 'Make a roadmap for this job?'),
      body: tr('AI dựa vào mô tả công việc. Muốn lộ trình sát với bạn hơn, hãy làm bài kiểm tra kỹ năng trước.',
          'AI uses the job description. For a roadmap closer to your level, take the skill test first.'),
      actions: [Builder(builder: (c) => BigButton(label: tr('Tạo lộ trình', 'Make roadmap'), onPressed: () => Navigator.of(c).pop(true)))],
    );
    if (yes != true) return;
    try {
      ref.read(aiTasksProvider.notifier).track(await ref.read(repositoryProvider).startJobRoadmap(job.id));
    } catch (e) {
      if (context.mounted) showError(context, e);
    }
  }
}

class _TargetedCvSheet extends ConsumerStatefulWidget {
  const _TargetedCvSheet({required this.job, required this.page, this.resumeId});
  final Job job;
  final String? resumeId;

  /// The screen below the sheet, to open the new CV from.
  final BuildContext page;
  @override
  ConsumerState<_TargetedCvSheet> createState() => _TargetedCvSheetState();
}

class _TargetedCvSheetState extends ConsumerState<_TargetedCvSheet> {
  late String? _source = widget.resumeId;
  bool _busy = false;
  Object? _error;

  Future<void> _create(String sourceId) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final id = await ref.read(repositoryProvider).createTargetedResume(widget.job, sourceId);
      if (id.isEmpty) throw ApiException(tr('Không tạo được CV.', 'Could not create the CV.'));
      resumesChanged(ref, id);
      if (!mounted) return;
      Navigator.of(context).pop();
      if (widget.page.mounted) await widget.page.push('/resumes/$id/edit');
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final source = _source ?? readyResumes(ref.watch(resumesProvider).value ?? const []).firstOrNull?.id;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      BodyText(tr('AI chỉ dùng thông tin có trong CV gốc. Bạn xem lại và xác nhận trước khi dùng.', 'AI only uses what is in the original CV. You review and confirm it before use.'), color: AppColors.muted),
      const SizedBox(height: 16),
      ResumeField(label: tr('CV gốc', 'Original CV'), value: source, onChanged: (v) => setState(() => _source = v)),
      const SizedBox(height: 16),
      if (_error != null) ...[ErrorBox(error: _error!), const SizedBox(height: 16)],
      if (_busy) ...[AiWaiting(tr('AI đang viết CV, có thể mất một phút.', 'AI is writing the CV. This can take a minute.')), const SizedBox(height: 16)],
      BigButton(label: tr('Tạo CV', 'Make CV'), busy: _busy, onPressed: source == null ? null : () => _create(source)),
      const SizedBox(height: 8),
      Center(
        child: TextButton(
          onPressed: _busy
              ? null
              : () {
                  Navigator.of(context).pop();
                  widget.page.push('/resumes/from-jd?jobId=${Uri.encodeQueryComponent(widget.job.id)}');
                },
          child: Text(tr('Hoặc tạo CV mới theo JD từ hồ sơ của bạn', 'Or build a new CV for this JD from your profile')),
        ),
      ),
    ]);
  }
}
