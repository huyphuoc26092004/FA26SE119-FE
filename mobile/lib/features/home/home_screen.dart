import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../widgets/kit.dart';
import '../auth/auth_controller.dart';
import '../auth/auth_screens.dart' show CcvMark;
import '../jobs/job_widgets.dart';
import '../notifications/notifications_screen.dart' show NotificationBell;
import '../resumes/template_picker_screen.dart';

const _divider = BorderSide(color: AppColors.border);
const _eyebrow = TextStyle(fontSize: 12, color: AppColors.muted, letterSpacing: .8);

/// First screen of the app: greeting, main CV, next consultation, tools,
/// matched jobs and the roadmap in progress. A person without a CV gets the
/// three steps to start instead.
class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final name = ref.watch(authProvider.select((a) => a.user?.name)) ?? '';
    final resumes = ref.watch(resumesProvider).value;
    final isNew = resumes != null && resumes.isEmpty;
    final matchCount = ref.watch(homeMatchesProvider).value?.jobs.length;

    return SafeArea(
      bottom: false,
      child: RefreshIndicator(
        color: AppColors.brand,
        onRefresh: () async {
          ref.invalidate(careerProfileProvider);
          ref.invalidate(resumesProvider);
          ref.invalidate(bookingsProvider);
          ref.invalidate(roadmapsProvider);
          ref.invalidate(notificationsProvider);
          ref.invalidate(homeMatchesProvider);
          await ref.read(homeMatchesProvider.future).then((_) {}, onError: (_) {});
        },
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(20, 6, 20, 32),
          children: [
            _Header(name: name),
            const SizedBox(height: 18),
            _Greeting(name: name, isNew: isNew, matchCount: matchCount),
            const SizedBox(height: 22),
            if (isNew)
              const _NewUserStart()
            else ...[
              _SearchPill(onTap: () => context.go('/jobs')),
              const SizedBox(height: 22),
              const _MainCv(),
              const _NextConsultation(),
              const SizedBox(height: 22),
              const _Tools(),
              const SizedBox(height: 28),
              const _Matches(),
              const _Roadmap(),
            ],
          ],
        ),
      ),
    );
  }
}

String _firstName(String name) {
  final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
  return parts.isEmpty ? '' : parts.last;
}

String _today() {
  final d = DateTime.now();
  final date = '${d.day.toString().padLeft(2, '0')}/${d.month.toString().padLeft(2, '0')}';
  const vi = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'];
  const en = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  return tr('${vi[d.weekday - 1]}, $date', '${en[d.weekday - 1]}, $date');
}

class _Header extends StatelessWidget {
  const _Header({required this.name});
  final String name;

  @override
  Widget build(BuildContext context) => SizedBox(
        height: 52,
        child: Row(children: [
          const CcvMark(height: 28),
          const Spacer(),
          IconButton(
            tooltip: tr('Tìm việc', 'Search jobs'),
            onPressed: () => context.go('/jobs'),
            icon: const Icon(Icons.search, color: AppColors.ink),
          ),
          const NotificationBell(),
          const SizedBox(width: 4),
          Semantics(
            button: true,
            label: tr('Tài khoản', 'Account'),
            child: GestureDetector(onTap: () => context.go('/account'), child: Initials(name, size: 36)),
          ),
        ]),
      );
}

class _Greeting extends StatelessWidget {
  const _Greeting({required this.name, required this.isNew, required this.matchCount});
  final String name;
  final bool isNew;
  final int? matchCount;

  @override
  Widget build(BuildContext context) {
    final first = _firstName(name);
    final hello = first.isEmpty ? tr('Xin chào.', 'Hello.') : tr('Chào $first.', 'Hi $first.');
    const big = TextStyle(fontSize: 30, height: 1.18, fontWeight: FontWeight.w500, letterSpacing: -.6, color: AppColors.ink);
    const accent = TextStyle(color: AppColors.brand);
    final List<InlineSpan> second = isNew
        ? [TextSpan(text: tr('Bắt đầu với ', 'Start with ')), TextSpan(text: tr('CV của bạn.', 'your CV.'), style: accent)]
        : matchCount != null && matchCount! > 0
            ? [TextSpan(text: tr('$matchCount việc làm', '$matchCount jobs'), style: accent), TextSpan(text: tr(' hợp với bạn.', ' suit you.'))]
            : [TextSpan(text: tr('Chúc bạn một ngày tốt.', 'Have a good day.'))];
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(isNew ? tr('Chào mừng đến với CCV', 'Welcome to CCV') : _today(), style: const TextStyle(fontSize: 13, color: AppColors.muted)),
      const SizedBox(height: 8),
      Text.rich(TextSpan(style: big, children: [TextSpan(text: '$hello\n'), ...second])),
      if (isNew) ...[
        const SizedBox(height: 10),
        Text(
          tr('Có CV, CCV sẽ chấm điểm ATS và gợi ý việc làm hợp với bạn mỗi ngày.',
              'With a CV, CCV scores it for ATS and suggests jobs that suit you every day.'),
          style: const TextStyle(fontSize: 14, height: 1.5, color: AppColors.muted),
        ),
      ],
    ]);
  }
}

