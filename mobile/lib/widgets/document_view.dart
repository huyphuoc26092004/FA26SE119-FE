import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show rootBundle;
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/i18n.dart';
import '../core/theme.dart';
import '../data/models.dart';
import '../data/providers.dart';
import '../features/resumes/template_preview.dart';
import 'cv_paper.dart';
import 'kit.dart';

/// True when [bytes] is a PowerPoint file (its zip lists `ppt/` parts); otherwise it is treated as Word.
bool isPowerPointFile(List<int> bytes) => latin1.decode(bytes.length > 200000 ? bytes.sublist(bytes.length - 200000) : bytes, allowInvalid: true).contains('ppt/presentation.xml');

/// File extension for a CV document.
String documentExtension(List<int> bytes) => isPowerPointFile(bytes) ? 'pptx' : 'docx';

String? _renderer;

/// docx-preview and JSZip from the app bundle, so Word files render offline and without a CDN.
Future<String> _wordRenderer() async => _renderer ??=
    '<script>${await rootBundle.loadString('assets/js/jszip.min.js')}</script><script>${await rootBundle.loadString('assets/js/docx-preview.min.js')}</script>';

/// A self-contained page that draws a DOCX file at its real size.
Future<String> wordPage(List<int> bytes) async {
  final failed = tr('Không xem trước được tài liệu này.', 'This document cannot be previewed.');
  return '''<!DOCTYPE html><html><head><meta charset="utf-8">
<style>body{margin:0;background:#fff}.docx-wrapper{background:#fff!important;padding:0!important;display:block!important}
.docx-wrapper>section.docx{box-shadow:none!important;margin:0 0 12px 0!important}</style>
${await _wordRenderer()}</head><body><div id="doc"></div>
<script>(function(){var s=atob("${base64Encode(bytes)}");var a=new Uint8Array(s.length);for(var i=0;i<s.length;i++)a[i]=s.charCodeAt(i);
docx.renderAsync(new Blob([a]),document.getElementById("doc"),null,{inWrapper:true,breakPages:true,ignoreLastRenderedPageBreak:true,experimental:true})
.catch(function(){document.body.innerHTML='<p style="font:14px sans-serif;padding:24px;color:#555">$failed</p>';});})();</script></body></html>''';
}

/// A Word or PowerPoint document drawn as it really looks: Word in a WebView with the bundled
/// renderer, PowerPoint as the slide image the backend draws.
class DocumentView extends ConsumerStatefulWidget {
  const DocumentView({super.key, required this.bytes, this.interactive = false});
  final List<int> bytes;

  /// false: a still A4 thumbnail; true: the whole document scrolls and zooms.
  final bool interactive;

  @override
  ConsumerState<DocumentView> createState() => _DocumentViewState();
}

class _DocumentViewState extends ConsumerState<DocumentView> {
  late Future<Object> _page = _load();

  Future<Object> _load() async =>
      isPowerPointFile(widget.bytes) ? await ref.read(repositoryProvider).powerPointSlide(widget.bytes, 0) : await wordPage(widget.bytes);

  @override
  void didUpdateWidget(DocumentView old) {
    super.didUpdateWidget(old);
    if (!identical(old.bytes, widget.bytes)) _page = _load();
  }

  @override
  Widget build(BuildContext context) => FutureBuilder(
        future: _page,
        builder: (context, s) {
          if (s.hasError) return _Note(tr('Không xem trước được tài liệu.', 'Preview unavailable.'));
          final page = s.data;
          if (page == null) return const _Note(null);
          if (page is SlideImage) {
            final data = page.image.contains(',') ? page.image.substring(page.image.indexOf(',') + 1) : page.image;
            final image = Image.memory(base64Decode(data), fit: BoxFit.contain, gaplessPlayback: true);
            return widget.interactive ? InteractiveViewer(maxScale: 4, child: Center(child: image)) : ColoredBox(color: Colors.white, child: image);
          }
          return CvPaper(html: page as String, interactive: widget.interactive, scripts: true);
        },
      );
}

