import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_client.dart';
import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/repository.dart';
import '../../widgets/kit.dart';

class AssessmentListScreen extends ConsumerStatefulWidget {
  const AssessmentListScreen({super.key});
  @override
  ConsumerState<AssessmentListScreen> createState() => _AssessmentListState();
}

class _AssessmentListState extends ConsumerState<AssessmentListScreen> {
  String? _jobId;
  String? _resumeId;
  final _jd = TextEditingController();
  bool _starting = false;
  Timer? _poller;
  String? _activeTaskId;

  @override
  void dispose() {
    _poller?.cancel();
    _jd.dispose();
    super.dispose();
  }

  Future<void> _startGeneration() async {
    final jdText = _jd.text.trim();
    if ((_jobId == null || _jobId!.isEmpty) && jdText.length < 30) {
      showError(context, ApiException(tr('Chọn việc làm hoặc dán mô tả JD (>= 30 ký tự).', 'Pick a job or paste a JD (>= 30 chars).')));
      return;
    }
    setState(() => _starting = true);
    try {
      final task = await ref.read(repositoryProvider).startAssessmentGeneration(
            jobId: _jobId,
            jdText: jdText.isEmpty ? null : jdText,
            resumeId: _resumeId,
          );
      _activeTaskId = task.id;
      _poller?.cancel();
      _poller = Timer.periodic(const Duration(seconds: 2), (_) async {
        try {
          final tasks = await ref.read(repositoryProvider).aiTasks();
          final current = tasks.where((t) => t.id == _activeTaskId).firstOrNull;
          if (current == null) return;
          if (current.status == 'SUCCEEDED') {
            _poller?.cancel();
            ref.invalidate(assessmentsProvider);
            if (mounted) {
              setState(() => _starting = false);
              if (current.resultId != null) context.push('/assessments/${current.resultId}');
            }
          } else if (current.status == 'FAILED' || current.status == 'CANCELLED') {
            _poller?.cancel();
            if (mounted) {
              setState(() => _starting = false);
              showError(context, ApiException(current.errorMessage ?? tr('Tạo bài kiểm tra thất bại.', 'Assessment generation failed.')));
            }
          }
        } catch (_) {}
      });
    } catch (e) {
      if (mounted) {
        setState(() => _starting = false);
        showError(context, e);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final assessmentsAsync = ref.watch(assessmentsProvider);
    final jobs = ref.watch(jobsProvider('')).value ?? const [];
    final readyResumes = (ref.watch(resumesProvider).value ?? const []).where((r) => r.status == 'READY').toList();

    return Scaffold(
      appBar: AppBar(title: Text(tr('Đánh giá kỹ năng', 'Skill assessment'))),
      body: ScreenList(
        onRefresh: () async => ref.invalidate(assessmentsProvider),
        children: [
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(tr('Tạo bài kiểm tra AI theo JD', 'Generate AI JD Assessment'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
              const SizedBox(height: 10),
              DropdownButtonFormField<String?>(
                initialValue: _jobId,
                decoration: InputDecoration(labelText: tr('Chọn việc làm (tùy chọn)', 'Catalog job (optional)')),
                items: [
                  DropdownMenuItem<String?>(value: null, child: Text(tr('Dán mô tả JD bên dưới', 'Use pasted JD below'))),
                  for (final j in jobs.take(25)) DropdownMenuItem<String?>(value: j.id, child: Text('${j.title} — ${j.company}', overflow: TextOverflow.ellipsis)),
                ],
                onChanged: (v) => setState(() => _jobId = v),
              ),
              if (_jobId == null) ...[
                const SizedBox(height: 8),
                TextField(
                  controller: _jd,
                  maxLines: 4,
                  decoration: InputDecoration(labelText: tr('Dán mô tả công việc (30–50,000 ký tự)', 'Paste JD (30–50,000 chars)')),
                ),
              ],
              const SizedBox(height: 8),
              DropdownButtonFormField<String?>(
                initialValue: _resumeId,
                decoration: InputDecoration(labelText: tr('CV đính kèm (tùy chọn)', 'Optional READY CV')),
                items: [
                  DropdownMenuItem<String?>(value: null, child: Text(tr('Không đính kèm CV', 'No CV'))),
                  for (final r in readyResumes) DropdownMenuItem<String?>(value: r.id, child: Text(r.name)),
                ],
                onChanged: (v) => setState(() => _resumeId = v),
              ),
              const SizedBox(height: 12),
              Row(children: [
                Expanded(
                  child: BigButton(
                    label: _starting ? tr('Đang tạo câu hỏi...', 'Generating...') : tr('Bắt đầu kiểm tra', 'Start assessment'),
                    busy: _starting,
                    onPressed: _startGeneration,
                  ),
                ),
                if (_starting && _activeTaskId != null) ...[
                  const SizedBox(width: 8),
                  TextButton(
                    onPressed: () async {
                      _poller?.cancel();
                      await ref.read(repositoryProvider).cancelAiTask(_activeTaskId!).catchError((_) {});
                      if (mounted) setState(() => _starting = false);
                    },
                    child: Text(tr('Dừng', 'Stop')),
                  ),
                ],
              ]),
            ]),
          ),
          SectionTitle(tr('Lịch sử đánh giá (điểm đạt: 70%)', 'Assessment history (pass mark: 70%)')),
          ...assessmentsAsync.when(
            loading: () => [const Skeleton(rows: 2)],
            error: (e, _) => [ErrorBox(error: e, onRetry: () => ref.invalidate(assessmentsProvider))],
            data: (list) => list.isEmpty
                ? [EmptyBox(title: tr('Chưa có bài kiểm tra nào.', 'No assessments yet.'))]
                : [
                    for (final a in list)
                      AppCard(
                        onTap: () => context.push('/assessments/${a.id}'),
                        child: Row(children: [
                          Expanded(
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Text(a.title ?? 'Skill Assessment', style: const TextStyle(fontWeight: FontWeight.w500)),
                              Text(
                                a.status == 'completed'
                                    ? '${tr('Điểm:', 'Score:')} ${a.score ?? 0}% (${(a.score ?? 0) >= 70 ? tr('Đạt', 'Passed') : tr('Cần cải thiện', 'Needs practice')})'
                                    : tr('Đang làm bài', 'In progress'),
                                style: const TextStyle(fontSize: 13, color: AppColors.muted),
                              ),
                            ]),
                          ),
                          Tag(
                            a.status == 'completed' ? '${a.score ?? 0}%' : tr('Tiếp tục', 'Resume'),
                            tone: (a.score ?? 0) >= 70 ? TagTone.brand : TagTone.warn,
                          ),
                        ]),
                      ),
                  ],
          ),
        ],
      ),
    );
  }
}