class _SearchPill extends StatelessWidget {
  const _SearchPill({required this.onTap});
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Material(
        color: AppColors.surface,
        shape: const StadiumBorder(side: _divider),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: SizedBox(
            height: 48,
            child: Row(children: [
              const SizedBox(width: 16),
              const Icon(Icons.search, size: 19, color: AppColors.muted),
              const SizedBox(width: 10),
              Text(tr('Tìm việc, công ty, kỹ năng', 'Search jobs, companies, skills'), style: const TextStyle(fontSize: 14, color: AppColors.muted)),
            ]),
          ),
        ),
      );
}

/// Thin progress line used across the home screen.
class _Line extends StatelessWidget {
  const _Line(this.value, {this.color = AppColors.brand});
  final num value;
  final Color color;

  @override
  Widget build(BuildContext context) => ClipRRect(
        borderRadius: BorderRadius.circular(2),
        child: LinearProgressIndicator(value: value.clamp(0, 100) / 100, minHeight: 3, backgroundColor: AppColors.slate200, color: color),
      );
}

class _MainCv extends ConsumerWidget {
  const _MainCv();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final resumes = ref.watch(resumesProvider).value;
    final profile = ref.watch(careerProfileProvider).value;
    if (resumes == null) return const SizedBox.shrink();
    final ready = resumes.where((r) => r.isReady).toList();
    final main = ready.where((r) => r.isPrimary).firstOrNull ?? ready.firstOrNull;
    final pending = main == null ? resumes.firstOrNull : null;
    final cv = main ?? pending;
    if (cv == null) return const SizedBox.shrink();
    final score = main?.atsScore;

    return Container(
      padding: const EdgeInsets.symmetric(vertical: 16),
      decoration: const BoxDecoration(border: Border(top: _divider, bottom: _divider)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        InkWell(
          onTap: () => context.push(main == null ? '/resumes' : '/resumes/${cv.id}'),
          child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(
                  main == null ? tr('CV CẦN XÁC NHẬN', 'CV TO CONFIRM') : tr('CV CHÍNH · SẴN SÀNG', 'MAIN CV · READY'),
                  style: _eyebrow.copyWith(color: main == null ? AppColors.warning : AppColors.muted),
                ),
                const SizedBox(height: 3),
                Text(cv.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w500)),
              ]),
            ),
            if (score != null) ...[
              const SizedBox(width: 12),
              Text('$score', style: const TextStyle(fontSize: 34, height: 1, fontWeight: FontWeight.w500, color: AppColors.brand)),
              const SizedBox(width: 4),
              const Text('ATS', style: TextStyle(fontSize: 12, color: AppColors.muted)),
            ] else if (main == null)
              TextButton(onPressed: () => context.go('/resumes'), child: Text(tr('Xác nhận', 'Confirm'))),
          ]),
        ),
        if (score != null) ...[const SizedBox(height: 12), _Line(score)],
        if (profile != null) ...[
          const SizedBox(height: 10),
          Row(children: [
            Expanded(
              child: Text(tr('Hồ sơ nghề nghiệp đã xong ${profile.completion}%', 'Career profile ${profile.completion}% done'),
                  style: const TextStyle(fontSize: 13, color: AppColors.muted)),
            ),
            GestureDetector(
              onTap: () => context.push('/account/career-profile'),
              child: Text(profile.completion < 100 ? tr('Hoàn thiện', 'Complete') : tr('Xem', 'View'),
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500, color: AppColors.brand)),
            ),
          ]),
        ],
      ]),
    );
  }
}