class _Note extends StatelessWidget {
  const _Note(this.text);
  final String? text;
  @override
  Widget build(BuildContext context) => AspectRatio(
        aspectRatio: a4Width / a4Height,
        child: ColoredBox(
          color: Colors.white,
          child: Center(
            child: text == null
                ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: AppColors.subtle))
                : Padding(padding: const EdgeInsets.all(8), child: Text(text!, textAlign: TextAlign.center, style: const TextStyle(fontSize: 11, color: AppColors.muted))),
          ),
        ),
      );
}

final _samples = <String, Future<Object>>{};

/// What a template looks like with sample content, the same way the web draws it: the Word/PowerPoint
/// file for document templates, the backend's render for Handlebars/CSS templates, else the local fill.
class TemplateThumb extends ConsumerWidget {
  const TemplateThumb({super.key, required this.template, this.interactive = false});
  final ResumeTemplate template;
  final bool interactive;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = template;
    if (!t.hasDocument && !t.serverRendered) return CvPaper(html: renderTemplateSample(t), interactive: interactive);
    final language = t.language == 'en' ? 'en' : 'vi';
    final repo = ref.read(repositoryProvider);
    final key = '${t.id}|${t.updatedAt}|$language|${t.hasDocument}';
    final load = _samples[key] ??= (t.hasDocument ? repo.documentSample(t.id, language) : repo.templateSample(t.id, language: language))
      ..catchError((Object _) {
        _samples.remove(key);
        return '';
      });
    return FutureBuilder(
      future: load,
      builder: (context, s) {
        if (s.hasError) return CvPaper(html: renderTemplateSample(t), interactive: interactive);
        final value = s.data;
        if (value == null) return const _Note(null);
        if (value is List<int>) return DocumentView(bytes: value, interactive: interactive);
        final html = value as String;
        return CvPaper(html: html.isEmpty ? renderTemplateSample(t) : html, interactive: interactive);
      },
    );
  }
}

/// Small badge for a template the current plan does not include.
class TemplateLockBadge extends StatelessWidget {
  const TemplateLockBadge({super.key, required this.template});
  final ResumeTemplate template;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        decoration: BoxDecoration(color: AppColors.ink.withValues(alpha: .82), borderRadius: BorderRadius.circular(99)),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          const Icon(Icons.lock_outline, size: 12, color: Colors.white),
          const SizedBox(width: 4),
          Text(template.tiersLabel.isEmpty ? tr('Gói trả phí', 'Paid plan') : template.tiersLabel,
              style: const TextStyle(fontSize: 11, color: Colors.white, fontWeight: FontWeight.w500)),
        ]),
      );
}

/// Note shown where a locked template is in use, with the way to upgrade.
class TemplatePlanNote extends StatelessWidget {
  const TemplatePlanNote({super.key, required this.template, this.saved = false, this.onUpgrade});
  final ResumeTemplate template;

  /// The CV already uses the template (download is blocked), rather than the person choosing it.
  final bool saved;
  final VoidCallback? onUpgrade;

  @override
  Widget build(BuildContext context) {
    final plans = template.tiersLabel.isEmpty ? tr('gói trả phí', 'a paid plan') : template.tiersLabel;
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(14), border: Border.all(color: AppColors.border)),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Icon(Icons.lock_outline, size: 18, color: AppColors.muted),
        const SizedBox(width: 10),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            BodyText(
              saved
                  ? tr('Mẫu “${template.name}” chỉ dùng với $plans. Bạn vẫn sửa được nội dung, nhưng cần nâng cấp gói hoặc đổi mẫu để xác nhận và tải CV.',
                      'The “${template.name}” template needs $plans. You can still edit, but upgrade or switch template to confirm and download.')
                  : tr('Mẫu này chỉ dùng với $plans.', 'This template needs $plans.'),
              size: 13,
            ),
            if (onUpgrade != null)
              TextButton(
                style: TextButton.styleFrom(padding: EdgeInsets.zero, minimumSize: const Size(0, 36)),
                onPressed: onUpgrade,
                child: Text(tr('Xem các gói', 'See plans')),
              ),
          ]),
        ),
      ]),
    );
  }
}
