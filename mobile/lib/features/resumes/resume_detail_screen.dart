import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';

import '../../core/api_client.dart';
import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../widgets/kit.dart';
import '../../widgets/document_view.dart';
import 'resume_document.dart';
import 'resumes_screen.dart';

class ResumeDetailScreen extends ConsumerStatefulWidget {
  const ResumeDetailScreen({super.key, required this.resumeId});
  final String resumeId;
  @override
  ConsumerState<ResumeDetailScreen> createState() => _ResumeDetailScreenState();
}

class _ResumeDetailScreenState extends ConsumerState<ResumeDetailScreen> {
  String get id => widget.resumeId;
  bool _busy = false;

  Future<void> _run(Future<void> Function() work, {String? done}) async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await work();
      if (mounted && done != null) toast(context, done);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _openPdf(Resume cv) => _run(() async {
        final bytes = await ref.read(repositoryProvider).downloadResumePdf(id);
        final name = cv.name.replaceAll(RegExp(r'[\\/:*?"<>|]'), ' ').trim();
        final file = File('${(await getTemporaryDirectory()).path}/${name.isEmpty ? 'CV' : name}.pdf');
        await file.writeAsBytes(bytes);
        final opened = await OpenFilex.open(file.path, type: 'application/pdf');
        if (opened.type != ResultType.done) {
          throw ApiException(tr('Điện thoại không có ứng dụng mở PDF.', 'No app on this phone can open PDF files.'));
        }
      });

  Future<void> _delete(Resume cv) async {
    final yes = await confirm(context, title: tr('Xóa CV này?', 'Delete this CV?'), body: tr('"${cv.name}" sẽ bị xóa trên cả web và ứng dụng.', '"${cv.name}" is removed from the web and the app.'), action: tr('Xóa CV', 'Delete CV'));
    if (!yes) return;
    await _run(() async {
      await ref.read(repositoryProvider).deleteResume(id);
      if (!mounted) return;
      context.pop();
      resumesChanged(ref);
    });
  }

  /// A CV with its own Word/PowerPoint document is edited on that document by default; the form stays available.
  void _edit(Resume cv) {
    if (!cv.hasDocument) {
      context.push('/resumes/$id/edit');
      return;
    }
    showAppSheet<void>(context,
        title: tr('Sửa CV trên tài liệu Word', 'Edit the CV on its document'),
        builder: (_) => DocumentEditSheet(cv: cv, onForm: () => context.push('/resumes/$id/edit')));
  }

  @override
  Widget build(BuildContext context) {
    final value = ref.watch(resumeProvider(id));
    final cv = value.value;
    final template = cv?.templateId == null ? null : ref.watch(resumeTemplatesProvider).value?.where((t) => t.id == cv!.templateId).firstOrNull;
    final locked = template != null && !template.canUse;
    return DetailPage(
      title: 'CV',
      onRefresh: () => ref.refresh(resumeProvider(id).future),
      actions: cv == null
          ? null
          : [
              IconButton(tooltip: tr('Sửa', 'Edit'), icon: const Icon(Icons.edit_outlined), onPressed: () => _edit(cv)),
              PopupMenuButton<String>(
                onSelected: (v) => switch (v) {
                  'jd' => context.push('/jd-fit?resumeId=$id'),
                  'document' => _run(() async {
                      await openResumeDocument(ref, cv);
                    }),
                  'primary' => _run(() async {
                      await ref.read(repositoryProvider).setPrimary(id);
                      resumesChanged(ref, id);
                    }, done: tr('Đã đặt làm CV chính.', 'Set as primary CV.')),
                  _ => _delete(cv),
                },
                itemBuilder: (_) => [
                  if (cv.isReady) PopupMenuItem(value: 'jd', child: Text(tr('So với JD dán tay', 'Compare with a pasted JD'))),
                  if (cv.hasDocument && !locked) PopupMenuItem(value: 'document', child: Text(tr('Mở tài liệu Word/PowerPoint', 'Open the Word/PowerPoint file'))),
                  if (!cv.isPrimary && cv.isReady) PopupMenuItem(value: 'primary', child: Text(tr('Đặt làm CV chính', 'Set as primary'))),
                  PopupMenuItem(value: 'delete', child: Text(tr('Xóa CV', 'Delete CV'), style: const TextStyle(color: AppColors.danger))),
                ],
              ),
            ],
      bottom: cv == null
          ? null
          : cv.isReady
              ? BigButton(
                  label: locked ? tr('Cần nâng cấp gói để tải', 'Upgrade to download') : tr('Mở PDF', 'Open PDF'),
                  icon: locked ? Icons.lock_outline : Icons.picture_as_pdf_outlined,
                  busy: _busy,
                  onPressed: locked ? null : () => _openPdf(cv),
                )
              : BigButton(label: tr('Xem lại và xác nhận', 'Review and confirm'), onPressed: () => context.push('/resumes/$id/edit')),
      children: cv == null
          ? [AsyncView(value: value, onRetry: () => ref.invalidate(resumeProvider(id)), data: (_) => const SizedBox.shrink())]
          : [
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(cv.name, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w500, height: 1.25)),
                const SizedBox(height: 10),
                Wrap(spacing: 6, runSpacing: 6, children: [
                  Tag(resumeStatus(cv).$1, tone: resumeStatus(cv).$2),
                  if (cv.isPrimary) Tag(tr('CV chính', 'Primary')),
                  Tag(cv.language == 'en' ? 'English' : 'Tiếng Việt'),
                ]),
              ]),
              if (locked) TemplatePlanNote(template: template, saved: true, onUpgrade: () => context.push('/plans')),
              if (cv.hasDocument && !locked)
                AppCard(
                  onTap: () => _edit(cv),
                  child: Row(children: [
                    const Icon(Icons.description_outlined, color: AppColors.action),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(tr('Sửa trực tiếp trên Word', 'Edit directly in Word'), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
                        BodyText(tr('Mở tài liệu bằng Word trên điện thoại, sửa rồi tải bản đã sửa lên.', 'Open the document in Word on your phone, edit it, then upload it.'), size: 13, color: AppColors.muted),
                      ]),
                    ),
                    const Icon(Icons.chevron_right, color: AppColors.subtle),
                  ]),
                ),
              if (cv.templateId != null || cv.hasDocument) ResumeLookCard(cv: cv),
              if (cv.isReady) ...[_Analysis(resumeId: id), _Alignment(resumeId: id)],
              ResumeContent(cv),
            ],
    );
  }
}

