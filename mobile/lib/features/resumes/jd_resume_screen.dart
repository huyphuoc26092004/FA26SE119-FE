import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_client.dart';
import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../data/repository.dart';
import '../../data/text_search.dart';
import '../../widgets/kit.dart';
import '../../widgets/skill_rubric.dart';
import '../auth/auth_controller.dart';
import 'resume_edit_screen.dart';
import 'template_picker_screen.dart';

/// "Tạo CV theo JD": pick a posting or paste a JD, compare experience, rate the JD's skills on the
/// L0–L4 rubric, choose a recommended template, then AI writes the CV (same steps as the web).
class JdResumeScreen extends ConsumerStatefulWidget {
  const JdResumeScreen({super.key, this.jobId});
  final String? jobId;
  @override
  ConsumerState<JdResumeScreen> createState() => _JdResumeScreenState();
}

class _JdResumeScreenState extends ConsumerState<JdResumeScreen> {
  late bool _custom = false;
  late String _language = apiLanguage;
  late Job? _job;
  final _jd = TextEditingController();
  final _position = TextEditingController();
  bool _busy = false;
  Object? _error;
  CvGeneration? _session;

  /// JD skills with the level the JD needs (null: not assessed).
  Map<String, int?>? _skills;
  List<String> _required = const [];
  final Map<String, int> _levels = {};

  @override
  void initState() {
    super.initState();
    _job = null;
    final id = widget.jobId;
    if (id != null) {
      ref.read(repositoryProvider).job(id).then((j) {
        if (mounted) setState(() => _job = j);
      }, onError: (_) {});
    }
  }

  @override
  void dispose() {
    _jd.dispose();
    _position.dispose();
    super.dispose();
  }

  Future<void> _run(Future<void> Function() work) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await work();
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _pickJob() async {
    final jobs = await ref.read(jobsProvider.future);
    if (!mounted) return;
    final saved = ref.read(savedJobListProvider).value?.map((j) => j.id).toSet() ?? const <String>{};
    final sorted = [...jobs]..sort((a, b) => (saved.contains(b.id) ? 1 : 0).compareTo(saved.contains(a.id) ? 1 : 0));
    final picked = await pickOne<Job>(
      context,
      title: tr('Chọn việc làm', 'Choose a job'),
      items: sorted,
      label: (j) => j.title,
      detail: (j) => [if (saved.contains(j.id)) tr('Đã lưu', 'Saved'), j.company, j.location].where((s) => s.isNotEmpty).join(' · '),
      selected: _job,
      emptyText: tr('Chưa có việc làm nào.', 'No jobs yet.'),
    );
    if (picked != null) setState(() => _job = picked);
  }

  Future<void> _pickFile() => _run(() async {
        final files = await FilePicker.pickFiles(type: FileType.custom, allowedExtensions: const ['pdf', 'docx']);
        final file = files.firstOrNull;
        if (file == null) return;
        final text = await ref.read(repositoryProvider).extractJd(await file.readAsBytes(), file.name);
        _jd.text = text;
      });

  Future<void> _prepare() => _run(() async {
        final repo = ref.read(repositoryProvider);
        final jd = _jd.text.trim();
        if (_custom && jd.length < 30) throw ApiException(tr('Hãy dán JD (ít nhất 30 ký tự) hoặc chọn tệp JD.', 'Paste a JD (at least 30 characters) or choose a JD file.'));
        if (!_custom && _job == null) throw ApiException(tr('Hãy chọn một việc làm.', 'Choose a job.'));
        final session = await repo.prepareGeneration(
          jobId: _custom ? null : _job!.id,
          jdText: _custom ? jd : null,
          language: _language,
          position: _custom ? _position.text.trim() : null,
        );
        // Posting skills come with the job; a pasted JD is read by AI for its skills and levels.
        final Map<String, int?> skills;
        List<String> required = const [];
        if (_custom) {
          skills = await repo.jdSkillLevels(session.jdText.isEmpty ? jd : session.jdText);
        } else {
          final job = await repo.job(_job!.id);
          required = job.requiredSkills;
          skills = {for (final s in job.skills) s: _targetFor(job, s)};
        }
        final profile = await ref.read(careerProfileProvider.future);
        if (!mounted) return;
        setState(() {
          _session = session;
          _skills = skills;
          _required = required;
          _levels
            ..clear()
            ..addAll({for (final s in skills.keys) s: profile.levelOf(s)});
        });
      });

