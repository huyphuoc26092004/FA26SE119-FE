import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_client.dart';
import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/repository.dart';
import '../../widgets/kit.dart';

/// One job as a tappable card; shared by the home and jobs screens.
class JobCard extends ConsumerWidget {
  const JobCard({super.key, required this.job, this.match, this.resumeId, this.careerProfile = false});
  final Job job;
  final int? match;
  final String? resumeId;
  final bool careerProfile;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final saved = ref.watch(savedJobsProvider).contains(job.id);
    final applied = ref.watch(appliedJobsProvider).contains(job.id);
    return AppCard(
      onTap: () => context.push(Uri(
        path: '/jobs/${job.id}',
        queryParameters: {
          'cvId': ?resumeId,
          if (careerProfile) 'basis': 'CAREER_PROFILE',
        },
      ).toString()),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          CompanyBadge(job.initial),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(job.title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w500, height: 1.3)),
              const SizedBox(height: 2),
              Text(job.company, maxLines: 1, overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 13, color: AppColors.muted)),
            ]),
          ),
          IconButton(
            visualDensity: VisualDensity.compact,
            tooltip: tr('Lưu', 'Save'),
            icon: Icon(saved ? Icons.bookmark : Icons.bookmark_border, color: saved ? AppColors.brand : AppColors.subtle),
            onPressed: () => toggleSavedJob(context, ref, job.id),
          ),
        ]),
        if (job.location != null) ...[
          const SizedBox(height: 10),
          Row(children: [
            const Icon(Icons.place_outlined, size: 15, color: AppColors.muted),
            const SizedBox(width: 4),
            Expanded(child: Text(job.location!, maxLines: 1, overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 13, color: AppColors.muted))),
          ]),
        ],
        if (job.salary != null) ...[
          const SizedBox(height: 4),
          Text(job.salary!, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500)),
        ],
        const SizedBox(height: 12),
        Row(children: [
          Expanded(
            child: Wrap(spacing: 6, runSpacing: 6, children: [
              if (match != null) Tag('$match% ${tr('phù hợp', 'match')}', tone: TagTone.brand),
              if (applied) Tag(tr('Đã ứng tuyển', 'Applied')),
              for (final s in job.skills.take(2)) Tag(s),
            ]),
          ),
          Text(relativeDate(job.postedAt), style: const TextStyle(fontSize: 12, color: AppColors.subtle)),
        ]),
      ]),
    );
  }
}

/// Bookmark tap: saves to / removes from the saved jobs on the server.
Future<void> toggleSavedJob(BuildContext context, WidgetRef ref, String jobId) async {
  try {
    final now = await ref.read(savedJobsProvider.notifier).toggle(jobId);
    if (context.mounted) toast(context, now ? tr('Đã lưu việc làm', 'Job saved') : tr('Đã bỏ lưu', 'Removed from saved'));
  } catch (e) {
    if (context.mounted) toast(context, ApiException.from(e).message);
  }
}

class CompanyBadge extends StatelessWidget {
  const CompanyBadge(this.letter, {super.key, this.size = 44});
  final String letter;
  final double size;

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        alignment: Alignment.center,
        decoration: BoxDecoration(color: AppColors.brand50, borderRadius: BorderRadius.circular(size * .28)),
        child: Text(letter, style: TextStyle(fontSize: size * .36, fontWeight: FontWeight.w500, color: AppColors.brand)),
      );
}

enum _Tab { all, recommended, saved, applied }

class JobsScreen extends ConsumerStatefulWidget {
  const JobsScreen({super.key});
  @override
  ConsumerState<JobsScreen> createState() => _JobsScreenState();
}

