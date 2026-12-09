import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../data/repository.dart';
import '../../widgets/choice_fields.dart';
import '../../widgets/kit.dart';

/// Letters for one job, or every letter when [jobId] is null.
class ApplicationDraftsScreen extends ConsumerWidget {
  const ApplicationDraftsScreen({super.key, this.jobId});
  final String? jobId;

  Future<void> _new(BuildContext context) =>
      showAppSheet<void>(context, title: tr('Thư mới', 'New letter'), builder: (_) => _NewLetterSheet(jobId: jobId, page: context));

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final drafts = applicationDraftsProvider(jobId);
    final jobs = {for (final j in ref.watch(jobsProvider).value ?? const <Job>[]) j.id: j};
    return DetailPage(
      title: tr('Thư ứng tuyển', 'Application letters'),
      onRefresh: () => ref.refresh(drafts.future),
      bottom: BigButton(label: tr('Viết thư mới', 'Write a new letter'), onPressed: () => _new(context)),
      children: [
        AsyncView(
          value: ref.watch(drafts),
          onRetry: () => ref.invalidate(drafts),
          data: (list) => list.isEmpty
              ? EmptyBox(
                  title: tr('Chưa có thư nào.', 'No letters yet.'),
                  detail: tr('AI viết email và thư giới thiệu từ CV của bạn, hoặc bạn tự viết rồi nhờ AI nhận xét.',
                      'AI writes an email and a cover letter from your CV, or write your own and ask AI to review it.'))
              : Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  for (final d in list)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: AppCard(
                        onTap: () => context.push('/applications/edit', extra: d),
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Row(children: [
                            Tag(d.isEmail ? 'Email' : tr('Thư giới thiệu', 'Cover letter'), tone: TagTone.brand),
                            const Spacer(),
                            BodyText(relativeDate(d.updatedAt), size: 12, color: AppColors.muted),
                          ]),
                          const SizedBox(height: 8),
                          Text(jobs[d.jobId]?.title ?? (d.subject.isEmpty ? tr('Thư ứng tuyển', 'Application letter') : d.subject), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
                          const SizedBox(height: 4),
                          Text(d.body.trim().isEmpty ? tr('Chưa có nội dung', 'Empty') : d.body.trim(), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, height: 1.5, color: AppColors.muted)),
                        ]),
                      ),
                    ),
                ]),
        ),
      ],
    );
  }
}

class _NewLetterSheet extends ConsumerStatefulWidget {
  const _NewLetterSheet({required this.page, this.jobId});
  final BuildContext page;
  final String? jobId;
  @override
  ConsumerState<_NewLetterSheet> createState() => _NewLetterSheetState();
}

class _NewLetterSheetState extends ConsumerState<_NewLetterSheet> {
  late String? _jobId = widget.jobId;
  String? _resumeId;
  String _language = apiLanguage;
  bool _busy = false;
  Object? _error;

  void _open(ApplicationDraft draft) {
    Navigator.of(context).pop();
    if (widget.page.mounted) widget.page.push('/applications/edit', extra: draft);
  }

  Future<void> _generate(String resumeId) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final drafts = await ref.read(repositoryProvider).generateApplicationDrafts(_jobId!, resumeId, _language);
      ref.invalidate(applicationDraftsProvider);
      final first = drafts.where((d) => d.isEmail).firstOrNull ?? drafts.firstOrNull;
      if (!mounted) return;
      first == null ? Navigator.of(context).pop() : _open(first);
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final resumeId = _resumeId ?? readyResumes(ref.watch(resumesProvider).value ?? const []).firstOrNull?.id;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      JobField(label: tr('Việc làm', 'Job'), value: _jobId, onChanged: (v) => setState(() => _jobId = v)),
      const SizedBox(height: 16),
      ResumeField(label: 'CV', value: resumeId, onChanged: (v) => setState(() => _resumeId = v)),
      const SizedBox(height: 16),
      FieldLabel(tr('Ngôn ngữ của thư', 'Letter language')),
      Row(children: [
        Pill(label: 'Tiếng Việt', active: _language == 'vi', onTap: () => setState(() => _language = 'vi')),
        const SizedBox(width: 8),
        Pill(label: 'English', active: _language == 'en', onTap: () => setState(() => _language = 'en')),
      ]),
      const SizedBox(height: 20),
      if (_error != null) ...[ErrorBox(error: _error!), const SizedBox(height: 16)],
      if (_busy) ...[AiWaiting(tr('AI đang viết email và thư giới thiệu…', 'AI is writing the email and cover letter…')), const SizedBox(height: 16)],
      BigButton(label: tr('AI viết giúp', 'Write with AI'), busy: _busy, onPressed: _jobId == null || resumeId == null ? null : () => _generate(resumeId)),
      const SizedBox(height: 10),
      BigButton(
        label: tr('Tự viết', 'Write it myself'),
        tone: ButtonTone.secondary,
        onPressed: _jobId == null || _busy
            ? null
            : () => _open(ApplicationDraft(
                id: 'local-${DateTime.now().microsecondsSinceEpoch}', isEmail: true, subject: '', body: '', jobId: _jobId!, resumeId: resumeId, updatedAt: DateTime.now())),
      ),
    ]);
  }
}