class _NextConsultation extends ConsumerWidget {
  const _NextConsultation();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final now = DateTime.now();
    final upcoming = (ref.watch(bookingsProvider).value ?? const <Booking>[])
        .where((b) => const ['PENDING', 'ACCEPTED'].contains(b.status) && b.endsAt.isAfter(now))
        .toList()
      ..sort((a, b) => a.startsAt.compareTo(b.startsAt));
    final b = upcoming.firstOrNull;
    if (b == null) return const SizedBox.shrink();
    const vi = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'];
    const en = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    final day = '${b.startsAt.day.toString().padLeft(2, '0')}/${b.startsAt.month.toString().padLeft(2, '0')}';
    final when = '${formatTime(b.startsAt)} · ${tr('${vi[b.startsAt.weekday - 1]}, $day', '${en[b.startsAt.weekday - 1]}, $day')}';
    final topic = b.targetRole.isNotEmpty ? b.targetRole : b.subject;
    const mint = TextStyle(fontSize: 12, color: AppColors.mint, letterSpacing: .8);

    return Padding(
      padding: const EdgeInsets.only(top: 22),
      child: Container(
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(color: AppColors.night, borderRadius: BorderRadius.circular(18)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            Expanded(child: Text(tr('BUỔI TƯ VẤN SẮP TỚI', 'NEXT CONSULTATION'), style: mint)),
            Text(b.status == 'ACCEPTED' ? tr('Đã xác nhận', 'Confirmed') : tr('Chờ xác nhận', 'Awaiting'),
                style: const TextStyle(fontSize: 12, color: AppColors.mint)),
          ]),
          const SizedBox(height: 14),
          Text(when, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w500, letterSpacing: -.3, color: Colors.white)),
          const SizedBox(height: 4),
          Text(
            [tr('Với ${b.consultantName}', 'With ${b.consultantName}'), if (topic.isNotEmpty) topic].join(' · '),
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontSize: 14, color: Color(0xFFC9D6CF)),
          ),
          const SizedBox(height: 14),
          Row(children: [
            Expanded(
              child: TextButton(
                onPressed: () => context.push('/consultations/${b.id}'),
                style: TextButton.styleFrom(
                  backgroundColor: AppColors.canvas,
                  foregroundColor: AppColors.night,
                  minimumSize: const Size.fromHeight(44),
                  shape: const StadiumBorder(),
                  textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500),
                ),
                child: Text(tr('Xem chi tiết', 'Details')),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: TextButton(
                onPressed: () => context.go('/consultations'),
                style: TextButton.styleFrom(
                  foregroundColor: Colors.white,
                  minimumSize: const Size.fromHeight(44),
                  shape: const StadiumBorder(side: BorderSide(color: Color(0xFF3C5249))),
                  textStyle: const TextStyle(fontSize: 14),
                ),
                child: Text(tr('Lịch tư vấn', 'All sessions')),
              ),
            ),
          ]),
        ]),
      ),
    );
  }
}

class _Tools extends ConsumerWidget {
  const _Tools();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final topJob = ref.watch(homeMatchesProvider).value?.jobs.firstOrNull?.job;
    final tools = <(String, String, VoidCallback)>[
      (tr('Trợ lý nghề nghiệp', 'Career assistant'), tr('Hỏi về CV, phỏng vấn', 'Ask about CVs, interviews'), () => context.push('/assistant')),
      (tr('Kiểm tra kỹ năng', 'Skill test'), tr('Theo mô tả công việc', 'From a job description'), () => context.push('/assessments')),
      (
        tr('Độ phù hợp CV', 'CV fit'),
        tr('So CV với một việc', 'Compare a CV with a job'),
        () => topJob == null ? context.go('/jobs') : context.push('/jobs/${topJob.id}/fit'),
      ),
      (tr('Thư ứng tuyển', 'Cover letters'), tr('Viết và nhờ kiểm tra', 'Write and get it checked'), () => context.push('/applications')),
    ];
    Widget cell(int i) {
      final (title, detail, onTap) = tools[i];
      final left = i.isEven;
      return Expanded(
        child: InkWell(
          onTap: onTap,
          child: Container(
            padding: EdgeInsets.fromLTRB(left ? 0 : 14, 14, left ? 12 : 0, 14),
            decoration: BoxDecoration(border: Border(bottom: _divider, right: left ? _divider : BorderSide.none)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text((i + 1).toString().padLeft(2, '0'), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.brand)),
              const SizedBox(height: 4),
              Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
              const SizedBox(height: 4),
              Text(detail, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, color: AppColors.muted)),
            ]),
          ),
        ),
      );
    }

    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text(tr('CÔNG CỤ', 'TOOLS'), style: _eyebrow.copyWith(fontSize: 13, fontWeight: FontWeight.w500)),
      const SizedBox(height: 10),
      Container(
        decoration: const BoxDecoration(border: Border(top: _divider)),
        child: Column(children: [
          IntrinsicHeight(child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [cell(0), cell(1)])),
          IntrinsicHeight(child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [cell(2), cell(3)])),
        ]),
      ),
    ]);
  }
}