class _Analysis extends ConsumerStatefulWidget {
  const _Analysis({required this.resumeId});
  final String resumeId;
  @override
  ConsumerState<_Analysis> createState() => _AnalysisState();
}

class _AnalysisState extends ConsumerState<_Analysis> {
  bool _busy = false;

  Future<void> _run() async {
    setState(() => _busy = true);
    try {
      await ref.read(repositoryProvider).analyse(widget.resumeId);
      ref.invalidate(analysisProvider(widget.resumeId));
      ref.invalidate(resumesProvider);
      await ref.read(analysisProvider(widget.resumeId).future);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_busy) return AiWaiting(tr('AI đang phân tích CV, có thể mất một phút.', 'AI is analysing the CV. This can take a minute.'));
    return AsyncView(
      value: ref.watch(analysisProvider(widget.resumeId)),
      onRetry: () => ref.invalidate(analysisProvider(widget.resumeId)),
      skeletonRows: 1,
      data: (a) => a == null
          ? Section(title: tr('Chất lượng CV', 'CV quality'), children: [
              BodyText(tr('AI chấm điểm và chỉ ra chỗ nên sửa.', 'AI scores the CV and shows what to fix.'), color: AppColors.muted),
              const SizedBox(height: 14),
              BigButton(label: tr('Phân tích CV', 'Analyse CV'), tone: ButtonTone.secondary, onPressed: _run),
            ])
          : AppCard(
              onTap: () => context.push('/resumes/${widget.resumeId}/analysis'),
              child: Row(children: [
                ScoreRing(value: a.score, size: 64),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(tr('Chất lượng CV: hạng ${a.grade}', 'CV quality: grade ${a.grade}'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w500)),
                    BodyText(tr('Chất lượng CV ${a.ats} · Nội dung ${a.content}', 'CV quality ${a.ats} · Content ${a.content}'), color: AppColors.muted, size: 13),
                    BodyText(tr('Xem ${a.suggestions.length} gợi ý sửa', 'See ${a.suggestions.length} suggestions'), color: AppColors.action, size: 13),
                  ]),
                ),
                const Icon(Icons.chevron_right, color: AppColors.subtle),
              ]),
            ),
    );
  }
}

/// The full analysis report.
class ResumeAnalysisScreen extends ConsumerStatefulWidget {
  const ResumeAnalysisScreen({super.key, required this.resumeId});
  final String resumeId;
  @override
  ConsumerState<ResumeAnalysisScreen> createState() => _ResumeAnalysisScreenState();
}

class _ResumeAnalysisScreenState extends ConsumerState<ResumeAnalysisScreen> {
  bool _busy = false;

