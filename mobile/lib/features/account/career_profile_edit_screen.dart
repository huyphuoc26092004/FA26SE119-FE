import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../widgets/kit.dart';
import '../../widgets/skills_field.dart';
import '../auth/auth_controller.dart';

/// Same values as the web profile form; the backend stores them as text.
const _levels = [
  'Entry-level (0-1 năm)', 'Junior (1-2 năm)', 'Mid-level (2-4 năm)', 'Senior Level (4+ years)', 'Lead / Principal (6+ years)', 'Engineering Manager',
];
const _employment = [
  'Full-time / Toàn thời gian', 'Full-time / Hybrid / Remote', 'Remote Only / Làm việc từ xa', 'Part-time / Bán thời gian', 'Contract / Freelance',
];

class CareerProfileScreen extends ConsumerWidget {
  const CareerProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final profile = ref.watch(careerProfileProvider);
    // Keep the form while a refresh runs, so typing is never lost.
    if (profile.hasValue) return _Form(profile: profile.requireValue);
    return DetailPage(title: tr('Hồ sơ nghề nghiệp', 'Career profile'), children: [
      AsyncView(value: profile, onRetry: () => ref.invalidate(careerProfileProvider), data: (_) => const SizedBox.shrink()),
    ]);
  }
}

class _Form extends ConsumerStatefulWidget {
  const _Form({required this.profile});
  final CareerProfile profile;
  @override
  ConsumerState<_Form> createState() => _FormState();
}

class _FormState extends ConsumerState<_Form> {
  late final CareerProfile p = widget.profile;
  late final _name = TextEditingController(text: p.name);
  late final _headline = TextEditingController(text: p.headline);
  late final _phone = TextEditingController(text: p.phone);
  late final _location = TextEditingController(text: p.location);
  late final _target = TextEditingController(text: p.targetPosition);
  late final _salary = TextEditingController(text: p.expectedSalary == null ? '' : groupDigits(p.expectedSalary!));
  late final _goal = TextEditingController(text: p.careerGoal);
  late final _bio = TextEditingController(text: p.bio);
  late String? _dateOfBirth = p.dateOfBirth;
  late String _level = p.experienceLevel;
  late String _type = p.employmentType;
  late String _currency = p.salaryCurrency;
  late List<String> _skills = p.skills;
  bool _busy = false;

