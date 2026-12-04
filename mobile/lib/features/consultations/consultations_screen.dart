import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/api_client.dart';
import '../../core/config.dart';
import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/repository.dart';
import '../../widgets/kit.dart';

(String, TagTone) bookingStatusTag(String status) {
  switch (status.toUpperCase()) {
    case 'ACCEPTED':
      return (tr('Đã xác nhận', 'Confirmed'), TagTone.brand);
    case 'COMPLETED':
      return (tr('Hoàn thành', 'Completed'), TagTone.brand);
    case 'DECLINED':
    case 'CANCELLED':
      return (tr('Đã hủy', 'Cancelled'), TagTone.neutral);
    default:
      return (tr('Chờ xác nhận', 'Pending'), TagTone.warn);
  }
}

class ConsultationsScreen extends ConsumerWidget {
  const ConsultationsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final bookingsAsync = ref.watch(consultationBookingsProvider);
    final ordersAsync = ref.watch(consultationOrdersProvider);
    final servicesAsync = ref.watch(consultationServicesProvider);
    final legacyAsync = ref.watch(consultationsProvider);
    final fmt = NumberFormat.decimalPattern(AppLanguage.locale);

    final totalCredits = ordersAsync.value
            ?.where((o) => o.status == 'PAID')
            .fold<int>(0, (sum, o) => sum + o.sessionsRemaining) ??
        0;

