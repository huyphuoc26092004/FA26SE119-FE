import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n.dart';
import '../../core/json.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../data/repository.dart';
import '../../widgets/kit.dart';
import '../../widgets/location_field.dart';
import '../../widgets/skills_field.dart';
import '../../widgets/cv_paper.dart';
import '../auth/auth_controller.dart';
import '../../widgets/document_view.dart';
import 'template_picker_screen.dart';
import 'template_preview.dart';

/// Facts for a CV built from a JD (career profile), and the fields still missing.
final generationCandidateProvider = FutureProvider.autoDispose.family<(Resume, List<String>), String>((ref, id) => ref.watch(repositoryProvider).generationCandidate(id));
final generationProvider = FutureProvider.autoDispose.family<CvGeneration, String>((ref, id) => ref.watch(repositoryProvider).generation(id));
final documentFieldsProvider = FutureProvider.autoDispose.family<DocumentFields, String>((ref, id) => ref.watch(repositoryProvider).documentFields(id));

/// Skill levels the candidate rated for a JD session (L0–L4), applied when the CV is built.
final jdSkillReviews = <String, Map<String, int>>{};

/// Creates a CV ([resumeId] null), edits one, or reviews what AI read from an upload.
/// With [generationId] the CV is written by AI for a JD (/resumes/generation).
class ResumeEditScreen extends ConsumerWidget {
  const ResumeEditScreen({super.key, this.resumeId, this.templateId, this.generationId});
  final String? resumeId;

  /// Template chosen in the gallery before a new CV is opened.
  final String? templateId;
  final String? generationId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final id = resumeId;
    final gen = generationId;
    final user = ref.watch(authProvider).user;
    if (id == null && gen != null) {
      final candidate = ref.watch(generationCandidateProvider(gen));
      final session = ref.watch(generationProvider(gen));
      if (candidate.hasValue && session.hasValue) {
        final (base, missing) = candidate.requireValue;
        final review = jdSkillReviews[gen] ?? const {};
        final skills = {...base.skills, ...review.keys.where((k) => review[k]! > 0)}.toList();
        return _Editor(
          profile: user,
          generation: session.requireValue,
          missing: missing,
          cv: base.copyWith(
            name: base.name.isEmpty ? (session.requireValue.jobTitle.isEmpty ? 'CV theo JD' : 'CV ${session.requireValue.jobTitle}') : base.name,
            language: session.requireValue.language,
            templateId: templateId ?? session.requireValue.templateId,
            skills: skills,
            structured: review.isEmpty ? base.structured : withSkillLevels(base.structured, {...base.skillLevels, ...review}),
          ),
        );
      }
      final failed = candidate.hasError ? candidate : session;
      return DetailPage(title: tr('CV theo JD', 'CV for a JD'), children: [
        AsyncView(value: failed, onRetry: () {
          ref.invalidate(generationCandidateProvider(gen));
          ref.invalidate(generationProvider(gen));
        }, data: (_) => const SizedBox.shrink()),
      ]);
    }
    if (id == null) {
      final profile = ref.watch(careerProfileProvider);
      // Start from the career profile so nothing has to be typed twice.
      if (profile.isLoading && !profile.hasValue) return DetailPage(title: tr('CV mới', 'New CV'), children: const [Skeleton()]);
      final p = profile.value;
      return _Editor(
        profile: user,
        cv: Resume(
          name: 'CV mới', language: apiLanguage,
          location: p?.location ?? '', position: p?.targetPosition ?? '', summary: p?.bio ?? '', skills: p?.skills ?? const [], github: user?.githubUrl ?? '',
          templateId: templateId,
          // Levels from the career profile go with the skills, as on the web.
          structured: p == null || p.skills.isEmpty ? const {} : withSkillLevels(const {}, {for (final s in p.skills) s: p.levelOf(s)}),
        ),
      );
    }
    final value = ref.watch(resumeProvider(id));
    final session = gen == null ? null : ref.watch(generationProvider(gen)).value;
    if (value.hasValue) {
      final cv = value.requireValue;
      return _Editor(cv: cv, profile: cv.source == 'MANUAL' || gen != null ? user : null, generation: session);
    }
    return DetailPage(title: tr('Sửa CV', 'Edit CV'), children: [AsyncView(value: value, onRetry: () => ref.invalidate(resumeProvider(id)), data: (_) => const SizedBox.shrink())]);
  }
}

class _Editor extends ConsumerStatefulWidget {
  const _Editor({required this.cv, this.profile, this.generation, this.missing = const []});
  final Resume cv;
  final AppUser? profile;

  /// The JD session when AI writes this CV for a job.
  final CvGeneration? generation;

