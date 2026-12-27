import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/ats_gain.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../widgets/choice_fields.dart';
import '../../widgets/kit.dart';

/// One job against one CV (or the career profile): matching and ATS.
/// Each check costs AI tokens, so it only runs when asked for.
class JobFitScreen extends ConsumerStatefulWidget {
  const JobFitScreen({super.key, required this.jobId, this.resumeId});
  final String jobId;
  final String? resumeId;
  @override
  ConsumerState<JobFitScreen> createState() => _JobFitScreenState();
}

class _JobFitScreenState extends ConsumerState<JobFitScreen> {
  late String? _resumeId = widget.resumeId;
  bool _useProfile = false;
  final _matchAsked = <String?>{};
  final _ats = <String, AtsResult>{};
  bool _atsBusy = false;
  Object? _atsError;

  Future<void> _runAts(String resumeId) async {
    setState(() {
      _atsBusy = true;
      _atsError = null;
    });
    try {
      final result = await ref.read(repositoryProvider).ats(widget.jobId, resumeId);
      if (mounted) setState(() => _ats[resumeId] = result);
    } catch (e) {
      if (mounted) setState(() => _atsError = e);
    } finally {
      if (mounted) setState(() => _atsBusy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final job = ref.watch(jobProvider(widget.jobId)).value;
    final ready = readyResumes(ref.watch(resumesProvider).value ?? const []);
    final resumeId = _useProfile ? null : ready.where((r) => r.id == _resumeId).firstOrNull?.id ?? ready.firstOrNull?.id;
    final key = jobMatchProvider((jobId: widget.jobId, resumeId: resumeId));
    final asked = _matchAsked.contains(resumeId) || ref.exists(key);
    final ats = _ats[resumeId];

    return DetailPage(title: tr('Độ phù hợp', 'Fit'), children: [
      if (job != null) BodyText('${job.title} · ${job.company}', size: 16),
      ResumeField(
        label: tr('So với', 'Compare with'),
        value: resumeId,
        noneLabel: tr('Hồ sơ nghề nghiệp', 'Career profile'),
        onChanged: (id) => setState(() {
          _useProfile = id == null;
          _resumeId = id;
          _atsError = null;
        }),
      ),
      if (!asked)
        Section(title: tr('Độ phù hợp', 'Match'), children: [
          BodyText(tr('Đối chiếu từng yêu cầu của tin với kinh nghiệm và kỹ năng của bạn.', 'Checks each requirement against your experience and skills.'), color: AppColors.muted),
          const SizedBox(height: 14),
          BigButton(
            label: tr('Kiểm tra độ phù hợp', 'Check match'),
            onPressed: ref.watch(resumesProvider).isLoading ? null : () => setState(() => _matchAsked.add(resumeId)),
          ),
        ])
      else
        AsyncView(
          value: ref.watch(key),
          onRetry: () => ref.invalidate(key),
          loading: AiWaiting(tr('AI đang đối chiếu yêu cầu, có thể mất một phút.', 'AI is checking the requirements. This can take a minute.')),
          data: (m) => _MatchResult(match: m),
        ),
      if (resumeId != null) ...[
        if (_atsBusy)
          AiWaiting(tr('AI đang chấm CV theo tin tuyển dụng…', 'AI is scoring the CV against the job…'))
        else if (ats != null)
          _AtsView(result: ats)
        else
          Section(title: tr('Điểm ATS', 'ATS score'), children: [
            BodyText(tr('Nhiều nhà tuyển dụng dùng phần mềm để lọc CV. Điểm này cho biết CV của bạn dễ qua vòng đó đến đâu.',
                'Many recruiters filter CVs with software. This score shows how well yours would pass.'), color: AppColors.muted),
            const SizedBox(height: 14),
            if (_atsError != null) ...[ErrorBox(error: _atsError!), const SizedBox(height: 14)],
            BigButton(label: tr('Chấm điểm ATS', 'Get ATS score'), tone: ButtonTone.secondary, onPressed: () => _runAts(resumeId)),
          ]),
      ],
    ]);
  }
}

class _MatchResult extends ConsumerStatefulWidget {
  const _MatchResult({required this.match});
  final JobMatch match;
  @override
  ConsumerState<_MatchResult> createState() => _MatchResultState();
}

class _MatchResultState extends ConsumerState<_MatchResult> {
  bool? _liked;

  Future<void> _rate(bool like) async {
    final before = _liked;
    setState(() => _liked = like);
    try {
      await ref.read(repositoryProvider).rateMatch(widget.match.id, like);
    } catch (e) {
      if (!mounted) return;
      setState(() => _liked = before);
      showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final m = widget.match;
    final statuses = {
      'MET': (tr('Có bằng chứng', 'Documented'), TagTone.brand),
      'PARTIAL': (tr('Đáp ứng một phần', 'Partly documented'), TagTone.warn),
      'NOT_MET': (tr('Chưa đáp ứng', 'Not met'), TagTone.danger),
      'MISSING_EVIDENCE': (tr('Chưa có bằng chứng', 'No evidence'), TagTone.warn),
      'UNVERIFIED': (tr('Cần làm rõ', 'Needs review'), TagTone.neutral),
    };
    String importance(String v) => switch (v) {
          'MANDATORY' => tr('Bắt buộc', 'Required'),
          'PREFERRED' => tr('Ưu tiên', 'Preferred'),
          'RESPONSIBILITY' => tr('Nhiệm vụ', 'Responsibility'),
          _ => '',
        };
    final years = [
      if (m.requiredYears != null) tr('Tin yêu cầu ${trimNumber(m.requiredYears!)} năm', 'Asks for ${trimNumber(m.requiredYears!)} years'),
      if (m.candidateYears != null) tr('bạn có ${trimNumber(m.candidateYears!)} năm', 'you have ${trimNumber(m.candidateYears!)} years'),
    ].join(', ');
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Section(title: tr('Độ phù hợp', 'Match'), children: [
        Row(children: [
          ScoreRing(value: m.scoreAvailable == false ? null : m.score, size: 72),
          const SizedBox(width: 16),
          Expanded(
            child: BodyText(m.reason.isEmpty
                ? (m.scoreAvailable == false ? tr('Chưa đủ dữ kiện để chấm điểm.', 'Not enough information to score.') : '')
                : m.reason.trim()),
          ),
        ]),
        if (m.skillTotal != null || m.positionScore != null) ...[
          const SizedBox(height: 12),
          if (m.priority != null && m.extra != null) ...[
            if (m.priority!.$2 > 0) InfoRow(tr('Kỹ năng bắt buộc', 'Required skills'), '${m.priority!.$1}/${m.priority!.$2}'),
            if (m.extra!.$2 > 0) InfoRow(tr('Kỹ năng ưu tiên thêm', 'Extra skills'), '${m.extra!.$1}/${m.extra!.$2}'),
          ] else
            InfoRow(tr('Kỹ năng khớp', 'Skills matched'), (m.skillTotal ?? 0) > 0 ? '${m.skillMatched ?? 0}/${m.skillTotal}' : tr('Chưa có dữ liệu', 'No data')),
          InfoRow(tr('Vị trí', 'Role title'), m.positionScore == null ? tr('Chưa có dữ liệu', 'No data') : '${trimNumber((m.positionScore! * 10).round() / 10)}%'),
        ],
        if (years.isNotEmpty) ...[
          const SizedBox(height: 12),
          Row(children: [
            const Icon(Icons.work_history_outlined, size: 16, color: AppColors.muted),
            const SizedBox(width: 6),
            Expanded(child: BodyText(years, color: AppColors.muted, size: 13)),
            if (m.requiredYears != null && m.candidateYears != null)
              m.candidateYears! >= m.requiredYears!
                  ? Tag(tr('Đủ kinh nghiệm', 'Enough'), tone: TagTone.brand)
                  : Tag(tr('Thiếu ${trimNumber(m.requiredYears! - m.candidateYears!)} năm', '${trimNumber(m.requiredYears! - m.candidateYears!)} yrs short'), tone: TagTone.warn),
          ]),
        ],
        if (m.matchedSkills.isNotEmpty) ...[
          const SizedBox(height: 16),
          FieldLabel(tr('Bạn đã có', 'You have')),
          Wrap(spacing: 6, runSpacing: 6, children: [for (final s in m.matchedSkills) Tag(s, tone: TagTone.brand, icon: Icons.check)]),
        ],
        if (m.missingSkills.isNotEmpty) ...[
          const SizedBox(height: 16),
          FieldLabel(tr('Nên bổ sung', 'To add')),
          Wrap(spacing: 6, runSpacing: 6, children: [for (final s in m.missingSkills) Tag(s, tone: TagTone.warn)]),
        ],
        const SizedBox(height: 12),
        Row(children: [
          Expanded(child: BodyText(tr('Kết quả này có đúng không?', 'Is this result right?'), color: AppColors.muted, size: 13)),
          IconButton(tooltip: tr('Đúng', 'Yes'), onPressed: () => _rate(true), icon: Icon(_liked == true ? Icons.thumb_up : Icons.thumb_up_outlined, size: 20, color: AppColors.action)),
          IconButton(tooltip: tr('Chưa đúng', 'No'), onPressed: () => _rate(false), icon: Icon(_liked == false ? Icons.thumb_down : Icons.thumb_down_outlined, size: 20, color: AppColors.muted)),
        ]),
      ]),
      if (m.requirements.isNotEmpty) ...[
        const SizedBox(height: 16),
        Section(title: tr('Từng yêu cầu của tin', 'Each requirement'), children: [
          for (final r in m.requirements) ...[
            const Divider(height: 24),
            BodyText(r.text),
            const SizedBox(height: 6),
            Wrap(spacing: 6, runSpacing: 6, children: [
              Tag(statuses[r.status]!.$1, tone: statuses[r.status]!.$2),
              if (importance(r.importance).isNotEmpty) Tag(importance(r.importance)),
            ]),
            if (r.reason.isNotEmpty) ...[const SizedBox(height: 6), BodyText(r.reason, size: 13, color: AppColors.muted)],
            for (final q in r.quotes) Padding(padding: const EdgeInsets.only(top: 6), child: BodyText('“$q”', size: 13)),
          ],
        ]),
      ],
    ]);
  }
}

class _AtsView extends StatelessWidget {
  const _AtsView({required this.result});
  final AtsResult result;