class _SectionHead extends StatelessWidget {
  const _SectionHead(this.title, {this.trailing});
  final String title;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => Row(crossAxisAlignment: CrossAxisAlignment.baseline, textBaseline: TextBaseline.alphabetic, children: [
        Expanded(child: Text(title, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w500, letterSpacing: -.3))),
        ?trailing,
      ]);
}

class _Matches extends ConsumerWidget {
  const _Matches();

  @override
  Widget build(BuildContext context, WidgetRef ref) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        _SectionHead(
          tr('Việc làm phù hợp', 'Jobs for you'),
          trailing: GestureDetector(
            onTap: () => context.go('/jobs'),
            child: Text(tr('Tất cả', 'All'), style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: AppColors.brand)),
          ),
        ),
        const SizedBox(height: 4),
        Text(tr('Gợi ý từ CV của bạn', 'Suggested from your CV'), style: const TextStyle(fontSize: 13, color: AppColors.muted)),
        const SizedBox(height: 10),
        AsyncView(
          value: ref.watch(homeMatchesProvider),
          onRetry: () => ref.invalidate(homeMatchesProvider),
          loading: AiWaiting(tr('Đang tìm việc phù hợp với bạn…', 'Finding jobs that suit you…')),
          data: (result) {
            final matches = result.jobs.take(5).toList();
            if (matches.isEmpty) return NoRecommendations(result: result);
            return Container(
              decoration: const BoxDecoration(border: Border(bottom: _divider)),
              child: Column(children: [for (final m in matches) _MatchRow(m)]),
            );
          },
        ),
      ]);
}

class _MatchRow extends StatelessWidget {
  const _MatchRow(this.match);
  final JobMatch match;

  @override
  Widget build(BuildContext context) {
    final job = match.job;
    final hasScore = match.scoreAvailable != false;
    return InkWell(
      onTap: () => context.push('/jobs/${job.id}'),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 14),
        decoration: const BoxDecoration(border: Border(top: _divider)),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          SizedBox(
            width: 60,
            child: hasScore
                ? Text.rich(TextSpan(children: [
                    TextSpan(text: '${match.score.floor()}', style: const TextStyle(fontSize: 26, height: 1, fontWeight: FontWeight.w500)),
                    const TextSpan(text: '%', style: TextStyle(fontSize: 13)),
                  ]), style: const TextStyle(color: AppColors.brand))
                : const Text('—', style: TextStyle(fontSize: 22, color: AppColors.muted)),
          ),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(job.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500, height: 1.3)),
              const SizedBox(height: 3),
              Text([job.company, job.location].where((s) => s.isNotEmpty).join(' · '),
                  maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, color: AppColors.muted)),
              if (job.salary.isNotEmpty) ...[
                const SizedBox(height: 3),
                Text(job.salary, style: const TextStyle(fontSize: 13, color: AppColors.brand)),
              ],
            ]),
          ),
          SaveJobButton(job.id),
        ]),
      ),
    );
  }
}

