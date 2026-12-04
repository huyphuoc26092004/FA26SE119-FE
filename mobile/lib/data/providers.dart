import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';

import '../features/auth/auth_controller.dart';
import 'models.dart';
import 'repository.dart';

/// The signed-in user's id. Data providers watch it so that one account never
/// sees what was loaded for another.
final userIdProvider = Provider<String?>((ref) => ref.watch(authProvider.select((a) => a.user?.id)));

final repositoryProvider = Provider<CandidateRepository>((ref) {
  ref.watch(userIdProvider);
  return CandidateRepository(ref.watch(apiClientProvider));
});

FutureProvider<T> _load<T>(Future<T> Function(CandidateRepository repo) load) =>
    FutureProvider.autoDispose<T>((ref) => load(ref.watch(repositoryProvider)), retry: (_, _) => null);

FutureProviderFamily<T, A> _loadBy<T, A>(Future<T> Function(CandidateRepository repo, A arg) load) =>
    FutureProvider.autoDispose.family<T, A>((ref, arg) => load(ref.watch(repositoryProvider), arg), retry: (_, _) => null);

final careerProfileProvider = FutureProvider.autoDispose<CareerProfile>((ref) {
  final name = ref.watch(authProvider.select((a) => a.user?.name));
  return ref.watch(repositoryProvider).careerProfile(name ?? '');
}, retry: (_, _) => null);

final jobsProvider = _load((r) => r.allJobs());
final jobProvider = _loadBy((r, String id) => r.job(id));
final savedJobListProvider = _load((r) => r.savedJobs());
final resumesProvider = _load((r) => r.resumes());
final resumeProvider = _loadBy((r, String id) => r.resume(id));
final resumeTemplatesProvider = _load((r) => r.resumeTemplates());
final analysisProvider = _loadBy((r, String id) => r.latestAnalysis(id));
final alignmentProvider = _loadBy((r, String id) => r.latestAlignment(id));
final skillsCatalogProvider = _load((r) => r.skillsCatalog());
final assessmentsProvider = _load((r) => r.assessments());
final assessmentProvider = _loadBy((r, String id) => r.assessment(id));
final roadmapsProvider = _load((r) => r.roadmaps());
final roadmapProvider = _loadBy((r, String id) => r.roadmap(id));
final roadmapsForTestProvider = _loadBy((r, String assessmentId) => r.roadmaps(assessmentId: assessmentId));
final consultationServicesProvider = _load((r) => r.consultationServices());
final consultationOrdersProvider = _load((r) => r.consultationOrders());
final consultantsProvider = _loadBy((r, String role) => r.consultants(role));
final openSlotsProvider = _loadBy((r, DateTime day) => r.openSlots(day));
final bookingsProvider = _load((r) => r.bookings());
final adviceProvider = _loadBy((r, String threadId) => r.advice(threadId));
final legacyConsultationsProvider = _load((r) => r.legacyConsultations());
final consultationMessagesProvider = _loadBy((r, String id) => r.consultationMessages(id));
final plansProvider = _load((r) => r.plans());
final subscriptionProvider = _load((r) => r.subscription());
final tokenPacksProvider = _load((r) => r.tokenPacks());
final paymentOrdersProvider = _load((r) => r.paymentOrders());
final invoicesProvider = _load((r) => r.invoices());
final paymentReportsProvider = _load((r) => r.paymentReports());
final aiUsageProvider = _load((r) => r.aiUsage());
final notificationsProvider = _load((r) => r.notifications());
final announcementsProvider = _load((r) => r.announcements());
final sessionsProvider = _load((r) => r.sessions());
final conversationsProvider = _load((r) => r.conversations());
final conversationProvider = _loadBy((r, String id) => r.conversation(id));
final ticketsProvider = _load((r) => r.tickets());
final ticketProvider = _loadBy((r, String id) => r.ticket(id));

final applicationDraftsProvider = FutureProvider.autoDispose.family<List<ApplicationDraft>, String?>(
  (ref, jobId) => ref.watch(repositoryProvider).applicationDrafts(ref.watch(userIdProvider) ?? '', jobId: jobId),
  retry: (_, _) => null,
);

/// Matching costs AI tokens, so results stay while the app is open and are
/// dropped when a CV or the career profile changes ([forgetMatches]).
final homeMatchesProvider = FutureProvider<Recommendations>((ref) => ref.watch(repositoryProvider).recommendAuto(), retry: (_, _) => null);

/// Recommendations from one CV, or from the career profile when the id is null.
final recommendationsProvider = FutureProvider.family<Recommendations, String?>(
  (ref, resumeId) => ref.watch(repositoryProvider).recommend(resumeId),
  retry: (_, _) => null,
);

