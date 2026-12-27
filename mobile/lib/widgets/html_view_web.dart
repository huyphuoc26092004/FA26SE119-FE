import 'dart:js_interop';

import 'package:flutter/widgets.dart';
import 'package:web/web.dart' as web;

/// Web build: the same HTML in a sandboxed iframe (no scripts), like the web app.
class HtmlView extends StatelessWidget {
  const HtmlView({super.key, required this.document, this.interactive = false, this.scripts = false});
  final String document;
  final bool interactive;
  final bool scripts;

  @override
  Widget build(BuildContext context) => HtmlElementView.fromTagName(
        tagName: 'iframe',
        isVisible: true,
        onElementCreated: (element) {
          final frame = element as web.HTMLIFrameElement;
          frame.setAttribute('sandbox', scripts ? 'allow-scripts' : '');
          frame.style
            ..border = '0'
            ..width = '100%'
            ..height = '100%'
            ..background = '#ffffff'
            ..pointerEvents = interactive ? 'auto' : 'none';
          frame.srcdoc = document.toJS;
        },
      );
}
