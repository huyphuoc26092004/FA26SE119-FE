import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../widgets/choice_fields.dart';
import '../../widgets/kit.dart';
import '../../widgets/skill_rubric.dart';

class AssessmentListScreen extends ConsumerWidget {
  const AssessmentListScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final making = ref.watch(aiTasksProvider.select((s) => s.active?.kind == 'ASSESSMENT'));
    return DetailPage(
      title: tr('Bài kiểm tra kỹ năng', 'Skill tests'),
      onRefresh: () => ref.refresh(assessmentsProvider.future),
      bottom: BigButton(label: tr('Tạo bài kiểm tra', 'New test'), onPressed: making ? null : () => context.push('/assessments/new')),
      children: [
        if (making) AiWaiting(tr('AI đang soạn câu hỏi. Bài sẽ hiện ở đây khi xong.', 'AI is writing the questions. The test appears here when ready.')),
        AsyncView(
          value: ref.watch(assessmentsProvider),
          onRetry: () => ref.invalidate(assessmentsProvider),
          data: (list) => list.isEmpty
              ? making
                  ? const SizedBox.shrink()
                  : EmptyBox(title: tr('Bạn chưa làm bài nào.', 'No tests yet.'), detail: tr('AI soạn câu hỏi theo một việc làm để bạn biết mình thiếu kỹ năng gì.', 'AI writes questions from a job so you learn which skills to work on.'))
              : Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  for (final a in list)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: AppCard(
                        onTap: () => context.push('/assessments/${a.id}'),
                        child: Row(children: [
                          Expanded(
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Text(a.title, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
                              const SizedBox(height: 6),
                              Tag(a.completed ? tr('Đã nộp', 'Submitted') : tr('Đang làm', 'In progress'), tone: a.completed ? TagTone.brand : TagTone.warn),
                              const SizedBox(height: 6),
                              BodyText(formatDateTime(a.createdAt), size: 13, color: AppColors.muted),
                            ]),
                          ),
                          if (a.score != null) ScoreRing(value: a.score) else const Icon(Icons.chevron_right, color: AppColors.subtle),
                        ]),
                      ),
                    ),
                ]),
        ),
      ],
    );
  }
}

class NewAssessmentScreen extends ConsumerStatefulWidget {
  const NewAssessmentScreen({super.key, this.jobId});
  final String? jobId;
  @override
  ConsumerState<NewAssessmentScreen> createState() => _NewAssessmentScreenState();
}

class _NewAssessmentScreenState extends ConsumerState<NewAssessmentScreen> {
  late String? _jobId = widget.jobId;
  bool _paste = false;
  final _jd = TextEditingController();
  String? _resumeId;
  bool _noResume = false;
  bool _busy = false;
  Object? _error;

  // Question counts for the three modes; loaded for the chosen job or pasted JD.
  AssessmentBudget? _budget;
  String? _budgetKey;
  bool _budgetLoading = false;
  Object? _budgetError;
  String _mode = 'standard';
  Timer? _debounce;

  @override
  void initState() {
    super.initState();
    if (_jobId != null) WidgetsBinding.instance.addPostFrameCallback((_) => _loadBudget());
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _jd.dispose();
    super.dispose();
  }

  String? get _target {
    if (_paste) {
      final text = _jd.text.trim();
      return text.length >= 30 && text.length <= 50000 ? 'jd:$text' : null;
    }
    return _jobId == null ? null : 'job:$_jobId';
  }

  Future<void> _loadBudget() async {
    final key = _target;
    if (key == null || key == _budgetKey) {
      if (key == null) setState(() => _budget = _budgetKey = null);
      return;
    }
    setState(() {
      _budgetKey = key;
      _budget = null;
      _budgetError = null;
      _budgetLoading = true;
      _mode = 'standard';
    });
    try {
      final budget = await ref.read(repositoryProvider).assessmentBudget(jobId: _paste ? null : _jobId, jdText: _paste ? _jd.text.trim() : null);
      if (mounted && _budgetKey == key) setState(() => _budget = budget);
    } catch (e) {
      if (mounted && _budgetKey == key) setState(() => _budgetError = e);
    } finally {
      if (mounted && _budgetKey == key) setState(() => _budgetLoading = false);
    }
  }

