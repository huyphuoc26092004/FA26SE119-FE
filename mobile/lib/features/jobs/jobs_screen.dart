import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/job_filter.dart';
import '../../data/models.dart';
import '../../data/vn_location.dart';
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

  /// Province of the career profile, used for "nearest" until the person picks one.
  String? get _homeKey => locationKeys(ref.read(careerProfileProvider).value?.location).where((k) => locationByKey(k)?.lat != null).firstOrNull;

  Future<void> _openFilters() async {
    final jobs = ref.read(jobsProvider).value ?? const <Job>[];
    final result = await showAppSheet<JobFilter>(context, title: tr('Lọc việc làm', 'Filter jobs'), builder: (_) => _FilterSheet(initial: _filter, jobs: jobs, homeKey: _homeKey));
    if (result != null) _update(result.keepQuery(_filter));
  }

  Future<void> _openSort() async {
    final result = await showAppSheet<JobFilter>(context, title: tr('Sắp xếp', 'Sort by'), builder: (_) => _SortSheet(initial: _filter, homeKey: _homeKey));
    if (result != null) _update(result.keepQuery(_filter));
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
                      hintText: tr('Vị trí, công ty, kỹ năng, địa điểm', 'Role, company, skill, place'),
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
        Row(children: [
          Expanded(child: BodyText(tr('${jobs.length} việc làm', '${jobs.length} jobs'), size: 13, color: AppColors.muted)),
          TextButton.icon(
            onPressed: _openSort,
            style: TextButton.styleFrom(foregroundColor: AppColors.ink, visualDensity: VisualDensity.compact, textStyle: const TextStyle(fontSize: 13)),
            icon: const Icon(Icons.swap_vert, size: 18),
            label: Text(_sortLabel(_filter)),
          ),
        ]),
        if (_filter.sort == JobSort.nearest && _filter.nearKey != null)
          BodyText(tr('Gần ${locationByKey(_filter.nearKey!)?.label} nhất trước. Việc từ xa tính là 0 km.', 'Closest to ${locationByKey(_filter.nearKey!)?.label} first. Remote counts as 0 km.'), size: 13, color: AppColors.muted),
        if (jobs.isEmpty)
          saved && ids.isEmpty
              ? EmptyBox(title: tr('Bạn chưa lưu việc làm nào.', 'No saved jobs yet.'), detail: tr('Bấm dấu trang ở một việc làm để lưu lại.', 'Tap the bookmark on a job to keep it here.'))
              : EmptyBox(
                  title: tr('Không có việc làm nào khớp.', 'No jobs match.'),
                  action: TextButton(
                    onPressed: () {
                      _search.clear();
                      _update(JobFilter(sort: _filter.sort, nearKey: _filter.nearKey));
                    },
                    child: Text(tr('Bỏ tìm kiếm và bộ lọc', 'Clear search and filters')),
                  ),
                ),
        for (final j in visible)
          JobCard(
            job: j,
            distanceKm: _filter.sort == JobSort.nearest && _filter.nearKey != null ? nearestDistanceKm(j.location, _filter.nearKey!) : null,
            onTap: () => context.push('/jobs/${j.id}'),
          ),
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

String _sortLabel(JobFilter f) => switch (f.sort) {
      JobSort.relevance => f.query.trim().isEmpty ? tr('Mới nhất', 'Newest') : tr('Liên quan nhất', 'Most relevant'),
      JobSort.newest => tr('Mới nhất', 'Newest'),
      JobSort.salary => tr('Lương cao nhất', 'Highest salary'),
      JobSort.nearest => tr('Gần tôi nhất', 'Nearest to me'),
    };

/// Sort choices; "nearest" asks which province the person is in.
class _SortSheet extends StatefulWidget {
  const _SortSheet({required this.initial, this.homeKey});
  final JobFilter initial;
  final String? homeKey;
  @override
  State<_SortSheet> createState() => _SortSheetState();
}

class _SortSheetState extends State<_SortSheet> {
  late JobFilter _f = widget.initial.nearKey == null && widget.homeKey != null ? widget.initial.copyWith(nearKey: widget.homeKey) : widget.initial;

  @override
  Widget build(BuildContext context) {
    final options = [
      (JobSort.relevance, tr('Liên quan nhất', 'Most relevant'), tr('Khi tìm kiếm: khớp tiêu đề, kỹ năng, công ty. Không tìm: tin mới trước.', 'When searching: title, skills, company. Otherwise newest first.')),
      (JobSort.newest, tr('Mới nhất', 'Newest'), tr('Tin đăng gần đây trước.', 'Latest posts first.')),
      (JobSort.salary, tr('Lương cao nhất', 'Highest salary'), tr('Theo mức lương tối đa trong tin.', 'By the top of the salary range.')),
      (JobSort.nearest, tr('Gần tôi nhất', 'Nearest to me'), tr('Theo khoảng cách từ tỉnh/thành bạn đang ở.', 'By distance from your province.')),
    ];
    final cities = vnLocations.where((l) => l.lat != null).toList();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      for (final (sort, label, hint) in options)
        ListTile(
          contentPadding: EdgeInsets.zero,
          leading: Icon(_f.sort == sort ? Icons.radio_button_checked : Icons.radio_button_unchecked, color: _f.sort == sort ? AppColors.action : AppColors.subtle),
          title: Text(label, style: const TextStyle(fontSize: 15)),
          subtitle: Text(hint, style: const TextStyle(fontSize: 13, color: AppColors.muted)),
          onTap: () => setState(() => _f = _f.copyWith(sort: sort)),
        ),
      if (_f.sort == JobSort.nearest) ...[
        const SizedBox(height: 8),
        PickField(
          label: tr('Bạn đang ở', 'You are in'),
          value: _f.nearKey == null ? null : locationByKey(_f.nearKey!)!.label,
          placeholder: tr('Chọn tỉnh/thành', 'Choose a province'),
          onTap: () async {
            final picked = await pickOne<VnLocation>(context, title: tr('Bạn đang ở', 'You are in'), items: cities, label: (l) => l.label, selected: locationByKey(_f.nearKey ?? ''));
            if (picked != null) setState(() => _f = _f.copyWith(nearKey: picked.key));
          },
        ),
        if (widget.homeKey != null && _f.nearKey == widget.homeKey)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: BodyText(tr('Lấy từ địa điểm mong muốn trong hồ sơ nghề nghiệp.', 'Taken from the preferred location in your career profile.'), size: 13, color: AppColors.muted),
          ),
      ],
      const SizedBox(height: 20),
      BigButton(
        label: tr('Áp dụng', 'Apply'),
        onPressed: _f.sort == JobSort.nearest && _f.nearKey == null ? null : () => Navigator.of(context).pop(_f),
      ),
    ]);
  }
}