  @override
  Widget build(BuildContext context) {
    final r = result;
    final vi = tr('vi', 'en') == 'vi';
    Widget skills(String title, String status, TagTone tone) {
      final list = r.skills.where((s) => s.status == status).toList();
      if (list.isEmpty) return const SizedBox.shrink();
      String label(AtsSkill s) {
        final base = s.required ? tr('${s.name} · bắt buộc', '${s.name} · required') : s.name;
        final gain = status == 'matched' ? null : skillGainPoints(r, s);
        return gain == null ? base : '$base · ${formatGain(gain, vi: vi)}';
      }

      return Padding(
        padding: const EdgeInsets.only(top: 14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          FieldLabel(title),
          Wrap(spacing: 6, runSpacing: 6, children: [for (final s in list) Tag(label(s), tone: tone)]),
        ]),
      );
    }

    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Section(title: tr('Điểm ATS', 'ATS score'), children: [
        InkWell(
          borderRadius: BorderRadius.circular(12),
          onTap: r.dimensions.isEmpty ? null : () => showScoreBreakdown(context, r),
          child: Row(children: [
            ScoreRing(value: r.score, size: 72),
            const SizedBox(width: 16),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(tr('Hạng ${r.grade}', 'Grade ${r.grade}'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w500)),
                if (r.targetScore != null) BodyText(tr('Mục tiêu: ${r.targetScore}', 'Target: ${r.targetScore}'), color: AppColors.muted, size: 13),
                if (r.verdict.isNotEmpty) BodyText(r.verdict, size: 13),
              ]),
            ),
          ]),
        ),
        if (r.dimensions.isNotEmpty)
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton.icon(
              onPressed: () => showScoreBreakdown(context, r),
              style: TextButton.styleFrom(foregroundColor: AppColors.brand, padding: EdgeInsets.zero, textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500)),
              icon: const Icon(Icons.help_outline, size: 16),
              label: Text(tr('Vì sao ra ${r.score}%?', 'Why ${r.score}%?')),
            ),
          ),
        for (final d in r.dimensions)
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: Column(children: [
              Row(children: [Expanded(child: BodyText(d.label, size: 13)), BodyText('${d.score}', size: 13)]),
              const SizedBox(height: 4),
              ThinBar(value: d.score),
            ]),
          ),
        skills(tr('Có trong CV', 'In your CV'), 'matched', TagTone.brand),
        skills(tr('Chỉ nhắc ở mục kỹ năng', 'Only in the skills list'), 'partial', TagTone.warn),
        skills(tr('Chưa có trong CV', 'Not in your CV'), 'missing', TagTone.danger),
      ]),
      if (r.gaps.isNotEmpty) ...[
        const SizedBox(height: 16),
        Section(title: tr('Cần sửa', 'To fix'), children: [
          for (final g in r.gaps)
            Padding(
              padding: const EdgeInsets.only(bottom: 14),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Expanded(child: Text(g.title, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500))),
                  Tag(
                    [tr('Quan trọng', 'Important'), tr('Nên sửa', 'Should fix'), tr('Nhỏ', 'Minor')][g.impact],
                    tone: [TagTone.danger, TagTone.warn, TagTone.neutral][g.impact],
                  ),
                ]),
                const SizedBox(height: 4),
                BodyText(g.description, color: AppColors.muted),
              ]),
            ),
        ]),
      ],
      if (r.tips.isNotEmpty) ...[const SizedBox(height: 16), Section(title: tr('Gợi ý', 'Tips'), children: [BulletList(r.tips)])],
    ]);
  }
}

