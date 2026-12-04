import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../widgets/kit.dart';

class SalaryResult extends StatelessWidget {
  const SalaryResult(this.estimate, {super.key});
  final SalaryEstimate estimate;

  @override
  Widget build(BuildContext context) => Section(title: estimate.targetJobTitle.isEmpty ? tr('Khoảng lương', 'Salary range') : estimate.targetJobTitle, children: [
        Text('${money(estimate.min, estimate.currency)} – ${money(estimate.max, estimate.currency)}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w500)),
        const SizedBox(height: 10),
        BulletList(estimate.reasoning),
      ]);
}

/// Estimate for one job, from the job and the career profile.
class JobSalarySheet extends ConsumerStatefulWidget {
  const JobSalarySheet({super.key, required this.jobId});
  final String jobId;
  @override
  ConsumerState<JobSalarySheet> createState() => _JobSalarySheetState();
}

class _JobSalarySheetState extends ConsumerState<JobSalarySheet> {
  late Future<SalaryEstimate> _run = ref.read(repositoryProvider).estimateJobSalary(widget.jobId);

  @override
  Widget build(BuildContext context) => FutureBuilder(
        future: _run,
        builder: (context, s) {
          if (s.connectionState != ConnectionState.done) return AiWaiting(tr('AI đang ước tính lương…', 'AI is estimating the salary…'));
          if (s.hasError) {
            return ErrorBox(error: s.error!, onRetry: () => setState(() => _run = ref.read(repositoryProvider).estimateJobSalary(widget.jobId)));
          }
          return SalaryResult(s.requireData);
        },
      );
}

/// Estimate for any job title and place.
class SalaryScreen extends ConsumerStatefulWidget {
  const SalaryScreen({super.key});
  @override
  ConsumerState<SalaryScreen> createState() => _SalaryScreenState();
}

class _SalaryScreenState extends ConsumerState<SalaryScreen> {
  late final _title = TextEditingController(text: ref.read(careerProfileProvider).value?.targetPosition);
  late final _location = TextEditingController(text: ref.read(careerProfileProvider).value?.location);
  bool _busy = false;
  Object? _error;
  SalaryEstimate? _result;

  @override
  void dispose() {
    _title.dispose();
    _location.dispose();
    super.dispose();
  }

  Future<void> _estimate() async {
    FocusScope.of(context).unfocus();
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final result = await ref.read(repositoryProvider).estimateSalary(title: _title.text, location: _location.text);
      if (mounted) setState(() => _result = result);
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => DetailPage(
        title: tr('Ước tính lương', 'Salary estimate'),
        bottom: BigButton(label: tr('Ước tính', 'Estimate'), busy: _busy, onPressed: _title.text.trim().isEmpty ? null : _estimate),
        children: [
          BodyText(tr('AI dựa vào kỹ năng và kinh nghiệm trong hồ sơ của bạn.', 'AI uses the skills and experience in your profile.'), color: AppColors.muted),
          LabeledField(label: tr('Vị trí', 'Job title'), controller: _title, hint: 'Backend Developer', onChanged: (_) => setState(() {})),
          LabeledField(label: tr('Nơi làm việc', 'Location'), controller: _location, hint: 'Hồ Chí Minh'),
          if (_busy) AiWaiting(tr('AI đang ước tính lương…', 'AI is estimating the salary…')),
          if (_error != null && !_busy) ErrorBox(error: _error!),
          if (_result != null && !_busy) SalaryResult(_result!),
        ],
      );
}
