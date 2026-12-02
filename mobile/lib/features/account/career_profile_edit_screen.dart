import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n.dart';
import '../../data/models.dart';
import '../../data/repository.dart';
import '../../widgets/kit.dart';

class CareerProfileEditScreen extends ConsumerStatefulWidget {
  const CareerProfileEditScreen({super.key});
  @override
  ConsumerState<CareerProfileEditScreen> createState() => _CareerProfileEditState();
}

class _CareerProfileEditState extends ConsumerState<CareerProfileEditScreen> {
  final _headline = TextEditingController();
  final _company = TextEditingController();
  final _target = TextEditingController();
  final _goal = TextEditingController();
  final _years = TextEditingController();
  final _salary = TextEditingController();
  final _location = TextEditingController();
  final _summary = TextEditingController();
  String _currency = 'VND';
  String _workplace = 'HYBRID';
  String _empType = 'FULL_TIME';
  final Set<String> _selectedSkillIds = {};
  bool _loaded = false;
  bool _saving = false;

  @override
  void dispose() {
    _headline.dispose();
    _company.dispose();
    _target.dispose();
    _goal.dispose();
    _years.dispose();
    _salary.dispose();
    _location.dispose();
    _summary.dispose();
    super.dispose();
  }

  void _populate(CareerProfile p) {
    if (_loaded) return;
    _loaded = true;
    _headline.text = p.headline ?? '';
    _company.text = p.currentCompany ?? '';
    _target.text = p.targetPosition ?? '';
    _goal.text = p.careerGoal ?? '';
    _years.text = p.yearsExperience?.toString() ?? '';
    _salary.text = p.expectedSalary?.toString() ?? '';
    _location.text = p.preferredLocation ?? '';
    _summary.text = p.profileSummary ?? '';
    _currency = {'VND', 'USD', 'EUR'}.contains(p.salaryCurrency) ? p.salaryCurrency : 'VND';
    _workplace = p.workplacePreference ?? 'HYBRID';
    _empType = p.employmentType ?? 'FULL_TIME';
    for (final s in p.skillItems) {
      _selectedSkillIds.add(s.skillId);
    }
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      await ref.read(repositoryProvider).updateCareerProfile(
        currentJobTitle: _headline.text.trim(),
        currentCompany: _company.text.trim(),
        targetJobTitle: _target.text.trim(),
        careerGoal: _goal.text.trim(),
        yearsExperience: num.tryParse(_years.text.trim()),
        expectedSalary: num.tryParse(_salary.text.trim()),
        salaryCurrency: _currency,
        preferredLocation: _location.text.trim(),
        workplacePreference: _workplace,
        employmentType: _empType,
        profileSummary: _summary.text.trim(),
        skills: [
          for (final id in _selectedSkillIds) {'skillId': id, 'proficiencyLevel': 'INTERMEDIATE'},
        ],
      );
      ref.invalidate(careerProfileProvider);
      ref.invalidate(matchesProvider);
      if (mounted) {
        toast(context, tr('Đã lưu hồ sơ nghề nghiệp', 'Career profile saved'));
        context.pop();
      }
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final profileAsync = ref.watch(careerProfileProvider);
    final skillsAsync = ref.watch(skillsCatalogProvider);
    if (profileAsync.value != null) _populate(profileAsync.value!);

    return Scaffold(
      appBar: AppBar(title: Text(tr('Hồ sơ nghề nghiệp', 'Career profile'))),
      body: ScreenList(
        children: [
          TextField(controller: _headline, decoration: InputDecoration(labelText: tr('Vị trí hiện tại', 'Current job title'))),
          TextField(controller: _company, decoration: InputDecoration(labelText: tr('Công ty hiện tại', 'Current company'))),
          TextField(controller: _target, decoration: InputDecoration(labelText: tr('Vị trí mục tiêu', 'Target job title'))),
          TextField(controller: _goal, maxLines: 2, decoration: InputDecoration(labelText: tr('Mục tiêu nghề nghiệp', 'Career goal'))),
          Row(children: [
            Expanded(
              flex: 2,
              child: TextField(
                controller: _salary,
                keyboardType: TextInputType.number,
                decoration: InputDecoration(labelText: tr('Lương kỳ vọng / tháng', 'Expected monthly salary')),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: DropdownButtonFormField<String>(
                initialValue: _currency,
                decoration: InputDecoration(labelText: tr('Tiền tệ', 'Currency')),
                items: const [
                  DropdownMenuItem(value: 'VND', child: Text('VND')),
                  DropdownMenuItem(value: 'USD', child: Text('USD')),
                  DropdownMenuItem(value: 'EUR', child: Text('EUR')),
                ],
                onChanged: (v) => setState(() => _currency = v ?? 'VND'),
              ),
            ),
          ]),
          Row(children: [
            Expanded(
              child: TextField(
                controller: _years,
                keyboardType: TextInputType.number,
                decoration: InputDecoration(labelText: tr('Số năm KN', 'Years exp')),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: TextField(
                controller: _location,
                decoration: InputDecoration(labelText: tr('Địa điểm ưu tiên', 'Preferred location')),
              ),
            ),
          ]),
          DropdownButtonFormField<String>(
            initialValue: _workplace,
            decoration: InputDecoration(labelText: tr('Hình thức làm việc', 'Workplace mode')),
            items: const [
              DropdownMenuItem(value: 'ONSITE', child: Text('Onsite')),
              DropdownMenuItem(value: 'HYBRID', child: Text('Hybrid')),
              DropdownMenuItem(value: 'REMOTE', child: Text('Remote')),
            ],
            onChanged: (v) => setState(() => _workplace = v ?? 'HYBRID'),
          ),
          DropdownButtonFormField<String>(
            initialValue: _empType,
            decoration: InputDecoration(labelText: tr('Loại hợp đồng', 'Employment type')),
            items: const [
              DropdownMenuItem(value: 'FULL_TIME', child: Text('Full-time')),
              DropdownMenuItem(value: 'PART_TIME', child: Text('Part-time')),
              DropdownMenuItem(value: 'CONTRACT', child: Text('Contract')),
              DropdownMenuItem(value: 'INTERNSHIP', child: Text('Internship')),
            ],
            onChanged: (v) => setState(() => _empType = v ?? 'FULL_TIME'),
          ),
          TextField(controller: _summary, maxLines: 3, decoration: InputDecoration(labelText: tr('Tóm tắt bản thân', 'Profile summary'))),
          SectionTitle(tr('Kỹ năng chuẩn', 'Canonical skills')),
          skillsAsync.when(
            loading: () => const Skeleton(rows: 1),
            error: (e, _) => ErrorBox(error: e),
            data: (skills) => Wrap(
              spacing: 8,
              runSpacing: 6,
              children: [
                for (final s in skills.take(40))
                  FilterChip(
                    label: Text(s.name),
                    selected: _selectedSkillIds.contains(s.id),
                    onSelected: (on) => setState(() {
                      if (on) {
                        _selectedSkillIds.add(s.id);
                      } else {
                        _selectedSkillIds.remove(s.id);
                      }
                    }),
                  ),
              ],
            ),
          ),
          BigButton(label: tr('Lưu hồ sơ', 'Save profile'), busy: _saving, onPressed: _save),
        ],
      ),
    );
  }
}
