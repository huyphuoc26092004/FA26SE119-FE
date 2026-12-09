import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_markdown_plus/flutter_markdown_plus.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/api_client.dart';
import '../core/i18n.dart';
import '../core/theme.dart';
import '../data/models.dart' show trimNumber;

/// Building blocks for the screens, ported from the web app's MobileKit:
/// rounded cards on a light canvas, pill buttons, thin bars and score rings.

class ScreenList extends StatelessWidget {
  const ScreenList({super.key, required this.children, this.onRefresh, this.bottomPadding = 24});
  final List<Widget> children;
  final Future<void> Function()? onRefresh;
  final double bottomPadding;

  @override
  Widget build(BuildContext context) {
    final list = ListView.separated(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: EdgeInsets.fromLTRB(16, 16, 16, bottomPadding),
      itemCount: children.length,
      separatorBuilder: (_, _) => const SizedBox(height: 16),
      itemBuilder: (_, i) => children[i],
    );
    if (onRefresh == null) return list;
    return RefreshIndicator(color: AppColors.brand, onRefresh: onRefresh!, child: list);
  }
}

class SectionTitle extends StatelessWidget {
  const SectionTitle(this.title, {super.key, this.action, this.onAction});
  final String title;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(left: 4, right: 4, top: 4),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.baseline,
          textBaseline: TextBaseline.alphabetic,
          children: [
            Expanded(child: Text(title, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w500))),
            if (action != null)
              GestureDetector(
                onTap: onAction,
                child: Text(action!, style: const TextStyle(fontSize: 14, color: AppColors.brand)),
              ),
          ],
        ),
      );
}

class AppCard extends StatelessWidget {
  const AppCard({super.key, required this.child, this.onTap, this.padding = const EdgeInsets.all(16), this.dark = false});
  final Widget child;
  final VoidCallback? onTap;
  final EdgeInsets padding;
  final bool dark;

  @override
  Widget build(BuildContext context) {
    final radius = BorderRadius.circular(16);
    return Material(
      color: dark ? AppColors.night : AppColors.surface,
      shape: RoundedRectangleBorder(
        borderRadius: radius,
        side: BorderSide(color: dark ? AppColors.night : AppColors.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        highlightColor: AppColors.slate100,
        splashColor: Colors.transparent,
        child: Padding(padding: padding, child: child),
      ),
    );
  }
}

enum ButtonTone { primary, secondary, danger, destructive }

class BigButton extends StatelessWidget {
  const BigButton({super.key, required this.label, this.onPressed, this.tone = ButtonTone.primary, this.icon, this.busy = false});
  final String label;
  final VoidCallback? onPressed;
  final ButtonTone tone;
  final IconData? icon;
  final bool busy;

  @override
  Widget build(BuildContext context) {
    final (bg, fg, border) = switch (tone) {
      ButtonTone.primary => (AppColors.action, Colors.white, AppColors.action),
      ButtonTone.secondary => (AppColors.surface, AppColors.ink, AppColors.ink.withValues(alpha: .25)),
      ButtonTone.danger => (AppColors.surface, AppColors.danger, const Color(0xFFF0C9C2)),
      ButtonTone.destructive => (AppColors.danger, Colors.white, AppColors.danger),
    };
    return SizedBox(
      width: double.infinity,
      height: 52,
      child: TextButton(
        onPressed: busy ? null : onPressed,
        style: TextButton.styleFrom(
          backgroundColor: bg,
          foregroundColor: fg,
          disabledBackgroundColor: bg.withValues(alpha: .5),
          disabledForegroundColor: fg.withValues(alpha: .7),
          shape: StadiumBorder(side: BorderSide(color: border)),
          textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500),
        ),
        child: busy
            ? SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: fg))
            : Row(mainAxisSize: MainAxisSize.min, children: [
                if (icon != null) ...[Icon(icon, size: 18), const SizedBox(width: 8)],
                Flexible(child: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis)),
              ]),
      ),
    );
  }
}

class Pill extends StatelessWidget {
  const Pill({super.key, required this.label, this.onTap, this.active = false});
  final String label;
  final VoidCallback? onTap;
  final bool active;

