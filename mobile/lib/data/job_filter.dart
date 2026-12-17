import 'models.dart';
import 'text_search.dart';
import 'vn_location.dart';

String _plain(String v) => v.toLowerCase().replaceAll(RegExp(r'[\s_-]+'), '');

enum JobSort { relevance, newest, salary, nearest }

/// Search and filters of the jobs list; same rules as the web Jobs page:
/// accent-insensitive BM25 search, provinces grouped from every spelling,
/// a typed minimum salary and sorting by distance from a chosen province.
class JobFilter {
  const JobFilter({
    this.query = '',
    this.locations = const {},
    this.levels = const {},
    this.types = const {},
    this.salaryMin = 0,
    this.sort = JobSort.relevance,
    this.nearKey,
  });
  final String query;

  /// Province keys from [vnLocations].
  final Set<String> locations;
  final Set<String> levels, types;

  /// VND per month.
  final int salaryMin;
  final JobSort sort;

  /// Province the person is in, for [JobSort.nearest].
  final String? nearKey;

  int get count => locations.length + levels.length + types.length + (salaryMin > 0 ? 1 : 0) + (sort == JobSort.salary || sort == JobSort.nearest ? 1 : 0);

  JobFilter copyWith({String? query, Set<String>? locations, Set<String>? levels, Set<String>? types, int? salaryMin, JobSort? sort, String? nearKey}) => JobFilter(
        query: query ?? this.query,
        locations: locations ?? this.locations,
        levels: levels ?? this.levels,
        types: types ?? this.types,
        salaryMin: salaryMin ?? this.salaryMin,
        sort: sort ?? this.sort,
        nearKey: nearKey ?? this.nearKey,
      );

  /// Same choices, search text kept from [other].
  JobFilter keepQuery(JobFilter other) => copyWith(query: other.query);

  bool matches(Job job) {
    if (locations.isNotEmpty) {
      final keys = locationKeys(job.location);
      if (!locations.any(keys.contains)) return false;
    }
    if (levels.isNotEmpty && !levels.contains(job.level)) return false;
    // The backend sends FULL_TIME, older posts "Full-time".
    if (types.isNotEmpty && !types.any((t) => _plain(job.type).contains(_plain(t)))) return false;
    return salaryMin == 0 || (job.salaryMax ?? job.salaryMin ?? 0) >= salaryMin;
  }

  List<Job> apply(List<Job> jobs, {bool sortNewest = true}) {
    var list = jobs.where(matches).toList();
    final searching = query.trim().isNotEmpty;
    if (searching) {
      list = rankBm25<Job>(list, query, [
        SearchField((j) => j.title, weight: 3),
        SearchField((j) => j.skills.join(' '), weight: 2),
        SearchField((j) => j.company, weight: 1.5),
        SearchField((j) => '${j.location} ${displayLocation(j.location)}'),
        SearchField((j) => j.requirements.join(' '), weight: 0.5),
      ]);
    }
    num salary(Job j) => j.salaryMax ?? j.salaryMin ?? 0;
    switch (sort) {
      case JobSort.salary:
        list.sort((a, b) => salary(b).compareTo(salary(a)));
      case JobSort.nearest when nearKey != null:
        // Stable: equal distances keep the search order.
        final indexed = list.indexed.map((e) => (e.$1, e.$2, nearestDistanceKm(e.$2.location, nearKey!))).toList()
          ..sort((a, b) => a.$3 != b.$3 ? a.$3.compareTo(b.$3) : a.$1.compareTo(b.$1));
        list = [for (final e in indexed) e.$2];
      case JobSort.newest:
        list.sort((a, b) => (b.postedAt ?? DateTime(0)).compareTo(a.postedAt ?? DateTime(0)));
      default:
        if (!searching && sortNewest) list.sort((a, b) => (b.postedAt ?? DateTime(0)).compareTo(a.postedAt ?? DateTime(0)));
    }
    return list;
  }
}

/// Provinces that appear in these jobs, most jobs first.
List<(String key, int count)> locationOptions(List<Job> jobs) {
  final counts = <String, int>{};
  for (final j in jobs) {
    for (final k in locationKeys(j.location)) {
      counts[k] = (counts[k] ?? 0) + 1;
    }
  }
  final list = counts.entries.map((e) => (e.key, e.value)).toList()..sort((a, b) => b.$2.compareTo(a.$2));
  return list;
}

/// "15 – 25 triệu" from the numeric range; falls back to the text of the post.
String formatSalary(Job job, {bool vi = true}) {
  String m(num v) {
    final x = v / 1000000;
    return x == x.roundToDouble() ? x.toStringAsFixed(0) : x.toStringAsFixed(1).replaceAll('.', vi ? ',' : '.');
  }

  final lo = job.salaryMin, hi = job.salaryMax;
  final unit = vi ? 'triệu' : 'M VND';
  if (lo != null && lo > 0 && hi != null && hi > 0) return lo == hi ? '${m(lo)} $unit' : '${m(lo)} – ${m(hi)} $unit';
  if (lo != null && lo > 0) return vi ? 'Từ ${m(lo)} $unit' : 'From ${m(lo)} $unit';
  if (hi != null && hi > 0) return vi ? 'Đến ${m(hi)} $unit' : 'Up to ${m(hi)} $unit';
  return job.salary;
}