  /// Profile facts the backend found missing for a JD CV.
  final List<String> missing;
  @override
  ConsumerState<_Editor> createState() => _EditorState();
}

class _EditorState extends ConsumerState<_Editor> {
  late final Resume cv = widget.cv;
  late final _c = {
    for (final (key, value) in [
      ('name', cv.name), ('fullName', cv.fullName), ('position', cv.position), ('email', cv.email), ('phone', cv.phone), ('location', cv.location),
      ('summary', cv.summary), ('linkedin', cv.linkedin), ('github', cv.github), ('website', cv.website),
    ])
      key: TextEditingController(text: value)..addListener(_changed),
  };
  late String _language = cv.language;
  late String? _templateId = cv.templateId;
  late List<String> _skills = cv.skills;
  late List<CvExperience> _experience = cv.experience;
  late List<CvProject> _projects = cv.projects;
  late List<CvEducation> _education = cv.education;
  late List<CvCertification> _certifications = cv.certifications;

  /// Values of document-template fields, per template (custom fields such as "custom:Sở thích").
  late final Map<String, Map<String, String>> _docValues = {if (cv.templateId != null) cv.templateId!: cv.documentValues(cv.templateId!)};
  bool _dirty = false;
  bool _busy = false;
  Object? _error;

  void _changed() {
    if (!_dirty) setState(() => _dirty = true);
  }

  void _edit(VoidCallback change) => setState(() {
        change();
        _dirty = true;
      });

  @override
  void dispose() {
    for (final c in _c.values) {
      c.dispose();
    }
    super.dispose();
  }

  String _t(String key) => _c[key]!.text;

  bool get _lockIdentity => cv.id.isEmpty || cv.source == 'MANUAL' || cv.source == 'UPLOAD' || widget.generation != null;

  bool get _generating => widget.generation != null;

  /// A JD CV not written yet, or written but not confirmed, can be (re)generated.
  bool get _canGenerate => _generating && (cv.id.isEmpty || (!cv.isReady && widget.generation!.resumeId == cv.id));

  Json get _structured {
    final tid = _templateId;
    final values = tid == null ? null : _docValues[tid];
    return tid == null || values == null || values.isEmpty ? cv.structured : withDocumentValues(cv.structured, tid, values);
  }

  Resume get _value => Resume(
        id: cv.id, name: _t('name'), status: cv.status, isPrimary: cv.isPrimary, language: _language, templateId: _templateId, structured: _structured,
        hasDocument: cv.hasDocument, source: cv.source,
        position: _t('position'), fullName: widget.profile?.name ?? _t('fullName'), email: widget.profile?.contactEmail ?? _t('email'),
        phone: widget.profile?.phone ?? _t('phone'), dob: widget.profile?.dateOfBirth ?? cv.dob, location: _t('location'), summary: _t('summary'),
        website: _t('website'), linkedin: _t('linkedin'), github: _t('github'), skills: _skills, experience: _experience, education: _education,
        projects: _projects, certifications: _certifications, softSkills: cv.softSkills, languages: cv.languages,
      );

