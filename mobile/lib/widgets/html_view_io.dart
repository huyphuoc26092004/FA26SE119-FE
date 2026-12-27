import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

/// Shows a self-contained HTML document in a native WebView (Android / iOS).
class HtmlView extends StatefulWidget {
  const HtmlView({super.key, required this.document, this.interactive = false, this.scripts = false});
  final String document;
  final bool interactive;

  /// Runs the page's own scripts (the bundled Word renderer). Templates stay script-free.
  final bool scripts;

  @override
  State<HtmlView> createState() => _HtmlViewState();
}

class _HtmlViewState extends State<HtmlView> {
  late final WebViewController _web = WebViewController()
    ..setJavaScriptMode(widget.scripts ? JavaScriptMode.unrestricted : JavaScriptMode.disabled)
    ..setBackgroundColor(Colors.white)
    // Templates are static; links inside them must not navigate away from the preview.
    ..setNavigationDelegate(NavigationDelegate(onNavigationRequest: (r) => r.url.startsWith('about:') || r.url.startsWith('data:') ? NavigationDecision.navigate : NavigationDecision.prevent))
    ..enableZoom(widget.interactive)
    ..loadHtmlString(widget.document);

  @override
  void didUpdateWidget(HtmlView old) {
    super.didUpdateWidget(old);
    if (old.document != widget.document) _web.loadHtmlString(widget.document);
  }

  @override
  Widget build(BuildContext context) => WebViewWidget(
        controller: _web,
        // The full preview gets every gesture so it scrolls and pinch-zooms freely.
        gestureRecognizers: widget.interactive ? {Factory<OneSequenceGestureRecognizer>(EagerGestureRecognizer.new)} : const {},
      );
}
