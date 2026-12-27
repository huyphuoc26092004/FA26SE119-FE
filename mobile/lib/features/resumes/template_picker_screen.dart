import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import 'package:go_router/go_router.dart';

import '../../widgets/document_view.dart';
import '../../widgets/kit.dart';
import 'template_preview.dart';

/// Opens the template gallery. Resolves to the chosen template, or null when the
/// user goes back without choosing.
///
/// [templates] limits the gallery to a given list (e.g. templates recommended for a JD); by default it
/// shows every template with the plan lock of each.
Future<ResumeTemplate?> pickResumeTemplate(BuildContext context, {String? selectedId, bool allowSkip = false, List<ResumeTemplate>? templates, String? title}) =>
    Navigator.of(context, rootNavigator: true).push<ResumeTemplate>(
      MaterialPageRoute(builder: (_) => TemplatePickerScreen(selectedId: selectedId, allowSkip: allowSkip, templates: templates, title: title)),
    );

/// Sentinel returned when the user skips choosing (keeps the default template).
final skippedTemplate = ResumeTemplate.fromJson(const {'id': ''});

/// Grid of every template drawn as a real page with sample content.
class TemplatePickerScreen extends ConsumerStatefulWidget {
  const TemplatePickerScreen({super.key, this.selectedId, this.allowSkip = false, this.templates, this.title});
  final String? selectedId;
  final bool allowSkip;
  final List<ResumeTemplate>? templates;
  final String? title;

  @override
  ConsumerState<TemplatePickerScreen> createState() => _TemplatePickerScreenState();
}

class _TemplatePickerScreenState extends ConsumerState<TemplatePickerScreen> {
  String _language = 'all';

  Future<void> _open(List<ResumeTemplate> shown, int index) async {
    final picked = await Navigator.of(context).push<ResumeTemplate>(
      MaterialPageRoute(builder: (_) => TemplatePreviewScreen(templates: shown, initialIndex: index, selectedId: widget.selectedId)),
    );
    if (picked != null && mounted) Navigator.of(context).pop(picked);
  }

  @override
  Widget build(BuildContext context) {
    final given = widget.templates;
    final value = given == null ? ref.watch(resumeTemplatesProvider) : AsyncValue.data(given);
    return Scaffold(
      appBar: AppBar(title: Text(widget.title ?? tr('Chọn mẫu CV', 'Choose a CV template'))),
      bottomNavigationBar: widget.allowSkip
          ? SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
                child: TextButton(
                  onPressed: () => Navigator.of(context).pop(skippedTemplate),
                  child: Text(tr('Bỏ qua, dùng mẫu mặc định', 'Skip, use the default template'), style: const TextStyle(color: AppColors.muted)),
                ),
              ),
            )
          : null,
      body: value.when(
        loading: () => const Padding(padding: EdgeInsets.all(16), child: Skeleton(rows: 4)),
        error: (e, _) => Padding(padding: const EdgeInsets.all(16), child: ErrorBox(error: e, onRetry: () => ref.invalidate(resumeTemplatesProvider))),
        data: (all) {
          if (all.isEmpty) {
            return Padding(
              padding: const EdgeInsets.all(16),
              child: EmptyBox(title: tr('Chưa có mẫu CV nào.', 'No CV templates yet.'), detail: tr('CV sẽ dùng mẫu mặc định.', 'Your CV will use the default template.')),
            );
          }
          final languages = all.expand((t) => t.language == 'both' ? const ['vi', 'en'] : [t.language]).toSet();
          final shown = _language == 'all' ? all : all.where((t) => t.fitsLanguage(_language)).toList();
          return CustomScrollView(slivers: [
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 4),
              sliver: SliverToBoxAdapter(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(tr('Chạm vào một mẫu để xem to và kéo xem hết trang.', 'Tap a template to see it full size.'),
                      style: const TextStyle(fontSize: 14, color: AppColors.muted, height: 1.45)),
                  if (languages.length > 1) ...[
                    const SizedBox(height: 14),
                    PillRow(children: [
                      for (final (key, label) in [('all', tr('Tất cả', 'All')), ('vi', 'Tiếng Việt'), ('en', 'English')])
                        Pill(label: label, active: _language == key, onTap: () => setState(() => _language = key)),
                    ]),
                  ],
                  const SizedBox(height: 4),
                ]),
              ),
            ),
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
              sliver: SliverLayoutBuilder(builder: (context, constraints) {
                const gap = 14.0;
                final columns = constraints.crossAxisExtent >= 560 ? 3 : 2;
                final cellWidth = (constraints.crossAxisExtent - gap * (columns - 1)) / columns;
                return SliverGrid(
                  gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: columns,
                    crossAxisSpacing: gap,
                    mainAxisSpacing: 20,
                    mainAxisExtent: cellWidth * a4Height / a4Width + 52,
                  ),
                  delegate: SliverChildBuilderDelegate(
                    (_, i) => _TemplateCard(template: shown[i], selected: shown[i].id == widget.selectedId, onTap: () => _open(shown, i)),
                    childCount: shown.length,
                  ),
                );
              }),
            ),
          ]);
        },
      ),
    );
  }
}

