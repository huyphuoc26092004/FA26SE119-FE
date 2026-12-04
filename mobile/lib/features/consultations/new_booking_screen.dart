import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../widgets/choice_fields.dart';
import '../../widgets/kit.dart';

/// Same list the consultants choose their expertise from.
const consultationRoles = ['Backend', 'Frontend', 'Fullstack', 'Mobile', 'Data Analyst', 'Data Engineer', 'DevOps', 'QA', 'UI/UX'];

/// Hours still bookable: in the future and not over one of the person's own sessions.
List<OpenSlot> bookableSlots(List<OpenSlot> slots, List<Booking> bookings, DateTime now) => [
      for (final s in slots)
        if (s.startsAt.isAfter(now) &&
            !bookings.any((b) => const ['PENDING', 'ACCEPTED'].contains(b.status) && b.startsAt.isBefore(s.endsAt) && b.endsAt.isAfter(s.startsAt)))
          s,
    ];

class NewBookingScreen extends ConsumerStatefulWidget {
  const NewBookingScreen({super.key});
  @override
  ConsumerState<NewBookingScreen> createState() => _NewBookingScreenState();
}

class _NewBookingScreenState extends ConsumerState<NewBookingScreen> {
  late DateTime _day = _dateOnly(DateTime.now().add(const Duration(days: 1)));
  DateTime? _time;
  String? _role;
  String? _consultantId;
  String? _resumeId;
  String? _jobId;
  final _description = TextEditingController();
  bool _busy = false;
  Object? _error;

  static DateTime _dateOnly(DateTime d) => DateTime(d.year, d.month, d.day);

  @override
  void dispose() {
    _description.dispose();
    super.dispose();
  }

  Future<void> _pickDay() async {
    final today = _dateOnly(DateTime.now());
    final day = await showDatePicker(context: context, initialDate: _day, firstDate: today, lastDate: today.add(const Duration(days: 90)));
    if (day == null) return;
    setState(() {
      _day = _dateOnly(day);
      _time = null;
      _consultantId = null;
    });
  }

