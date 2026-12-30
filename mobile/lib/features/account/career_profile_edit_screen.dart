import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../widgets/kit.dart';
import '../../widgets/location_field.dart';
import '../../widgets/skill_rubric.dart';
import '../../widgets/skills_field.dart';
import '../auth/auth_controller.dart';

/// Same values as the web profile form; the backend stores them as text.
const _levels = [
  'Entry-level (0-1 năm)', 'Junior (1-2 năm)', 'Mid-level (2-4 năm)', 'Senior Level (4+ years)', 'Lead / Principal (6+ years)', 'Engineering Manager',
];
const _employment = [
  'Full-time / Toàn thời gian', 'Full-time / Hybrid / Remote', 'Remote Only / Làm việc từ xa', 'Part-time / Bán thời gian', 'Contract / Freelance',
];

/// Career profile, read view (same content as the web page, laid out for a phone).
class CareerProfileScreen extends ConsumerWidget {
  const CareerProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final profile = ref.watch(careerProfileProvider);
    final p = profile.value;
    void edit() => context.push('/account/career-profile/edit');
    if (p == null) {
      return DetailPage(title: tr('Hồ sơ nghề nghiệp', 'Career profile'), children: [
        AsyncView(value: profile, onRetry: () => ref.invalidate(careerProfileProvider), data: (_) => const SizedBox.shrink()),
      ]);
    }
    Widget field(String label, String value, String add) => value.trim().isEmpty
        ? Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: Row(children: [
              SizedBox(width: 128, child: BodyText(label, size: 13, color: AppColors.muted)),
              Expanded(
                child: Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton(
                    onPressed: edit,
                    style: TextButton.styleFrom(padding: EdgeInsets.zero, visualDensity: VisualDensity.compact, foregroundColor: AppColors.action),
                    child: Text(add, style: const TextStyle(fontSize: 13)),
                  ),
                ),
              ),
            ]),
          )
        : InfoRow(label, value);
    final missing = p.missing;
    final missingText = missing.isEmpty
        ? tr('Hồ sơ đã đầy đủ', 'Profile complete')
        : tr('Còn thiếu ', 'Missing ') +
            (missing.length > 3
                ? '${missing.take(2).join(', ')} ${tr('và', 'and')} ${tr('${missing.length - 2} mục khác', '${missing.length - 2} more')}'
                : missing.length == 1
                    ? missing.first
                    : '${missing.take(missing.length - 1).join(', ')} ${tr('và', 'and')} ${missing.last}');
    // Skills grouped by level, highest first; skills without a level last.
    final byLevel = <int, List<String>>{};
    for (final skill in p.skills) {
      byLevel.putIfAbsent(p.levelOf(skill), () => []).add(skill);
    }
    final salary = p.expectedSalary == null || p.expectedSalary == 0 ? '' : '${groupDigits(p.expectedSalary!)} ${p.salaryCurrency}';
    return DetailPage(
      title: tr('Hồ sơ nghề nghiệp', 'Career profile'),
      onRefresh: () async {
        ref.invalidate(careerProfileProvider);
        await ref.read(careerProfileProvider.future);
      },
      bottom: BigButton(label: tr('Chỉnh sửa hồ sơ', 'Edit profile'), icon: Icons.edit_outlined, onPressed: edit),
      children: [
        Text(p.name.isEmpty ? tr('Chưa có họ tên', 'No name yet') : p.name, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w500, height: 1.2)),
        if (p.headline.isNotEmpty || p.targetPosition.isNotEmpty)
          BodyText(p.headline.isNotEmpty ? p.headline : p.targetPosition, color: AppColors.muted),
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(children: [
              Expanded(child: Text(tr('Hoàn thiện hồ sơ', 'Profile completion'), style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500))),
              Text('${p.completion}%', style: const TextStyle(fontSize: 14)),
            ]),
            const SizedBox(height: 8),
            ThinBar(value: p.completion),
            const SizedBox(height: 8),
            BodyText(missingText, size: 13, color: AppColors.muted),
            BodyText(tr('Càng đủ, gợi ý việc làm và ước tính lương càng chính xác.', 'The fuller it is, the better job suggestions and salary estimates get.'),
                size: 12, color: AppColors.muted),
          ]),
        ),
        Section(title: tr('Mục tiêu nghề nghiệp', 'Career goals'), children: [
          field(tr('Vị trí mong muốn', 'Target position'), p.targetPosition, tr('Thêm vị trí mục tiêu', 'Add a target role')),
          field(tr('Kinh nghiệm', 'Experience'), p.experienceLevel, tr('Thêm cấp bậc', 'Add a level')),
          field(tr('Hình thức', 'Employment type'), p.employmentType.isEmpty ? '' : employmentLabel(p.employmentType, vi: AppLanguage.vi.value),
              tr('Thêm hình thức làm việc', 'Add an employment type')),
          field(tr('Lương mong muốn', 'Expected salary'), salary, tr('Thêm mức lương', 'Add a salary')),
          field(tr('Nơi làm việc', 'Location'), p.location, tr('Thêm địa điểm', 'Add location')),
          if (p.careerGoal.isEmpty)
            field(tr('Mục tiêu', 'Goal'), '', tr('Thêm mục tiêu nghề nghiệp', 'Add a career goal'))
          else ...[
            const SizedBox(height: 4),
            BodyText(p.careerGoal),
          ],
        ]),
        Section(title: tr('Kỹ năng', 'Skills'), trailing: const SkillRubricLink(text: 'L0–L4'), children: [
          if (p.skills.isEmpty)
            field(tr('Kỹ năng', 'Skills'), '', tr('Thêm kỹ năng', 'Add skills'))
          else
            for (final level in [4, 3, 2, 1, 0])
              if (byLevel[level] case final names?) ...[
                Padding(
                  padding: const EdgeInsets.only(top: 6, bottom: 6),
                  child: BodyText(level == 0 ? tr('Chưa chọn mức', 'No level yet') : '${skillLevels[level].code} · ${skillLevels[level].label}',
                      size: 12, color: AppColors.muted),
                ),
                Wrap(spacing: 6, runSpacing: 6, children: [for (final n in names) Tag(n, tone: level >= 3 ? TagTone.brand : TagTone.neutral)]),
                const SizedBox(height: 6),
              ],
        ]),
        Section(title: tr('Giới thiệu', 'About'), children: [
          if (p.bio.isEmpty) field(tr('Giới thiệu', 'About'), '', tr('Thêm giới thiệu bản thân', 'Add a short bio')) else BodyText(p.bio),
        ]),
        Section(title: tr('Thông tin cá nhân', 'Personal details'), children: [
          InfoRow(tr('Họ và tên', 'Full name'), p.name.isEmpty ? '—' : p.name),
          InfoRow(tr('Email', 'Email'), p.email ?? '—'),
          InfoRow(tr('Ngày sinh', 'Date of birth'), p.dateOfBirth ?? '—'),
          InfoRow(tr('Số điện thoại', 'Phone'), p.phone.isEmpty ? '—' : p.phone),
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton(
              onPressed: () => context.push('/account/profile'),
              child: Text(tr('Sửa họ tên, ngày sinh, số điện thoại ở Tài khoản', 'Edit name, birth date and phone in Account')),
            ),
          ),
        ]),
      ],
    );
  }
}