class _JobsScreenState extends ConsumerState<JobsScreen> {
  final _search = TextEditingController();
  String _keyword = '';
  _Tab _tab = _Tab.all;
  String? _recommendationSource;
  Timer? _debounce;

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  void _onSearch(String v) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 400), () => setState(() => _keyword = v.trim()));
    setState(() {});
  }

  String _tabLabel(_Tab t) => switch (t) {
        _Tab.all => tr('Tất cả', 'All'),
        _Tab.recommended => tr('Phù hợp', 'For you'),
        _Tab.saved => tr('Đã lưu', 'Saved'),
        _Tab.applied => tr('Đã ứng tuyển', 'Applied'),
      };

  @override
  Widget build(BuildContext context) {
    final saved = ref.watch(savedJobsProvider);
    final applied = ref.watch(appliedJobsProvider);
    final resumes = ref.watch(resumesProvider);
    final ready = (resumes.value ?? const <Resume>[]).where((cv) => cv.status == 'READY').toList();
    final primary = ready.where((cv) => cv.isPrimary).firstOrNull ?? ready.firstOrNull;
    final selection = _recommendationSource;
    final sourceId = selection == 'CAREER_PROFILE' || ready.any((cv) => cv.id == selection)
        ? selection! : primary?.id ?? 'CAREER_PROFILE';
    final resumeId = sourceId == 'CAREER_PROFILE' ? null : sourceId;
    final matchesState = _tab != _Tab.recommended
        ? const AsyncData(<JobMatch>[])
        : resumes.hasValue
            ? ref.watch(jobRecommendationsProvider(resumeId))
            : resumes.whenData((_) => const <JobMatch>[]);
    final matches = matchesState.value ?? const <JobMatch>[];
    final scoreOf = {for (final m in matches) if (m.scoreAvailable) m.job.id: m.score};

    final AsyncValue<List<Job>> source = switch (_tab) {
      _Tab.recommended => matchesState.whenData((m) => m.map((x) => x.job).toList()),
      _Tab.saved => ref.watch(savedJobListProvider),
      _ => ref.watch(jobsProvider(_keyword)),
    };

    return Column(children: [
      Container(
        decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: AppColors.border))),
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
        child: Column(children: [
          TextField(
            controller: _search,
            onChanged: _onSearch,
            textInputAction: TextInputAction.search,
            decoration: InputDecoration(
              hintText: tr('Vị trí, công ty, kỹ năng…', 'Role, company, skill…'),
              prefixIcon: const Icon(Icons.search, size: 20, color: AppColors.subtle),
              suffixIcon: _search.text.isEmpty
                  ? null
                  : IconButton(
                      icon: const Icon(Icons.close, size: 18),
                      onPressed: () {
                        _search.clear();
                        _onSearch('');
                      }),
              contentPadding: const EdgeInsets.symmetric(vertical: 10),
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(99), borderSide: const BorderSide(color: AppColors.border)),
              enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(99), borderSide: const BorderSide(color: AppColors.border)),
              focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(99), borderSide: const BorderSide(color: AppColors.brand)),
            ),
          ),
          const SizedBox(height: 12),
          PillRow(children: [
            for (final t in _Tab.values) Pill(label: _tabLabel(t), active: _tab == t, onTap: () => setState(() => _tab = t)),
          ]),
          if (_tab == _Tab.recommended && resumes.hasValue)
            DropdownButton<String>(
              value: sourceId,
              isExpanded: true,
              items: [
                for (final cv in ready)
                  DropdownMenuItem(value: cv.id, child: Text(cv.name, overflow: TextOverflow.ellipsis)),
                DropdownMenuItem(value: 'CAREER_PROFILE', child: Text(tr('Hồ sơ nghề nghiệp', 'Career profile'))),
              ],
              onChanged: (value) => setState(() => _recommendationSource = value),
            ),
        ]),
      ),
      Expanded(
        child: source.when(
          loading: () => const Padding(padding: EdgeInsets.all(16), child: Skeleton()),
          error: (e, _) => Padding(
            padding: const EdgeInsets.all(16),
            child: ErrorBox(error: e, onRetry: () {
              ref.invalidate(jobsProvider(_keyword));
              ref.invalidate(savedJobListProvider);
              ref.invalidate(matchesProvider);
              ref.invalidate(resumesProvider);
              ref.invalidate(jobRecommendationsProvider(resumeId));
            }),
          ),
          data: (jobs) {
            final q = _keyword.toLowerCase();
            final list = jobs.where((j) {
              if ((_tab == _Tab.recommended || _tab == _Tab.saved) && q.isNotEmpty) {
                if (!'${j.title} ${j.company} ${j.skills.join(' ')}'.toLowerCase().contains(q)) return false;
              }
              if (_tab == _Tab.saved) return saved.isEmpty || saved.contains(j.id);
              if (_tab == _Tab.applied) return applied.contains(j.id);
              return true;
            }).toList();
            return ScreenList(
              onRefresh: () async {
                ref.invalidate(jobsProvider(_keyword));
                ref.invalidate(savedJobListProvider);
                if (_tab == _Tab.recommended) {
                  ref.invalidate(jobRecommendationsProvider(resumeId));
                  await ref.read(jobRecommendationsProvider(resumeId).future);
                }
              },
              children: [
                Padding(
                  padding: const EdgeInsets.only(left: 4),
                  child: Text(tr('${list.length} việc làm', '${list.length} jobs'),
                      style: const TextStyle(fontSize: 13, color: AppColors.subtle)),
                ),
                if (list.isEmpty)
                  EmptyBox(
                    title: _tab == _Tab.recommended
                        ? tr('Chưa tìm thấy việc phù hợp với nguồn này.', 'No matches for this source.')
                        : tr('Không có việc làm nào khớp.', 'No jobs match.'),
                  ),
                for (final j in list)
                  JobCard(
                    job: j,
                    match: scoreOf[j.id],
                    resumeId: _tab == _Tab.recommended ? resumeId : null,
                    careerProfile: _tab == _Tab.recommended && resumeId == null,
                  ),
              ],
            );
          },
        ),
      ),
    ]);
  }
}