  void _jdChanged() {
    setState(() {});
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 900), _loadBudget);
  }

  Future<void> _start(String? resumeId) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final task = await ref.read(repositoryProvider).startAssessment(
          jobId: _paste ? null : _jobId, jdText: _paste ? _jd.text.trim() : null, resumeId: resumeId, mode: _budget?.mode(_mode));
      ref.read(aiTasksProvider.notifier).track(task);
      // Replace this form so "back" does not return to it.
      if (mounted) context.pushReplacement('/assessments');
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final length = _jd.text.trim().length;
    final ready = _paste ? length >= 30 && length <= 50000 : _jobId != null;
    final resumeId = _noResume ? null : _resumeId ?? readyResumes(ref.watch(resumesProvider).value ?? const []).firstOrNull?.id;
    final aiBusy = ref.watch(aiTasksProvider.select((s) => s.active != null));
    return DetailPage(
      title: tr('Tạo bài kiểm tra', 'New test'),
      bottom: BigButton(label: tr('Tạo bài kiểm tra', 'Make test'), busy: _busy, onPressed: ready && !aiBusy && _budget != null ? () => _start(resumeId) : null),
      children: [
        Row(children: [
          Pill(label: tr('Theo việc làm', 'From a job'), active: !_paste, onTap: () {
            setState(() => _paste = false);
            _loadBudget();
          }),
          const SizedBox(width: 8),
          Pill(label: tr('Dán mô tả công việc', 'Paste a job description'), active: _paste, onTap: () {
            setState(() => _paste = true);
            _loadBudget();
          }),
        ]),
        if (_paste)
          LabeledField(
            label: tr('Mô tả công việc', 'Job description'),
            controller: _jd,
            minLines: 8,
            maxLines: 16,
            keyboardType: TextInputType.multiline,
            helper: tr('Từ 30 đến 50.000 ký tự', '30 to 50,000 characters'),
            onChanged: (_) => _jdChanged(),
          )
        else
          JobField(label: tr('Việc làm', 'Job'), value: _jobId, onChanged: (v) {
            setState(() => _jobId = v);
            _loadBudget();
          }),
        ResumeField(
          label: tr('CV tham khảo (không bắt buộc)', 'CV for reference (optional)'),
          value: resumeId,
          noneLabel: tr('Không dùng CV', 'No CV'),
          onChanged: (v) => setState(() {
            _resumeId = v;
            _noResume = v == null;
          }),
        ),
        if (resumeId == null)
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: AppColors.warning50, borderRadius: BorderRadius.circular(12)),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Icon(Icons.info_outline, size: 18, color: AppColors.warning),
              const SizedBox(width: 8),
              Expanded(
                child: BodyText(
                    tr('Không có CV, câu hỏi chỉ dựa trên mô tả công việc nên có thể chưa sát kỹ năng và kinh nghiệm thật của bạn.',
                        'Without a CV, questions follow only the job description and may not match your real experience.'),
                    size: 13,
                    color: AppColors.warning),
              ),
            ]),
          ),
        if (ready) _ModePicker(
          budget: _budget,
          loading: _budgetLoading,
          error: _budgetError,
          mode: _mode,
          onMode: (v) => setState(() => _mode = v),
          onRetry: () {
            _budgetKey = null;
            _loadBudget();
          },
        ),
        const SkillRubricLink(text: null),
        BodyText(
            tr('Đề dài (vài chục câu) có thể mất khoảng 1 phút để AI soạn. Bạn có thể rời màn hình này, app sẽ báo khi đề sẵn sàng.',
                'A long test (dozens of questions) can take about a minute to write. You can leave this screen; the app tells you when it is ready.'),
            size: 13,
            color: AppColors.muted),
        BodyText(tr('Bài có giới hạn thời gian, tính từ lúc AI soạn xong.', 'The test is timed from the moment AI finishes writing it.'), size: 13, color: AppColors.muted),
        if (aiBusy) BodyText(tr('AI đang xử lý việc khác của bạn. Chờ xong rồi tạo bài mới.', 'AI is working on another task. Wait for it to finish.'), color: AppColors.warning),
        if (_error != null) ErrorBox(error: _error!),
      ],
    );
  }
}