  /// AI writes the CV for the JD from the facts in the form; the result opens for review before saving.
  Future<void> _generate() async {
    final session = widget.generation!;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final saved = await ref.read(repositoryProvider).generateResume(session.id, _value, regenerate: cv.id.isNotEmpty);
      resumesChanged(ref, saved.id);
      ref.invalidate(generationProvider(session.id));
      if (!mounted) return;
      setState(() => _dirty = false);
      toast(context, tr('Đã tạo bản nháp.', 'Draft generated.'), detail: tr('Xem lại rồi bấm Lưu CV khi sẵn sàng.', 'Review it, then save the CV.'));
      context.pushReplacement('/resumes/${saved.id}/edit?generation=${Uri.encodeQueryComponent(session.id)}');
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _preview() => Navigator.of(context).push(MaterialPageRoute(builder: (_) => _PreviewScreen(cv: _value, template: _template)));

  ResumeTemplate? get _template {
    final all = [...?widget.generation?.templates, ...?ref.read(resumeTemplatesProvider).value];
    return all.where((t) => t.id == _templateId).firstOrNull;
  }

  Future<void> _save({required bool draft}) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final saved = await ref.read(repositoryProvider).saveResume(_value, draft: draft);
      resumesChanged(ref, saved.id);
      if (!mounted) return;
      setState(() => _dirty = false);
      toast(context, draft ? tr('Đã lưu nháp.', 'Draft saved.') : tr('Đã lưu và xác nhận CV.', 'CV saved and confirmed.'));
      // A new or uploaded CV opens its own page; an edit returns to it.
      context.pop();
      if (cv.id.isEmpty) await context.push('/resumes/${saved.id}');
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<String?> _suggest(String field, {String? title, String? subtitle, String? current}) => askCvSuggestion(
        context,
        load: () => ref.read(repositoryProvider).suggestCvText(
              field: field, language: _language, resumeId: cv.id.isEmpty ? null : cv.id, position: _t('position'), skills: _skills, title: title, subtitle: subtitle, current: current,
              background: field == 'summary' ? [for (final e in _experience) [e.role, e.company].where((s) => s.isNotEmpty).join(' - ')].join('\n') : null,
            ),
      );

  Future<void> _pickTemplate() async {
    final session = widget.generation;
    final picked = await pickResumeTemplate(context,
        selectedId: _templateId,
        templates: session == null || session.templates.isEmpty ? null : session.templates,
        title: session == null ? null : tr('Mẫu đề xuất cho JD', 'Templates for this JD'));
    if (picked == null || picked.id.isEmpty || picked.id == _templateId) return;
    if (session != null && cv.id.isEmpty) {
      try {
        await ref.read(repositoryProvider).chooseGenerationTemplate(session.id, picked.id);
      } catch (e) {
        if (mounted) showError(context, e);
        return;
      }
    }
    _edit(() {
      _templateId = picked.id;
      _docValues.putIfAbsent(picked.id, () => cv.documentValues(picked.id));
    });
  }

  /// Text inputs for a document template's own fields ("custom:…"), kept per template.
  List<Widget> _customFields(String templateId, List<String> fields) => [
        for (final f in fields.where((f) => f.startsWith('custom:')))
          _DocField(
            key: ValueKey('$templateId/$f'),
            label: f.substring(7),
            value: _docValues[templateId]?[f] ?? '',
            onChanged: (v) => _edit(() => (_docValues[templateId] ??= {})[f] = v),
          ),
      ];

  /// Opens the form of one entry; returns the new list, or null when cancelled.
  Future<List<T>?> _editEntry<T>(List<T> list, int? index, String title, List<_F> fields, T Function(Map<String, String>) build, {String? aiField, bool hasCurrent = false, bool current = false}) async {
    final result = await Navigator.of(context).push<_EntryResult>(MaterialPageRoute(
      fullscreenDialog: true,
      builder: (_) => _EntryScreen(
        title: title,
        fields: fields,
        canDelete: index != null,
        hasCurrent: hasCurrent,
        current: current,
        suggest: aiField == null
            ? null
            : (v) => _suggest(aiField,
                title: aiField == 'experience' ? v['role'] : v['name'], subtitle: aiField == 'experience' ? v['company'] : v['technologies'], current: v['description']),
      ),
    ));
    if (result == null) return null;
    if (result.deleted) return [...list]..removeAt(index!);
    final item = build(result.values);
    return index == null ? [...list, item] : ([...list]..[index] = item);
  }

  Future<void> _experienceForm([int? i]) async {
    final e = i == null ? CvExperience() : _experience[i];
    final next = await _editEntry(_experience, i, tr('Kinh nghiệm', 'Experience'), [
      _F('role', tr('Vị trí', 'Job title'), e.role),
      _F('company', tr('Công ty', 'Company'), e.company),
      _F('location', tr('Địa điểm', 'Location'), e.location),
      _F('start', tr('Bắt đầu', 'Start'), e.start, hint: 'MM/YYYY'),
      _F('end', tr('Kết thúc', 'End'), e.current ? '' : e.end, hint: 'MM/YYYY'),
      _F('description', tr('Mô tả công việc', 'What you did'), e.description, long: true, hint: tr('Việc bạn làm và kết quả đạt được', 'Your work and results')),
      if (e.highlights.isNotEmpty) _F('highlights', tr('Điểm nổi bật, mỗi dòng một ý', 'Highlights, one per line'), e.highlights.join('\n'), long: true),
    ], (v) {
      final current = v['current'] == '1';
      return CvExperience(
        raw: e.raw, role: v['role']!, company: v['company']!, location: v['location']!, start: v['start']!, end: current ? (e.current ? e.end : 'Hiện tại') : v['end']!,
        current: current, description: v['description']!, highlights: _split(v['highlights'] ?? '', '\n'),
      );
    }, aiField: 'experience', hasCurrent: true, current: e.current);
    if (next != null) _edit(() => _experience = next);
  }

  Future<void> _projectForm([int? i]) async {
    final p = i == null ? CvProject() : _projects[i];
    final next = await _editEntry(_projects, i, tr('Dự án', 'Project'), [
      _F('name', tr('Tên dự án', 'Project name'), p.name),
      _F('role', tr('Vai trò', 'Role'), p.role),
      _F('technologies', tr('Công nghệ, cách nhau bằng dấu phẩy', 'Technologies, separated by commas'), p.technologies.join(', ')),
      _F('link', tr('Liên kết', 'Link'), p.link, url: true),
      _F('description', tr('Mô tả', 'Description'), p.description, long: true),
    ], (v) => CvProject(raw: p.raw, name: v['name']!, role: v['role']!, technologies: _split(v['technologies']!, ','), link: v['link']!, description: v['description']!), aiField: 'project');
    if (next != null) _edit(() => _projects = next);
  }

  Future<void> _educationForm([int? i]) async {
    final e = i == null ? CvEducation() : _education[i];
    final next = await _editEntry(_education, i, tr('Học vấn', 'Education'), [
      _F('school', tr('Trường', 'School'), e.school),
      _F('degree', tr('Bằng cấp', 'Degree'), e.degree),
      _F('major', tr('Chuyên ngành', 'Major'), e.major),
      _F('gpa', 'GPA', e.gpa),
      _F('start', tr('Bắt đầu', 'Start'), e.start, hint: 'MM/YYYY'),
      _F('end', tr('Kết thúc', 'End'), e.end, hint: 'MM/YYYY'),
    ], (v) => CvEducation(raw: e.raw, school: v['school']!, degree: v['degree']!, major: v['major']!, gpa: v['gpa']!, start: v['start']!, end: v['end']!));
    if (next != null) _edit(() => _education = next);
  }

  Future<void> _certificationForm([int? i]) async {
    final c = i == null ? CvCertification() : _certifications[i];
    final next = await _editEntry(_certifications, i, tr('Chứng chỉ', 'Certification'), [
      _F('name', tr('Tên chứng chỉ', 'Name'), c.name),
      _F('issuer', tr('Nơi cấp', 'Issuer'), c.issuer),
      _F('date', tr('Ngày cấp', 'Issued'), c.date, hint: 'MM/YYYY'),
      _F('link', tr('Liên kết', 'Link'), c.link, url: true),
    ], (v) => CvCertification(raw: c.raw, name: v['name']!, issuer: v['issuer']!, date: v['date']!, link: v['link']!));
    if (next != null) _edit(() => _certifications = next);
  }

  Widget _list(String title, String add, List<(String, String)> rows, Future<void> Function([int?]) open) => Section(
        title: title,
        trailing: TextButton(onPressed: () => open(), child: Text(tr('Thêm', 'Add'))),
        children: [
          if (rows.isEmpty) BodyText(add, color: AppColors.muted),
          for (final (i, r) in rows.indexed)
            ListTile(
              contentPadding: EdgeInsets.zero,
              title: Text(r.$1.isEmpty ? tr('Chưa đặt tên', 'Untitled') : r.$1, style: const TextStyle(fontSize: 15)),
              subtitle: r.$2.isEmpty ? null : Text(r.$2, style: const TextStyle(fontSize: 13, color: AppColors.muted)),
              trailing: const Icon(Icons.edit_outlined, size: 18, color: AppColors.muted),
              onTap: () => open(i),
            ),
        ],
      );

  Widget _field(String key, String label, {String? hint, TextInputType? type}) => LabeledField(label: label, controller: _c[key], hint: hint, keyboardType: type);

  @override
  Widget build(BuildContext context) {
    final templates = [...?widget.generation?.templates, ...?ref.watch(resumeTemplatesProvider).value];
    final template = templates.where((t) => t.id == _templateId).firstOrNull;
    final docFields = template != null && template.hasDocument && template.canUse ? ref.watch(documentFieldsProvider(template.id)) : null;
    final bound = docFields == null ? (template == null ? null : _Sections.fromHtml(template.html)) : docFields.value?.fields.toSet();
    final sections = bound == null || bound.isEmpty ? null : _Sections(bound);
    bool shows(String field) => sections == null || sections.has(field);
    final reviewing = cv.needsReview;
    final locked = template != null && !template.canUse;
    final generate = _canGenerate && cv.id.isEmpty;
    return PopScope(
      canPop: !_dirty,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop) return;
        final leave = await confirm(context, title: tr('Bỏ các thay đổi?', 'Discard changes?'), body: tr('Phần bạn vừa sửa chưa được lưu.', 'Your edits are not saved.'), action: tr('Bỏ thay đổi', 'Discard'));
        if (!leave || !context.mounted) return;
        setState(() => _dirty = false);
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (context.mounted) context.pop();
        });
      },
      child: DetailPage(
        title: _generating && cv.id.isEmpty
            ? tr('CV theo JD', 'CV for a JD')
            : cv.id.isEmpty ? tr('CV mới', 'New CV') : reviewing ? tr('Xem lại CV', 'Review CV') : tr('Sửa CV', 'Edit CV'),
        actions: [
          if (template != null) IconButton(tooltip: tr('Xem trước', 'Preview'), icon: const Icon(Icons.visibility_outlined), onPressed: _busy ? null : _preview),
          if (_canGenerate && cv.id.isNotEmpty) TextButton(onPressed: _busy ? null : _generate, child: Text(tr('Tạo lại', 'Regenerate'))),
          if (!cv.isReady && !generate) TextButton(onPressed: _busy ? null : () => _save(draft: true), child: Text(tr('Lưu nháp', 'Save draft'))),
        ],
        bottom: generate
            ? BigButton(label: tr('Tạo CV bằng AI', 'Write the CV with AI'), icon: Icons.auto_awesome_outlined, busy: _busy, onPressed: _generate)
            : BigButton(label: reviewing ? tr('Xác nhận CV', 'Confirm CV') : tr('Lưu CV', 'Save CV'), busy: _busy, onPressed: () => _save(draft: false)),
        children: [
          if (_error != null) ErrorBox(error: _error!),
          if (_busy && generate) AiWaiting(tr('AI đang viết CV theo JD, có thể mất một phút.', 'AI is writing the CV for the JD. This can take a minute.')),
          if (generate)
            BodyText(tr(
              'AI viết CV cho “${widget.generation!.jobTitle.isEmpty ? 'JD này' : widget.generation!.jobTitle}” từ thông tin dưới đây (lấy từ hồ sơ của bạn). Bổ sung kinh nghiệm, học vấn, dự án thật rồi bấm Tạo CV.',
              'AI writes the CV for “${widget.generation!.jobTitle.isEmpty ? 'this JD' : widget.generation!.jobTitle}” from the facts below (taken from your profile). Add your real experience, education and projects, then generate.',
            )),
          if (widget.missing.isNotEmpty && generate)
            AppCard(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(tr('Hồ sơ còn thiếu', 'Missing from your profile'), style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500)),
                const SizedBox(height: 4),
                BodyText(widget.missing.map(_missingLabel).join(', '), size: 13, color: AppColors.muted),
              ]),
            ),
          if (reviewing) BodyText(tr('Kiểm tra lại nội dung, sửa chỗ chưa đúng rồi bấm Xác nhận.', 'Check the content, fix anything wrong, then confirm.')),
          _field('name', tr('Tên CV', 'CV name')),
          _TemplateField(template: template, onTap: _pickTemplate),
          if (locked) TemplatePlanNote(template: template, saved: cv.id.isNotEmpty, onUpgrade: () => context.push('/plans')),
          if (docFields != null && docFields.isLoading) const Skeleton(rows: 1),
          if (sections != null)
            BodyText(
              tr('Mẫu này chỉ dùng một số trường, nên biểu mẫu chỉ hiện các mục mẫu có.', 'This template uses only some fields, so the form shows just those.'),
              size: 13,
              color: AppColors.muted,
            ),
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            FieldLabel(tr('Ngôn ngữ CV', 'CV language')),
            Row(children: [
              Pill(label: 'Tiếng Việt', active: _language == 'vi', onTap: _generating ? null : () => _edit(() => _language = 'vi')),
              const SizedBox(width: 8),
              Pill(label: 'English', active: _language == 'en', onTap: _generating ? null : () => _edit(() => _language = 'en')),
            ]),
          ]),
          SectionTitle(tr('Thông tin liên hệ', 'Contact')),
          if (_lockIdentity) ...[
            PickField(label: tr('Họ và tên', 'Full name'), value: widget.profile?.name ?? cv.fullName, onTap: null),
            if (shows('dateOfBirth')) PickField(label: tr('Ngày sinh', 'Date of birth'), value: widget.profile?.dateOfBirth ?? cv.dob, onTap: null),
            if (shows('phone')) PickField(label: tr('Số điện thoại', 'Phone'), value: widget.profile?.phone ?? cv.phone, onTap: null),
            if (shows('email')) PickField(label: 'Email', value: widget.profile?.contactEmail ?? cv.email, onTap: null),
            if (cv.source != 'UPLOAD')
              TextButton(
                onPressed: () => context.push('/account/profile'),
                child: Text(tr('Cập nhật trong hồ sơ cá nhân', 'Update your personal profile')),
              ),
          ] else ...[
            _field('fullName', tr('Họ và tên', 'Full name')),
            if (shows('email')) _field('email', 'Email', type: TextInputType.emailAddress),
            if (shows('phone')) _field('phone', tr('Số điện thoại', 'Phone'), type: TextInputType.phone),
          ],
          if (shows('position'))
            _generating
                ? PickField(label: tr('Vị trí ứng tuyển', 'Target position'), value: _t('position'), onTap: null)
                : LabeledField(
                    label: tr('Vị trí ứng tuyển', 'Target position'),
                    controller: _c['position'],
                    hint: 'Frontend Developer',
                    helper: tr(
                      'Chức danh này hiển thị trên CV và được dùng khi chọn CV này làm nguồn gợi ý việc làm. Hãy nhập tên vị trí cụ thể, ví dụ “Frontend Developer”. Chức danh quá chung hoặc lệch với hướng ứng tuyển có thể làm gợi ý kém phù hợp.',
                      'This title appears on your CV and is used when this CV is selected for job recommendations. Enter a specific title, such as “Frontend Developer”. A broad or unrelated title may lead to less relevant suggestions.',
                    ),
                  ),
          if (shows('address')) LocationField(label: tr('Địa chỉ', 'Location'), controller: _c['location']!, hint: tr('Phường Bến Thành, Hồ Chí Minh', 'Ben Thanh Ward, Ho Chi Minh City')),
          if (shows('linkedin')) _field('linkedin', 'LinkedIn', type: TextInputType.url),
          if (shows('github')) _field('github', 'GitHub', type: TextInputType.url),
          if (shows('website')) _field('website', 'Website', type: TextInputType.url),
          if (sections == null || sections.summary) ...[
            SectionTitle(tr('Giới thiệu', 'Summary'), action: tr('AI viết giúp', 'Write with AI'), onAction: () async {
              final text = await _suggest('summary', current: _t('summary'));
              if (text != null) _c['summary']!.text = text;
            }),
            LabeledField(label: '', controller: _c['summary'], minLines: 4, maxLines: 10, hint: tr('2 đến 4 câu về kinh nghiệm và thế mạnh', '2 to 4 sentences about your experience and strengths')),
          ],
          if (sections == null || sections.skills) SkillsField(label: tr('Kỹ năng', 'Skills'), skills: _skills, onChanged: (v) => _edit(() => _skills = v)),
          if (sections == null || sections.experience)
            _list(tr('Kinh nghiệm', 'Experience'), tr('Chưa có kinh nghiệm nào.', 'No experience yet.'), [for (final e in _experience) (e.role, [e.company, e.period].where((s) => s.isNotEmpty).join(' · '))], _experienceForm),
          if (sections == null || sections.projects)
            _list(tr('Dự án', 'Projects'), tr('Chưa có dự án nào.', 'No projects yet.'), [for (final p in _projects) (p.name, p.technologies.join(', '))], _projectForm),
          if (sections == null || sections.education)
            _list(tr('Học vấn', 'Education'), tr('Chưa có học vấn nào.', 'No education yet.'), [for (final e in _education) (e.school, [e.degree, e.major, e.period].where((s) => s.isNotEmpty).join(' · '))], _educationForm),
          if (sections == null || sections.certifications)
            _list(tr('Chứng chỉ', 'Certifications'), tr('Chưa có chứng chỉ nào.', 'No certifications yet.'), [for (final c in _certifications) (c.name, [c.issuer, c.date].where((s) => s.isNotEmpty).join(' · '))], _certificationForm),
          if (sections != null && sections.custom.isNotEmpty && template != null) ...[
            SectionTitle(tr('Trường riêng của mẫu', 'Template fields')),
            ..._customFields(template.id, sections.custom),
          ],
        ],
      ),
    );
  }
}