  @override
  Widget build(BuildContext context) => Material(
        color: active ? AppColors.action : AppColors.surface,
        shape: StadiumBorder(side: BorderSide(color: active ? AppColors.action : AppColors.ink.withValues(alpha: .2))),
        child: InkWell(
          customBorder: const StadiumBorder(),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
            child: Text(label, style: TextStyle(fontSize: 13, color: active ? Colors.white : AppColors.ink)),
          ),
        ),
      );
}

class PillRow extends StatelessWidget {
  const PillRow({super.key, required this.children});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(children: [
          for (final c in children) Padding(padding: const EdgeInsets.only(right: 8), child: c),
        ]),
      );
}

enum TagTone { neutral, brand, warn, danger }

class Tag extends StatelessWidget {
  const Tag(this.label, {super.key, this.tone = TagTone.neutral, this.icon});
  final String label;
  final TagTone tone;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final (bg, fg) = switch (tone) {
      TagTone.neutral => (AppColors.slate100, const Color(0xFF3F4843)),
      TagTone.brand => (AppColors.brand50, AppColors.brand700),
      TagTone.warn => (AppColors.warning50, AppColors.warning),
      TagTone.danger => (AppColors.danger50, AppColors.danger),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(99)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        if (icon != null) ...[Icon(icon, size: 12, color: fg), const SizedBox(width: 4)],
        Flexible(child: Text(label, style: TextStyle(fontSize: 12, color: fg))),
      ]),
    );
  }
}

class ScoreRing extends StatelessWidget {
  const ScoreRing({super.key, required this.value, this.size = 56});
  /// 0–100; null shows a dash.
  final num? value;
  final double size;

  @override
  Widget build(BuildContext context) => SizedBox(
        width: size,
        height: size,
        child: CustomPaint(
          painter: _RingPainter((value ?? 0).clamp(0, 100) / 100),
          child: Center(
            child: Text(value == null ? '–' : trimNumber(value!),
                style: TextStyle(fontSize: size * .27, fontWeight: FontWeight.w500, fontFeatures: const [FontFeature.tabularFigures()])),
          ),
        ),
      );
}

class _RingPainter extends CustomPainter {
  _RingPainter(this.progress);
  final double progress;

  @override
  void paint(Canvas canvas, Size size) {
    const stroke = 4.0;
    final rect = Offset.zero & size;
    final r = rect.deflate(stroke / 2);
    final track = Paint()
      ..color = AppColors.slate200
      ..style = PaintingStyle.stroke
      ..strokeWidth = stroke;
    final arc = Paint()
      ..color = AppColors.brand
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeWidth = stroke;
    canvas.drawArc(r, 0, math.pi * 2, false, track);
    if (progress > 0) canvas.drawArc(r, -math.pi / 2, math.pi * 2 * progress, false, arc);
  }

  @override
  bool shouldRepaint(_RingPainter old) => old.progress != progress;
}

class ThinBar extends StatelessWidget {
  const ThinBar({super.key, required this.value, this.dark = false});
  final num value;
  final bool dark;

  @override
  Widget build(BuildContext context) => ClipRRect(
        borderRadius: BorderRadius.circular(99),
        child: LinearProgressIndicator(
          value: (value.clamp(0, 100)) / 100,
          minHeight: 6,
          backgroundColor: dark ? Colors.white.withValues(alpha: .15) : AppColors.slate200,
          color: dark ? AppColors.mint : AppColors.brand,
        ),
      );
}

class ListGroup extends StatelessWidget {
  const ListGroup({super.key, required this.children});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Container(
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: AppColors.border),
        ),
        child: Column(children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i > 0) const Divider(),
            children[i],
          ],
        ]),
      );
}

class ListRowTile extends StatelessWidget {
  const ListRowTile({super.key, required this.icon, required this.title, this.detail, this.onTap, this.danger = false});
  final IconData icon;
  final String title;
  final String? detail;
  final VoidCallback? onTap;
  final bool danger;