class ApplicationEditScreen extends ConsumerStatefulWidget {
  const ApplicationEditScreen({super.key, required this.draft});
  final ApplicationDraft draft;
  @override
  ConsumerState<ApplicationEditScreen> createState() => _ApplicationEditScreenState();
}

class _ApplicationEditScreenState extends ConsumerState<ApplicationEditScreen> {
  late final _subject = TextEditingController(text: widget.draft.subject);
  late final _body = TextEditingController(text: widget.draft.body);
  bool _saving = false;
  bool _reviewing = false;
  String? _review;
  Object? _error;

  ApplicationDraft get _draft => ApplicationDraft(
      id: widget.draft.id, isEmail: widget.draft.isEmail, subject: _subject.text, body: _body.text, jobId: widget.draft.jobId, resumeId: widget.draft.resumeId, updatedAt: DateTime.now());

  @override
  void dispose() {
    _subject.dispose();
    _body.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      await ref.read(repositoryProvider).saveApplicationDraft(ref.read(userIdProvider) ?? '', _draft);
      ref.invalidate(applicationDraftsProvider);
      if (!mounted) return;
      toast(context, tr('Đã lưu thư.', 'Letter saved.'));
      context.pop();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _askReview() async {
    setState(() {
      _reviewing = true;
      _error = null;
    });
    try {
      final review = await ref.read(repositoryProvider).reviewApplication(_draft.content, apiLanguage);
      if (mounted) setState(() => _review = review);
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _reviewing = false);
    }
  }

  Future<void> _delete() async {
    if (!await confirm(context, title: tr('Xóa thư này?', 'Delete this letter?'), body: tr('Không lấy lại được.', 'This cannot be undone.'), action: tr('Xóa', 'Delete'))) return;
    await ref.read(repositoryProvider).deleteLocalDraft(ref.read(userIdProvider) ?? '', widget.draft.id);
    ref.invalidate(applicationDraftsProvider);
    if (mounted) context.pop();
  }

  @override
  Widget build(BuildContext context) {
    final empty = _body.text.trim().isEmpty;
    return DetailPage(
      title: widget.draft.isEmail ? tr('Email ứng tuyển', 'Application email') : tr('Thư giới thiệu', 'Cover letter'),
      actions: [
        IconButton(
          tooltip: tr('Sao chép', 'Copy'),
          icon: const Icon(Icons.copy_outlined),
          onPressed: empty
              ? null
              : () async {
                  await Clipboard.setData(ClipboardData(text: _draft.content));
                  if (context.mounted) snack(context, tr('Đã sao chép thư ứng tuyển.', 'Letter copied.'));
                },
        ),
        // The backend has no delete call; only letters kept on this phone can go.
        if (widget.draft.isLocal) IconButton(tooltip: tr('Xóa', 'Delete'), icon: const Icon(Icons.delete_outline), onPressed: _delete),
      ],
      bottom: BigButton(label: tr('Lưu', 'Save'), busy: _saving, onPressed: empty ? null : _save),
      children: [
        if (widget.draft.isEmail) LabeledField(label: tr('Tiêu đề email', 'Email subject'), controller: _subject),
        LabeledField(label: tr('Nội dung', 'Content'), controller: _body, minLines: 12, maxLines: null, keyboardType: TextInputType.multiline, onChanged: (_) => setState(() {})),
        if (widget.draft.isLocal) BodyText(tr('Thư bạn tự viết chỉ lưu trên điện thoại này.', 'Letters you write yourself stay on this phone only.'), size: 13, color: AppColors.muted),
        if (_reviewing)
          AiWaiting(tr('AI đang đọc thư…', 'AI is reading your letter…'))
        else
          BigButton(label: tr('Nhờ AI nhận xét', 'Ask AI to review'), tone: ButtonTone.secondary, onPressed: empty ? null : _askReview),
        if (_error != null) ErrorBox(error: _error!),
        if (_review != null) Section(title: tr('Nhận xét của AI', 'AI review'), children: [Markdown(_review!)]),
      ],
    );
  }
}
