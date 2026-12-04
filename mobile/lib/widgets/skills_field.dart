import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/i18n.dart';
import '../core/theme.dart';
import '../data/providers.dart';
import 'kit.dart';

/// Skill chips with a box that suggests names from the backend's catalog and
/// also accepts any other name.
class SkillsField extends ConsumerStatefulWidget {
  const SkillsField({super.key, required this.label, required this.skills, required this.onChanged});
  final String label;
  final List<String> skills;
  final ValueChanged<List<String>> onChanged;

  @override
  ConsumerState<SkillsField> createState() => _SkillsFieldState();
}

class _SkillsFieldState extends ConsumerState<SkillsField> {
  final _input = TextEditingController();

  @override
  void dispose() {
    _input.dispose();
    super.dispose();
  }

  void _add(String value) {
    final names = value.split(',').map((s) => s.trim()).where((s) => s.isNotEmpty);
    final next = [...widget.skills];
    for (final name in names) {
      if (!next.any((s) => s.toLowerCase() == name.toLowerCase())) next.add(name);
    }
    _input.clear();
    setState(() {});
    widget.onChanged(next);
  }

  @override
  Widget build(BuildContext context) {
    final q = _input.text.trim().toLowerCase();
    final chosen = widget.skills.map((s) => s.toLowerCase()).toSet();
    final names = (ref.watch(skillsCatalogProvider).value ?? const []).map((s) => s.name).where((n) => !chosen.contains(n.toLowerCase()));
    final matches = q.isEmpty
        ? const <String>[]
        : [...names.where((n) => n.toLowerCase().startsWith(q)), ...names.where((n) => n.toLowerCase().indexOf(q) > 0)].take(6).toList();
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      LabeledField(
        label: widget.label,
        controller: _input,
        hint: tr('Gõ tên kỹ năng, ví dụ Java', 'Type a skill, e.g. Java'),
        onChanged: (_) => setState(() {}),
        onSubmitted: _add,
        suffix: q.isEmpty
            ? null
            : IconButton(tooltip: tr('Thêm', 'Add'), icon: const Icon(Icons.add, color: AppColors.action), onPressed: () => _add(_input.text)),
      ),
      if (matches.isNotEmpty) ...[
        const SizedBox(height: 8),
        Wrap(spacing: 8, runSpacing: 8, children: [for (final m in matches) Pill(label: '+ $m', onTap: () => _add(m))]),
      ],
      if (widget.skills.isNotEmpty) ...[
        const SizedBox(height: 10),
        Wrap(spacing: 8, runSpacing: 4, children: [
          for (final s in widget.skills)
            InputChip(
              label: Text(s, style: const TextStyle(fontSize: 13)),
              backgroundColor: AppColors.brand50,
              side: BorderSide.none,
              shape: const StadiumBorder(),
              deleteIcon: const Icon(Icons.close, size: 16),
              deleteButtonTooltipMessage: tr('Xóa $s', 'Remove $s'),
              onDeleted: () => widget.onChanged([...widget.skills]..remove(s)),
            ),
        ]),
      ],
    ]);
  }
}