/// Language and kind under a template name, e.g. "Tiếng Việt · Word".
String _meta(ResumeTemplate t) => [
      switch (t.language) { 'en' => 'English', 'both' => tr('Việt / Anh', 'VI / EN'), _ => 'Tiếng Việt' },
      if (t.hasDocument) tr('Tài liệu Word/PowerPoint', 'Word/PowerPoint'),
      if ((t.careerMatch ?? 0) > 0) tr('Hợp ngành nghề', 'Fits the role'),
    ].join(' · ');

class _TemplateCard extends StatelessWidget {
  const _TemplateCard({required this.template, required this.selected, required this.onTap});
  final ResumeTemplate template;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        label: template.name,
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: onTap,
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Stack(children: [
              Container(
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: selected ? AppColors.action : AppColors.border, width: selected ? 2 : 1),
                ),
                padding: EdgeInsets.all(selected ? 1 : 2),
                child: ClipRRect(borderRadius: BorderRadius.circular(8), child: AspectRatio(aspectRatio: a4Width / a4Height, child: IgnorePointer(child: TemplateThumb(template: template)))),
              ),
              if (!template.canUse) Positioned(left: 8, top: 8, child: TemplateLockBadge(template: template)),
              if (selected)
                Positioned(
                  top: 8,
                  right: 8,
                  child: Container(
                    padding: const EdgeInsets.all(4),
                    decoration: const BoxDecoration(color: AppColors.action, shape: BoxShape.circle),
                    child: const Icon(Icons.check, size: 14, color: Colors.white),
                  ),
                ),
            ]),
            const SizedBox(height: 8),
            Text(template.name.isEmpty ? tr('Mẫu chưa đặt tên', 'Untitled template') : template.name,
                maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500)),
            const SizedBox(height: 2),
            Text(_meta(template), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: AppColors.muted)),
          ]),
        ),
      );
}

/// One template at full width; the page scrolls and pinch-zooms. Arrows step
/// through the other templates without going back to the grid.
class TemplatePreviewScreen extends StatefulWidget {
  const TemplatePreviewScreen({super.key, required this.templates, required this.initialIndex, this.selectedId});
  final List<ResumeTemplate> templates;
  final int initialIndex;
  final String? selectedId;

  @override
  State<TemplatePreviewScreen> createState() => _TemplatePreviewScreenState();
}

class _TemplatePreviewScreenState extends State<TemplatePreviewScreen> {
  late int _index = widget.initialIndex;

  void _step(int by) => setState(() => _index = (_index + by).clamp(0, widget.templates.length - 1));

  @override
  Widget build(BuildContext context) {
    final t = widget.templates[_index];
    final count = widget.templates.length;
    final current = t.id == widget.selectedId;
    return Scaffold(
      backgroundColor: AppColors.slate100,
      appBar: AppBar(
        title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(t.name.isEmpty ? tr('Mẫu chưa đặt tên', 'Untitled template') : t.name, maxLines: 1, overflow: TextOverflow.ellipsis),
          Text('${_index + 1} / $count · ${_meta(t)}', style: const TextStyle(fontSize: 12, color: AppColors.muted)),
        ]),
      ),
      body: Column(children: [
        if (t.description.trim().isNotEmpty)
          Container(
            width: double.infinity,
            color: AppColors.canvas,
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
            child: Text(t.description.trim(), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, color: AppColors.muted)),
          ),
        Expanded(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(10, 10, 10, 0),
            child: DecoratedBox(
              decoration: BoxDecoration(color: Colors.white, border: Border.all(color: AppColors.border)),
              child: TemplateThumb(key: ValueKey(t.id), template: t, interactive: true),
            ),
          ),
        ),
        if (!t.canUse)
          Padding(
            padding: const EdgeInsets.fromLTRB(10, 10, 10, 0),
            child: TemplatePlanNote(template: t, onUpgrade: () => context.push('/plans')),
          ),
      ]),
      bottomNavigationBar: Container(
        decoration: const BoxDecoration(color: AppColors.canvas, border: Border(top: BorderSide(color: AppColors.border))),
        child: SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(8, 10, 8, 10),
            child: Row(children: [
              IconButton(
                tooltip: tr('Mẫu trước', 'Previous template'),
                onPressed: _index > 0 ? () => _step(-1) : null,
                icon: const Icon(Icons.chevron_left),
              ),
              Expanded(
                child: BigButton(
                  label: current
                      ? tr('Đang dùng mẫu này', 'Current template')
                      : t.canUse ? tr('Dùng mẫu này', 'Use this template') : tr('Cần nâng cấp gói', 'Upgrade needed'),
                  icon: current ? Icons.check : t.canUse ? null : Icons.lock_outline,
                  onPressed: current || t.canUse ? () => Navigator.of(context).pop(t) : null,
                ),
              ),
              IconButton(
                tooltip: tr('Mẫu sau', 'Next template'),
                onPressed: _index < count - 1 ? () => _step(1) : null,
                icon: const Icon(Icons.chevron_right),
              ),
            ]),
          ),
        ),
      ),
    );
  }
}