  @override
  Widget build(BuildContext context) => InkWell(
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 60),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
            child: Row(children: [
              CircleAvatar(
                radius: 18,
                backgroundColor: danger ? AppColors.danger50 : AppColors.brand50,
                child: Icon(icon, size: 18, color: danger ? AppColors.danger : AppColors.brand),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(title, style: TextStyle(fontSize: 15, color: danger ? AppColors.danger : AppColors.ink)),
                  if (detail != null && detail!.isNotEmpty)
                    Text(detail!, style: const TextStyle(fontSize: 13, color: AppColors.subtle), overflow: TextOverflow.ellipsis),
                ]),
              ),
              if (!danger) const Icon(Icons.chevron_right, size: 20, color: AppColors.subtle),
            ]),
          ),
        ),
      );
}

class Skeleton extends StatelessWidget {
  const Skeleton({super.key, this.rows = 3});
  final int rows;

  @override
  Widget build(BuildContext context) => Column(children: [
        for (var i = 0; i < rows; i++)
          Container(
            height: 112,
            margin: const EdgeInsets.only(bottom: 12),
            decoration: BoxDecoration(color: AppColors.slate200.withValues(alpha: .7), borderRadius: BorderRadius.circular(16)),
          ),
      ]);
}

class EmptyBox extends StatelessWidget {
  const EmptyBox({super.key, required this.title, this.detail, this.action});
  final String title;
  final String? detail;
  final Widget? action;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 40),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: const Color(0xFFC9CEC6)),
        ),
        child: Column(children: [
          Text(title, textAlign: TextAlign.center, style: const TextStyle(fontSize: 15)),
          if (detail != null) ...[
            const SizedBox(height: 6),
            Text(detail!, textAlign: TextAlign.center, style: const TextStyle(fontSize: 14, height: 1.5, color: AppColors.muted)),
          ],
          if (action != null) ...[const SizedBox(height: 16), action!],
        ]),
      );
}

/// Error card with a retry button, used for every failed request.
class ErrorBox extends StatelessWidget {
  const ErrorBox({super.key, required this.error, this.onRetry});
  final Object error;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(color: AppColors.danger50, borderRadius: BorderRadius.circular(16)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(ApiException.from(error).message, style: const TextStyle(fontSize: 14, color: AppColors.danger)),
          if (ApiException.from(error).needsPlan)
            TextButton(
              onPressed: () => context.push('/plans'),
              style: TextButton.styleFrom(padding: EdgeInsets.zero, foregroundColor: AppColors.danger),
              child: Text(tr('Xem các gói', 'See plans')),
            )
          else if (onRetry != null)
            TextButton(
              onPressed: onRetry,
              style: TextButton.styleFrom(padding: EdgeInsets.zero, foregroundColor: AppColors.danger),
              child: Text(tr('Thử lại', 'Retry')),
            ),
        ]),
      );
}

class InfoRow extends StatelessWidget {
  const InfoRow(this.label, this.value, {super.key});
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 10),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(label, style: const TextStyle(fontSize: 14, color: AppColors.muted)),
          const SizedBox(width: 16),
          Expanded(child: Text(value, textAlign: TextAlign.right, style: const TextStyle(fontSize: 14))),
        ]),
      );
}

class Initials extends StatelessWidget {
  const Initials(this.name, {super.key, this.size = 44, this.dark = false});
  final String name;
  final double size;
  final bool dark;

  @override
  Widget build(BuildContext context) {
    final parts = name.replaceAll(RegExp(r'\(.*?\)'), '').split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    final text = parts.isEmpty ? 'U' : parts.map((p) => p[0]).toList().sublist(math.max(0, parts.length - 2)).join().toUpperCase();
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(shape: BoxShape.circle, color: dark ? AppColors.night : AppColors.brand50),
      child: Text(text,
          style: TextStyle(fontSize: size * .34, fontWeight: FontWeight.w500, color: dark ? Colors.white : AppColors.brand700)),
    );
  }
}

/// Bottom sheet with a title, a sentence and stacked buttons.
Future<T?> showActionSheet<T>(BuildContext context, {required String title, required String body, required List<Widget> actions}) {
  return showModalBottomSheet<T>(
    useRootNavigator: true,
    context: context,
    backgroundColor: AppColors.canvas,
    showDragHandle: true,
    isScrollControlled: true,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
    builder: (_) => SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(title, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w500)),
          const SizedBox(height: 8),
          Text(body, style: const TextStyle(fontSize: 14, height: 1.5, color: AppColors.muted)),
          const SizedBox(height: 20),
          for (final a in actions) Padding(padding: const EdgeInsets.only(bottom: 12), child: a),
        ]),
      ),
    ),
  );
}