  Future<void> _again() async {
    setState(() => _busy = true);
    try {
      await ref.read(repositoryProvider).analyse(widget.resumeId);
      ref.invalidate(analysisProvider(widget.resumeId));
      ref.invalidate(resumesProvider);
      await ref.read(analysisProvider(widget.resumeId).future);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final provider = analysisProvider(widget.resumeId);
    return DetailPage(
      title: tr('Phân tích CV', 'CV analysis'),
      bottom: Row(children: [
        Expanded(child: BigButton(label: ref.watch(provider).value == null ? tr('Phân tích CV', 'Analyse CV') : tr('Phân tích lại', 'Analyse again'), tone: ButtonTone.secondary, busy: _busy, onPressed: _again)),
        const SizedBox(width: 10),
        Expanded(child: BigButton(label: tr('Sửa CV', 'Edit CV'), onPressed: () => context.push('/resumes/${widget.resumeId}/edit'))),
      ]),
      children: [
        AsyncView(
          value: ref.watch(provider),
          onRetry: () => ref.invalidate(provider),
          data: (a) {
            if (a == null) return EmptyBox(title: tr('CV này chưa được phân tích.', 'This CV has not been analysed.'));
            final suggestions = [...a.suggestions]..sort((x, y) => x.priority.compareTo(y.priority));
            return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Section(title: tr('Hạng ${a.grade}', 'Grade ${a.grade}'), children: [
                Row(children: [
                  ScoreRing(value: a.score, size: 72),
                  const SizedBox(width: 16),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      for (final (label, score) in [(tr('Chất lượng CV (6 nhóm tiêu chí)', 'CV quality (6 criteria groups)'), a.ats), (tr('Nội dung', 'Content'), a.content)]) ...[
                        Row(children: [Expanded(child: BodyText(label, size: 13)), BodyText('$score', size: 13)]),
                        ThinBar(value: score),
                        const SizedBox(height: 8),
                      ],
                    ]),
                  ),
                ]),
                if (a.summary.isNotEmpty) ...[const SizedBox(height: 10), BodyText(a.summary)],
                // Which criteria were not scored (they need the original file), so the score is read correctly.
                for (final note in a.limitations) ...[
                  const SizedBox(height: 8),
                  Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    const Padding(padding: EdgeInsets.only(top: 2), child: Icon(Icons.info_outline, size: 15, color: AppColors.muted)),
                    const SizedBox(width: 6),
                    Expanded(child: BodyText(note, size: 13, color: AppColors.muted)),
                  ]),
                ],
                const SizedBox(height: 6),
                BodyText(formatDateTime(a.createdAt), size: 12, color: AppColors.muted),
              ]),
              if (a.strengths.isNotEmpty) ...[
                const SizedBox(height: 16),
                Section(title: tr('Điểm mạnh', 'Strengths'), children: [BulletList(a.strengths, icon: Icons.check, color: AppColors.action)]),
              ],
              if (a.issues.isNotEmpty) ...[const SizedBox(height: 16), Section(title: tr('Vấn đề', 'Issues'), children: [BulletList(a.issues)])],
              if (suggestions.isNotEmpty) ...[
                const SizedBox(height: 16),
                SectionTitle(tr('Gợi ý sửa', 'Suggestions')),
                for (final s in suggestions)
                  Padding(
                    padding: const EdgeInsets.only(top: 12),
                    child: AppCard(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Wrap(spacing: 6, children: [
                          Tag([tr('Quan trọng', 'Important'), tr('Nên sửa', 'Should fix'), tr('Nhỏ', 'Minor')][s.priority], tone: [TagTone.danger, TagTone.warn, TagTone.neutral][s.priority]),
                          if (s.section.isNotEmpty) Tag(s.section),
                        ]),
                        const SizedBox(height: 8),
                        BodyText(s.explanation),
                        if (s.original != null) ...[const SizedBox(height: 10), FieldLabel(tr('Đang viết', 'Now')), BodyText(s.original!, color: AppColors.muted)],
                        if (s.suggested != null) ...[const SizedBox(height: 10), FieldLabel(tr('Nên viết', 'Better')), SelectableText(s.suggested!, style: const TextStyle(fontSize: 14, height: 1.5))],
                      ]),
                    ),
                  ),
              ],
            ]);
          },
        ),
      ],
    );
  }
}

class _Alignment extends ConsumerStatefulWidget {
  const _Alignment({required this.resumeId});
  final String resumeId;
  @override
  ConsumerState<_Alignment> createState() => _AlignmentState();
}

class _AlignmentState extends ConsumerState<_Alignment> {
  bool _busy = false;
  Object? _error;

