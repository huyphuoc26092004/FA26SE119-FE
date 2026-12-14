import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../data/repository.dart';
import '../../widgets/kit.dart';
import 'template_picker_screen.dart';

(String, TagTone) resumeStatus(Resume cv) => switch (cv.status) {
      'READY' => (tr('Đã xác nhận', 'Confirmed'), TagTone.brand),
      'REVIEW_REQUIRED' => (tr('Chờ bạn xác nhận', 'Needs your review'), TagTone.warn),
      'INVALID' => (tr('Cần sửa', 'Needs fixing'), TagTone.danger),
      'PARSING' => (tr('Đang đọc', 'Reading'), TagTone.neutral),
      _ => (tr('Bản nháp', 'Draft'), TagTone.neutral),
    };

class ResumesScreen extends ConsumerStatefulWidget {
  const ResumesScreen({super.key});
  @override
  ConsumerState<ResumesScreen> createState() => _ResumesScreenState();
}

class _ResumesScreenState extends ConsumerState<ResumesScreen> {
  bool _uploading = false;
  Object? _error;

  Future<void> _upload() async {
    final files = await FilePicker.pickFiles(type: FileType.custom, allowedExtensions: const ['pdf', 'docx', 'txt', 'png', 'jpg', 'jpeg']);
    final file = files.firstOrNull;
    if (file == null || !mounted) return;
    setState(() {
      _uploading = true;
      _error = null;
    });
    try {
      final bytes = await file.readAsBytes();
      if (bytes.length > 10 * 1024 * 1024) {
        if (mounted) toast(context, tr('Tệp lớn hơn 10 MB.', 'The file is over 10 MB.'), kind: ToastKind.error, detail: tr('Hãy chọn tệp nhỏ hơn.', 'Choose a smaller one.'));
        return;
      }
      final cv = await ref.read(repositoryProvider).uploadResume(bytes: bytes, fileName: file.name, language: apiLanguage);
      resumesChanged(ref, cv.id);
      if (!mounted) return;
      toast(context, tr('Đã tải CV lên', 'CV uploaded'), detail: tr('Kiểm tra lại thông tin rồi xác nhận CV.', 'Check the details, then confirm the CV.'));
      await context.push('/resumes/${cv.id}/edit');
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  @override
  Widget build(BuildContext context) => ScreenList(
        onRefresh: () => ref.refresh(resumesProvider.future),
        children: [
          if (_uploading)
            AiWaiting(tr('AI đang đọc CV của bạn, có thể mất một phút.', 'AI is reading your CV. This can take a minute.'))
          else ...[
            if (_error != null) ...[
              ErrorBox(error: _error!),
              TextButton(onPressed: () => context.push('/account/profile'), child: Text(tr('Xem hồ sơ cá nhân', 'View personal profile'))),
            ],
            BigButton(label: tr('Tải CV lên', 'Upload a CV'), icon: Icons.upload_file_outlined, onPressed: _upload),
            BigButton(label: tr('Tự tạo CV mới', 'Create a new CV'), tone: ButtonTone.secondary, onPressed: () async {
              // Choose how the CV looks first, as on the web, then fill it in.
              final picked = await pickResumeTemplate(context, allowSkip: true);
              if (picked == null || !context.mounted) return;
              context.push(picked.id.isEmpty ? '/resumes/new' : '/resumes/new?template=${Uri.encodeQueryComponent(picked.id)}');
            }),
            Center(child: BodyText(tr('PDF, DOCX, TXT hoặc ảnh, tối đa 10 MB', 'PDF, DOCX, TXT or image, up to 10 MB'), size: 13, color: AppColors.muted)),
          ],
          AsyncView(
            value: ref.watch(resumesProvider),
            onRetry: () => ref.invalidate(resumesProvider),
            data: (list) => list.isEmpty
                ? EmptyBox(title: tr('Bạn chưa có CV nào.', 'You have no CV yet.'), detail: tr('CV đã xác nhận được dùng để gợi ý việc, chấm ATS và đặt lịch tư vấn.', 'A confirmed CV is used for job suggestions, ATS scores and consultations.'))
                : Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    for (final cv in list)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: AppCard(
                          onTap: () => context.push('/resumes/${cv.id}'),
                          child: Row(children: [
                            Expanded(
                              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                Text(cv.name, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w500)),
                                const SizedBox(height: 8),
                                Wrap(spacing: 6, runSpacing: 6, children: [
                                  Tag(resumeStatus(cv).$1, tone: resumeStatus(cv).$2),
                                  if (cv.isPrimary) Tag(tr('CV chính', 'Primary')),
                                ]),
                                const SizedBox(height: 8),
                                BodyText(tr('Cập nhật ${relativeDate(cv.updatedAt).toLowerCase()}', 'Updated ${relativeDate(cv.updatedAt).toLowerCase()}'), size: 13, color: AppColors.muted),
                              ]),
                            ),
                            const Icon(Icons.chevron_right, color: AppColors.subtle),
                          ]),
                        ),
                      ),
                  ]),
          ),
        ],
      );
}