/// The three test sizes (quick, standard, deep) with their question counts and the web's warnings.
class _ModePicker extends StatelessWidget {
  const _ModePicker({required this.budget, required this.loading, required this.error, required this.mode, required this.onMode, required this.onRetry});
  final AssessmentBudget? budget;
  final bool loading;
  final Object? error;
  final String mode;
  final ValueChanged<String> onMode;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final b = budget;
    if (b == null) {
      if (error != null) return ErrorBox(error: error!, onRetry: onRetry);
      return Row(children: [
        const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2)),
        const SizedBox(width: 10),
        Expanded(child: BodyText(loading ? tr('Đang đọc kỹ năng trong JD để đề xuất số câu…', 'Reading the JD skills to suggest a size…') : '', size: 13, color: AppColors.muted)),
      ]);
    }
    final foundation = tr('kiến thức nền', 'foundation');
    final practical = tr('vận dụng', 'practical');
    final chosen = b.mode(mode);
    final warnings = [
      if (chosen.questionCount < b.minimum)
        tr('Chưa đủ câu để hỏi trực tiếp từng kỹ năng. Đề có ${chosen.questionCount} câu, cần ít nhất ${b.minimum} câu.',
            'Not enough questions to test each skill directly. The test has ${chosen.questionCount} questions and needs at least ${b.minimum}.'),
      if (chosen.questionCount < b.deep)
        tr('Đề có ${chosen.questionCount} câu, ít hơn mức chuyên sâu đề xuất là ${b.deep} câu. Một số kỹ năng có thể đã được hỏi nhưng vẫn chưa đủ bằng chứng để xác nhận trình độ.',
            'The test has ${chosen.questionCount} questions, below the in-depth recommendation of ${b.deep}. Some skills may be tested without enough evidence to confirm proficiency.'),
      if (chosen.foundationCount < b.recommendedFoundation)
        tr('Phần kiến thức nền có ${chosen.foundationCount} câu, ít hơn mức đề xuất là ${b.recommendedFoundation} câu.',
            'The foundation section has ${chosen.foundationCount} questions, below the recommendation of ${b.recommendedFoundation}.'),
      if (chosen.practicalCount < b.recommendedPractical)
        tr('Phần vận dụng có ${chosen.practicalCount} câu, ít hơn mức đề xuất là ${b.recommendedPractical} câu.',
            'The practical section has ${chosen.practicalCount} questions, below the recommendation of ${b.recommendedPractical}.'),
    ];
    final modes = [
      ('quick', tr('Sàng lọc nhanh', 'Quick · Initial screening'),
          tr('Hỏi khoảng một câu mỗi kỹ năng để khảo sát kiến thức ban đầu.', 'About one question per skill to check initial knowledge.')),
      ('standard', tr('Tiêu chuẩn · Đề xuất', 'Standard · Recommended'),
          tr('Cân bằng số kỹ năng được hỏi và số câu dành cho kỹ năng bắt buộc.', 'Balances skill coverage with more questions for mandatory skills.')),
      ('deep', tr('Đánh giá chuyên sâu', 'Deep · In-depth assessment'),
          tr('Thêm câu ở nhiều mức độ để có thêm bằng chứng khi xếp mức kỹ năng.', 'More questions across levels to gather proficiency evidence.')),
    ];
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text(tr('Chế độ đánh giá', 'Assessment mode'), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
      const SizedBox(height: 4),
      BodyText(
          tr('JD có ${b.totalSkills} kỹ năng (${b.mandatorySkills} bắt buộc).', 'The JD has ${b.totalSkills} skills (${b.mandatorySkills} mandatory).'),
          size: 13,
          color: AppColors.muted),
      for (final (code, name, description) in modes) ...[
        const SizedBox(height: 8),
        _ModeCard(
          name: name,
          description: description,
          counts: () {
            final m = b.mode(code);
            return tr('${m.questionCount} câu · ${m.foundationCount} $foundation / ${m.practicalCount} $practical',
                '${m.questionCount} questions · ${m.foundationCount} $foundation / ${m.practicalCount} $practical');
          }(),
          selected: mode == code,
          onTap: () => onMode(code),
        ),
      ],
      if (warnings.isNotEmpty) ...[
        const SizedBox(height: 10),
        for (final w in warnings)
          Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Padding(padding: EdgeInsets.only(top: 2), child: Icon(Icons.info_outline, size: 15, color: AppColors.warning)),
              const SizedBox(width: 6),
              Expanded(child: BodyText(w, size: 13, color: AppColors.muted)),
            ]),
          ),
      ],
    ]);
  }
}