typedef MatchKey = ({String jobId, String? resumeId});
final jobMatchProvider = FutureProvider.family<JobMatch, MatchKey>(
  (ref, key) => ref.watch(repositoryProvider).jobMatch(key.jobId, key.resumeId),
  retry: (_, _) => null,
);

void forgetMatches(WidgetRef ref) {
  ref.invalidate(homeMatchesProvider);
  ref.invalidate(recommendationsProvider);
  ref.invalidate(jobMatchProvider);
}

/// Refresh every list that shows CVs after one changed.
void resumesChanged(WidgetRef ref, [String? id]) {
  ref.invalidate(resumesProvider);
  if (id != null) {
    ref.invalidate(resumeProvider(id));
    ref.invalidate(analysisProvider(id));
    ref.invalidate(alignmentProvider(id));
  }
  forgetMatches(ref);
}

/// Saved job ids, changed on screen before the server answers.
class SavedJobs extends Notifier<Set<String>> {
  @override
  Set<String> build() {
    if (ref.watch(userIdProvider) != null) {
      ref.watch(repositoryProvider).savedJobIds().then((ids) {
        if (ref.mounted) state = ids;
      }, onError: (_) {});
    }
    return {};
  }

  Future<bool> toggle(String id) async {
    final repo = ref.read(repositoryProvider);
    final before = state;
    final saved = !before.contains(id);
    state = saved ? {...before, id} : ({...before}..remove(id));
    try {
      await (saved ? repo.saveJob(id) : repo.unsaveJob(id));
      ref.invalidate(savedJobListProvider);
      return saved;
    } catch (_) {
      state = before;
      rethrow;
    }
  }
}

final savedJobsProvider = NotifierProvider<SavedJobs, Set<String>>(SavedJobs.new);

/// Background AI work. The backend runs one AI task per candidate at a time,
/// so a single tracker follows it and the shell shows one banner.
class AiTaskState {
  const AiTaskState({this.active, this.finished});
  final AiTask? active;

  /// Ended while the app was open and not dismissed yet.
  final AiTask? finished;
}

class AiTasks extends Notifier<AiTaskState> with WidgetsBindingObserver {
  Timer? _timer;
  final _running = <String>{};
  bool _polling = false;

  @override
  AiTaskState build() {
    _timer?.cancel();
    _running.clear();
    if (ref.watch(userIdProvider) != null) {
      WidgetsBinding.instance.addObserver(this);
      ref.onDispose(() {
        WidgetsBinding.instance.removeObserver(this);
        _timer?.cancel();
      });
      _schedule(Duration.zero);
    }
    return const AiTaskState();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _schedule(Duration.zero);
    if (state == AppLifecycleState.paused) _timer?.cancel();
  }

  void _schedule(Duration delay) {
    _timer?.cancel();
    _timer = Timer(delay, _poll);
  }

  Future<void> _poll() async {
    if (_polling) return;
    _polling = true;
    try {
      _apply(await ref.read(repositoryProvider).aiTasks());
    } catch (_) {
      // A missed poll is harmless; the next one catches up.
    } finally {
      _polling = false;
      if (ref.mounted && ref.read(userIdProvider) != null) {
        _schedule(Duration(milliseconds: state.active == null ? 8000 : 2500));
      }
    }
  }

  void _apply(List<AiTask> tasks) {
    if (!ref.mounted) return;
    AiTask? finished;
    for (final t in tasks) {
      if (t.active) {
        _running.add(t.id);
      } else if (_running.remove(t.id)) {
        finished ??= t;
        if (t.kind == 'ASSESSMENT') ref.invalidate(assessmentsProvider);
        if (t.kind == 'ROADMAP') {
          ref.invalidate(roadmapsProvider);
          ref.invalidate(roadmapsForTestProvider);
        }
        ref.invalidate(subscriptionProvider);
      }
    }
    final active = tasks.where((t) => t.active).firstOrNull;
    // Screens that wait for a plain AI call show its result themselves.
    if (finished?.kind == 'AI') finished = null;
    state = AiTaskState(active: active, finished: active != null ? null : finished ?? state.finished);
  }

  /// Follow a task that was just started.
  void track(AiTask task) {
    _running.add(task.id);
    state = AiTaskState(active: task);
    _schedule(const Duration(milliseconds: 1500));
  }

  Future<void> cancel() async {
    final task = state.active;
    if (task == null) return;
    await ref.read(repositoryProvider).cancelAiTask(task.id);
    _running.remove(task.id);
    state = const AiTaskState();
    _schedule(const Duration(seconds: 1));
  }

  void dismiss() => state = AiTaskState(active: state.active);
}

final aiTasksProvider = NotifierProvider<AiTasks, AiTaskState>(AiTasks.new);
