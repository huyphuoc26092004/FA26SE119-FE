import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'core/api_errors.dart';
import 'core/i18n.dart';
import 'core/theme.dart';
import 'data/models.dart';
import 'data/providers.dart';
import 'features/account/account_screen.dart';
import 'features/account/account_settings_screens.dart';
import 'features/account/career_profile_edit_screen.dart';
import 'features/assistant/assistant_screens.dart';
import 'features/auth/auth_controller.dart';
import 'features/auth/auth_screens.dart';
import 'features/consultations/consultation_detail_screen.dart';
import 'features/consultations/consultations_screen.dart';
import 'features/consultations/new_booking_screen.dart';
import 'features/home/home_screen.dart';
import 'features/jobs/application_drafts_screen.dart';
import 'features/jobs/job_detail_screen.dart';
import 'features/jobs/job_fit_screen.dart';
import 'features/jobs/jobs_screen.dart';
import 'features/jobs/salary_screen.dart';
import 'features/learning/assessment_screens.dart';
import 'features/learning/roadmap_screens.dart';
import 'features/notifications/notifications_screen.dart';
import 'features/payments/payments_screen.dart';
import 'features/payments/sepay_screen.dart';
import 'features/plans/plans_screen.dart';
import 'features/resumes/jd_resume_screen.dart';
import 'features/resumes/resume_detail_screen.dart';
import 'features/resumes/resume_edit_screen.dart';
import 'features/resumes/resumes_screen.dart';
import 'features/support/support_screens.dart';
import 'widgets/kit.dart';

/// Re-runs the router redirect whenever the sign-in state changes.
class _AuthListenable extends ChangeNotifier {
  _AuthListenable(Ref ref) {
    ref.listen(authProvider, (_, _) => notifyListeners());
  }
}

