import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/i18n.dart';
import '../core/theme.dart';
import '../data/models.dart';
import '../data/providers.dart';
import 'kit.dart';

/// Confirmed CVs, the primary one first: the order every chooser uses.
List<Resume> readyResumes(List<Resume> all) {
  final ready = all.where((r) => r.isReady).toList();
  return [...ready.where((r) => r.isPrimary), ...ready.where((r) => !r.isPrimary)];
}

/// Chooses one confirmed CV. With [noneLabel] the CV is optional and null
/// stands for that option.
class ResumeField extends ConsumerWidget {
  const ResumeField({super.key, required this.label, required this.value, required this.onChanged, this.noneLabel});
  final String label;
  final String? value;
  final String? noneLabel;
  final ValueChanged<String?> onChanged;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final resumes = ref.watch(resumesProvider);
    if (resumes.hasError && !resumes.isLoading) return ErrorBox(error: resumes.error!, onRetry: () => ref.invalidate(resumesProvider));
    final ready = readyResumes(resumes.value ?? const []);
    final current = ready.where((r) => r.id == value).firstOrNull;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      PickField(
        label: label,
        value: current?.name ?? (resumes.hasValue ? noneLabel : null),
        placeholder: resumes.isLoading ? tr('Đang tải…', 'Loading…') : tr('Chọn CV', 'Choose a CV'),
        onTap: () async {
          const none = '';
          final picked = await pickOne<String>(
            context,
            title: label,
            items: [for (final r in ready) r.id, if (noneLabel != null) none],
            selected: current?.id ?? none,
            label: (id) => id == none ? noneLabel! : ready.firstWhere((r) => r.id == id).name,
            detail: (id) => ready.where((r) => r.id == id).firstOrNull?.position,
            emptyText: tr('Chưa có CV nào đã xác nhận.', 'No confirmed CV yet.'),
          );
          if (picked != null) onChanged(picked == none ? null : picked);
        },
      ),
      if (resumes.hasValue && ready.isEmpty && noneLabel == null)
        Padding(
          padding: const EdgeInsets.only(left: 4, top: 6),
          child: BodyText(tr('Bạn cần một CV đã xác nhận. Vào mục CV để thêm.', 'You need a confirmed CV. Add one in the CV tab.'), size: 13, color: AppColors.muted),
        ),
    ]);
  }
}

/// Chooses one job from the list, with a search box.
class JobField extends ConsumerWidget {
  const JobField({super.key, required this.label, required this.value, required this.onChanged, this.optional = false});
  final String label;
  final String? value;
  final bool optional;
  final ValueChanged<String?> onChanged;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final jobs = ref.watch(jobsProvider);
    if (jobs.hasError && !jobs.isLoading) return ErrorBox(error: jobs.error!, onRetry: () => ref.invalidate(jobsProvider));
    final list = jobs.value ?? const <Job>[];
    final current = value == null ? null : list.where((j) => j.id == value).firstOrNull ?? ref.watch(jobProvider(value!)).value;
    return PickField(
      label: label,
      value: current == null ? null : '${current.title} · ${current.company}',
      placeholder: jobs.isLoading ? tr('Đang tải…', 'Loading…') : tr('Chọn việc làm', 'Choose a job'),
      onClear: optional ? () => onChanged(null) : null,
      onTap: () async {
        final picked = await pickOne<Job>(context,
            title: label, items: list, selected: current, label: (j) => j.title, detail: (j) => [j.company, j.location].where((s) => s.isNotEmpty).join(' · '));
        if (picked != null) onChanged(picked.id);
      },
    );
  }
}
