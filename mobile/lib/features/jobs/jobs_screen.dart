import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/job_filter.dart';
import '../../data/providers.dart';
import '../../widgets/choice_fields.dart';
import '../../widgets/kit.dart';
import 'job_widgets.dart';

enum _Tab { all, recommended, saved }

class JobsScreen extends ConsumerStatefulWidget {
  const JobsScreen({super.key});
  @override
  ConsumerState<JobsScreen> createState() => _JobsScreenState();
}

class _JobsScreenState extends ConsumerState<JobsScreen> {
  static const _profile = 'CAREER_PROFILE';
  static const _page = 20;

  final _search = TextEditingController();
  _Tab _tab = _Tab.all;
  JobFilter _filter = const JobFilter();

  /// A CV id, [_profile], or null until the person chooses.
  String? _source;
  int _shown = _page;

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  void _update(JobFilter filter) => setState(() {
        _filter = filter;
        _shown = _page;
      });

  Future<void> _openFilters() async {
    final result = await showAppSheet<JobFilter>(context, title: tr('Lọc việc làm', 'Filter jobs'), builder: (_) => _FilterSheet(initial: _filter));
    if (result != null) _update(result.copyWith(query: _filter.query));
  }

  @override
  Widget build(BuildContext context) => Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
          child: Column(children: [
            SizedBox(
              width: double.infinity,
              child: SegmentedButton<_Tab>(
                showSelectedIcon: false,
                style: SegmentedButton.styleFrom(selectedBackgroundColor: AppColors.action, selectedForegroundColor: Colors.white, textStyle: const TextStyle(fontSize: 13)),
                segments: [
                  ButtonSegment(value: _Tab.all, label: Text(tr('Tất cả', 'All'))),
                  ButtonSegment(value: _Tab.recommended, label: Text(tr('Phù hợp', 'For you'))),
                  ButtonSegment(value: _Tab.saved, label: Text(tr('Đã lưu', 'Saved'))),
                ],
                selected: {_tab},
                onSelectionChanged: (s) => setState(() {
                  _tab = s.first;
                  _shown = _page;
                }),
              ),
            ),
            if (_tab != _Tab.recommended) ...[
              const SizedBox(height: 12),
              Row(children: [
                Expanded(
                  child: TextField(
                    controller: _search,
                    autocorrect: false,
                    textInputAction: TextInputAction.search,
                    onChanged: (v) => _update(_filter.copyWith(query: v)),
                    decoration: InputDecoration(
                      hintText: tr('Vị trí, công ty, kỹ năng', 'Role, company, skill'),
                      prefixIcon: const Icon(Icons.search, size: 20),
                      contentPadding: const EdgeInsets.symmetric(vertical: 12),
                      suffixIcon: _search.text.isEmpty
                          ? null
                          : IconButton(
                              tooltip: tr('Xóa', 'Clear'),
                              icon: const Icon(Icons.close, size: 18),
                              onPressed: () {
                                _search.clear();
                                _update(_filter.copyWith(query: ''));
                              }),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                IconButton.outlined(
                  tooltip: tr('Bộ lọc', 'Filters'),
                  onPressed: _openFilters,
                  style: IconButton.styleFrom(minimumSize: const Size(48, 48), side: const BorderSide(color: AppColors.border)),
                  icon: Badge(
                    isLabelVisible: _filter.count > 0,
                    backgroundColor: AppColors.action,
                    label: Text('${_filter.count}'),
                    child: const Icon(Icons.tune),
                  ),
                ),
              ]),
            ],
          ]),
        ),
        Expanded(child: _tab == _Tab.recommended ? _recommended() : _catalog()),
      ]);

  Widget _catalog() {
    final saved = _tab == _Tab.saved;
    final source = saved ? savedJobListProvider : jobsProvider;
    final ids = ref.watch(savedJobsProvider);
    final value = ref.watch(source);
    if (!value.hasValue) {
      return ScreenList(children: [AsyncView(value: value, onRetry: () => ref.invalidate(source), data: (_) => const SizedBox.shrink())]);
    }
    final jobs = _filter.apply([for (final j in value.requireValue) if (!saved || ids.contains(j.id)) j], sortNewest: !saved);
    final visible = jobs.take(_shown).toList();
    return ScreenList(
      onRefresh: () => ref.refresh(source.future),
      children: [
        BodyText(tr('${jobs.length} việc làm', '${jobs.length} jobs'), size: 13, color: AppColors.muted),
        if (jobs.isEmpty)
          saved && ids.isEmpty
              ? EmptyBox(title: tr('Bạn chưa lưu việc làm nào.', 'No saved jobs yet.'), detail: tr('Bấm dấu trang ở một việc làm để lưu lại.', 'Tap the bookmark on a job to keep it here.'))
              : EmptyBox(
                  title: tr('Không có việc làm nào khớp.', 'No jobs match.'),
                  action: TextButton(
                    onPressed: () {
                      _search.clear();
                      _update(const JobFilter());
                    },
                    child: Text(tr('Bỏ tìm kiếm và bộ lọc', 'Clear search and filters')),
                  ),
                ),
        for (final j in visible) JobCard(job: j, onTap: () => context.push('/jobs/${j.id}')),
        if (jobs.length > visible.length)
          BigButton(label: tr('Xem thêm', 'Show more'), tone: ButtonTone.secondary, onPressed: () => setState(() => _shown += _page)),
      ],
    );
  }