final routerProvider = Provider<GoRouter>((ref) {
  final refresh = _AuthListenable(ref);
  return GoRouter(
    initialLocation: '/home',
    refreshListenable: refresh,
    redirect: (context, state) {
      final auth = ref.read(authProvider);
      final loc = state.matchedLocation;
      final onAuthPage = loc == '/login' || loc == '/register' || loc == '/forgot-password';
      if (auth.status == AuthStatus.loading || auth.status == AuthStatus.offline) return loc == '/splash' ? null : '/splash';
      if (auth.status == AuthStatus.signedOut) return onAuthPage ? null : '/login';
      if (auth.user != null && !auth.user!.isCandidate) return loc == '/web-workspace' ? null : '/web-workspace';
      if (onAuthPage || loc == '/splash' || loc == '/web-workspace') return '/home';
      return null;
    },
    routes: [
      GoRoute(path: '/splash', builder: (_, _) => const _Splash()),
      GoRoute(path: '/login', builder: (_, _) => const LoginScreen()),
      GoRoute(
        path: '/register',
        builder: (_, s) {
          final pending = s.extra;
          return RegisterScreen(
            pending: pending is PendingLogin ? pending : null,
            pendingGoogle: pending is PendingGoogleLogin ? pending : null,
          );
        },
      ),
      GoRoute(path: '/forgot-password', builder: (_, _) => const ForgotPasswordScreen()),
      GoRoute(path: '/web-workspace', builder: (_, _) => const _WebWorkspaceNotice()),
      StatefulShellRoute.indexedStack(
        builder: (context, state, shell) => _TabShell(shell: shell),
        branches: [
          StatefulShellBranch(
            routes: [GoRoute(path: '/home', builder: (_, _) => const HomeScreen())],
          ),
          StatefulShellBranch(
            routes: [GoRoute(path: '/jobs', builder: (_, _) => const JobsScreen())],
          ),
          StatefulShellBranch(
            routes: [GoRoute(path: '/resumes', builder: (_, _) => const ResumesScreen())],
          ),
          StatefulShellBranch(
            routes: [GoRoute(path: '/consultations', builder: (_, _) => const ConsultationsScreen())],
          ),
          StatefulShellBranch(
            routes: [GoRoute(path: '/account', builder: (_, _) => const AccountScreen())],
          ),
        ],
      ),
      // Detail screens open full-screen above the tab bar, with a back arrow.
      GoRoute(
        path: '/jobs/:id',
        builder: (_, s) => JobDetailScreen(jobId: s.pathParameters['id']!, resumeId: s.uri.queryParameters['cvId']),
      ),
      GoRoute(
        path: '/jobs/:id/fit',
        builder: (_, s) => JobFitScreen(jobId: s.pathParameters['id']!, resumeId: s.uri.queryParameters['cvId']),
      ),
      GoRoute(path: '/salary', builder: (_, _) => const SalaryScreen()),
      GoRoute(path: '/jd-fit', builder: (_, s) => PastedJdFitScreen(resumeId: s.uri.queryParameters['resumeId'])),
      GoRoute(
        path: '/applications',
        builder: (_, s) => ApplicationDraftsScreen(jobId: s.uri.queryParameters['jobId']),
      ),
      GoRoute(
        path: '/applications/edit',
        redirect: (_, s) => s.extra is ApplicationDraft ? null : '/applications',
        builder: (_, s) => ApplicationEditScreen(draft: s.extra! as ApplicationDraft),
      ),
      GoRoute(
        path: '/resumes/new',
        builder: (_, s) => ResumeEditScreen(templateId: s.uri.queryParameters['template'], generationId: s.uri.queryParameters['generation']),
      ),
      GoRoute(path: '/resumes/from-jd', builder: (_, s) => JdResumeScreen(jobId: s.uri.queryParameters['jobId'])),
      GoRoute(
        path: '/resumes/:id',
        builder: (_, s) => ResumeDetailScreen(resumeId: s.pathParameters['id']!),
      ),
      GoRoute(
        path: '/resumes/:id/edit',
        builder: (_, s) => ResumeEditScreen(resumeId: s.pathParameters['id'], generationId: s.uri.queryParameters['generation']),
      ),
      GoRoute(
        path: '/resumes/:id/analysis',
        builder: (_, s) => ResumeAnalysisScreen(resumeId: s.pathParameters['id']!),
      ),
      GoRoute(path: '/consultations/new', builder: (_, _) => const NewBookingScreen()),
      GoRoute(
        path: '/consultations/:id',
        builder: (_, s) => s.uri.queryParameters['legacy'] == '1' ? LegacyConsultationScreen(id: s.pathParameters['id']!) : ConsultationDetailScreen(id: s.pathParameters['id']!),
      ),
      GoRoute(path: '/notifications', builder: (_, _) => const NotificationsScreen()),
      GoRoute(path: '/account/profile', builder: (_, _) => const EditProfileScreen()),
      GoRoute(path: '/account/career-profile', builder: (_, _) => const CareerProfileScreen()),
      GoRoute(path: '/account/career-profile/edit', builder: (_, _) => const CareerProfileEditScreen()),
      GoRoute(path: '/account/password', builder: (_, _) => const ChangePasswordScreen()),
      GoRoute(path: '/account/sessions', builder: (_, _) => const SessionsScreen()),
      GoRoute(path: '/assessments', builder: (_, _) => const AssessmentListScreen()),
      GoRoute(
        path: '/assessments/new',
        builder: (_, s) => NewAssessmentScreen(jobId: s.uri.queryParameters['jobId']),
      ),
      GoRoute(
        path: '/assessments/:id',
        builder: (_, s) => AssessmentScreen(id: s.pathParameters['id']!),
      ),
      GoRoute(path: '/roadmaps', builder: (_, _) => const RoadmapListScreen()),
      GoRoute(
        path: '/roadmaps/:id',
        builder: (_, s) => RoadmapDetailScreen(id: s.pathParameters['id']!),
      ),
      GoRoute(path: '/assistant', builder: (_, _) => const AssistantListScreen()),
      GoRoute(
        path: '/assistant/:id',
        builder: (_, s) => AssistantChatScreen(id: s.pathParameters['id']!),
      ),
      GoRoute(path: '/plans', builder: (_, state) => PlansScreen(tokens: state.uri.queryParameters['section'] == 'tokens')),
      GoRoute(path: '/usage', builder: (_, _) => const UsageScreen()),
      GoRoute(path: '/payments', builder: (_, _) => const PaymentsScreen()),
      GoRoute(
        path: '/pay/:orderId',
        builder: (_, s) => SePayScreen(orderId: s.pathParameters['orderId']!, checkout: s.extra is SePayCheckout ? s.extra as SePayCheckout : null),
      ),
      GoRoute(path: '/support', builder: (_, _) => const SupportListScreen()),
      GoRoute(path: '/support/new', builder: (_, _) => const NewTicketScreen()),
      GoRoute(
        path: '/support/:id',
        builder: (_, s) => TicketScreen(id: s.pathParameters['id']!),
      ),
    ],
  );
});

