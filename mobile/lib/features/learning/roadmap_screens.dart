import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../widgets/choice_fields.dart';
import '../../widgets/kit.dart';

class RoadmapListScreen extends ConsumerWidget {
  const RoadmapListScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final aiBusy = ref.watch(aiTasksProvider.select((s) => s.active != null));
    final making = ref.watch(aiTasksProvider.select((s) => s.active?.kind == 'ROADMAP'));
    return DetailPage(
      title: tr('Lộ trình học', 'Learning roadmaps'),
      onRefresh: () => ref.refresh(roadmapsProvider.future),
      bottom: BigButton(
        label: tr('Tạo lộ trình', 'New roadmap'),
        onPressed: aiBusy ? null : () => showAppSheet<void>(context, title: tr('Lộ trình mới', 'New roadmap'), builder: (_) => const _NewRoadmapSheet()),
      ),
      children: [
        if (making) AiWaiting(tr('AI đang lập lộ trình. Lộ trình sẽ hiện ở đây khi xong.', 'AI is building the roadmap. It appears here when ready.')),
        AsyncView(
          value: ref.watch(roadmapsProvider),
          onRetry: () => ref.invalidate(roadmapsProvider),
          data: (list) => list.isEmpty
              ? making
                  ? const SizedBox.shrink()
                  : EmptyBox(title: tr('Chưa có lộ trình nào.', 'No roadmaps yet.'), detail: tr('Chọn một việc làm để biết cần học gì, theo thứ tự nào.', 'Choose a job to see what to learn and in which order.'))
              : Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  for (final r in list)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: AppCard(
                        onTap: () => context.push('/roadmaps/${r.id}'),
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(r.title, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
                          if (r.targetRole.isNotEmpty) BodyText(r.targetRole, size: 13, color: AppColors.muted),
                          const SizedBox(height: 12),
                          ThinBar(value: r.progress),
                          const SizedBox(height: 6),
                          BodyText(tr('Đã xong ${r.progress}% · ${trimNumber(r.totalHours)} giờ', '${r.progress}% done · ${trimNumber(r.totalHours)} hours'), size: 13, color: AppColors.muted),
                        ]),
                      ),
                    ),
                ]),
        ),
      ],
    );
  }
}

class _NewRoadmapSheet extends ConsumerStatefulWidget {
  const _NewRoadmapSheet();
  @override
  ConsumerState<_NewRoadmapSheet> createState() => _NewRoadmapSheetState();
}

class _NewRoadmapSheetState extends ConsumerState<_NewRoadmapSheet> {
  String? _jobId;
  bool _busy = false;
  Object? _error;

  Future<void> _run(Future<AiTask> Function() start) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      ref.read(aiTasksProvider.notifier).track(await start());
      if (mounted) Navigator.of(context).pop();
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final repo = ref.watch(repositoryProvider);
    final tests = (ref.watch(assessmentsProvider).value ?? const <Assessment>[]).where((t) => t.completed).toList();
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      JobField(label: tr('Việc làm bạn nhắm tới', 'Job you aim for'), value: _jobId, onChanged: (v) => setState(() => _jobId = v)),
      const SizedBox(height: 16),
      if (_error != null) ...[ErrorBox(error: _error!), const SizedBox(height: 16)],
      BigButton(label: tr('Tạo lộ trình', 'Make roadmap'), busy: _busy, onPressed: _jobId == null ? null : () => _run(() => repo.startJobRoadmap(_jobId!))),
      if (tests.isNotEmpty) ...[
        const SizedBox(height: 10),
        BigButton(
          label: tr('Tạo từ kết quả bài kiểm tra', 'Use a test result'),
          tone: ButtonTone.secondary,
          onPressed: _busy
              ? null
              : () async {
                  final test = await pickOne(context, title: tr('Bài đã nộp', 'Submitted tests'), items: tests, label: (t) => t.title, detail: (t) => '${t.score ?? 0}/100 · ${formatDate(t.createdAt)}');
                  if (test != null) await _run(() => repo.startRoadmap(test));
                },
        ),
      ],
    ]);
  }
}

class RoadmapDetailScreen extends ConsumerStatefulWidget {
  const RoadmapDetailScreen({super.key, required this.id});
  final String id;
  @override
  ConsumerState<RoadmapDetailScreen> createState() => _RoadmapDetailScreenState();
}

class _RoadmapDetailScreenState extends ConsumerState<RoadmapDetailScreen> {
  String? _saving;