class _FilterSheet extends StatefulWidget {
  const _FilterSheet({required this.initial, required this.jobs, this.homeKey});
  final JobFilter initial;
  final List<Job> jobs;
  final String? homeKey;
  @override
  State<_FilterSheet> createState() => _FilterSheetState();
}

class _FilterSheetState extends State<_FilterSheet> {
  late JobFilter _f = widget.initial;
  late final _salary = TextEditingController(text: widget.initial.salaryMin > 0 ? '${widget.initial.salaryMin ~/ 1000000}' : '');
  bool _allPlaces = false;

  @override
  void dispose() {
    _salary.dispose();
    super.dispose();
  }

  Widget _group(String title, Map<String, String> options, Set<String> selected, JobFilter Function(Set<String>) change, {Widget? more}) => Padding(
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
          ?more,
        ]),
      );

  void _setSalary(int millions) => setState(() {
        _f = _f.copyWith(salaryMin: millions * 1000000);
        _salary.text = millions == 0 ? '' : '$millions';
      });

  @override
  Widget build(BuildContext context) {
    final places = locationOptions(widget.jobs);
    // Selected places stay visible even when the short list hides them.
    final shown = _allPlaces ? places : [...places.take(6), ...places.skip(6).where((p) => _f.locations.contains(p.$1))];
    final millions = _f.salaryMin ~/ 1000000;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      _group(
        tr('Địa điểm', 'Location'),
        {for (final (key, count) in shown) key: '${locationByKey(key)?.label ?? key} · $count'},
        _f.locations,
        (v) => _f.copyWith(locations: v),
        more: places.length > 6
            ? TextButton(
                onPressed: () => setState(() => _allPlaces = !_allPlaces),
                child: Text(_allPlaces ? tr('Thu gọn', 'Show less') : tr('Xem tất cả ${places.length} địa điểm', 'All ${places.length} places')),
              )
            : null,
      ),
      _group(tr('Cấp bậc', 'Level'), {for (final l in const ['Fresher', 'Junior', 'Middle', 'Senior', 'Lead']) l: l}, _f.levels, (v) => _f.copyWith(levels: v)),
      _group(tr('Hình thức', 'Type'), {
        'Full-time': tr('Toàn thời gian', 'Full-time'), 'Part-time': tr('Bán thời gian', 'Part-time'), 'Hybrid': 'Hybrid', 'Remote': tr('Từ xa', 'Remote'),
      }, _f.types, (v) => _f.copyWith(types: v)),
      FieldLabel(tr('Lương tối thiểu (triệu/tháng)', 'Minimum salary (million VND/month)')),
      TextField(
        controller: _salary,
        keyboardType: TextInputType.number,
        decoration: InputDecoration(
          hintText: tr('VD: 15', 'e.g. 15'),
          suffixText: tr('triệu', 'M VND'),
          contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        ),
        onChanged: (v) => setState(() => _f = _f.copyWith(salaryMin: (int.tryParse(v.replaceAll(RegExp(r'\D'), '')) ?? 0) * 1000000)),
      ),
      const SizedBox(height: 10),
      Wrap(spacing: 8, runSpacing: 8, children: [
        for (final m in const [0, 10, 15, 20, 30, 50]) Pill(label: m == 0 ? tr('Bất kỳ', 'Any') : tr('≥ $m tr', '≥ ${m}M'), active: millions == m, onTap: () => _setSalary(m)),
      ]),
      const SizedBox(height: 6),
      BodyText(tr('Tin "Thỏa thuận" không ghi số nên sẽ bị ẩn khi đặt mức lương.', 'Posts without a number are hidden when a minimum is set.'), size: 12, color: AppColors.muted),
      const SizedBox(height: 24),
      BigButton(label: tr('Xem ${_f.apply(widget.jobs).length} việc làm', 'Show ${_f.apply(widget.jobs).length} jobs'), onPressed: () => Navigator.of(context).pop(_f)),
      const SizedBox(height: 10),
      BigButton(label: tr('Xóa bộ lọc', 'Clear filters'), tone: ButtonTone.secondary, onPressed: () => Navigator.of(context).pop(JobFilter(sort: _f.sort, nearKey: _f.nearKey))),
    ]);
  }
}