class CcvApp extends ConsumerStatefulWidget {
  const CcvApp({super.key});
  @override
  ConsumerState<CcvApp> createState() => _CcvAppState();
}

class _CcvAppState extends ConsumerState<CcvApp> {
  @override
  void initState() {
    super.initState();
    AppLanguage.vi.addListener(_languageChanged);
  }

  @override
  void dispose() {
    AppLanguage.vi.removeListener(_languageChanged);
    super.dispose();
  }

  /// Strings come from tr(), which no widget listens to, and the router keeps
  /// built pages. Redraw every widget in place so open screens change too.
  void _languageChanged() {
    void redraw(Element e) {
      e.markNeedsBuild();
      e.visitChildren(redraw);
    }

    (context as Element).visitChildren(redraw);
  }

  @override
  Widget build(BuildContext context) {
    final router = ref.watch(routerProvider);
    return MaterialApp.router(
      title: 'CCV',
      debugShowCheckedModeBanner: false,
      theme: buildTheme(),
      routerConfig: router,
      builder: (_, child) => _AiBannerHost(router: router, child: child!),
    );
  }
}

/// Shows background AI work (skill tests, roadmaps) above every screen.
class _AiBannerHost extends ConsumerWidget {
  const _AiBannerHost({required this.router, required this.child});
  final GoRouter router;
  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tasks = ref.watch(aiTasksProvider);
    final active = tasks.active, done = tasks.finished;
    final show = active != null || done != null;
    final ok = done?.status == 'SUCCEEDED' && done?.resultId != null;
    final isTest = done?.kind == 'ASSESSMENT';
    final text = active != null
        ? tr('AI đang xử lý. Bạn có thể chuyển trang.', 'AI is working. You can keep using the app.')
        : ok
        ? (isTest ? tr('Bài kiểm tra đã sẵn sàng.', 'Your test is ready.') : tr('Lộ trình học đã sẵn sàng.', 'Your roadmap is ready.'))
        : done?.message == null
        ? tr('AI chưa làm xong. Hãy thử lại.', 'AI could not finish. Try again.')
        : translateApiError(done!.message!, vi: AppLanguage.vi.value);
    final tasksNotifier = ref.read(aiTasksProvider.notifier);
    // The app stays at the same place in the tree, so open screens keep their state.
    return Column(
      children: [
        if (show)
          AnnotatedRegion<SystemUiOverlayStyle>(
            value: SystemUiOverlayStyle.light,
            child: Material(
              color: AppColors.night,
              child: SafeArea(
                bottom: false,
                child: Padding(
                  padding: const EdgeInsets.only(left: 16, right: 4),
                  child: Row(
                    children: [
                      if (active != null) ...[
                        const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: AppColors.mint)),
                        const SizedBox(width: 12),
                      ],
                      Expanded(
                        child: Padding(
                          padding: const EdgeInsets.symmetric(vertical: 10),
                          child: Text(text, style: const TextStyle(fontSize: 13, color: Colors.white)),
                        ),
                      ),
                      if (active != null)
                        TextButton(
                          style: TextButton.styleFrom(foregroundColor: AppColors.mint),
                          onPressed: () => tasksNotifier.cancel().catchError((_) {}),
                          child: Text(tr('Dừng', 'Stop')),
                        )
                      else ...[
                        if (ok)
                          TextButton(
                            style: TextButton.styleFrom(foregroundColor: AppColors.mint),
                            onPressed: () {
                              tasksNotifier.dismiss();
                              router.push('${isTest ? '/assessments' : '/roadmaps'}/${done!.resultId}');
                            },
                            child: Text(tr('Xem', 'Open')),
                          ),
                        IconButton(
                          icon: const Icon(Icons.close, size: 18, color: Colors.white),
                          onPressed: tasksNotifier.dismiss,
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            ),
          ),
        Expanded(
          key: const ValueKey('app'),
          child: MediaQuery.removePadding(context: context, removeTop: show, child: child),
        ),
      ],
    );
  }
}

class _TabShell extends StatelessWidget {
  const _TabShell({required this.shell});
  final StatefulNavigationShell shell;

  @override
  Widget build(BuildContext context) {
    final tabs = <(IconData, IconData, String)>[
      (Icons.home_outlined, Icons.home, tr('Trang chủ', 'Home')),
      (Icons.work_outline, Icons.work, tr('Việc làm', 'Jobs')),
      (Icons.description_outlined, Icons.description, 'CV'),
      (Icons.forum_outlined, Icons.forum, tr('Tư vấn', 'Advice')),
      (Icons.person_outline, Icons.person, tr('Tài khoản', 'Account')),
    ];
    return Scaffold(
      // Home draws its own header with the logo, bell and avatar.
      appBar: shell.currentIndex == 0
          ? null
          : AppBar(
            title: Text(tabs[shell.currentIndex].$3, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w500)),
            actions: const [
              NotificationBell(),
              Padding(padding: EdgeInsets.only(right: 16, left: 4), child: CcvMark(height: 24)),
            ],
          ),
      body: shell,
      bottomNavigationBar: NavigationBar(
        selectedIndex: shell.currentIndex,
        onDestinationSelected: (i) => shell.goBranch(i, initialLocation: i == shell.currentIndex),
        destinations: [for (final t in tabs) NavigationDestination(icon: Icon(t.$1), selectedIcon: Icon(t.$2), label: t.$3)],
      ),
    );
  }
}

class _Splash extends ConsumerWidget {
  const _Splash();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final offline = ref.watch(authProvider.select((a) => a.status == AuthStatus.offline));
    return Scaffold(
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const CcvMark(height: 40),
              if (offline) ...[
                const SizedBox(height: 32),
                Text(
                  tr('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.', 'Cannot reach the server. Check your connection and try again.'),
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontSize: 15, height: 1.5),
                ),
                const SizedBox(height: 20),
                BigButton(label: tr('Thử lại', 'Try again'), onPressed: () => ref.read(authProvider.notifier).retryRestore()),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// Consultant, manager and admin accounts keep using the web app for now.
class _WebWorkspaceNotice extends ConsumerWidget {
  const _WebWorkspaceNotice();

  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(
    body: SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const CcvMark(),
            const Spacer(),
            Text(tr('App dành cho ứng viên', 'This app is for candidates'), style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w500)),
            const SizedBox(height: 8),
            Text(
              tr('Tài khoản tư vấn viên, quản lý và quản trị viên dùng bản web để làm việc.', 'Consultant, manager and admin accounts work on the web app.'),
              style: const TextStyle(fontSize: 15, height: 1.5, color: AppColors.muted),
            ),
            const Spacer(),
            BigButton(label: tr('Đăng xuất', 'Sign out'), onPressed: () => ref.read(authProvider.notifier).logout()),
          ],
        ),
      ),
    ),
  );
}