enum ToastKind { success, error, warning, info }

OverlayEntry? _toastEntry;

/// Card that slides in at the top of the screen after an action.
/// Success and info hide after 3 seconds, warnings after 5; errors stay
/// until closed or replaced, so the reason and the fix can be read.
void toast(
  BuildContext context,
  String message, {
  ToastKind kind = ToastKind.success,
  String? detail,
  String? action,
  VoidCallback? onAction,
}) {
  final overlay = Overlay.maybeOf(context, rootOverlay: true);
  if (overlay == null) return;
  _toastEntry?.remove();
  _toastEntry = null;
  late final OverlayEntry entry;
  void close() {
    if (_toastEntry == entry) _toastEntry = null;
    if (entry.mounted) entry.remove();
  }

  entry = OverlayEntry(
    builder: (_) => _ToastView(
      kind: kind,
      title: message,
      detail: detail,
      action: action,
      onAction: onAction == null
          ? null
          : () {
              close();
              onAction();
            },
      onClose: close,
    ),
  );
  _toastEntry = entry;
  overlay.insert(entry);
}

/// Dark bar above the tab bar for quick actions, with an optional undo.
void snack(BuildContext context, String message, {String? undoLabel, VoidCallback? onUndo}) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(
      backgroundColor: AppColors.night,
      behavior: SnackBarBehavior.floating,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      duration: const Duration(seconds: 4),
      content: Text(message, style: const TextStyle(fontSize: 14, color: Colors.white)),
      action: onUndo == null ? null : SnackBarAction(label: undoLabel ?? tr('Hoàn tác', 'Undo'), textColor: AppColors.mint, onPressed: onUndo),
    ));
}

void showError(BuildContext context, Object error) {
  final e = ApiException.from(error);
  if (!e.needsPlan) return toast(context, e.message, kind: ToastKind.error);
  final router = GoRouter.of(context);
  toast(context, e.message, kind: ToastKind.warning, action: tr('Xem các gói', 'See plans'), onAction: () => router.push('/plans'));
}

class _ToastView extends StatefulWidget {
  const _ToastView({required this.kind, required this.title, required this.onClose, this.detail, this.action, this.onAction});
  final ToastKind kind;
  final String title;
  final String? detail;
  final String? action;
  final VoidCallback? onAction;
  final VoidCallback onClose;

  @override
  State<_ToastView> createState() => _ToastViewState();
}