String _num(num v) {
  final t = v == v.roundToDouble() ? v.toStringAsFixed(0) : v.toStringAsFixed(1);
  return tr(t.replaceAll('.', ','), t);
}

/// How the ATS % is built: each rubric group with its weight, score and the
/// points it adds, then the missing skills ranked by estimated gain.
Future<void> showScoreBreakdown(BuildContext context, AtsResult r) {
  final total = r.dimensions.fold<num>(0, (s, d) => s + (d.weight ?? 0));
  final weighted = total > 0;
  final vi = tr('vi', 'en') == 'vi';
  final gains = [
    for (final s in r.skills)
      if (s.status != 'matched') (skill: s, gain: skillGainPoints(r, s)),
  ]..sort((a, b) => (b.gain ?? 0).compareTo(a.gain ?? 0));
  const head = TextStyle(fontSize: 12, color: AppColors.muted);
  return showAppSheet<void>(
    context,
    title: tr('Vì sao ra ${r.score}%?', 'Why ${r.score}%?'),
    builder: (_) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      BodyText(
          tr('Điểm là trung bình có trọng số của các nhóm tiêu chí theo rubric ATS. Nhóm nặng nhất là kỹ năng chuyên môn theo JD.',
              'The score is a weighted mean of the ATS rubric groups. Job skills weigh the most.'),
          size: 13,
          color: AppColors.muted),
      const SizedBox(height: 14),
      Container(
        decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(14), border: Border.all(color: AppColors.border)),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
        child: Column(children: [
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Row(children: [
              Expanded(child: Text(tr('Nhóm tiêu chí', 'Group'), style: head)),
              if (weighted) SizedBox(width: 56, child: Text(tr('Trọng số', 'Weight'), style: head, textAlign: TextAlign.right)),
              SizedBox(width: 50, child: Text(tr('Điểm', 'Score'), style: head, textAlign: TextAlign.right)),
              if (weighted) SizedBox(width: 72, child: Text(tr('Đóng góp', 'Adds'), style: head, textAlign: TextAlign.right)),
            ]),
          ),
          for (final d in r.dimensions) ...[
            const Divider(height: 1),
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 10),
              child: Row(children: [
                Expanded(child: BodyText(d.label.isEmpty ? d.code : d.label, size: 13)),
                if (weighted) SizedBox(width: 56, child: Text('${_num((d.weight ?? 0) / total * 100)}%', textAlign: TextAlign.right, style: const TextStyle(fontSize: 13, color: AppColors.muted))),
                SizedBox(width: 50, child: Text('${d.score}', textAlign: TextAlign.right, style: const TextStyle(fontSize: 13))),
                if (weighted)
                  SizedBox(
                    width: 72,
                    child: Text(_num((d.weight ?? 0) / total * d.score), textAlign: TextAlign.right, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.brand)),
                  ),
              ]),
            ),
          ],
          if (weighted) ...[
            const Divider(height: 1, color: AppColors.ink),
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 10),
              child: Row(children: [
                Expanded(child: Text(tr('Tổng', 'Total'), style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600))),
                Text('${r.score}%', style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: AppColors.brand)),
              ]),
            ),
          ],
        ]),
      ),
      if (gains.isNotEmpty) ...[
        const SizedBox(height: 20),
        Text(tr('Bổ sung kỹ năng nào lợi nhất?', 'Which skill helps most?'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w500)),
        const SizedBox(height: 4),
        BodyText(
            tr('Ước tính nếu bạn học và ghi kỹ năng vào kinh nghiệm hoặc dự án trong CV. Đây là số ước lượng, điểm thật sẽ được chấm lại.',
                'Estimated if you learn it and show it in your experience or projects. The real score is computed again.'),
            size: 13,
            color: AppColors.muted),
        const SizedBox(height: 8),
        for (final g in gains)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  BodyText(g.skill.name, size: 14),
                  BodyText(
                      [
                        g.skill.required ? tr('JD bắt buộc', 'Required') : tr('JD ưu tiên', 'Preferred'),
                        if (g.skill.status == 'partial') tr('mới có ở mục kỹ năng', 'only in skills list'),
                      ].join(' · '),
                      size: 12,
                      color: AppColors.muted),
                ]),
              ),
              if (g.gain != null) Tag(tr('khoảng ${formatGain(g.gain!, vi: vi)}', 'about ${formatGain(g.gain!, vi: vi)}'), tone: TagTone.brand),
            ]),
          ),
      ],
    ]),
  );
}