String _missingLabel(String field) => switch (field) {
      'fullName' || 'full_name' => tr('họ tên', 'full name'),
      'dateOfBirth' || 'date_of_birth' => tr('ngày sinh', 'date of birth'),
      'phone' => tr('số điện thoại', 'phone'),
      'email' || 'contact_email' => 'email',
      'skills' => tr('kỹ năng', 'skills'),
      'experience' || 'experiences' => tr('kinh nghiệm', 'experience'),
      'education' => tr('học vấn', 'education'),
      'summary' => tr('giới thiệu', 'summary'),
      _ => field,
    };

/// The CV as it will look with the chosen template, drawn by the backend (or from its Word/PowerPoint file).
class _PreviewScreen extends ConsumerStatefulWidget {
  const _PreviewScreen({required this.cv, required this.template});
  final Resume cv;
  final ResumeTemplate? template;
  @override
  ConsumerState<_PreviewScreen> createState() => _PreviewScreenState();
}

class _PreviewScreenState extends ConsumerState<_PreviewScreen> {
  late final Future<Object> _page = () async {
    final t = widget.template;
    final repo = ref.read(repositoryProvider);
    if (t == null) return '';
    if (t.hasDocument) return await repo.documentPreview(t.id, widget.cv);
    return await repo.templatePreview(t.id, widget.cv);
  }();

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: AppColors.slate100,
        appBar: AppBar(title: Text(tr('Xem trước CV', 'CV preview'))),
        body: Padding(
          padding: const EdgeInsets.fromLTRB(10, 10, 10, 0),
          child: FutureBuilder(
            future: _page,
            builder: (context, s) {
              if (s.hasError) return Padding(padding: const EdgeInsets.all(6), child: ErrorBox(error: s.error!));
              final page = s.data;
              if (page == null) return const Center(child: CircularProgressIndicator(color: AppColors.subtle));
              return DecoratedBox(
                decoration: BoxDecoration(color: Colors.white, border: Border.all(color: AppColors.border)),
                child: page is List<int> ? DocumentView(bytes: page, interactive: true) : CvPaper(html: page as String, interactive: true),
              );
            },
          ),
        ),
      );
}

