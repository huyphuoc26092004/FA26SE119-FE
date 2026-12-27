import 'dart:io';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';

import '../../core/api_client.dart';
import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../widgets/cv_paper.dart';
import '../../widgets/document_view.dart';
import '../../widgets/kit.dart';
import 'template_preview.dart';

const _mimes = {
  'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

String _safeName(String name) {
  final clean = name.replaceAll(RegExp(r'[\\/:*?"<>|]'), ' ').trim();
  return clean.isEmpty ? 'CV' : clean;
}

/// Downloads the CV's Word/PowerPoint document and opens it in an app on the phone (Word, Google Docs,
/// WPS…), where the person edits it directly. Returns the file extension (docx or pptx).
Future<String> openResumeDocument(WidgetRef ref, Resume cv) async {
  final bytes = await ref.read(repositoryProvider).resumeDocument(cv.id);
  final ext = documentExtension(bytes);
  final file = File('${(await getTemporaryDirectory()).path}/${_safeName(cv.name)}.$ext');
  await file.writeAsBytes(bytes, flush: true);
  final opened = await OpenFilex.open(file.path, type: _mimes[ext]);
  if (opened.type != ResultType.done) {
    throw ApiException(ext == 'pptx'
        ? tr('Điện thoại chưa có ứng dụng mở PowerPoint. Hãy cài PowerPoint hoặc Google Trang trình bày.', 'No app on this phone opens PowerPoint files.')
        : tr('Điện thoại chưa có ứng dụng mở Word. Hãy cài Microsoft Word, Google Tài liệu hoặc WPS Office.', 'No app on this phone opens Word files.'));
  }
  return ext;
}

/// Picks the edited document and saves it as the CV's document. Returns false when nothing was picked.
Future<bool> uploadEditedDocument(WidgetRef ref, Resume cv) async {
  final files = await FilePicker.pickFiles(type: FileType.custom, allowedExtensions: const ['docx', 'pptx']);
  final file = files.firstOrNull;
  if (file == null) return false;
  final bytes = await file.readAsBytes();
  if (bytes.length > 10 * 1024 * 1024) throw ApiException(tr('Tệp lớn hơn 10 MB.', 'The file is over 10 MB.'));
  await ref.read(repositoryProvider).saveResumeDocument(cv.id, bytes, '${_safeName(cv.name)}.${documentExtension(bytes)}');
  ref.invalidate(resumeProvider(cv.id));
  ref.invalidate(resumeDocumentProvider(cv.id));
  ref.invalidate(resumePreviewProvider(cv.id));
  ref.invalidate(resumesProvider);
  return true;
}

/// The CV's document as last saved.
final resumeDocumentProvider = FutureProvider.autoDispose.family<List<int>, String>((ref, id) => ref.watch(repositoryProvider).resumeDocument(id));

/// The CV drawn with its own template by the backend.
final resumePreviewProvider = FutureProvider.autoDispose.family<String, String>((ref, id) => ref.watch(repositoryProvider).resumePreview(id));

/// The saved CV as it looks: its Word/PowerPoint document, or its template filled by the backend.
class ResumeLook extends ConsumerWidget {
  const ResumeLook({super.key, required this.cv, this.interactive = false});
  final Resume cv;
  final bool interactive;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (cv.hasDocument) {
      return ref.watch(resumeDocumentProvider(cv.id)).when(
            data: (bytes) => DocumentView(bytes: bytes, interactive: interactive),
            loading: _loading,
            error: (_, _) => _failed(),
          );
    }
    return ref.watch(resumePreviewProvider(cv.id)).when(
          data: (html) => html.isEmpty ? _failed() : CvPaper(html: html, interactive: interactive),
          loading: _loading,
          error: (_, _) => _failed(),
        );
  }

  static Widget _loading() => const AspectRatio(
        aspectRatio: a4Width / a4Height,
        child: ColoredBox(color: Colors.white, child: Center(child: SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: AppColors.subtle)))),
      );

  static Widget _failed() => AspectRatio(
        aspectRatio: a4Width / a4Height,
        child: ColoredBox(
          color: Colors.white,
          child: Center(child: Text(tr('Chưa xem trước được CV.', 'Preview unavailable.'), style: const TextStyle(fontSize: 12, color: AppColors.muted))),
        ),
      );
}