  Future<void> _set(RoadmapNode node, String status) async {
    setState(() => _saving = node.id);
    try {
      await ref.read(repositoryProvider).setNodeStatus(widget.id, node.id, status);
      ref.invalidate(roadmapsProvider);
      ref.invalidate(roadmapProvider(widget.id));
      await ref.read(roadmapProvider(widget.id).future);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _saving = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final provider = roadmapProvider(widget.id);
    final value = ref.watch(provider);
    final r = value.value;
    return DetailPage(
      title: tr('Lộ trình học', 'Roadmap'),
      onRefresh: () => ref.refresh(provider.future),
      children: r == null
          ? [AsyncView(value: value, onRetry: () => ref.invalidate(provider), data: (_) => const SizedBox.shrink())]
          : [
              AppCard(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(r.title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w500, height: 1.3)),
                  if (r.targetRole.isNotEmpty) BodyText(r.targetRole, color: AppColors.muted),
                  const SizedBox(height: 14),
                  ThinBar(value: r.progress),
                  const SizedBox(height: 6),
                  BodyText(tr('Đã xong ${r.progress}% · ${r.nodes.length} kỹ năng · ${trimNumber(r.totalHours)} giờ', '${r.progress}% done · ${r.nodes.length} skills · ${trimNumber(r.totalHours)} hours'), size: 13, color: AppColors.muted),
                ]),
              ),
              if (r.outdated) BodyText(tr('Hồ sơ, CV hoặc bài kiểm tra đã thay đổi sau khi lập lộ trình này. Bạn có thể tạo lộ trình mới.', 'Your profile, CV or test changed after this roadmap was made. You can make a new one.'), color: AppColors.warning),
              if (r.missing.isNotEmpty)
                Section(title: tr('Kỹ năng nên học', 'Skills to learn'), children: [
                  for (final g in r.missing)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Row(children: [
                          Expanded(child: BodyText(g.skill, size: 15)),
                          Tag(
                            switch (g.status) {
                              'NEEDS_PRACTICE' => tr('Bài kiểm tra dưới 70', 'Test under 70'),
                              'OPTIONAL_REVIEW' => tr('Ôn thêm', 'Optional'),
                              _ => tr('CV và hồ sơ chưa có', 'Not in CV or profile'),
                            },
                            tone: g.status == 'OPTIONAL_REVIEW' ? TagTone.neutral : TagTone.warn,
                          ),
                        ]),
                        if (g.reasoning.isNotEmpty) BodyText(g.reasoning, size: 13, color: AppColors.muted),
                      ]),
                    ),
                ]),
              SectionTitle(tr('Các bước học', 'Steps')),
              for (final (i, n) in r.nodes.indexed) _Node(number: i + 1, node: n, saving: _saving == n.id, onSet: _saving == null ? (s) => _set(n, s) : null),
              if (r.unverified.isNotEmpty)
                Section(title: tr('Yêu cầu chưa xác minh được', 'Requirements not verified'), children: [BulletList(r.unverified)]),
            ],
    );
  }
}

class _Node extends StatelessWidget {
  const _Node({required this.number, required this.node, required this.saving, this.onSet});
  final int number;
  final RoadmapNode node;
  final bool saving;
  final ValueChanged<String>? onSet;

  @override
  Widget build(BuildContext context) {
    final statuses = {
      'not_started': tr('Chưa học', 'Not started'),
      'in_progress': tr('Đang học', 'Learning'),
      'completed': tr('Đã xong', 'Done'),
    };
    return AppCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          node.status == 'completed'
              ? const Icon(Icons.check_circle, color: AppColors.action)
              : CircleAvatar(radius: 12, backgroundColor: AppColors.brand50, child: Text('$number', style: const TextStyle(fontSize: 12, color: AppColors.brand700))),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(node.skill, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w500)),
              if (node.hours > 0) BodyText(tr('Khoảng ${trimNumber(node.hours)} giờ', 'About ${trimNumber(node.hours)} hours'), size: 13, color: AppColors.muted),
            ]),
          ),
          if (saving) const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)),
        ]),
        if (node.description.isNotEmpty) ...[const SizedBox(height: 10), BodyText(node.description)],
        for (final res in node.resources)
          InkWell(
            onTap: res.url.isEmpty ? null : () => openLink(context, res.url),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 8),
              child: Row(children: [
                const Icon(Icons.menu_book_outlined, size: 18, color: AppColors.action),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(res.title, style: const TextStyle(fontSize: 14, color: AppColors.action)),
                    BodyText([res.provider, res.duration, res.isFree ? tr('Miễn phí', 'Free') : tr('Có phí', 'Paid')].where((s) => s.isNotEmpty).join(' · '), size: 12, color: AppColors.muted),
                  ]),
                ),
                const Icon(Icons.open_in_new, size: 16, color: AppColors.subtle),
              ]),
            ),
          ),
        const SizedBox(height: 12),
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final s in statuses.entries) Pill(label: s.value, active: node.status == s.key, onTap: onSet == null || node.status == s.key ? null : () => onSet!(s.key)),
        ]),
      ]),
    );
  }
}