/// The chosen template as a small page, so the look is visible inside the form.
class _TemplateField extends StatelessWidget {
  const _TemplateField({required this.template, required this.onTap});
  final ResumeTemplate? template;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final t = template;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      FieldLabel(tr('Mẫu CV', 'Template')),
      AppCard(
        onTap: onTap,
        padding: const EdgeInsets.all(12),
        child: Row(children: [
          Container(
            width: 64,
            decoration: BoxDecoration(color: Colors.white, border: Border.all(color: AppColors.border), borderRadius: BorderRadius.circular(4)),
            clipBehavior: Clip.antiAlias,
            child: t == null
                ? const AspectRatio(aspectRatio: a4Width / a4Height, child: Icon(Icons.description_outlined, color: AppColors.subtle))
                : IgnorePointer(child: AspectRatio(aspectRatio: a4Width / a4Height, child: TemplateThumb(template: t))),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(t?.name ?? tr('Mẫu mặc định', 'Default template'), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
              const SizedBox(height: 4),
              Text(tr('Xem và đổi mẫu', 'View and change'), style: const TextStyle(fontSize: 13, color: AppColors.action)),
            ]),
          ),
          const Icon(Icons.chevron_right, color: AppColors.muted),
        ]),
      ),
    ]);
  }
}

/// One field of a document template that has no place in the regular form.
class _DocField extends StatefulWidget {
  const _DocField({super.key, required this.label, required this.value, required this.onChanged});
  final String label, value;
  final ValueChanged<String> onChanged;
  @override
  State<_DocField> createState() => _DocFieldState();
}