class _ToastViewState extends State<_ToastView> with SingleTickerProviderStateMixin {
  late final _anim = AnimationController(vsync: this, duration: const Duration(milliseconds: 220))..forward();
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    final wait = switch (widget.kind) {
      ToastKind.error => null,
      ToastKind.warning => const Duration(seconds: 5),
      _ => const Duration(seconds: 3),
    };
    if (wait != null) _timer = Timer(wait, _hide);
  }

  Future<void> _hide() async {
    _timer?.cancel();
    if (!mounted) return;
    await _anim.reverse();
    widget.onClose();
  }

  @override
  void dispose() {
    _timer?.cancel();
    _anim.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final (color, tint, icon) = switch (widget.kind) {
      ToastKind.success => (AppColors.action, AppColors.brand50, Icons.check_rounded),
      ToastKind.error => (AppColors.danger, AppColors.danger50, Icons.priority_high_rounded),
      ToastKind.warning => (AppColors.warning, AppColors.warning50, Icons.priority_high_rounded),
      ToastKind.info => (AppColors.brand, AppColors.brand50, Icons.info_outline_rounded),
    };
    final curve = CurvedAnimation(parent: _anim, curve: Curves.easeOutCubic);
    return Positioned(
      left: 12,
      right: 12,
      top: MediaQuery.paddingOf(context).top + 8,
      child: FadeTransition(
        opacity: curve,
        child: SlideTransition(
          position: Tween(begin: const Offset(0, -.4), end: Offset.zero).animate(curve),
          child: Dismissible(
            key: const ValueKey('toast'),
            direction: DismissDirection.up,
            onDismissed: (_) => widget.onClose(),
            child: DecoratedBox(
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(16),
                boxShadow: [BoxShadow(color: AppColors.ink.withValues(alpha: .12), blurRadius: 24, offset: const Offset(0, 8))],
              ),
              child: Material(
                color: AppColors.surface,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: AppColors.border)),
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(14, 14, 4, 14),
                  child: Semantics(
                    liveRegion: true,
                    child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Container(
                        width: 32,
                        height: 32,
                        decoration: BoxDecoration(color: tint, shape: BoxShape.circle),
                        child: Icon(icon, size: 20, color: color),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Padding(
                          padding: const EdgeInsets.only(top: 5),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text(widget.title, style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w500, height: 1.35, color: AppColors.ink)),
                            if (widget.detail != null) ...[
                              const SizedBox(height: 2),
                              Text(widget.detail!, style: const TextStyle(fontSize: 13, height: 1.45, color: AppColors.muted)),
                            ],
                            if (widget.action != null)
                              GestureDetector(
                                onTap: widget.onAction,
                                child: Padding(
                                  padding: const EdgeInsets.only(top: 6, bottom: 2),
                                  child: Text(widget.action!, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: color)),
                                ),
                              ),
                          ]),
                        ),
                      ),
                      IconButton(
                        tooltip: tr('Đóng', 'Close'),
                        visualDensity: VisualDensity.compact,
                        onPressed: _hide,
                        icon: const Icon(Icons.close, size: 18, color: AppColors.muted),
                      ),
                    ]),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

String relativeDate(DateTime? d) {
  if (d == null) return '';
  final diff = DateTime.now().difference(d);
  if (diff.inDays >= 30) return '${d.day.toString().padLeft(2, '0')}/${d.month.toString().padLeft(2, '0')}/${d.year}';
  if (diff.inDays >= 1) return tr('${diff.inDays} ngày trước', '${diff.inDays}d ago');
  if (diff.inHours >= 1) return tr('${diff.inHours} giờ trước', '${diff.inHours}h ago');
  if (diff.inMinutes >= 1) return tr('${diff.inMinutes} phút trước', '${diff.inMinutes}m ago');
  return tr('Vừa xong', 'Just now');
}

String _two(int n) => n.toString().padLeft(2, '0');
String formatDate(DateTime? d) => d == null ? '' : '${_two(d.day)}/${_two(d.month)}/${d.year}';
String formatTime(DateTime d) => '${_two(d.hour)}:${_two(d.minute)}';
String formatDateTime(DateTime? d) => d == null ? '' : '${formatDate(d)} ${formatTime(d)}';

/// Loading, error with retry, or the data.
class AsyncView<T> extends StatelessWidget {
  const AsyncView({super.key, required this.value, required this.data, this.onRetry, this.skeletonRows = 3, this.loading});
  final AsyncValue<T> value;
  final Widget Function(T data) data;
  final VoidCallback? onRetry;
  final int skeletonRows;
  final Widget? loading;

  @override
  Widget build(BuildContext context) {
    if (value.isLoading && !value.hasValue) return loading ?? Skeleton(rows: skeletonRows);
    if (value.hasError && !value.isLoading) return ErrorBox(error: value.error!, onRetry: onRetry);
    return value.hasValue ? data(value.requireValue) : loading ?? Skeleton(rows: skeletonRows);
  }
}

/// A pushed screen: title, scrolling content and an optional pinned button.
class DetailPage extends StatelessWidget {
  const DetailPage({super.key, required this.title, required this.children, this.actions, this.onRefresh, this.bottom});
  final String title;
  final List<Widget> children;
  final List<Widget>? actions;
  final Future<void> Function()? onRefresh;
  final Widget? bottom;

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(title), actions: actions),
        body: ScreenList(onRefresh: onRefresh, children: children),
        bottomNavigationBar: bottom == null
            ? null
            : Container(
                decoration: const BoxDecoration(color: AppColors.canvas, border: Border(top: BorderSide(color: AppColors.border))),
                child: SafeArea(
                  top: false,
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(16, 12, 16, 12 + MediaQuery.viewInsetsOf(context).bottom),
                    child: bottom,
                  ),
                ),
              ),
      );
}

