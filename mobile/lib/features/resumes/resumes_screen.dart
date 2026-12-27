import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../data/repository.dart';
import '../../data/text_search.dart';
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

enum _CvSort { updated, name, ats }

class _ResumesScreenState extends ConsumerState<ResumesScreen> {
  bool _uploading = false;
  Object? _error;
  final _search = TextEditingController();
  String _status = '';
  _CvSort _sort = _CvSort.updated;

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  /// Same search as the jobs list: accents ignored, title and position weigh most.
  List<Resume> _visible(List<Resume> all) {
    var list = all.where((cv) => _status.isEmpty || cv.status == _status).toList();
    list = rankBm25<Resume>(list, _search.text, [
      SearchField((cv) => cv.name, weight: 3),
      SearchField((cv) => cv.position, weight: 2),
      SearchField((cv) => cv.skills.join(' '), weight: 1.5),
      SearchField((cv) => '${cv.fullName} ${cv.location} ${cv.summary}'),
    ]);
    if (_search.text.trim().isNotEmpty && _sort == _CvSort.updated) return list;
    switch (_sort) {
      case _CvSort.updated:
        list.sort((a, b) => (b.updatedAt ?? DateTime(0)).compareTo(a.updatedAt ?? DateTime(0)));
      case _CvSort.name:
        list.sort((a, b) => foldText(a.name).compareTo(foldText(b.name)));
      case _CvSort.ats:
        list.sort((a, b) => (b.atsScore ?? -1).compareTo(a.atsScore ?? -1));
    }
    // The primary CV stays on top unless the person searches.
    if (_search.text.trim().isEmpty) list.sort((a, b) => (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0));
    return list;
  }

  Widget _tools(List<Resume> all, int shown) {
    final statuses = {for (final cv in all) cv.status};
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      TextField(
        controller: _search,
        autocorrect: false,
        textInputAction: TextInputAction.search,
        onChanged: (_) => setState(() {}),
        decoration: InputDecoration(
          hintText: tr('Tên CV, vị trí, kỹ năng', 'CV name, role, skill'),
          prefixIcon: const Icon(Icons.search, size: 20),
          contentPadding: const EdgeInsets.symmetric(vertical: 12),
          suffixIcon: _search.text.isEmpty
              ? null
              : IconButton(tooltip: tr('Xóa', 'Clear'), icon: const Icon(Icons.close, size: 18), onPressed: () => setState(_search.clear)),
        ),
      ),
      const SizedBox(height: 10),
      SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(children: [
          Pill(label: tr('Tất cả', 'All'), active: _status.isEmpty, onTap: () => setState(() => _status = '')),
          for (final st in const ['READY', 'REVIEW_REQUIRED', 'DRAFT', 'INVALID'])
            if (statuses.contains(st)) ...[
              const SizedBox(width: 8),
              Pill(label: resumeStatus(Resume(status: st)).$1, active: _status == st, onTap: () => setState(() => _status = st)),
            ],
        ]),
      ),
      const SizedBox(height: 4),
      Row(children: [
        Expanded(child: BodyText(tr('$shown CV', '$shown CVs'), size: 13, color: AppColors.muted)),
        PopupMenuButton<_CvSort>(
          initialValue: _sort,
          onSelected: (v) => setState(() => _sort = v),
          itemBuilder: (_) => [
            PopupMenuItem(value: _CvSort.updated, child: Text(tr('Cập nhật gần nhất', 'Recently updated'))),
            PopupMenuItem(value: _CvSort.name, child: Text(tr('Tên A–Z', 'Name A–Z'))),
            PopupMenuItem(value: _CvSort.ats, child: Text(tr('Điểm CV cao nhất', 'Highest CV score'))),
          ],
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 10),
            child: Row(mainAxisSize: MainAxisSize.min, children: [
              const Icon(Icons.swap_vert, size: 18),
              const SizedBox(width: 4),
              Text(switch (_sort) {
                _CvSort.updated => tr('Cập nhật gần nhất', 'Recently updated'),
                _CvSort.name => tr('Tên A–Z', 'Name A–Z'),
                _CvSort.ats => tr('Điểm CV cao nhất', 'Highest CV score'),
              }, style: const TextStyle(fontSize: 13)),
            ]),
          ),
        ),
      ]),
    ]);
  }

  Future<void> _upload() async {
    final files = await FilePicker.pickFiles(type: FileType.custom, allowedExtensions: const ['pdf', 'docx', 'pptx', 'txt', 'png', 'jpg', 'jpeg']);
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
            BigButton(
              label: tr('Tạo CV theo JD bằng AI', 'AI CV for a job description'),
              icon: Icons.auto_awesome_outlined,
              tone: ButtonTone.secondary,
              onPressed: () => context.push('/resumes/from-jd'),
            ),
            Center(child: BodyText(tr('PDF, DOCX, PPTX, TXT hoặc ảnh, tối đa 10 MB', 'PDF, DOCX, PPTX, TXT or image, up to 10 MB'), size: 13, color: AppColors.muted)),
          ],
          AsyncView(
            value: ref.watch(resumesProvider),
            onRetry: () => ref.invalidate(resumesProvider),
            data: (all) => all.isEmpty
                ? EmptyBox(title: tr('Bạn chưa có CV nào.', 'You have no CV yet.'), detail: tr('CV đã xác nhận được dùng để gợi ý việc, chấm ATS và đặt lịch tư vấn.', 'A confirmed CV is used for job suggestions, ATS scores and consultations.'))
                : Builder(builder: (context) {
                    final list = _visible(all);
                    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    if (all.length > 1) ...[_tools(all, list.length), const SizedBox(height: 8)],
                    if (list.isEmpty)
                      EmptyBox(
                        title: tr('Không có CV nào khớp.', 'No CV matches.'),
                        action: TextButton(onPressed: () => setState(() {
                          _search.clear();
                          _status = '';
                        }), child: Text(tr('Bỏ tìm kiếm và bộ lọc', 'Clear search and filters'))),
                      ),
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
                                  if (cv.atsScore != null) Tag(tr('Điểm CV ${cv.atsScore}', 'CV score ${cv.atsScore}')),
                                ]),
                                if (cv.position.isNotEmpty) ...[const SizedBox(height: 6), BodyText(cv.position, size: 13)],
                                const SizedBox(height: 6),
                                BodyText(tr('Cập nhật ${formatDate(cv.updatedAt)}', 'Updated ${formatDate(cv.updatedAt)}'), size: 13, color: AppColors.muted),
                              ]),
                            ),
                            const Icon(Icons.chevron_right, color: AppColors.subtle),
                          ]),
                        ),
                      ),
                  ]);
                  }),
          ),
        ],
      );
}