  @override
  void dispose() {
    for (final c in [_name, _headline, _phone, _location, _target, _salary, _goal, _bio]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _pick(String title, List<String> options, String current, ValueChanged<String> onPicked) async {
    final value = await pickOne(context,
        title: title,
        items: [...options, if (current.isNotEmpty && !options.contains(current)) current],
        selected: current,
        label: (v) => employmentLabel(v, vi: AppLanguage.vi.value));
    if (value != null) setState(() => onPicked(value));
  }

  Future<void> _pickBirthDate() async {
    final now = DateTime.now();
    final selected = await showDatePicker(
      context: context,
      firstDate: DateTime(1900),
      lastDate: DateTime(now.year, now.month, now.day - 1),
      initialDate: DateTime(now.year - 18),
    );
    if (selected != null && mounted) {
      setState(() => _dateOfBirth = selected.toIso8601String().split('T').first);
    }
  }

  Future<void> _save() async {
    setState(() => _busy = true);
    try {
      final digits = _salary.text.replaceAll(RegExp(r'\D'), '');
      final amount = digits.isEmpty ? null : num.parse(digits);
      await ref.read(repositoryProvider).saveCareerProfile(
            name: _name.text, dateOfBirth: _dateOfBirth, headline: _headline.text, phone: _phone.text, bio: _bio.text, location: _location.text,
            targetPosition: _target.text, experienceLevel: _level, employmentType: _type,
            expectedSalary: amount == 0 ? null : amount, salaryCurrency: _currency, careerGoal: _goal.text, skills: _skills,
          );
      await ref.read(authProvider.notifier).reloadUser();
      if (!mounted) return;
      ref.invalidate(careerProfileProvider);
      ref.invalidate(alignmentProvider);
      forgetMatches(ref);
      if (!mounted) return;
      toast(context, tr('Đã lưu hồ sơ.', 'Profile saved.'));
      context.pop();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => DetailPage(
        title: tr('Hồ sơ nghề nghiệp', 'Career profile'),
        bottom: BigButton(label: tr('Lưu hồ sơ', 'Save profile'), busy: _busy, onPressed: _save),
        children: [
          BodyText(tr('CCV dùng hồ sơ này để gợi ý việc làm và ước tính lương.', 'CCV uses this to suggest jobs and estimate salary.')),
          LabeledField(label: tr('Vị trí mong muốn', 'Target position'), controller: _target, hint: 'Backend Developer'),
          PickField(
            label: tr('Kinh nghiệm', 'Experience'),
            value: _level.isEmpty ? null : _level,
            onTap: () => _pick(tr('Kinh nghiệm', 'Experience'), _levels, _level, (v) => _level = v),
            onClear: () => setState(() => _level = ''),
          ),
          SkillsField(label: tr('Kỹ năng', 'Skills'), skills: _skills, onChanged: (v) => setState(() => _skills = v)),
          LabeledField(label: tr('Nơi muốn làm việc', 'Preferred location'), controller: _location, hint: 'Hồ Chí Minh'),
          Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Expanded(
              flex: 3,
              child: LabeledField(
                label: tr('Lương mong muốn mỗi tháng', 'Expected monthly salary'),
                controller: _salary,
                hint: '20.000.000',
                keyboardType: TextInputType.number,
                onChanged: (v) {
                  final digits = v.replaceAll(RegExp(r'\D'), '');
                  final text = digits.isEmpty ? '' : groupDigits(num.parse(digits));
                  if (text != v) _salary.value = TextEditingValue(text: text, selection: TextSelection.collapsed(offset: text.length));
                },
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              flex: 2,
              child: PickField(
                label: tr('Tiền tệ', 'Currency'),
                value: _currency,
                onTap: () => _pick(tr('Tiền tệ', 'Currency'), const ['VND', 'USD', 'EUR'], _currency, (v) => _currency = v),
              ),
            ),
          ]),
          PickField(
            label: tr('Hình thức làm việc', 'Employment type'),
            value: _type.isEmpty ? null : employmentLabel(_type, vi: AppLanguage.vi.value),
            onTap: () => _pick(tr('Hình thức làm việc', 'Employment type'), _employment, _type, (v) => _type = v),
            onClear: () => setState(() => _type = ''),
          ),
          LabeledField(label: tr('Mục tiêu nghề nghiệp', 'Career goal'), controller: _goal, minLines: 2, maxLines: 5),
          SectionTitle(tr('Thông tin cá nhân', 'About you')),
          if (p.name.trim().isEmpty)
            LabeledField(label: tr('Họ và tên', 'Full name'), controller: _name)
          else
            PickField(label: tr('Họ và tên', 'Full name'), value: p.name, onTap: null),
          PickField(label: tr('Email đăng nhập', 'Sign-in email'), value: p.email, onTap: null),
          PickField(label: tr('Ngày tháng năm sinh', 'Date of birth'), value: _dateOfBirth,
            onTap: p.dateOfBirth == null ? _pickBirthDate : null),
          LabeledField(
            label: tr('Công việc hiện tại', 'Current job'),
            controller: _headline,
            hint: 'Java Developer · FPT Software',
            helper: tr('Viết chức danh, dấu · rồi tên công ty.', 'Title, then ·, then the company.'),
          ),
          LabeledField(
            label: tr('Số điện thoại', 'Phone'),
            controller: _phone,
            keyboardType: TextInputType.phone,
          ),
          LabeledField(label: tr('Giới thiệu ngắn', 'Short bio'), controller: _bio, minLines: 3, maxLines: 8),
        ],
      );
}