  Future<void> _submit({required OpenSlot slot, required String consultantId, required String resumeId, required String creditOrderId}) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(repositoryProvider).createBooking(
            consultantId: consultantId, creditOrderId: creditOrderId, targetRole: _role!, description: _description.text, startsAt: slot.startsAt, resumeId: resumeId, jobId: _jobId);
      ref.invalidate(bookingsProvider);
      ref.invalidate(consultationOrdersProvider);
      ref.invalidate(openSlotsProvider);
      if (!mounted) return;
      toast(context, tr('Đã gửi yêu cầu. Bạn sẽ nhận thông báo khi tư vấn viên xác nhận.', 'Request sent. You are notified when the consultant confirms.'));
      context.pop();
    } catch (e) {
      ref.invalidate(openSlotsProvider);
      ref.invalidate(consultationOrdersProvider);
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final slotsValue = ref.watch(openSlotsProvider(_day));
    final slots = bookableSlots(slotsValue.value ?? const [], ref.watch(bookingsProvider).value ?? const [], DateTime.now());
    final slot = slots.where((s) => s.startsAt == _time).firstOrNull;
    final consultants = _role == null ? null : ref.watch(consultantsProvider(_role!));
    final free = [for (final c in consultants?.value ?? const <Consultant>[]) if (slot?.consultantIds.contains(c.id) ?? false) c].take(3).toList();
    final consultant = free.where((c) => c.id == _consultantId).firstOrNull;
    final resumeId = _resumeId ?? readyResumes(ref.watch(resumesProvider).value ?? const []).firstOrNull?.id;
    // The oldest paid pack is used first.
    final orders = ref.watch(consultationOrdersProvider);
    final credit = (orders.value ?? const <ConsultationOrder>[]).where((o) => o.hasCredit).lastOrNull;
    final ready = slot != null && consultant != null && resumeId != null && credit != null && _description.text.trim().isNotEmpty;

    return DetailPage(
      title: tr('Đặt lịch tư vấn', 'Book a session'),
      bottom: BigButton(
        label: tr('Gửi yêu cầu (dùng 1 lượt)', 'Send request (uses 1 session)'),
        busy: _busy,
        onPressed: ready ? () => _submit(slot: slot, consultantId: consultant.id, resumeId: resumeId, creditOrderId: credit.id) : null,
      ),
      children: [
        if (orders.hasValue && credit == null) BodyText(tr('Bạn đã hết lượt tư vấn. Hãy mua gói trước.', 'You have no sessions left. Buy a pack first.'), color: AppColors.danger),
        PickField(label: tr('Ngày', 'Date'), value: formatDate(_day), onTap: _pickDay),
        Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          FieldLabel(tr('Giờ bắt đầu, mỗi buổi 60 phút', 'Start time, 60 minutes each')),
          AsyncView(
            value: slotsValue,
            onRetry: () => ref.invalidate(openSlotsProvider(_day)),
            loading: BodyText(tr('Đang xem lịch trống…', 'Checking free times…'), color: AppColors.muted),
            data: (_) => slots.isEmpty
                ? BodyText(tr('Ngày này không còn giờ trống. Hãy chọn ngày khác.', 'No free times on this day. Choose another day.'), color: AppColors.muted)
                : Wrap(spacing: 8, runSpacing: 8, children: [
                    for (final s in slots)
                      Pill(
                        label: formatTime(s.startsAt),
                        active: s.startsAt == _time,
                        onTap: () => setState(() {
                          _time = s.startsAt;
                          _consultantId = null;
                        }),
                      ),
                  ]),
          ),
        ]),
        Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          FieldLabel(tr('Vị trí cần tư vấn', 'Role you need help with')),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final r in consultationRoles)
              Pill(
                label: r,
                active: r == _role,
                onTap: () => setState(() {
                  _role = r;
                  _consultantId = null;
                }),
              ),
          ]),
        ]),
        Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          FieldLabel(tr('Tư vấn viên', 'Consultant')),
          if (slot == null || consultants == null)
            BodyText(tr('Chọn giờ và vị trí để xem tư vấn viên đang trống.', 'Choose a time and role to see who is free.'), color: AppColors.muted)
          else
            AsyncView(
              value: consultants,
              onRetry: () => ref.invalidate(consultantsProvider(_role!)),
              skeletonRows: 1,
              data: (_) => free.isEmpty
                  ? BodyText(tr('Không có tư vấn viên $_role trống lúc này. Hãy chọn giờ khác.', 'No $_role consultant is free then. Choose another time.'), color: AppColors.muted)
                  : RadioGroup<String>(
                      groupValue: _consultantId,
                      onChanged: (v) => setState(() => _consultantId = v),
                      child: ListGroup(children: [
                        for (final c in free)
                          RadioListTile<String>(
                            value: c.id,
                            activeColor: AppColors.action,
                            title: Text(c.name, style: const TextStyle(fontSize: 15)),
                            subtitle: Text(
                              [
                                if (c.ratingCount > 0) tr('${trimNumber(c.rating)} sao (${c.ratingCount} đánh giá)', '${trimNumber(c.rating)} stars (${c.ratingCount})'),
                                tr('${c.completedCount} buổi đã tư vấn', '${c.completedCount} sessions done'),
                                if (c.bio.isNotEmpty) c.bio,
                              ].join('\n'),
                              style: const TextStyle(fontSize: 13, height: 1.4, color: AppColors.muted),
                            ),
                          ),
                      ]),
                    ),
            ),
        ]),
        LabeledField(
          label: tr('Bạn cần giúp gì?', 'What do you need help with?'),
          controller: _description,
          minLines: 3,
          maxLines: 8,
          maxLength: 5000,
          keyboardType: TextInputType.multiline,
          onChanged: (_) => setState(() {}),
        ),
        ResumeField(label: tr('CV gửi tư vấn viên', 'CV for the consultant'), value: resumeId, onChanged: (v) => setState(() => _resumeId = v)),
        JobField(label: tr('Việc làm muốn hỏi (không bắt buộc)', 'Job to discuss (optional)'), value: _jobId, optional: true, onChanged: (v) => setState(() => _jobId = v)),
        if (_error != null) ErrorBox(error: _error!),
      ],
    );
  }
}