class _Roadmap extends ConsumerWidget {
  const _Roadmap();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final list = ref.watch(roadmapsProvider).value ?? const <Roadmap>[];
    final r = list.where((r) => r.progress < 100).firstOrNull;
    if (r == null) return const SizedBox.shrink();
    final done = r.nodes.where((n) => n.status == 'completed').length;
    final next = r.nodes.where((n) => n.status != 'completed').firstOrNull;
    return Padding(
      padding: const EdgeInsets.only(top: 28),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        _SectionHead(
          tr('Lộ trình đang học', 'Your roadmap'),
          trailing: Text(
            r.nodes.isEmpty ? '${r.progress}%' : tr('$done / ${r.nodes.length} bước', '$done / ${r.nodes.length} steps'),
            style: const TextStyle(fontSize: 13, color: AppColors.muted),
          ),
        ),
        const SizedBox(height: 12),
        _Line(r.progress, color: AppColors.action),
        const SizedBox(height: 12),
        Row(children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(next == null ? r.title : tr('Tiếp theo: ${next.skill}', 'Next: ${next.skill}'),
                  maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
              if (next != null) ...[
                const SizedBox(height: 2),
                Text(r.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, color: AppColors.muted)),
              ],
            ]),
          ),
          const SizedBox(width: 12),
          FilledButton(
            onPressed: () => context.push('/roadmaps/${r.id}'),
            style: FilledButton.styleFrom(
              backgroundColor: AppColors.action,
              minimumSize: const Size(0, 44),
              padding: const EdgeInsets.symmetric(horizontal: 20),
              shape: const StadiumBorder(),
            ),
            child: Text(tr('Tiếp tục', 'Continue')),
          ),
        ]),
      ]),
    );
  }
}

class _NewUserStart extends StatelessWidget {
  const _NewUserStart();

  @override
  Widget build(BuildContext context) {
    Widget step(String n, String title, String detail, {Widget? trailing, VoidCallback? onTap, bool active = false, bool last = false}) => InkWell(
          onTap: onTap,
          child: Container(
            padding: const EdgeInsets.symmetric(vertical: 14),
            decoration: BoxDecoration(border: Border(top: _divider, bottom: last ? _divider : BorderSide.none)),
            child: Row(children: [
              SizedBox(
                width: 34,
                child: Text(n, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: active ? AppColors.brand : AppColors.muted)),
              ),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(title, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
                  const SizedBox(height: 2),
                  Text(detail, style: const TextStyle(fontSize: 13, color: AppColors.muted)),
                ]),
              ),
              ?trailing,
            ]),
          ),
        );

    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      BigButton(label: tr('Tải CV lên', 'Upload a CV'), icon: Icons.upload_file_outlined, onPressed: () => context.go('/resumes')),
      const SizedBox(height: 10),
      BigButton(
        label: tr('Tạo CV từ mẫu', 'Create from a template'),
        tone: ButtonTone.secondary,
        onPressed: () async {
          final picked = await pickResumeTemplate(context, allowSkip: true);
          if (picked == null || !context.mounted) return;
          context.push(picked.id.isEmpty ? '/resumes/new' : '/resumes/new?template=${Uri.encodeQueryComponent(picked.id)}');
        },
      ),
      const SizedBox(height: 26),
      Text(tr('3 BƯỚC ĐỂ BẮT ĐẦU', '3 STEPS TO START'), style: _eyebrow.copyWith(fontSize: 13, fontWeight: FontWeight.w500)),
      const SizedBox(height: 8),
      step('01', tr('Thêm CV', 'Add a CV'), tr('Tải lên hoặc tạo từ mẫu có sẵn', 'Upload one or start from a template'),
          active: true,
          trailing: Text(tr('Đang làm', 'Now'), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: AppColors.brand))),
      step('02', tr('Hoàn thiện hồ sơ nghề nghiệp', 'Complete your career profile'), tr('Vị trí mong muốn, địa điểm, mức lương', 'Target role, location, salary'),
          trailing: const Icon(Icons.chevron_right, color: AppColors.muted), onTap: () => context.push('/account/career-profile')),
      step('03', tr('Nhận gợi ý việc làm', 'Get job suggestions'), tr('Kèm % phù hợp và kỹ năng còn thiếu', 'With a match score and missing skills'),
          last: true),
      const SizedBox(height: 22),
      Material(
        color: AppColors.brand50,
        borderRadius: BorderRadius.circular(16),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => context.push('/assistant'),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 12, 14),
            child: Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(tr('Chưa có CV? Hỏi trợ lý nghề nghiệp', 'No CV yet? Ask the career assistant'),
                      style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500)),
                  const SizedBox(height: 2),
                  Text(tr('Gợi ý nên viết gì cho vị trí bạn muốn', 'What to write for the role you want'),
                      style: const TextStyle(fontSize: 13, color: Color(0xFF3F4A45))),
                ]),
              ),
              const Icon(Icons.chevron_right, color: AppColors.brand),
            ]),
          ),
        ),
      ),
    ]);
  }
}