  Future<void> _run() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(repositoryProvider).runAlignment(widget.resumeId);
      ref.invalidate(alignmentProvider(widget.resumeId));
      await ref.read(alignmentProvider(widget.resumeId).future);
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_busy) return AiWaiting(tr('AI đang so CV với hồ sơ nghề nghiệp…', 'AI is comparing the CV with your career profile…'));
    final provider = alignmentProvider(widget.resumeId);
    return AsyncView(
      value: ref.watch(provider),
      onRetry: () => ref.invalidate(provider),
      skeletonRows: 1,
      data: (a) => Section(
        title: tr('Khớp với hồ sơ nghề nghiệp', 'Match with your career profile'),
        trailing: a?.isStale == true ? Tag(tr('CV hoặc hồ sơ đã đổi', 'CV or profile changed'), tone: TagTone.warn) : null,
        children: [
          if (a == null)
            BodyText(tr('AI đối chiếu CV với vị trí, mục tiêu, kỹ năng và kinh nghiệm trong hồ sơ.', 'AI checks the CV against the role, goal, skills and experience in your profile.'), color: AppColors.muted)
          else ...[
            Align(alignment: Alignment.centerLeft, child: ScoreRing(value: a.score, size: 64)),
            for (final c in a.criteria) ...[
              const Divider(height: 24),
              Row(children: [
                Expanded(child: Text(alignmentLabels[c.code] ?? c.code, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500))),
                BodyText(c.score?.toString() ?? alignmentStatus[c.status] ?? '—', color: AppColors.muted),
              ]),
              if (c.feedback.isNotEmpty) BodyText(c.feedback, size: 13, color: AppColors.muted),
              if (c.suggestions.isNotEmpty) BulletList(c.suggestions, icon: Icons.arrow_forward, color: AppColors.action),
            ],
          ],
          const SizedBox(height: 14),
          if (_error != null) ...[ErrorBox(error: _error!), const SizedBox(height: 14)],
          BigButton(label: a == null ? tr('So với hồ sơ', 'Compare') : tr('So lại', 'Compare again'), tone: ButtonTone.secondary, onPressed: _run),
        ],
      ),
    );
  }
}

/// The CV itself, section by section.
class ResumeContent extends StatelessWidget {
  const ResumeContent(this.cv, {super.key});
  final Resume cv;

  Widget _entry(String title, String sub, List<String> lines) => Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (title.isNotEmpty) Text(title, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
          if (sub.isNotEmpty) BodyText(sub, size: 13, color: AppColors.muted),
          for (final l in lines.where((l) => l.trim().isNotEmpty)) Padding(padding: const EdgeInsets.only(top: 4), child: BodyText(l)),
        ]),
      );

  static String _join(List<String> parts) => parts.where((s) => s.isNotEmpty).join(' · ');

  @override
  Widget build(BuildContext context) {
    final contact = [cv.email, cv.phone, cv.dob, cv.location, cv.linkedin, cv.github, cv.website].where((s) => s.isNotEmpty).toList();
    final sections = <Widget>[
      Section(title: cv.fullName.isEmpty ? tr('Thông tin', 'Contact') : cv.fullName, children: [
        if (cv.position.isNotEmpty) BodyText(cv.position, size: 15),
        for (final c in contact) BodyText(c, color: AppColors.muted),
      ]),
      if (cv.summary.isNotEmpty) Section(title: tr('Giới thiệu', 'Summary'), children: [BodyText(cv.summary)]),
      if (cv.skills.isNotEmpty) Section(title: tr('Kỹ năng', 'Skills'), children: [Wrap(spacing: 6, runSpacing: 6, children: [for (final s in cv.skills) Tag(s)])]),
      if (cv.experience.isNotEmpty)
        Section(title: tr('Kinh nghiệm', 'Experience'), children: [
          for (final e in cv.experience) _entry(e.role, _join([e.company, e.location, e.period]), [e.description, for (final h in e.highlights) '• $h']),
        ]),
      if (cv.projects.isNotEmpty)
        Section(title: tr('Dự án', 'Projects'), children: [
          for (final p in cv.projects) _entry(p.name, _join([p.role, p.technologies.join(', ')]), [p.description, p.link]),
        ]),
      if (cv.education.isNotEmpty)
        Section(title: tr('Học vấn', 'Education'), children: [
          for (final e in cv.education) _entry(e.school, _join([e.degree, e.major, if (e.gpa.isNotEmpty) 'GPA ${e.gpa}', e.period]), const []),
        ]),
      if (cv.certifications.isNotEmpty)
        Section(title: tr('Chứng chỉ', 'Certifications'), children: [for (final c in cv.certifications) _entry(c.name, _join([c.issuer, c.date]), [c.link])]),
      if (cv.softSkills.isNotEmpty) Section(title: tr('Kỹ năng mềm', 'Soft skills'), children: [BodyText(cv.softSkills.join(', '))]),
      if (cv.languages.isNotEmpty) Section(title: tr('Ngôn ngữ', 'Languages'), children: [BodyText(cv.languages.join('\n'))]),
    ];
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      for (final (i, s) in sections.indexed) ...[if (i > 0) const SizedBox(height: 16), s],
    ]);
  }
}