    return ScreenList(
      onRefresh: () async {
        ref.invalidate(consultationBookingsProvider);
        ref.invalidate(consultationOrdersProvider);
        ref.invalidate(consultationServicesProvider);
        ref.invalidate(consultationsProvider);
      },
      children: [
        AppCard(
          dark: true,
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(tr('Tư vấn nghề nghiệp 1-1', '1-on-1 Career Consultation'),
                style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w500, color: Colors.white)),
            const SizedBox(height: 6),
            Text(
              tr('Mua gói lượt tư vấn qua SePay, chọn ca làm việc của cố vấn và tham gia qua Google Meet.',
                  'Buy session packs via SePay, book consultant shift slots and join via Google Meet.'),
              style: TextStyle(fontSize: 13, height: 1.5, color: Colors.white.withValues(alpha: .8)),
            ),
            const SizedBox(height: 12),
            Tag('${tr('Lượt còn lại:', 'Credits left:')} $totalCredits', tone: TagTone.brand),
          ]),
        ),
        Row(children: [
          Expanded(
            child: BigButton(
              label: tr('Đặt lịch tư vấn', 'Book a session'),
              onPressed: () => context.push('/consultations/new'),
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: OutlinedButton(
              onPressed: () => _openBuyPackSheet(context, ref, servicesAsync.value ?? const [], fmt),
              child: Text(tr('Mua gói lượt', 'Buy pack')),
            ),
          ),
        ]),
        if ((ordersAsync.value ?? const []).where((o) => o.status == 'PENDING_PAYMENT').isNotEmpty) ...[
          SectionTitle(tr('Đơn chờ thanh toán', 'Pending pack orders')),
          for (final o in ordersAsync.value!.where((x) => x.status == 'PENDING_PAYMENT'))
            AppCard(
              child: Row(children: [
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(o.serviceName, style: const TextStyle(fontWeight: FontWeight.w500)),
                    Text('${fmt.format(o.amount)} VND', style: const TextStyle(fontSize: 12, color: AppColors.muted)),
                  ]),
                ),
                TextButton(
                  onPressed: () async {
                    try {
                      await ref.read(repositoryProvider).cancelConsultationOrder(o.id);
                      ref.invalidate(consultationOrdersProvider);
                    } catch (e) {
                      if (context.mounted) showError(context, e);
                    }
                  },
                  child: Text(tr('Hủy', 'Cancel')),
                ),
                FilledButton(
                  onPressed: () => _launchWebConsultations(context),
                  child: Text(tr('Thanh toán', 'Pay')),
                ),
              ]),
            ),
        ],
        SectionTitle(tr('Lịch hẹn của bạn', 'Your sessions')),
        ...bookingsAsync.when(
          loading: () => [const Skeleton(rows: 2)],
          error: (e, _) => [ErrorBox(error: e, onRetry: () => ref.invalidate(consultationBookingsProvider))],
          data: (list) => list.isEmpty
              ? [EmptyBox(title: tr('Bạn chưa có lịch hẹn tư vấn nào.', 'You have not booked any session yet.'))]
              : [
                  for (final b in list)
                    AppCard(
                      onTap: () => context.push('/consultations/${b.id}'),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Row(children: [
                          Expanded(
                            child: Text(b.subject ?? tr('Phiên tư vấn 1-1', '1-on-1 Session'),
                                style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
                          ),
                          const SizedBox(width: 8),
                          Builder(builder: (_) {
                            final (lbl, tone) = bookingStatusTag(b.status);
                            return Tag(lbl, tone: tone);
                          }),
                        ]),
                        const SizedBox(height: 6),
                        Text(
                          '${DateFormat('dd/MM/yyyy HH:mm').format(b.startsAt)} – ${DateFormat('HH:mm').format(b.endsAt)}'
                          '${b.consultantName == null ? '' : ' • ${b.consultantName}'}',
                          style: const TextStyle(fontSize: 13, color: AppColors.muted),
                        ),
                        if (b.meetingUrl != null && b.status == 'ACCEPTED') ...[
                          const SizedBox(height: 10),
                          OutlinedButton.icon(
                            onPressed: () => launchUrl(Uri.parse(b.meetingUrl!), mode: LaunchMode.externalApplication),
                            icon: const Icon(Icons.videocam_outlined, size: 18),
                            label: Text(tr('Tham gia Google Meet', 'Join Google Meet')),
                          ),
                        ],
                      ]),
                    ),
                ],
        ),
        if ((legacyAsync.value ?? const []).isNotEmpty) ...[
          SectionTitle(tr('Lịch sử trao đổi cũ (chỉ đọc)', 'Legacy threads (read-only)')),
          for (final c in legacyAsync.value!)
            AppCard(
              onTap: () => context.push('/consultations/${c.id}?legacy=1'),
              child: Row(children: [
                Expanded(child: Text(c.topic, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500))),
                Tag(c.status, tone: TagTone.neutral),
              ]),
            ),
        ],
      ],
    );
  }

  void _launchWebConsultations(BuildContext context) {
    launchUrl(Uri.parse('${AppConfig.webUrl}/candidate/consultations'), mode: LaunchMode.externalApplication);
  }

  void _openBuyPackSheet(BuildContext context, WidgetRef ref, List<ConsultationServicePack> packs, NumberFormat fmt) {
    showModalBottomSheet<void>(
      context: context,
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(tr('Chọn gói lượt tư vấn', 'Choose consultation pack'), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
            const SizedBox(height: 12),
            if (packs.isEmpty) Text(tr('Chưa có gói khả dụng.', 'No active packs available.')),
            for (final p in packs)
              ListTile(
                contentPadding: EdgeInsets.zero,
                title: Text(p.name),
                subtitle: Text('${p.sessionsCount} ${tr('lượt', 'sessions')} • ${p.durationMinutes} ${tr('phút', 'min')}'),
                trailing: FilledButton(
                  onPressed: () async {
                    Navigator.pop(ctx);
                    try {
                      await ref.read(repositoryProvider).createConsultationOrder(p.id);
                      ref.invalidate(consultationOrdersProvider);
                      if (context.mounted) {
                        toast(context, tr('Đã tạo đơn. Mở web để hoàn tất thanh toán SePay.', 'Order created. Complete SePay checkout on web.'));
                        _launchWebConsultations(context);
                      }
                    } catch (e) {
                      if (context.mounted) showError(context, e);
                    }
                  },
                  child: Text('${fmt.format(p.price)} đ'),
                ),
              ),
          ]),
        ),
      ),
    );
  }
}

/// Web-aligned slot booking screen (Target Role -> Consultant -> Shift Slot -> READY CV -> Submit).
class NewConsultationScreen extends ConsumerStatefulWidget {
  const NewConsultationScreen({super.key});
  @override
  ConsumerState<NewConsultationScreen> createState() => _NewConsultationState();
}

class _NewConsultationState extends ConsumerState<NewConsultationScreen> {
  String _role = '';
  String? _consultantId;
  DateTime _selectedDate = DateTime.now().add(const Duration(days: 1));
  List<ShiftSlot> _slots = const [];
  ShiftSlot? _pickedSlot;
  String? _creditOrderId;
  String? _resumeId;
  String? _jobId;
  final _subject = TextEditingController();
  final _note = TextEditingController();
  bool _loadingSlots = false;
  bool _submitting = false;

  @override
  void dispose() {
    _subject.dispose();
    _note.dispose();
    super.dispose();
  }