class _DocFieldState extends State<_DocField> {
  late final _c = TextEditingController(text: widget.value);
  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => LabeledField(
        label: widget.label,
        controller: _c,
        minLines: 2,
        maxLines: 6,
        maxLength: 2000,
        helper: tr('Điền thông tin thật phù hợp với tên trường trên mẫu.', 'Enter factual information that fits the field label.'),
        onChanged: widget.onChanged,
      );
}

/// Which parts of the form a template uses. Null: the template uses everything (built-in HTML templates).
class _Sections {
  _Sections(Set<String> f)
      : contact = f,
        summary = f.contains('professionalSummary'),
        skills = f.any((k) => k == 'skills' || k == 'languages' || RegExp(r'^skill\d+$').hasMatch(k)),
        experience = f.any((k) => k == 'experiences' || RegExp(r'^experience\d').hasMatch(k)),
        education = f.any((k) => k == 'education' || RegExp(r'^education\d').hasMatch(k)),
        projects = f.contains('projects'),
        certifications = f.contains('certifications'),
        custom = f.where((k) => k.startsWith('custom:')).toList();
  final Set<String> contact;
  final bool summary, skills, experience, education, projects, certifications;
  final List<String> custom;

  bool has(String field) => contact.contains(field);

  /// Placeholders at the top level of an HTML template (`{{fullName}}`, `{{#each skills}}`), mapped to
  /// document field names, as importedHtmlTemplateFields does on the web.
  static Set<String>? fromHtml(String html) {
    if (!html.contains('{{')) return null;
    final text = html.replaceAll(RegExp(r'<style[^>]*>[\s\S]*?</style>', caseSensitive: false), '');
    final keys = <String>{};
    var depth = 0;
    for (final m in RegExp(r'\{\{\s*([#/]?)\s*(each\s+)?([A-Za-z][\w:]*)?\s*\}\}').allMatches(text)) {
      if (m[1] == '/') {
        depth = depth > 0 ? depth - 1 : 0;
        continue;
      }
      final key = m[3];
      if (key != null && depth == 0) keys.add(key);
      if (m[1] == '#') depth++;
    }
    const legacy = {'summary': 'professionalSummary', 'experience': 'experiences', 'dob': 'dateOfBirth', 'headline': 'position', 'contact': 'email', 'location': 'address'};
    return {for (final k in keys) legacy[k] ?? k, if (keys.contains('contact')) ...['phone', 'address']};
  }
}