/// Text box with its label above.
class LabeledField extends StatelessWidget {
  const LabeledField({
    super.key, required this.label, this.controller, this.hint, this.helper, this.maxLines = 1, this.minLines, this.keyboardType,
    this.obscure = false, this.onChanged, this.suffix, this.maxLength, this.autofillHints, this.textInputAction, this.onSubmitted,
  });
  final String label;
  final TextEditingController? controller;
  final String? hint, helper;
  final int? maxLines, minLines, maxLength;
  final TextInputType? keyboardType;
  final bool obscure;
  final ValueChanged<String>? onChanged, onSubmitted;
  final Widget? suffix;
  final Iterable<String>? autofillHints;
  final TextInputAction? textInputAction;

  @override
  Widget build(BuildContext context) {
    final plain = obscure || keyboardType == TextInputType.emailAddress || keyboardType == TextInputType.url;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      if (label.isNotEmpty) FieldLabel(label),
      Semantics(
        label: label,
        child: TextField(
          controller: controller,
          maxLines: obscure ? 1 : maxLines,
          minLines: minLines,
          maxLength: maxLength,
          keyboardType: keyboardType,
          obscureText: obscure,
          autocorrect: !plain,
          enableSuggestions: !plain,
          textCapitalization: plain ? TextCapitalization.none : TextCapitalization.sentences,
          autofillHints: autofillHints,
          textInputAction: textInputAction,
          onChanged: onChanged,
          onSubmitted: onSubmitted,
          decoration: InputDecoration(hintText: hint, helperText: helper, helperMaxLines: 3, suffixIcon: suffix, counterText: ''),
        ),
      ),
    ]);
  }
}

class FieldLabel extends StatelessWidget {
  const FieldLabel(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(left: 4, bottom: 6),
        child: Text(text, style: const TextStyle(fontSize: 13, color: AppColors.muted)),
      );
}

/// Shows the chosen value; tapping opens a list to pick from.
class PickField extends StatelessWidget {
  const PickField({super.key, required this.label, required this.value, required this.onTap, this.placeholder, this.onClear});
  final String label;
  final String? value;
  final String? placeholder;
  final VoidCallback? onTap;
  final VoidCallback? onClear;

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        if (label.isNotEmpty) FieldLabel(label),
        Material(
          color: AppColors.surface,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: AppColors.border)),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 54),
              child: Padding(
                padding: const EdgeInsets.only(left: 16, right: 8),
                child: Row(children: [
                  Expanded(
                    child: Text(value ?? placeholder ?? tr('Chọn', 'Choose'),
                        maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 15, color: value == null ? AppColors.subtle : onTap == null ? AppColors.muted : AppColors.ink)),
                  ),
                  if (value != null && onClear != null)
                    IconButton(onPressed: onClear, tooltip: tr('Bỏ chọn', 'Clear'), icon: const Icon(Icons.close, size: 18, color: AppColors.muted))
                  else if (onTap != null)
                    const Padding(padding: EdgeInsets.all(8), child: Icon(Icons.expand_more, color: AppColors.muted)),
                ]),
              ),
            ),
          ),
        ),
      ]);
}

/// Rounded sheet that grows with its content and stays above the keyboard.
Future<T?> showAppSheet<T>(BuildContext context, {required String title, required Widget Function(BuildContext context) builder}) =>
    showModalBottomSheet<T>(
      useRootNavigator: true,
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      backgroundColor: AppColors.canvas,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (context) => Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
        child: SafeArea(
          top: false,
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w500)),
              const SizedBox(height: 16),
              builder(context),
            ]),
          ),
        ),
      ),
    );

/// Pick one item from a list; long lists get a search box.
Future<T?> pickOne<T>(
  BuildContext context, {
  required String title,
  required List<T> items,
  required String Function(T item) label,
  String? Function(T item)? detail,
  T? selected,
  String? emptyText,
}) =>
    showModalBottomSheet<T>(
      useRootNavigator: true,
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      backgroundColor: AppColors.canvas,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (_) => _PickSheet<T>(title: title, items: items, label: label, detail: detail, selected: selected, emptyText: emptyText),
    );