  Future<void> _loadSlots() async {
    if (_consultantId == null) return;
    setState(() {
      _loadingSlots = true;
      _pickedSlot = null;
    });
    try {
      final start = DateTime(_selectedDate.year, _selectedDate.month, _selectedDate.day);
      final end = start.add(const Duration(days: 1));
      final list = await ref.read(repositoryProvider).consultantSlots(_consultantId!, from: start, to: end);
      if (mounted) setState(() => _slots = list.where((s) => s.available).toList());
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _loadingSlots = false);
    }
  }

  Future<void> _submit() async {
    if (_consultantId == null || _pickedSlot == null || _creditOrderId == null || _resumeId == null) {
      showError(context, ApiException(tr('Chọn cố vấn, khung giờ, gói lượt và CV READY.', 'Select consultant, slot, credit pack and READY CV.')));
      return;
    }
    setState(() => _submitting = true);
    try {
      final b = await ref.read(repositoryProvider).createConsultationBooking(
            consultantId: _consultantId!,
            creditOrderId: _creditOrderId!,
            startsAt: _pickedSlot!.startsAt,
            resumeId: _resumeId!,
            jobId: _jobId,
            subject: _subject.text.trim(),
            note: _note.text.trim(),
          );
      ref.invalidate(consultationBookingsProvider);
      ref.invalidate(consultationOrdersProvider);
      if (mounted) context.go('/consultations/${b.id}');
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final consultants = ref.watch(consultantsProvider(_role.isEmpty ? null : _role));
    final orders = (ref.watch(consultationOrdersProvider).value ?? const []).where((o) => o.status == 'PAID' && o.sessionsRemaining > 0).toList();
    final readyResumes = (ref.watch(resumesProvider).value ?? const []).where((r) => r.status == 'READY').toList();
    final jobs = ref.watch(jobsProvider('')).value ?? const [];

    _creditOrderId ??= orders.firstOrNull?.id;
    _resumeId ??= readyResumes.firstWhere((r) => r.isPrimary, orElse: () => readyResumes.firstOrNull ?? Resume(id: '', name: '', status: '')).id;
    if (_resumeId == '') _resumeId = null;

    return Scaffold(
      appBar: AppBar(title: Text(tr('Đặt lịch tư vấn', 'Book consultation'))),
      body: ScreenList(
        children: [
          if (orders.isEmpty)
            AppCard(
              child: Text(tr('Bạn chưa có lượt tư vấn nào còn hiệu lực. Hãy quay lại mua gói lượt qua SePay trước khi đặt lịch.',
                  'You have no remaining session credits. Purchase a pack via SePay first.')),
            ),
          if (readyResumes.isEmpty)
            AppCard(
              child: Text(tr('Cần ít nhất 1 CV ở trạng thái READY để đính kèm khi đặt lịch.',
                  'At least one READY CV is required when booking.')),
            ),
          DropdownButtonFormField<String>(
            initialValue: _role,
            decoration: InputDecoration(labelText: tr('Lĩnh vực mục tiêu', 'Target role')),
            items: [
              DropdownMenuItem(value: '', child: Text(tr('Tất cả cố vấn', 'All roles'))),
              const DropdownMenuItem(value: 'backend', child: Text('Backend')),
              const DropdownMenuItem(value: 'frontend', child: Text('Frontend')),
              const DropdownMenuItem(value: 'fullstack', child: Text('Fullstack')),
              const DropdownMenuItem(value: 'qa', child: Text('QA / Tester')),
              const DropdownMenuItem(value: 'devops', child: Text('DevOps')),
              const DropdownMenuItem(value: 'business analyst', child: Text('Business Analyst')),
            ],
            onChanged: (v) {
              setState(() {
                _role = v ?? '';
                _consultantId = null;
                _slots = const [];
              });
            },
          ),
          consultants.when(
            loading: () => const Skeleton(rows: 1),
            error: (e, _) => ErrorBox(error: e),
            data: (list) => DropdownButtonFormField<String>(
              initialValue: list.any((c) => c.id == _consultantId) ? _consultantId : null,
              decoration: InputDecoration(labelText: tr('Chọn cố vấn', 'Choose consultant')),
              items: [
                for (final c in list)
                  DropdownMenuItem(
                    value: c.id,
                    child: Text('${c.fullName}${c.avgRating != null ? ' (★ ${c.avgRating})' : ''}'),
                  ),
              ],
              onChanged: (v) {
                setState(() => _consultantId = v);
                _loadSlots();
              },
            ),
          ),
          Row(children: [
            Expanded(child: Text('${tr('Ngày hẹn:', 'Date:')} ${DateFormat('dd/MM/yyyy').format(_selectedDate)}')),
            TextButton.icon(
              onPressed: () async {
                final picked = await showDatePicker(
                  context: context,
                  initialDate: _selectedDate,
                  firstDate: DateTime.now(),
                  lastDate: DateTime.now().add(const Duration(days: 90)),
                );
                if (picked != null) {
                  setState(() => _selectedDate = picked);
                  await _loadSlots();
                }
              },
              icon: const Icon(Icons.calendar_today, size: 16),
              label: Text(tr('Chọn ngày', 'Pick date')),
            ),
          ]),
          if (_loadingSlots) const LinearProgressIndicator(),
          if (!_loadingSlots && _consultantId != null)
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: _slots.isEmpty
                  ? [Text(tr('Không còn khung giờ trống trong ngày này.', 'No available slots on this date.'), style: const TextStyle(color: AppColors.muted))]
                  : [
                      for (final s in _slots)
                        ChoiceChip(
                          label: Text('${DateFormat('HH:mm').format(s.startsAt)}–${DateFormat('HH:mm').format(s.endsAt)}'),
                          selected: _pickedSlot?.startsAt == s.startsAt,
                          onSelected: (_) => setState(() => _pickedSlot = s),
                        ),
                    ],
            ),
          if (orders.isNotEmpty)
            DropdownButtonFormField<String>(
              initialValue: _creditOrderId,
              decoration: InputDecoration(labelText: tr('Gói lượt sử dụng', 'Credit pack')),
              items: [for (final o in orders) DropdownMenuItem(value: o.id, child: Text('${o.serviceName} (${o.sessionsRemaining} ${tr('lượt', 'left')})'))],
              onChanged: (v) => setState(() => _creditOrderId = v),
            ),
          if (readyResumes.isNotEmpty)
            DropdownButtonFormField<String>(
              initialValue: _resumeId,
              decoration: InputDecoration(labelText: tr('CV đính kèm (bắt buộc)', 'Attached READY CV')),
              items: [for (final r in readyResumes) DropdownMenuItem(value: r.id, child: Text(r.name))],
              onChanged: (v) => setState(() => _resumeId = v),
            ),
          if (jobs.isNotEmpty)
            DropdownButtonFormField<String?>(
              initialValue: _jobId,
              decoration: InputDecoration(labelText: tr('Việc làm đính kèm (tùy chọn)', 'Optional target job')),
              items: [
                DropdownMenuItem<String?>(value: null, child: Text(tr('Không đính kèm', 'None'))),
                for (final j in jobs.take(25)) DropdownMenuItem<String?>(value: j.id, child: Text('${j.title} — ${j.company}', overflow: TextOverflow.ellipsis)),
              ],
              onChanged: (v) => setState(() => _jobId = v),
            ),
          TextField(controller: _subject, decoration: InputDecoration(labelText: tr('Chủ đề buổi tư vấn', 'Session topic'))),
          TextField(controller: _note, maxLines: 3, decoration: InputDecoration(labelText: tr('Ghi chú cho cố vấn', 'Notes for consultant'))),
          BigButton(label: tr('Xác nhận đặt lịch (trừ 1 lượt)', 'Request session · Use 1 credit'), busy: _submitting, onPressed: _submit),
        ],
      ),
    );
  }
}