List<String> _split(String v, String by) => v.split(by).map((s) => s.trim()).where((s) => s.isNotEmpty).toList();

class _F {
  const _F(this.key, this.label, this.value, {this.hint, this.long = false, this.url = false});
  final String key, label, value;
  final String? hint;
  final bool long, url;
}

class _EntryResult {
  _EntryResult(this.values, {this.deleted = false});
  final Map<String, String> values;
  final bool deleted;
}

/// Form for one experience, project, school or certificate.
class _EntryScreen extends StatefulWidget {
  const _EntryScreen({required this.title, required this.fields, required this.canDelete, required this.hasCurrent, required this.current, this.suggest});
  final String title;
  final List<_F> fields;
  final bool canDelete, hasCurrent, current;
  final Future<String?> Function(Map<String, String> values)? suggest;
  @override
  State<_EntryScreen> createState() => _EntryScreenState();
}

class _EntryScreenState extends State<_EntryScreen> {
  late final _c = {for (final f in widget.fields) f.key: TextEditingController(text: f.value)};
  late bool _current = widget.current;

  Map<String, String> get _values => {for (final e in _c.entries) e.key: e.value.text.trim(), 'current': _current ? '1' : ''};

  @override
  void dispose() {
    for (final c in _c.values) {
      c.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => DetailPage(
        title: widget.title,
        actions: [
          if (widget.canDelete)
            IconButton(tooltip: tr('Xóa mục này', 'Delete'), icon: const Icon(Icons.delete_outline, color: AppColors.danger), onPressed: () => Navigator.of(context).pop(_EntryResult(const {}, deleted: true))),
        ],
        bottom: BigButton(label: tr('Xong', 'Done'), onPressed: () => Navigator.of(context).pop(_EntryResult(_values))),
        children: [
          for (final f in widget.fields) ...[
            if (!(f.key == 'end' && _current))
              LabeledField(
                label: f.label, controller: _c[f.key], hint: f.hint, minLines: f.long ? 5 : null, maxLines: f.long ? null : 1,
                keyboardType: f.long ? TextInputType.multiline : f.url ? TextInputType.url : null,
              ),
            if (f.key == 'end' && widget.hasCurrent)
              SwitchListTile.adaptive(
                contentPadding: const EdgeInsets.symmetric(horizontal: 4),
                activeTrackColor: AppColors.action,
                title: Text(tr('Tôi đang làm ở đây', 'I work here now'), style: const TextStyle(fontSize: 15)),
                value: _current,
                onChanged: (v) => setState(() => _current = v),
              ),
          ],
          if (widget.suggest != null)
            BigButton(
              label: tr('AI viết mô tả', 'Write with AI'),
              tone: ButtonTone.secondary,
              onPressed: () async {
                final text = await widget.suggest!(_values);
                if (text != null) _c['description']!.text = text;
              },
            ),
        ],
      );
}

/// Runs one AI suggestion in a sheet; returns the text when the person uses it.
Future<String?> askCvSuggestion(BuildContext context, {required Future<String> Function() load}) =>
    showAppSheet<String>(context, title: tr('Gợi ý của AI', 'AI suggestion'), builder: (_) => _SuggestionSheet(load: load));

class _SuggestionSheet extends StatefulWidget {
  const _SuggestionSheet({required this.load});
  final Future<String> Function() load;
  @override
  State<_SuggestionSheet> createState() => _SuggestionSheetState();
}

class _SuggestionSheetState extends State<_SuggestionSheet> {
  late Future<String> _run = widget.load();

  @override
  Widget build(BuildContext context) => FutureBuilder(
        future: _run,
        builder: (context, s) {
          if (s.connectionState != ConnectionState.done) return AiWaiting(tr('AI đang viết, có thể mất vài chục giây.', 'AI is writing. This can take a few dozen seconds.'));
          if (s.hasError) return ErrorBox(error: s.error!, onRetry: () => setState(() => _run = widget.load()));
          return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            AppCard(child: SizedBox(width: double.infinity, child: SelectableText(s.requireData, style: const TextStyle(fontSize: 14, height: 1.5)))),
            const SizedBox(height: 10),
            BodyText(tr('Đọc lại và sửa cho đúng với bạn, nhất là các chỗ [số liệu].', 'Review it and correct it, especially any [number] placeholders.'), size: 13, color: AppColors.muted),
            const SizedBox(height: 16),
            BigButton(label: tr('Dùng gợi ý này', 'Use this'), onPressed: () => Navigator.of(context).pop(s.requireData)),
            const SizedBox(height: 10),
            BigButton(label: tr('Viết lại', 'Try again'), tone: ButtonTone.secondary, onPressed: () => setState(() => _run = widget.load())),
          ]);
        },
      );
}