/// Thumbnail of the saved CV; tapping opens it full screen.
class ResumeLookCard extends StatelessWidget {
  const ResumeLookCard({super.key, required this.cv});
  final Resume cv;

  @override
  Widget build(BuildContext context) => Section(
        title: tr('Bản xem trước', 'Preview'),
        children: [
          GestureDetector(
            onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => _LookScreen(cv: cv))),
            child: Center(
              child: Container(
                width: 220,
                decoration: BoxDecoration(color: Colors.white, border: Border.all(color: AppColors.border), borderRadius: BorderRadius.circular(8)),
                clipBehavior: Clip.antiAlias,
                child: IgnorePointer(child: ResumeLook(cv: cv)),
              ),
            ),
          ),
          const SizedBox(height: 8),
          Center(child: BodyText(tr('Chạm để xem cả trang', 'Tap to see the full page'), size: 13, color: AppColors.muted)),
        ],
      );
}

class _LookScreen extends StatelessWidget {
  const _LookScreen({required this.cv});
  final Resume cv;
  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: AppColors.slate100,
        appBar: AppBar(title: Text(cv.name, maxLines: 1, overflow: TextOverflow.ellipsis)),
        body: Padding(
          padding: const EdgeInsets.fromLTRB(10, 10, 10, 0),
          child: DecoratedBox(
            decoration: BoxDecoration(color: Colors.white, border: Border.all(color: AppColors.border)),
            child: ResumeLook(cv: cv, interactive: true),
          ),
        ),
      );
}

/// Steps for editing the CV on its own Word/PowerPoint document from the phone.
class DocumentEditSheet extends ConsumerStatefulWidget {
  const DocumentEditSheet({super.key, required this.cv, required this.onForm});
  final Resume cv;

  /// Opens the regular CV form instead.
  final VoidCallback onForm;

  @override
  ConsumerState<DocumentEditSheet> createState() => _DocumentEditSheetState();
}

class _DocumentEditSheetState extends ConsumerState<DocumentEditSheet> {
  bool _busy = false;
  bool _opened = false;

  Future<void> _run(Future<void> Function() work) async {
    setState(() => _busy = true);
    try {
      await work();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        BodyText(tr(
          'Mở CV bằng Word (hoặc Google Tài liệu, WPS) trên điện thoại, sửa trực tiếp và lưu tệp. Sau đó tải bản đã sửa lên để cập nhật CV.',
          'Open the CV in Word (or Google Docs, WPS) on your phone, edit it directly and save the file. Then upload the edited copy to update the CV.',
        )),
        const SizedBox(height: 16),
        BigButton(
          label: tr('1. Mở tài liệu để sửa', '1. Open the document'),
          icon: Icons.open_in_new,
          busy: _busy && !_opened,
          onPressed: _busy
              ? null
              : () => _run(() async {
                    await openResumeDocument(ref, widget.cv);
                    if (mounted) setState(() => _opened = true);
                  }),
        ),
        const SizedBox(height: 10),
        BigButton(
          label: tr('2. Tải lên bản đã sửa', '2. Upload the edited copy'),
          icon: Icons.upload_file_outlined,
          tone: ButtonTone.secondary,
          busy: _busy && _opened,
          onPressed: _busy
              ? null
              : () => _run(() async {
                    final saved = await uploadEditedDocument(ref, widget.cv);
                    if (!saved || !context.mounted) return;
                    Navigator.of(context).pop();
                    toast(context, tr('Đã cập nhật CV từ tài liệu đã sửa.', 'CV updated from the edited document.'));
                  }),
        ),
        const SizedBox(height: 6),
        BodyText(tr('Giữ đúng định dạng: tài liệu Word vẫn lưu thành .docx.', 'Keep the format: a Word document stays .docx.'), size: 12, color: AppColors.muted),
        const SizedBox(height: 10),
        TextButton(
          onPressed: _busy
              ? null
              : () {
                  Navigator.of(context).pop();
                  widget.onForm();
                },
          child: Text(tr('Sửa bằng biểu mẫu', 'Edit with the form')),
        ),
      ]);
}