class _PickSheet<T> extends StatefulWidget {
  const _PickSheet({required this.title, required this.items, required this.label, this.detail, this.selected, this.emptyText});
  final String title;
  final List<T> items;
  final String Function(T) label;
  final String? Function(T)? detail;
  final T? selected;
  final String? emptyText;

  @override
  State<_PickSheet<T>> createState() => _PickSheetState<T>();
}

class _PickSheetState<T> extends State<_PickSheet<T>> {
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final q = _query.trim().toLowerCase();
    final shown = q.isEmpty
        ? widget.items
        : widget.items.where((i) => '${widget.label(i)} ${widget.detail?.call(i) ?? ''}'.toLowerCase().contains(q)).toList();
    return ConstrainedBox(
      constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * .75),
      child: Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
            child: Text(widget.title, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w500)),
          ),
          if (widget.items.length > 8)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
              child: TextField(
                autocorrect: false,
                onChanged: (v) => setState(() => _query = v),
                decoration: InputDecoration(hintText: tr('Tìm kiếm', 'Search'), prefixIcon: const Icon(Icons.search)),
              ),
            ),
          if (shown.isEmpty)
            Padding(
              padding: const EdgeInsets.all(20),
              child: Text(widget.items.isEmpty ? widget.emptyText ?? tr('Chưa có lựa chọn.', 'Nothing to choose.') : tr('Không tìm thấy.', 'No matches.'),
                  style: const TextStyle(color: AppColors.muted)),
            ),
          Flexible(
            child: ListView.separated(
              shrinkWrap: true,
              padding: const EdgeInsets.only(bottom: 24),
              itemCount: shown.length,
              separatorBuilder: (_, _) => const Divider(indent: 20, endIndent: 20),
              itemBuilder: (_, i) {
                final item = shown[i];
                final detail = widget.detail?.call(item);
                return ListTile(
                  contentPadding: const EdgeInsets.symmetric(horizontal: 20),
                  title: Text(widget.label(item), style: const TextStyle(fontSize: 15)),
                  subtitle: detail == null || detail.isEmpty ? null : Text(detail, style: const TextStyle(fontSize: 13, color: AppColors.muted)),
                  trailing: item == widget.selected ? const Icon(Icons.check, color: AppColors.action) : null,
                  onTap: () => Navigator.of(context).pop(item),
                );
              },
            ),
          ),
        ]),
      ),
    );
  }
}

/// Asks before something that cannot be undone.
Future<bool> confirm(BuildContext context, {required String title, required String body, required String action}) async =>
    await showActionSheet<bool>(context, title: title, body: body, actions: [
      Builder(builder: (c) => BigButton(label: action, tone: ButtonTone.destructive, onPressed: () => Navigator.of(c).pop(true))),
      Builder(builder: (c) => BigButton(label: tr('Huỷ', 'Cancel'), tone: ButtonTone.secondary, onPressed: () => Navigator.of(c).pop(false))),
    ]) ==
    true;

/// Opens an http(s) link in the browser.
Future<void> openLink(BuildContext context, String url) async {
  final uri = Uri.tryParse(url);
  final ok = uri != null && (uri.scheme == 'https' || uri.scheme == 'http') && await launchUrl(uri, mode: LaunchMode.externalApplication).catchError((_) => false);
  if (!ok && context.mounted) toast(context, tr('Không mở được liên kết.', 'Could not open the link.'), kind: ToastKind.error);
}

class BulletList extends StatelessWidget {
  const BulletList(this.items, {super.key, this.icon, this.color = AppColors.muted});
  final List<String> items;
  final IconData? icon;
  final Color color;

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        for (final item in items)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 4),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Padding(
                padding: EdgeInsets.only(top: icon == null ? 8 : 2),
                child: icon == null ? CircleAvatar(radius: 2.5, backgroundColor: color) : Icon(icon, size: 17, color: color),
              ),
              const SizedBox(width: 10),
              Expanded(child: Text(item, style: const TextStyle(fontSize: 14, height: 1.5))),
            ]),
          ),
      ]);
}