class ConsultationDetailScreen extends ConsumerStatefulWidget {
  const ConsultationDetailScreen({super.key, required this.id, this.legacy = false});
  final String id;
  final bool legacy;

  @override
  ConsumerState<ConsultationDetailScreen> createState() => _ConsultationDetailState();
}

class _ConsultationDetailState extends ConsumerState<ConsultationDetailScreen> {
  int _stars = 5;
  final _comment = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (widget.legacy) {
      final thread = ref.watch(consultationProvider(widget.id));
      final msgs = ref.watch(messagesProvider(widget.id));
      return Scaffold(
        appBar: AppBar(title: Text(thread.value?.topic ?? tr('Trao đổi cũ', 'Legacy thread'))),
        body: ScreenList(
          children: [
            for (final m in msgs.value ?? const <ConsultationMessage>[])
              AppCard(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(m.senderName ?? m.senderRole ?? 'User', style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 12)),
                  const SizedBox(height: 4),
                  Text(m.content),
                ]),
              ),
          ],
        ),
      );
    }

    final bookings = ref.watch(consultationBookingsProvider);
    final b = bookings.value?.where((x) => x.id == widget.id).firstOrNull;
    final adviceAsync = b?.threadId != null ? ref.watch(publishedAdviceProvider(b!.threadId!)) : null;

    return Scaffold(
      appBar: AppBar(title: Text(b?.subject ?? tr('Chi tiết buổi tư vấn', 'Consultation details'))),
      body: b == null
          ? const Center(child: CircularProgressIndicator())
          : ScreenList(
              onRefresh: () async {
                ref.invalidate(consultationBookingsProvider);
                if (b.threadId != null) ref.invalidate(publishedAdviceProvider(b.threadId!));
              },
              children: [
                AppCard(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Expanded(child: Text(b.consultantName ?? 'Career Consultant', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600))),
                      Builder(builder: (_) {
                        final (lbl, tone) = bookingStatusTag(b.status);
                        return Tag(lbl, tone: tone);
                      }),
                    ]),
                    const SizedBox(height: 6),
                    Text('${DateFormat('dd/MM/yyyy HH:mm').format(b.startsAt)} – ${DateFormat('HH:mm').format(b.endsAt)}'),
                    if (b.meetingStatus != null) Text('${tr('Trạng thái Meet:', 'Meet status:')} ${b.meetingStatus}', style: const TextStyle(fontSize: 12, color: AppColors.muted)),
                    const SizedBox(height: 12),
                    if (b.meetingUrl != null)
                      BigButton(
                        label: tr('Tham gia Google Meet', 'Join Google Meet'),
                        onPressed: () => launchUrl(Uri.parse(b.meetingUrl!), mode: LaunchMode.externalApplication),
                      ),
                    if (b.status == 'ACCEPTED' && b.meetingUrl == null)
                      OutlinedButton(
                        onPressed: () async {
                          try {
                            await ref.read(repositoryProvider).retryBookingMeeting(b.id);
                            ref.invalidate(consultationBookingsProvider);
                          } catch (e) {
                            if (context.mounted) showError(context, e);
                          }
                        },
                        child: Text(tr('Thử tạo lại link Meet', 'Retry meeting setup')),
                      ),
                    if (b.status == 'PENDING' || b.status == 'ACCEPTED') ...[
                      const SizedBox(height: 8),
                      TextButton(
                        onPressed: () async {
                          try {
                            await ref.read(repositoryProvider).cancelConsultationBooking(b.id);
                            ref.invalidate(consultationBookingsProvider);
                            ref.invalidate(consultationOrdersProvider);
                          } catch (e) {
                            if (context.mounted) showError(context, e);
                          }
                        },
                        child: Text(tr('Hủy lịch & hoàn 1 lượt', 'Cancel and return credit')),
                      ),
                    ],
                  ]),
                ),
                if (adviceAsync != null)
                  adviceAsync.when(
                    loading: () => const Skeleton(rows: 1),
                    error: (_, _) => const SizedBox.shrink(),
                    data: (adv) => adv == null
                        ? const SizedBox.shrink()
                        : AppCard(
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Text(tr('Phiếu tư vấn từ cố vấn', 'Published advice report'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
                              const SizedBox(height: 8),
                              if (adv.cvSummary != null) Text('• CV: ${adv.cvSummary}\n'),
                              if (adv.careerDirection != null) Text('• ${tr('Định hướng', 'Career')}: ${adv.careerDirection}\n'),
                              if (adv.salaryStrategy != null) Text('• ${tr('Mức lương', 'Salary')}: ${adv.salaryStrategy}\n'),
                              if (adv.interviewPrep != null) Text('• ${tr('Phỏng vấn', 'Interview')}: ${adv.interviewPrep}\n'),
                              if (adv.applicationStrategy != null) Text('• ${tr('Ứng tuyển', 'Application')}: ${adv.applicationStrategy}'),
                            ]),
                          ),
                  ),
                if (b.status == 'COMPLETED' && b.ratingScore == null)
                  AppCard(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(tr('Đánh giá buổi tư vấn', 'Rate this session'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
                      Row(children: [
                        for (var s = 1; s <= 5; s++)
                          IconButton(
                            onPressed: () => setState(() => _stars = s),
                            icon: Icon(s <= _stars ? Icons.star : Icons.star_border, color: AppColors.brand),
                          ),
                      ]),
                      TextField(controller: _comment, maxLines: 2, decoration: InputDecoration(labelText: tr('Nhận xét của bạn', 'Your feedback'))),
                      const SizedBox(height: 10),
                      BigButton(
                        label: tr('Gửi đánh giá', 'Send review'),
                        busy: _busy,
                        onPressed: () async {
                          setState(() => _busy = true);
                          try {
                            await ref.read(repositoryProvider).rateConsultationBooking(b.id, rating: _stars, comment: _comment.text);
                            ref.invalidate(consultationBookingsProvider);
                            if (context.mounted) toast(context, tr('Đã gửi đánh giá!', 'Review submitted!'));
                          } catch (e) {
                            if (context.mounted) showError(context, e);
                          } finally {
                            if (mounted) setState(() => _busy = false);
                          }
                        },
                      ),
                    ]),
                  ),
              ],
            ),
    );
  }
}
