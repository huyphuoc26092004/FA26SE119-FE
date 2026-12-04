import 'models.dart';

const _locationAliases = {
  'Ho Chi Minh': ['ho chi minh', 'hồ chí minh', 'hcm', 'sài gòn', 'saigon'],
  'Hanoi': ['hanoi', 'ha noi', 'hà nội'],
  'Da Nang': ['da nang', 'đà nẵng'],
  'Remote': ['remote', 'từ xa'],
};

String _plain(String v) => v.toLowerCase().replaceAll(RegExp(r'[\s_-]+'), '');

/// Search and filters of the jobs list; same rules as the web Jobs page.
class JobFilter {
  const JobFilter({this.query = '', this.locations = const {}, this.levels = const {}, this.types = const {}, this.salaryMin = 0, this.bySalary = false});
  final String query;
  final Set<String> locations, levels, types;
  final int salaryMin;
  final bool bySalary;

  int get count => locations.length + levels.length + types.length + (salaryMin > 0 ? 1 : 0) + (bySalary ? 1 : 0);

  JobFilter copyWith({String? query, Set<String>? locations, Set<String>? levels, Set<String>? types, int? salaryMin, bool? bySalary}) => JobFilter(
        query: query ?? this.query,
        locations: locations ?? this.locations,
        levels: levels ?? this.levels,
        types: types ?? this.types,
        salaryMin: salaryMin ?? this.salaryMin,
        bySalary: bySalary ?? this.bySalary,
      );

  bool matches(Job job) {
    final q = query.trim().toLowerCase();
    if (q.isNotEmpty && !'${job.title} ${job.company} ${job.skills.join(' ')}'.toLowerCase().contains(q)) return false;
    final place = job.location.toLowerCase();
    if (locations.isNotEmpty && !locations.any((l) => _locationAliases[l]!.any(place.contains))) return false;
    if (levels.isNotEmpty && !levels.contains(job.level)) return false;
    // The backend sends FULL_TIME, older posts "Full-time".
    if (types.isNotEmpty && !types.any((t) => _plain(job.type).contains(_plain(t)))) return false;
    return salaryMin == 0 || (job.salaryMax ?? job.salaryMin ?? 0) >= salaryMin;
  }

  List<Job> apply(List<Job> jobs, {bool sortNewest = true}) {
    final list = jobs.where(matches).toList();
    if (bySalary) {
      list.sort((a, b) => (b.salaryMax ?? b.salaryMin ?? 0).compareTo(a.salaryMax ?? a.salaryMin ?? 0));
    } else if (sortNewest) {
      list.sort((a, b) => (b.postedAt ?? DateTime(0)).compareTo(a.postedAt ?? DateTime(0)));
    }
    return list;
  }
}