  int? _targetFor(Job job, String skill) =>
      job.skillTargets.entries.where((e) => e.key.toLowerCase() == skill.toLowerCase()).firstOrNull?.value;

  Future<void> _chooseTemplate() async {
    final session = _session!;
    final picked = await pickResumeTemplate(context,
        selectedId: session.templateId, templates: session.templates, title: tr('Mẫu đề xuất cho JD', 'Templates for this JD'));
    if (picked == null || picked.id.isEmpty || !mounted) return;
    await _run(() async {
      await ref.read(repositoryProvider).chooseGenerationTemplate(session.id, picked.id);
      jdSkillReviews[session.id] = Map.of(_levels);
      if (!mounted) return;
      context.push('/resumes/new?generation=${Uri.encodeQueryComponent(session.id)}&template=${Uri.encodeQueryComponent(picked.id)}');
    });
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).user;
    final missing = [
      if ((user?.name ?? '').trim().isEmpty) tr('họ tên', 'full name'),
      if ((user?.dateOfBirth ?? '').isEmpty) tr('ngày sinh', 'date of birth'),
      if ((user?.phone ?? '').isEmpty) tr('số điện thoại', 'phone'),
      if ((user?.contactEmail ?? user?.email ?? '').isEmpty) 'email',
    ];
    final session = _session;
    return DetailPage(
      title: tr('Tạo CV theo JD', 'CV for a job description'),
      bottom: session == null
          ? BigButton(label: tr('Tiếp tục', 'Continue'), busy: _busy, onPressed: missing.isEmpty ? _prepare : null)
          : BigButton(label: tr('Chọn mẫu CV', 'Choose a template'), busy: _busy, onPressed: _chooseTemplate),
      children: [
        if (_error != null) ErrorBox(error: _error!),
        if (session == null) ..._sourceStep(missing) else ..._reviewStep(session),
      ],
    );
  }

  List<Widget> _sourceStep(List<String> missing) => [
        BodyText(tr('AI viết CV bám theo tin tuyển dụng, chỉ dùng thông tin thật trong hồ sơ của bạn.', 'AI writes a CV for the posting using only the real facts in your profile.'), color: AppColors.muted),
        if (missing.isNotEmpty)
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(tr('Cần bổ sung thông tin cá nhân', 'Complete your personal details'), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
              const SizedBox(height: 4),
              BodyText(tr('CV lấy họ tên, ngày sinh, số điện thoại và email từ Tài khoản. Còn thiếu: ${missing.join(', ')}.',
                  'The CV takes your name, date of birth, phone and email from your account. Missing: ${missing.join(', ')}.'), size: 13, color: AppColors.muted),
              TextButton(onPressed: () => context.push('/account/profile'), child: Text(tr('Cập nhật tài khoản', 'Update account'))),
            ]),
          ),
        FieldLabel(tr('Nguồn JD', 'JD source')),
        PillRow(children: [
          Pill(label: tr('Việc làm có sẵn', 'Existing job'), active: !_custom, onTap: () => setState(() => _custom = false)),
          Pill(label: tr('JD của bạn', 'Your own JD'), active: _custom, onTap: () => setState(() => _custom = true)),
        ]),
        if (!_custom)
          PickField(
            label: tr('Công việc', 'Job'),
            value: _job == null ? null : [_job!.title, _job!.company].where((s) => s.isNotEmpty).join(' · '),
            placeholder: tr('Chọn tin tuyển dụng', 'Choose a posting'),
            onTap: _busy ? null : _pickJob,
          )
        else ...[
          LabeledField(label: tr('Vị trí ứng tuyển', 'Target position'), controller: _position, hint: 'Frontend Developer', maxLength: 150),
          LabeledField(
            label: tr('Nội dung JD', 'Job description'),
            controller: _jd,
            minLines: 6,
            maxLines: 14,
            maxLength: 30000,
            hint: tr('Dán mô tả công việc, yêu cầu, quyền lợi…', 'Paste the duties, requirements, benefits…'),
          ),
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton.icon(onPressed: _busy ? null : _pickFile, icon: const Icon(Icons.attach_file, size: 18), label: Text(tr('Hoặc chọn tệp JD (PDF, DOCX)', 'Or choose a JD file (PDF, DOCX)'))),
          ),
        ],
        FieldLabel(tr('Ngôn ngữ CV', 'CV language')),
        PillRow(children: [
          Pill(label: 'Tiếng Việt', active: _language == 'vi', onTap: () => setState(() => _language = 'vi')),
          Pill(label: 'English', active: _language == 'en', onTap: () => setState(() => _language = 'en')),
        ]),
        if (_busy) AiWaiting(_custom ? tr('Đang đọc JD và kỹ năng cần có…', 'Reading the JD and its skills…') : tr('Đang chuẩn bị…', 'Preparing…')),
      ];

  List<Widget> _reviewStep(CvGeneration s) {
    final skills = _skills ?? const <String, int?>{};
    final ordered = [
      ...skills.keys.where((k) => _required.any((r) => foldText(r) == foldText(k))),
      ...skills.keys.where((k) => !_required.any((r) => foldText(r) == foldText(k))),
    ];
    String years(num? v) => v == null ? tr('chưa có', 'not set') : '${v == v.roundToDouble() ? v.round() : v} ${tr('năm', v == 1 ? 'year' : 'years')}';
    final experience = switch (s.experienceStatus) {
      'MATCHED' => (tr('Đạt yêu cầu về số năm', 'Meets the years requirement'), TagTone.brand),
      'INSUFFICIENT' => (tr('Chưa đủ số năm yêu cầu', 'Below the requested years'), TagTone.warn),
      'UNVERIFIED' => (tr('Hồ sơ chưa có số năm kinh nghiệm', 'Profile experience is missing'), TagTone.warn),
      'NOT_SPECIFIED' => (tr('JD chưa nêu rõ số năm yêu cầu', 'The JD does not specify a minimum'), TagTone.neutral),
      _ => null,
    };
    return [
      Text(s.jobTitle.isEmpty ? tr('JD của bạn', 'Your JD') : s.jobTitle, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w500)),
      if (experience != null)
        Section(title: tr('Kinh nghiệm làm việc', 'Work experience'), children: [
          Align(alignment: Alignment.centerLeft, child: Tag(experience.$1, tone: experience.$2)),
          const SizedBox(height: 8),
          InfoRow(tr('JD yêu cầu', 'JD asks for'), years(s.requiredYears)),
          InfoRow(tr('Hồ sơ của bạn', 'Your profile'), years(s.candidateYears)),
          if (s.experienceStatus == 'UNVERIFIED')
            TextButton(onPressed: () => context.push('/account/career-profile'), child: Text(tr('Cập nhật hồ sơ nghề nghiệp', 'Update career profile'))),
        ]),
      Section(
        title: tr('Tự đánh giá kỹ năng theo JD', 'Rate your skills for the JD'),
        trailing: IconButton(tooltip: tr('Mức L0 – L4', 'Levels L0 – L4'), icon: const Icon(Icons.info_outline, size: 20), onPressed: () => showSkillRubric(context)),
        children: [
          BodyText(tr('Chọn mức bạn đang có cho từng kỹ năng. Các kỹ năng từ mức L1 trở lên sẽ được điền vào CV. Đã điền sẵn theo hồ sơ nghề nghiệp.', 'Pick your current level for each skill. Skills at L1 or above will be added to your CV. Levels start from your career profile.'),
              size: 13, color: AppColors.muted),
          if (ordered.isEmpty) ...[const SizedBox(height: 10), BodyText(tr('JD này chưa có danh sách kỹ năng.', 'This JD has no skill list.'), color: AppColors.muted)],
          for (final name in ordered) ...[
            const Divider(height: 24),
            Row(children: [
              Expanded(child: Text(name, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500))),
              if (_required.any((r) => foldText(r) == foldText(name))) Tag(tr('Bắt buộc', 'Required'), tone: TagTone.warn),
              if (skills[name] != null) ...[const SizedBox(width: 6), Tag('${tr('JD cần', 'JD needs')} ${skillLevels[skills[name]!.clamp(0, 4)].code} · ${skillLevels[skills[name]!.clamp(0, 4)].label}')],
            ]),
            const SizedBox(height: 8),
            PillRow(children: [
              for (final l in skillLevels)
                Pill(label: l.code, active: (_levels[name] ?? 0) == l.level, onTap: () => setState(() => _levels[name] = l.level)),
            ]),
            BodyText('${skillLevels[_levels[name] ?? 0].code} · ${skillLevels[_levels[name] ?? 0].label}', size: 12, color: AppColors.muted),
          ],
        ],
      ),
      TextButton(onPressed: _busy ? null : () => setState(() => _session = null), child: Text(tr('Đổi JD khác', 'Use another JD'))),
    ];
  }
}