class SkillTestScreen extends ConsumerStatefulWidget {
  const SkillTestScreen({super.key, required this.id});
  final String id;
  @override
  ConsumerState<SkillTestScreen> createState() => _SkillTestState();
}

class _SkillTestState extends ConsumerState<SkillTestScreen> {
  final Map<String, String> _answers = {};
  bool _submitting = false;

  @override
  Widget build(BuildContext context) {
    final async = ref.watch(assessmentProvider(widget.id));
    return Scaffold(
      appBar: AppBar(title: Text(tr('Bài kiểm tra kỹ năng', 'Skill Test'))),
      body: async.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => ErrorBox(error: e, onRetry: () => ref.invalidate(assessmentProvider(widget.id))),
        data: (session) {
          final isDone = session.status == 'completed';
          return ScreenList(
            children: [
              AppCard(
                dark: true,
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(session.title ?? 'Skill Assessment', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600, color: Colors.white)),
                  const SizedBox(height: 6),
                  Text(
                    isDone
                        ? '${tr('Kết quả:', 'Score:')} ${session.score ?? 0}% • ${(session.score ?? 0) >= 70 ? tr('ĐẠT (>=70%)', 'PASSED (>=70%)') : tr('CHƯA ĐẠT (<70%)', 'BELOW 70%')}'
                        : '${session.questions.length} ${tr('câu hỏi • Thời gian:', 'questions • Time limit:')} ${(session.timeLimitSeconds / 60).round()} ${tr('phút', 'min')}',
                    style: const TextStyle(color: Colors.white70),
                  ),
                ]),
              ),
              for (var i = 0; i < session.questions.length; i++)
                Builder(builder: (_) {
                  final q = session.questions[i];
                  final selected = _answers[q.id] ?? q.selectedOption;
                  return AppCard(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text('${i + 1}. ${q.prompt}', style: const TextStyle(fontWeight: FontWeight.w500)),
                      const SizedBox(height: 8),
                      for (final entry in q.options.entries)
                        InkWell(
                          borderRadius: BorderRadius.circular(8),
                          onTap: isDone
                              ? null
                              : () async {
                                  setState(() => _answers[q.id] = entry.key);
                                  await ref.read(repositoryProvider).saveAssessmentAnswer(session.id, q.id, entry.key).catchError((_) {});
                                },
                          child: Padding(
                            padding: const EdgeInsets.symmetric(vertical: 6, horizontal: 2),
                            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Icon(
                                selected == entry.key ? Icons.radio_button_checked : Icons.radio_button_unchecked,
                                size: 20,
                                color: selected == entry.key ? AppColors.brand : AppColors.subtle,
                              ),
                              const SizedBox(width: 10),
                              Expanded(child: Text('${entry.key}. ${entry.value}')),
                            ]),
                          ),
                        ),
                      if (isDone && q.explanation != null)
                        Padding(
                          padding: const EdgeInsets.only(top: 6),
                          child: Text(
                            '${tr('Đáp án:', 'Correct:')} ${q.correctOption ?? '—'} — ${q.explanation}',
                            style: const TextStyle(fontSize: 12, color: AppColors.brand),
                          ),
                        ),
                    ]),
                  );
                }),
              if (!isDone)
                BigButton(
                  label: tr('Nộp bài & chấm điểm', 'Submit & grade'),
                  busy: _submitting,
                  onPressed: () async {
                    setState(() => _submitting = true);
                    try {
                      await ref.read(repositoryProvider).submitAssessment(session.id);
                      ref.invalidate(assessmentProvider(widget.id));
                      ref.invalidate(assessmentsProvider);
                    } catch (e) {
                      if (context.mounted) showError(context, e);
                    } finally {
                      if (mounted) setState(() => _submitting = false);
                    }
                  },
                ),
            ],
          );
        },
      ),
    );
  }
}
