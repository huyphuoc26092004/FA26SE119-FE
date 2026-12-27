import 'package:flutter/material.dart';

import '../features/resumes/template_preview.dart';
import 'html_view_io.dart' if (dart.library.js_interop) 'html_view_web.dart';

/// One CV page drawn from template HTML, scaled to the available width.
///
/// [interactive] false: a still thumbnail (taps go to the parent, no scrolling).
/// [interactive] true: the whole document scrolls and can be pinch-zoomed.
class CvPaper extends StatelessWidget {
  const CvPaper({super.key, required this.html, this.interactive = false, this.scripts = false});

  /// Template HTML already filled with content.
  final String html;
  final bool interactive;

  /// The page draws itself with its own scripts (Word documents).
  final bool scripts;

  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, box) {
        final width = box.maxWidth;
        if (!width.isFinite || width <= 0) return const SizedBox.shrink();
        final doc = fitToWidth(html, width);
        final view = HtmlView(key: ValueKey(doc.hashCode), document: doc, interactive: interactive, scripts: scripts);
        if (interactive) return view;
        return ClipRect(
          child: AspectRatio(
            aspectRatio: a4Width / a4Height,
            child: IgnorePointer(child: ColoredBox(color: Colors.white, child: view)),
          ),
        );
      });
}