/// ATS fit of a CV against a JD the candidate pastes (a posting that is not on the platform).
class PastedJdFitScreen extends ConsumerStatefulWidget {
  const PastedJdFitScreen({super.key, this.resumeId});
  final String? resumeId;
  @override
  ConsumerState<PastedJdFitScreen> createState() => _PastedJdFitScreenState();
}

class _PastedJdFitScreenState extends ConsumerState<PastedJdFitScreen> {
  late String? _resumeId = widget.resumeId;
  final _jd = TextEditingController();
  AtsResult? _result;
  bool _busy = false;
  Object? _error;

  @override
  void dispose() {
    _jd.dispose();
    super.dispose();
  }

  Future<void> _run(String resumeId) async {
    final jd = _jd.text.trim();
    if (jd.length < 30) {
      setState(() => _error = tr('Hãy dán JD, ít nhất 30 ký tự.', 'Paste the JD, at least 30 characters.'));
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
      _result = null;
    });
    try {
      final result = await ref.read(repositoryProvider).pastedAts(resumeId, jd);
      if (mounted) setState(() => _result = result);
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final ready = readyResumes(ref.watch(resumesProvider).value ?? const []);
    final resumeId = ready.where((r) => r.id == _resumeId).firstOrNull?.id ?? ready.firstOrNull?.id;
    final result = _result;
    return DetailPage(
      title: tr('So CV với JD', 'Compare a CV with a JD'),
      bottom: BigButton(label: tr('Chấm độ phù hợp', 'Check fit'), busy: _busy, onPressed: resumeId == null ? null : () => _run(resumeId)),
      children: [
        BodyText(tr('Dán mô tả công việc từ bất kỳ đâu để xem CV hợp đến đâu và còn thiếu kỹ năng nào.', 'Paste a job description from anywhere to see how well the CV fits and which skills are missing.'),
            color: AppColors.muted),
        ResumeField(label: tr('CV', 'CV'), value: resumeId, onChanged: (id) => setState(() {
          _resumeId = id;
          _result = null;
        })),
        if (resumeId == null) BodyText(tr('Bạn cần ít nhất một CV đã xác nhận.', 'You need at least one confirmed CV.'), color: AppColors.muted),
        LabeledField(
          label: tr('Nội dung JD', 'Job description'),
          controller: _jd,
          minLines: 6,
          maxLines: 14,
          maxLength: 50000,
          hint: tr('Dán mô tả công việc, yêu cầu…', 'Paste the duties, requirements…'),
          onChanged: (_) {
            if (_result != null) setState(() => _result = null);
          },
        ),
        if (_error != null) ErrorBox(error: _error!),
        if (_busy) AiWaiting(tr('AI đang chấm CV theo JD…', 'AI is scoring the CV against the JD…')),
        if (result != null) _AtsView(result: result),
      ],
    );
  }
}
