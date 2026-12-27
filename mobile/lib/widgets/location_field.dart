import 'dart:async';

import 'package:flutter/material.dart';

import '../core/theme.dart';
import '../data/vn_admin_search.dart';
import 'kit.dart';

/// Text field with Vietnamese place suggestions (provinces at once, wards from the API as you type).
class LocationField extends StatefulWidget {
  const LocationField({super.key, required this.label, required this.controller, this.hint, this.provincesOnly = false});
  final String label;
  final TextEditingController controller;
  final String? hint;
  final bool provincesOnly;

  @override
  State<LocationField> createState() => _LocationFieldState();
}

class _LocationFieldState extends State<LocationField> {
  final _focus = FocusNode();
  Timer? _debounce;

  @override
  void dispose() {
    _debounce?.cancel();
    _focus.dispose();
    super.dispose();
  }

  Future<List<LocationSuggestion>> _options(String text) async {
    final provinces = searchProvinces(text);
    if (widget.provincesOnly || text.trim().length < 2) return provinces;
    // Wait for a pause in typing before asking the API.
    final done = Completer<void>();
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 300), done.complete);
    await done.future;
    if (widget.controller.text != text) return provinces;
    final wards = await searchWards(text);
    return [...provinces.take(3), ...wards].take(8).toList();
  }

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        if (widget.label.isNotEmpty) FieldLabel(widget.label),
        RawAutocomplete<LocationSuggestion>(
          textEditingController: widget.controller,
          focusNode: _focus,
          displayStringForOption: (o) => o.value,
          optionsBuilder: (v) => _options(v.text),
          fieldViewBuilder: (context, controller, focus, onSubmit) => TextField(
            controller: controller,
            focusNode: focus,
            decoration: InputDecoration(hintText: widget.hint),
            textInputAction: TextInputAction.next,
            onSubmitted: (_) => onSubmit(),
          ),
          optionsViewBuilder: (context, onSelected, options) => Align(
            alignment: Alignment.topLeft,
            child: Material(
              elevation: 4,
              color: AppColors.canvas,
              borderRadius: BorderRadius.circular(12),
              child: ConstrainedBox(
                constraints: BoxConstraints(maxHeight: 280, maxWidth: MediaQuery.sizeOf(context).width - 32),
                child: ListView(
                  padding: const EdgeInsets.symmetric(vertical: 4),
                  shrinkWrap: true,
                  children: [
                    for (final o in options)
                      ListTile(
                        dense: true,
                        title: Text(o.value, style: const TextStyle(fontSize: 14)),
                        subtitle: Text(o.hint, style: const TextStyle(fontSize: 12, color: AppColors.muted)),
                        onTap: () => onSelected(o),
                      ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ]);
}