String _evidenceLabel(String code) => switch (code) {
      'NOT_ASSESSED' => tr('Chưa đánh giá', 'Not assessed'),
      'SUPPORTING_ONLY' => tr('Chỉ có bằng chứng hỗ trợ', 'Supporting evidence only'),
      'INSUFFICIENT_EVIDENCE' => tr('Chưa đủ bằng chứng', 'Insufficient evidence'),
      'LIMITED_EVIDENCE' => tr('Bằng chứng sơ bộ', 'Preliminary evidence'),
      'SUFFICIENT_EVIDENCE' => tr('Có bằng chứng đánh giá', 'Evidence available'),
      'REQUIREMENT_UNKNOWN' => tr('JD chưa xác định level', 'JD level unspecified'),
      'BELOW_REQUIREMENT' => tr('Dưới yêu cầu', 'Below requirement'),
      'MEETS_REQUIREMENT' => tr('Đáp ứng yêu cầu', 'Meets requirement'),
      'EXCEEDS_REQUIREMENT' => tr('Vượt yêu cầu', 'Exceeds requirement'),
      _ => code,
    };

/// One JD skill after the test: JD target, estimated and confirmed level, questions answered and the verdict.
class _EvidenceRow extends StatelessWidget {
  const _EvidenceRow(this.e);
  final SkillEvidence e;

  @override
  Widget build(BuildContext context) {
    String level(int? v) => v == null || v <= 0 ? '—' : 'L$v';
    final tone = switch (e.match) {
      'MEETS_REQUIREMENT' || 'EXCEEDS_REQUIREMENT' => TagTone.brand,
      'BELOW_REQUIREMENT' => TagTone.warn,
      _ => TagTone.neutral,
    };
    final counts = [
      if (e.direct > 0) tr('Trực tiếp ${e.correct}/${e.direct}', 'Direct ${e.correct}/${e.direct}'),
      if (e.supporting > 0) tr('Hỗ trợ ${e.supportingCorrect}/${e.supporting}', 'Supporting ${e.supportingCorrect}/${e.supporting}'),
      _evidenceLabel(e.status),
      if (e.alternative) tr('Phương án thay thế trong JD', 'JD alternative'),
    ];
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(child: BodyText(e.skill)),
          if (e.match != e.status) Tag(_evidenceLabel(e.match), tone: tone),
        ]),
        const SizedBox(height: 2),
        BodyText(
            tr('JD yêu cầu ${level(e.required)} · Ước tính ${level(e.estimated)} · Xác nhận ${level(e.confirmed)}',
                'JD target ${level(e.required)} · Estimated ${level(e.estimated)} · Confirmed ${level(e.confirmed)}'),
            size: 13,
            color: AppColors.muted),
        BodyText(counts.join(' · '), size: 12, color: AppColors.muted),
      ]),
    );
  }
}