  Widget _recommended() {
    final resumes = ref.watch(resumesProvider);
    if (!resumes.hasValue) {
      return ScreenList(children: [AsyncView(value: resumes, onRetry: () => ref.invalidate(resumesProvider), data: (_) => const SizedBox.shrink())]);
    }
    final ready = readyResumes(resumes.requireValue);
    final resumeId = _source == _profile ? null : ready.where((r) => r.id == _source).firstOrNull?.id ?? ready.firstOrNull?.id;
    final matches = recommendationsProvider(resumeId);
    final value = ref.watch(matches);
    return ScreenList(
      onRefresh: () => ref.refresh(matches.future),
      children: [
        ResumeField(
          label: tr('Gợi ý dựa trên', 'Based on'),
          value: resumeId,
          noneLabel: tr('Hồ sơ nghề nghiệp', 'Career profile'),
          onChanged: (id) => setState(() => _source = id ?? _profile),
        ),
        AsyncView(
          value: value,
          onRetry: () => ref.invalidate(matches),
          loading: AiWaiting(tr('Đang so khớp việc làm với bạn…', 'Matching jobs to you…')),
          data: (result) => result.scored.isEmpty
              ? NoRecommendations(result: result)
              : Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  for (final m in result.scored)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 16),
                      child: JobCard(
                        job: m.job,
                        match: m,
                        onTap: () => context.push(Uri(path: '/jobs/${m.job.id}', queryParameters: resumeId == null ? null : {'cvId': resumeId}).toString()),
                      ),
                    ),
                ]),
        ),
      ],
    );
  }
}

class _FilterSheet extends StatefulWidget {
  const _FilterSheet({required this.initial});
  final JobFilter initial;
  @override
  State<_FilterSheet> createState() => _FilterSheetState();
}

class _FilterSheetState extends State<_FilterSheet> {
  late JobFilter _f = widget.initial;

  Widget _group(String title, Map<String, String> options, Set<String> selected, JobFilter Function(Set<String>) change) => Padding(
        padding: const EdgeInsets.only(bottom: 20),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          FieldLabel(title),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final o in options.entries)
              Pill(
                label: o.value,
                active: selected.contains(o.key),
                onTap: () => setState(() => _f = change(selected.contains(o.key) ? ({...selected}..remove(o.key)) : {...selected, o.key})),
              ),
          ]),
        ]),
      );

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        _group(tr('Địa điểm', 'Location'), {
          'Ho Chi Minh': 'TP. Hồ Chí Minh', 'Hanoi': 'Hà Nội', 'Da Nang': 'Đà Nẵng', 'Remote': tr('Từ xa', 'Remote'),
        }, _f.locations, (v) => _f.copyWith(locations: v)),
        _group(tr('Cấp bậc', 'Level'), {for (final l in const ['Fresher', 'Junior', 'Middle', 'Senior', 'Lead']) l: l}, _f.levels, (v) => _f.copyWith(levels: v)),
        _group(tr('Hình thức', 'Type'), {
          'Full-time': tr('Toàn thời gian', 'Full-time'), 'Hybrid': 'Hybrid', 'Remote': tr('Từ xa', 'Remote'),
        }, _f.types, (v) => _f.copyWith(types: v)),
        FieldLabel(tr('Lương từ', 'Salary from')),
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final m in const [0, 10, 20, 30, 50])
            Pill(label: m == 0 ? tr('Bất kỳ', 'Any') : tr('$m triệu', '${m}M VND'), active: _f.salaryMin == m * 1000000, onTap: () => setState(() => _f = _f.copyWith(salaryMin: m * 1000000))),
        ]),
        const SizedBox(height: 20),
        FieldLabel(tr('Sắp xếp', 'Sort by')),
        Wrap(spacing: 8, children: [
          Pill(label: tr('Mới nhất', 'Newest'), active: !_f.bySalary, onTap: () => setState(() => _f = _f.copyWith(bySalary: false))),
          Pill(label: tr('Lương cao nhất', 'Highest salary'), active: _f.bySalary, onTap: () => setState(() => _f = _f.copyWith(bySalary: true))),
        ]),
        const SizedBox(height: 24),
        BigButton(label: tr('Xem kết quả', 'Show results'), onPressed: () => Navigator.of(context).pop(_f)),
        const SizedBox(height: 10),
        BigButton(label: tr('Xóa bộ lọc', 'Clear filters'), tone: ButtonTone.secondary, onPressed: () => Navigator.of(context).pop(const JobFilter())),
      ]);
}