/// Career profile form.
class CareerProfileEditScreen extends ConsumerWidget {
  const CareerProfileEditScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final profile = ref.watch(careerProfileProvider);
    // Keep the form while a refresh runs, so typing is never lost.
    if (profile.hasValue) return _Form(profile: profile.requireValue);
    return DetailPage(title: tr('Chỉnh sửa hồ sơ', 'Edit profile'), children: [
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
  late final String? _dateOfBirth = p.dateOfBirth;
  late String _level = p.experienceLevel;
  late String _type = p.employmentType;
  late String _currency = p.salaryCurrency;
  late List<String> _skills = p.skills;
  late final Map<String, int> _skillLevels = {for (final skill in p.skills) skill: p.levelOf(skill)};
  bool _busy = false;

  Future<void> _pickLevel(String skill) async {
    final value = await pickOne(context,
        title: tr('Mức kỹ năng: $skill', 'Skill level: $skill'),
        items: const [1, 2, 3, 4],
        selected: _skillLevels[skill],
        label: (v) => '${skillLevels[v].code} · ${skillLevels[v].label}');
    if (value != null) setState(() => _skillLevels[skill] = value);
  }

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

  Future<void> _save() async {
    setState(() => _busy = true);
    try {
      final digits = _salary.text.replaceAll(RegExp(r'\D'), '');
      final amount = digits.isEmpty ? null : num.parse(digits);
      await ref.read(repositoryProvider).saveCareerProfile(
            name: _name.text, dateOfBirth: _dateOfBirth, headline: _headline.text, phone: _phone.text, bio: _bio.text, location: _location.text,
            targetPosition: _target.text, experienceLevel: _level, employmentType: _type,
            expectedSalary: amount == 0 ? null : amount, salaryCurrency: _currency, careerGoal: _goal.text, skills: _skills,
            levels: {for (final skill in _skills) skill: _skillLevels[skill] ?? 0},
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
        title: tr('Chỉnh sửa hồ sơ', 'Edit profile'),
        bottom: BigButton(label: tr('Lưu thay đổi', 'Save changes'), busy: _busy, onPressed: _save),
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
          if (_skills.isNotEmpty) ...[
            Row(children: [
              Expanded(child: BodyText(tr('Mức của từng kỹ năng', 'Level of each skill'), size: 13, color: AppColors.muted)),
              const SkillRubricLink(text: 'L0–L4'),
            ]),
            for (final skill in _skills)
              InkWell(
                onTap: () => _pickLevel(skill),
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  child: Row(children: [
                    Expanded(child: BodyText(skill)),
                    Text(
                      (_skillLevels[skill] ?? 0) > 0
                          ? '${skillLevels[_skillLevels[skill]!].code} · ${skillLevels[_skillLevels[skill]!].label}'
                          : tr('Chọn mức', 'Choose level'),
                      style: const TextStyle(fontSize: 13, color: AppColors.action),
                    ),
                    const Icon(Icons.expand_more, size: 18, color: AppColors.action),
                  ]),
                ),
              ),
          ],
          LocationField(label: tr('Nơi muốn làm việc', 'Preferred location'), controller: _location, hint: 'Hồ Chí Minh'),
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
          PickField(label: tr('Họ và tên', 'Full name'), value: p.name, onTap: null),
          PickField(label: tr('Email đăng nhập', 'Sign-in email'), value: p.email, onTap: null),
          PickField(label: tr('Ngày tháng năm sinh', 'Date of birth'), value: _dateOfBirth, onTap: null),
          PickField(label: tr('Số điện thoại', 'Phone'), value: p.phone, onTap: null),
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton(
              onPressed: () => context.push('/account/profile'),
              child: Text(tr('Họ tên, ngày sinh, số điện thoại sửa ở Tài khoản', 'Edit name, birth date and phone in Account')),
            ),
          ),
          LabeledField(
            label: tr('Công việc hiện tại', 'Current job'),
            controller: _headline,
            hint: 'Java Developer · FPT Software',
            helper: tr('Viết chức danh, dấu · rồi tên công ty.', 'Title, then ·, then the company.'),
          ),
          LabeledField(label: tr('Giới thiệu ngắn', 'Short bio'), controller: _bio, minLines: 3, maxLines: 8),
        ],
      );
}