class _ModeCard extends StatelessWidget {
  const _ModeCard({required this.name, required this.description, required this.counts, required this.selected, required this.onTap});
  final String name, description, counts;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Material(
        color: AppColors.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: BorderSide(color: selected ? AppColors.action : AppColors.border, width: selected ? 1.5 : 1),
        ),
        child: InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Icon(selected ? Icons.radio_button_checked : Icons.radio_button_off, size: 20, color: selected ? AppColors.action : AppColors.muted),
              const SizedBox(width: 10),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(name, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
                  const SizedBox(height: 2),
                  BodyText(description, size: 13, color: AppColors.muted),
                  const SizedBox(height: 4),
                  BodyText(counts, size: 12, color: AppColors.action),
                ]),
              ),
            ]),
          ),
        ),
      );
}

class AssessmentScreen extends ConsumerWidget {
  const AssessmentScreen({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(assessmentProvider(id));
    final test = value.value;
    if (test == null) {
      return DetailPage(title: tr('Bài kiểm tra', 'Skill test'), children: [AsyncView(value: value, onRetry: () => ref.invalidate(assessmentProvider(id)), data: (_) => const SizedBox.shrink())]);
    }
    return test.completed ? _Result(test) : _Runner(key: ValueKey(test.id), test: test);
  }
}

class _Runner extends ConsumerStatefulWidget {
  const _Runner({super.key, required this.test});
  final Assessment test;
  @override
  ConsumerState<_Runner> createState() => _RunnerState();
}

class _RunnerState extends ConsumerState<_Runner> {
  late final Map<String, String> _answers = {...widget.test.answers};
  late int _index = _firstOpen();
  final _saving = <String, Future<void>>{};
  final _failed = <String>{};
  Timer? _clock;
  bool _submitting = false;
  bool _autoSubmitted = false;
  Object? _error;

  int _firstOpen() {
    final i = widget.test.questions.indexWhere((q) => !_answers.containsKey(q.id));
    return i < 0 ? 0 : i;
  }

  Duration? get _left => widget.test.expiresAt?.difference(DateTime.now());
  bool get _expired => _left != null && _left! <= Duration.zero;

  @override
  void initState() {
    super.initState();
    _clock = Timer.periodic(const Duration(seconds: 1), (_) {
      setState(() {});
      if (_expired && !_autoSubmitted) {
        _autoSubmitted = true;
        _submit();
      }
    });
  }

  @override
  void dispose() {
    _clock?.cancel();
    super.dispose();
  }

  void _choose(AssessmentQuestion q, String option) {
    if (_expired || _submitting || _saving.containsKey(q.id)) return;
    final before = _answers[q.id];
    final selected = q.selectOption(before ?? '', option);
    if (before == selected) return;
    setState(() {
      if (selected.isEmpty) {
        _answers.remove(q.id);
      } else {
        _answers[q.id] = selected;
      }
      _failed.remove(q.id);
      _error = null;
    });
    _saving[q.id] = ref.read(repositoryProvider).saveAnswer(widget.test.id, q.id, selected).catchError((Object e) {
      if (!mounted) return;
      setState(() {
        if (before == null) {
          _answers.remove(q.id);
        } else {
          _answers[q.id] = before;
        }
        _failed.add(q.id);
        _error = e;
      });
    }).whenComplete(() {
      if (mounted) setState(() => _saving.remove(q.id));
    });
  }

