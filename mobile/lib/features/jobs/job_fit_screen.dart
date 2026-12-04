import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n.dart';
import '../../core/theme.dart';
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
        if (years.isNotEmpty) ...[const SizedBox(height: 12), BodyText(years, color: AppColors.muted)],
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
    Widget skills(String title, String status, TagTone tone) {
      final list = r.skills.where((s) => s.status == status).toList();
      if (list.isEmpty) return const SizedBox.shrink();
      return Padding(
        padding: const EdgeInsets.only(top: 14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          FieldLabel(title),
          Wrap(spacing: 6, runSpacing: 6, children: [for (final s in list) Tag(s.required ? tr('${s.name} · bắt buộc', '${s.name} · required') : s.name, tone: tone)]),
        ]),
      );
    }

    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Section(title: tr('Điểm ATS', 'ATS score'), children: [
        Row(children: [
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
        for (final (label, score) in r.dimensions)
          Padding(
            padding: const EdgeInsets.only(top: 14),
            child: Column(children: [
              Row(children: [Expanded(child: BodyText(label, size: 13)), BodyText('$score', size: 13)]),
              const SizedBox(height: 4),
              ThinBar(value: score),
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