/// A titled card, the usual block of a detail screen.
class Section extends StatelessWidget {
  const Section({super.key, required this.title, required this.children, this.trailing});
  final String title;
  final List<Widget> children;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            Expanded(child: Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w500))),
            ?trailing,
          ]),
          const SizedBox(height: 10),
          ...children,
        ]),
      );
}

class BodyText extends StatelessWidget {
  const BodyText(this.text, {super.key, this.color = AppColors.ink, this.size = 14});
  final String text;
  final Color color;
  final double size;

  @override
  Widget build(BuildContext context) => Text(text, style: TextStyle(fontSize: size, height: 1.5, color: color));
}

/// Shown while an AI call runs: it can take a minute, so say so.
class AiWaiting extends StatelessWidget {
  const AiWaiting(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) => AppCard(
        child: Row(children: [
          const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: AppColors.action)),
          const SizedBox(width: 14),
          Expanded(child: BodyText(text, color: AppColors.muted)),
        ]),
      );
}

class Markdown extends StatelessWidget {
  const Markdown(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) => MarkdownBody(
        data: text,
        selectable: true,
        onTapLink: (_, href, _) => href == null ? null : openLink(context, href),
        styleSheet: MarkdownStyleSheet.fromTheme(Theme.of(context)).copyWith(
          p: const TextStyle(fontSize: 14, height: 1.5, color: AppColors.ink),
          listBullet: const TextStyle(fontSize: 14, color: AppColors.ink),
          a: const TextStyle(color: AppColors.action, decoration: TextDecoration.underline),
          h1: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600),
          h2: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
          h3: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
        ),
      );
}

/// One chat message; used by the assistant and support threads.
class ChatBubble extends StatelessWidget {
  const ChatBubble({super.key, required this.text, required this.mine, this.name, this.time, this.footer});
  final String text;
  final bool mine;
  final String? name;
  final DateTime? time;
  final Widget? footer;

  @override
  Widget build(BuildContext context) => Align(
        alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
        child: Container(
          constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * .82),
          margin: const EdgeInsets.only(bottom: 10),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          decoration: BoxDecoration(
            color: mine ? AppColors.action : AppColors.surface,
            border: mine ? null : Border.all(color: AppColors.border),
            borderRadius: BorderRadius.circular(18),
          ),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            if (!mine && name != null) Text(name!, style: const TextStyle(fontSize: 12, color: AppColors.brand)),
            if (mine)
              SelectableText(text, style: const TextStyle(fontSize: 14, height: 1.45, color: Colors.white))
            else
              Markdown(text),
            if (time != null) ...[
              const SizedBox(height: 2),
              Text(relativeDate(time),
                  style: TextStyle(fontSize: 11, color: mine ? Colors.white.withValues(alpha: .6) : AppColors.subtle)),
            ],
            ?footer,
          ]),
        ),
      );
}

/// Text box with a send button, pinned above the keyboard.
class ChatComposer extends StatelessWidget {
  const ChatComposer({super.key, required this.controller, required this.onSend, required this.hint, this.sending = false});
  final TextEditingController controller;
  final VoidCallback onSend;
  final String hint;
  final bool sending;

  @override
  Widget build(BuildContext context) => Container(
        decoration: const BoxDecoration(color: AppColors.canvas, border: Border(top: BorderSide(color: AppColors.border))),
        padding: const EdgeInsets.fromLTRB(12, 8, 8, 8),
        child: SafeArea(
          top: false,
          child: Row(children: [
            Expanded(
              child: TextField(
                controller: controller,
                minLines: 1,
                maxLines: 4,
                decoration: InputDecoration(hintText: hint, contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12)),
              ),
            ),
            const SizedBox(width: 8),
            IconButton.filled(
              tooltip: tr('Gửi', 'Send'),
              style: IconButton.styleFrom(backgroundColor: AppColors.action),
              onPressed: sending ? null : onSend,
              icon: sending
                  ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                  : const Icon(Icons.arrow_upward, color: Colors.white),
            ),
          ]),
        ),
      );
}