  Future<void> _submit() async {
    if (_submitting) return;
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await Future.wait(_saving.values);
      if (_failed.isNotEmpty && !_expired) return;
      await ref.read(repositoryProvider).submitAssessment(widget.test.id);
      ref.invalidate(assessmentsProvider);
      ref.invalidate(assessmentProvider(widget.test.id));
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _finish() async {
    final open = widget.test.questions.length - _answers.length;
    if (open > 0 && !_expired) {
      toast(context, tr('Còn $open câu chưa trả lời.', '$open questions left.'), kind: ToastKind.warning);
      return setState(() => _index = _firstOpen());
    }
    final yes = await showActionSheet<bool>(context,
        title: tr('Nộp bài?', 'Submit the test?'),
        body: tr('Sau khi nộp bạn không đổi được câu trả lời.', 'You cannot change answers after submitting.'),
        actions: [Builder(builder: (c) => BigButton(label: tr('Nộp bài', 'Submit'), onPressed: () => Navigator.of(c).pop(true)))]);
    if (yes == true) await _submit();
  }

  @override
  Widget build(BuildContext context) {
    final questions = widget.test.questions;
    if (questions.isEmpty) return DetailPage(title: widget.test.title, children: [EmptyBox(title: tr('Bài này không có câu hỏi.', 'This test has no questions.'))]);
    final q = questions[_index];
    final left = _left;
    final seconds = left?.inSeconds.clamp(0, 1 << 30);
    final last = _index == questions.length - 1;
    return DetailPage(
      title: tr('Câu ${_index + 1}/${questions.length}', 'Question ${_index + 1}/${questions.length}'),
      actions: [
        if (seconds != null)
          Padding(
            padding: const EdgeInsets.only(right: 16),
            child: Center(
              child: Text('${seconds ~/ 60}:${(seconds % 60).toString().padLeft(2, '0')}',
                  style: TextStyle(fontSize: 16, fontWeight: FontWeight.w500, color: seconds <= 60 ? AppColors.danger : AppColors.ink, fontFeatures: const [FontFeature.tabularFigures()])),
            ),
          ),
      ],
      bottom: Row(children: [
        Expanded(child: BigButton(label: tr('Câu trước', 'Back'), tone: ButtonTone.secondary, onPressed: _index == 0 ? null : () => setState(() => _index--))),
        const SizedBox(width: 10),
        Expanded(
          child: last || _expired
              ? BigButton(label: tr('Nộp bài', 'Submit'), busy: _submitting, onPressed: _expired ? _submit : _finish)
              : BigButton(label: tr('Câu tiếp', 'Next'), onPressed: () => setState(() => _index++)),
        ),
      ]),
      children: [
        ThinBar(value: _answers.length / questions.length * 100),
        if (_expired) BodyText(tr('Đã hết giờ. Bài được nộp với các câu đã trả lời.', 'Time is up. Your answers are being submitted.'), color: AppColors.warning),
        if (q.skill.isNotEmpty) Align(alignment: Alignment.centerLeft, child: Tag(q.skill)),
        Text(q.text, style: const TextStyle(fontSize: 18, height: 1.4, fontWeight: FontWeight.w500)),
        if (q.multipleAnswers) BodyText(tr('Chọn tất cả đáp án đúng.', 'Select all correct answers.'), size: 14, color: AppColors.muted),
        for (final (key, text) in q.options)
          _Option(
            letter: key,
            text: text,
            selected: _answers[q.id]?.contains(key) ?? false,
            multipleAnswers: q.multipleAnswers,
            onTap: _expired || _submitting || _saving.containsKey(q.id) ? null : () => _choose(q, key),
          ),
        if (_error != null) ErrorBox(error: _error!),
        TextButton(
          onPressed: () async {
            final i = await pickOne<int>(context,
                title: tr('Danh sách câu hỏi', 'Questions'),
                items: [for (var i = 0; i < questions.length; i++) i],
                selected: _index,
                label: (i) => '${i + 1}. ${questions[i].text}',
                detail: (i) => _answers.containsKey(questions[i].id) ? tr('Đã trả lời', 'Answered') : tr('Chưa trả lời', 'Not answered'));
            if (i != null) setState(() => _index = i);
          },
          child: Text(tr('Đã trả lời ${_answers.length}/${questions.length}. Xem danh sách', '${_answers.length}/${questions.length} answered. See all')),
        ),
      ],
    );
  }
}

class _Option extends StatelessWidget {
  const _Option({required this.letter, required this.text, required this.selected, required this.multipleAnswers, this.onTap, this.correct});
  final String letter, text;
  final bool selected, multipleAnswers;
  final VoidCallback? onTap;

  /// On the result page: whether this is the right answer.
  final bool? correct;

  @override
  Widget build(BuildContext context) {
    final color = correct == true ? AppColors.action : selected ? (correct == false ? AppColors.danger : AppColors.action) : AppColors.border;
    final choiceMark = multipleAnswers
        ? (selected ? Icons.check_box : Icons.check_box_outline_blank)
        : (selected ? Icons.radio_button_checked : Icons.radio_button_off);
    final mark = correct == true ? Icons.check_circle : (correct == false && selected ? Icons.cancel : choiceMark);
    return Semantics(
      checked: multipleAnswers && correct == null ? selected : null,
      selected: multipleAnswers && correct == null ? null : selected,
      button: !multipleAnswers && onTap != null,
      child: Material(
        color: color == AppColors.border ? AppColors.surface : color.withValues(alpha: .07),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: color)),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Icon(mark, size: 20, color: color == AppColors.border ? AppColors.subtle : color),
              const SizedBox(width: 12),
              Expanded(child: BodyText('$letter. $text', size: 15)),
            ]),
          ),
        ),
      ),
    );
  }
}

class _Result extends ConsumerStatefulWidget {
  const _Result(this.test);
  final Assessment test;
  @override
  ConsumerState<_Result> createState() => _ResultState();
}

class _ResultState extends ConsumerState<_Result> {
  bool _busy = false;
  String? _confirming;

  /// Puts the level the test showed on the career profile, replacing a higher self-rating.
  Future<void> _useAssessedLevel(SkillScore s) async {
    final yes = await confirm(context,
        title: tr('Dùng mức từ bài test?', 'Use the assessed level?'),
        body: tr('Đổi mức ${s.skill} trong hồ sơ từ L${s.previousLevel} xuống L${s.assessedLevel}?', 'Lower ${s.skill} on your profile from L${s.previousLevel} to L${s.assessedLevel}?'),
        action: tr('Đổi mức', 'Change level'));
    if (!yes) return;
    setState(() => _confirming = s.skill);
    try {
      await ref.read(repositoryProvider).confirmSkillLevel(widget.test.id, s.skill);
      ref.invalidate(assessmentProvider(widget.test.id));
      ref.invalidate(assessmentsProvider);
      ref.invalidate(careerProfileProvider);
      if (mounted) toast(context, tr('Đã cập nhật mức kỹ năng trong hồ sơ.', 'Skill level updated on your profile.'));
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _confirming = null);
    }
  }

  Future<void> _roadmap() async {
    setState(() => _busy = true);
    try {
      ref.read(aiTasksProvider.notifier).track(await ref.read(repositoryProvider).startRoadmap(widget.test));
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.test;
    final roadmap = ref.watch(roadmapsForTestProvider(t.id)).value?.firstOrNull;
    final aiBusy = ref.watch(aiTasksProvider.select((s) => s.active != null));
    return DetailPage(
      title: tr('Kết quả', 'Result'),
      onRefresh: () async {
        ref.invalidate(roadmapsForTestProvider(t.id));
        ref.invalidate(assessmentProvider(t.id));
        await ref.read(assessmentProvider(t.id).future);
      },
      bottom: roadmap != null
          ? BigButton(label: tr('Xem lộ trình học', 'Open roadmap'), onPressed: () => context.push('/roadmaps/${roadmap.id}'))
          : BigButton(label: tr('Tạo lộ trình học từ kết quả', 'Make a roadmap from this'), busy: _busy, onPressed: aiBusy ? null : _roadmap),
      children: [
        AppCard(
          child: Row(children: [
            ScoreRing(value: t.score, size: 72),
            const SizedBox(width: 16),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(t.title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w500)),
                BodyText(tr('Đúng ${t.correct}/${t.total} câu', '${t.correct} of ${t.total} correct'), color: AppColors.muted),
              ]),
            ),
          ]),
        ),
        if (t.coverage case final c?)
          BodyText(
              tr('Phủ trực tiếp ${c.direct}/${c.total} kỹ năng · Bắt buộc ${c.mandatoryDirect}/${c.mandatory} · Chỉ hỗ trợ ${c.supporting} · Chưa đánh giá ${c.unassessed}',
                  'Direct coverage ${c.direct}/${c.total} · Mandatory ${c.mandatoryDirect}/${c.mandatory} · Supporting only ${c.supporting} · Unassessed ${c.unassessed}'),
              size: 13,
              color: AppColors.muted),
        if (t.evidence.isNotEmpty)
          Section(title: tr('Bằng chứng theo kỹ năng', 'Evidence by skill'), trailing: const SkillRubricLink(text: 'L0–L4'), children: [
            for (final e in t.evidence) _EvidenceRow(e),
          ]),
        if (t.skillScores.any((s) => t.evidence.isEmpty || s.profileStatus == 'KEPT_HIGHER'))
          Section(title: tr('Theo kỹ năng', 'By skill'), trailing: t.evidence.isEmpty ? const SkillRubricLink(text: 'L0–L4') : null, children: [
            for (final s in t.skillScores.where((s) => t.evidence.isEmpty || s.profileStatus == 'KEPT_HIGHER'))
              Padding(
                padding: const EdgeInsets.only(bottom: 14),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Expanded(child: BodyText(s.skill)),
                    Tag(
                      s.assessedLevel != null || s.profileStatus == null
                          ? '${(s.assessedLevel != null ? skillLevels[s.assessedLevel!.clamp(0, 4)] : levelFromScore(s.score)).code} · ${(s.assessedLevel != null ? skillLevels[s.assessedLevel!.clamp(0, 4)] : levelFromScore(s.score)).label}'
                          : tr('Chưa đủ dữ liệu xếp mức', 'Not enough evidence'),
                      tone: s.score >= skillPassScore ? TagTone.brand : TagTone.warn,
                    ),
                    const SizedBox(width: 8),
                    SizedBox(width: 28, child: Text('${s.score}', textAlign: TextAlign.right, style: const TextStyle(fontSize: 14))),
                  ]),
                  const SizedBox(height: 6),
                  ThinBar(value: s.score),
                  if (s.profileStatus == 'APPLIED') ...[const SizedBox(height: 4), BodyText(tr('Đã cập nhật hồ sơ', 'Added to profile'), size: 12, color: AppColors.muted)],
                  if (s.profileStatus == 'KEPT_HIGHER') ...[
                    const SizedBox(height: 4),
                    Row(children: [
                      Expanded(child: BodyText(tr('Hồ sơ giữ mức hiện tại (L${s.previousLevel ?? '?'})', 'Profile keeps its level (L${s.previousLevel ?? '?'})'), size: 12, color: AppColors.muted)),
                      if (s.previousLevel != null && s.assessedLevel != null)
                        TextButton(
                          onPressed: _confirming != null ? null : () => _useAssessedLevel(s),
                          child: Text(_confirming == s.skill ? tr('Đang cập nhật…', 'Updating…') : tr('Dùng mức từ bài test', 'Use assessed level')),
                        ),
                    ]),
                  ],
                ]),
              ),
          ]),
        SectionTitle(tr('Xem lại từng câu', 'Review answers')),
        for (final (i, q) in t.questions.indexed)
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Text('${i + 1}. ${q.text}', style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500, height: 1.4)),
              for (final (key, text) in q.options) ...[
                const SizedBox(height: 8),
                _Option(
                  letter: key,
                  text: text,
                  selected: t.answers[q.id]?.contains(key) ?? false,
                  multipleAnswers: q.multipleAnswers,
                  correct: q.correctOption?.contains(key),
                ),
              ],
              if (q.multipleAnswers && t.answers.containsKey(q.id)) ...[
                const SizedBox(height: 8),
                BodyText(tr('Bạn chọn ${t.answers[q.id]}.', 'You selected ${t.answers[q.id]}.'), size: 13, color: AppColors.muted),
              ],
              if (!t.answers.containsKey(q.id)) ...[const SizedBox(height: 8), BodyText(tr('Bạn bỏ trống câu này.', 'You left this blank.'), size: 13, color: AppColors.danger)],
              if (q.explanation.isNotEmpty) ...[const SizedBox(height: 10), BodyText(q.explanation, size: 13, color: AppColors.muted)],
            ]),
          ),
      ],
    );
  }
}
