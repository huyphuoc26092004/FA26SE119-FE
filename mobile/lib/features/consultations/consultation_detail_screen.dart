import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_client.dart';
import '../../core/i18n.dart';
import '../../core/json.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../widgets/kit.dart';
import 'consultations_screen.dart';

/// One booking. [id] is the booking id, or its thread id when the screen was
/// opened from a notification.
class ConsultationDetailScreen extends ConsumerStatefulWidget {
  const ConsultationDetailScreen({super.key, required this.id});
  final String id;
  @override
  ConsumerState<ConsultationDetailScreen> createState() => _ConsultationDetailScreenState();
}

class _ConsultationDetailScreenState extends ConsumerState<ConsultationDetailScreen> {
  Timer? _tick;
  DateTime _polled = DateTime.now();
  bool _busy = false;

  Booking? get _booking => ref.read(bookingsProvider).value?.where((b) => b.id == widget.id || b.threadId == widget.id).firstOrNull;

  @override
  void initState() {
    super.initState();
    // Redraw for the clock-based buttons, and read the meeting state again:
    // quickly while Google is preparing the room, slowly otherwise.
    _tick = Timer.periodic(const Duration(seconds: 5), (_) {
      if (!mounted) return;
      final b = _booking;
      final wait = b?.meetingChanging == true ? 5 : 30;
      if (b != null && const ['PENDING', 'ACCEPTED'].contains(b.status) && DateTime.now().difference(_polled).inSeconds >= wait) {
        _polled = DateTime.now();
        ref.invalidate(bookingsProvider);
      }
      setState(() {});
    });
  }

  @override
  void dispose() {
    _tick?.cancel();
    super.dispose();
  }

  Future<void> _run(Future<void> Function() work, [String? done]) async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await work();
      if (mounted && done != null) toast(context, done);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      ref.invalidate(bookingsProvider);
      ref.invalidate(consultationOrdersProvider);
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _cancel(Booking b) async {
    if (!await confirm(context, title: tr('Hủy lịch này?', 'Cancel this session?'), body: tr('Buổi ${bookingTime(b)} sẽ bị hủy.', 'The session at ${bookingTime(b)} is cancelled.'), action: tr('Hủy lịch', 'Cancel session'))) return;
    await _run(() => ref.read(repositoryProvider).cancelBooking(b.id), tr('Đã hủy lịch.', 'Session cancelled.'));
  }

  @override
  Widget build(BuildContext context) {
    final value = ref.watch(bookingsProvider);
    final b = _booking;
    final now = DateTime.now();
    return DetailPage(
      title: tr('Buổi tư vấn', 'Session'),
      onRefresh: () => ref.refresh(bookingsProvider.future),
      bottom: b?.joinLink(now) == null ? null : BigButton(label: tr('Vào Google Meet', 'Join Google Meet'), icon: Icons.videocam_outlined, onPressed: () => openLink(context, b!.joinLink(DateTime.now()) ?? '')),
      children: b == null
          ? [
              AsyncView(
                value: value,
                onRetry: () => ref.invalidate(bookingsProvider),
                data: (_) => EmptyBox(title: tr('Không tìm thấy buổi tư vấn này.', 'This session was not found.')),
              ),
            ]
          : [
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(bookingTime(b), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w500)),
                const SizedBox(height: 8),
                Tag(bookingStatus(b).$1, tone: bookingStatus(b).$2),
              ]),
              _Meeting(booking: b, now: now, busy: _busy, onRetry: () => _run(() => ref.read(repositoryProvider).retryMeeting(b.id))),
              if (b.creditRefunded) BodyText(tr('Lượt tư vấn đã được trả lại cho bạn.', 'The session was returned to your balance.'), color: AppColors.action),
              AppCard(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                child: Column(children: [
                  InfoRow(tr('Tư vấn viên', 'Consultant'), b.consultantName),
                  if (b.targetRole.isNotEmpty) InfoRow(tr('Vị trí', 'Role'), b.targetRole),
                  if (b.resumeTitle != null) InfoRow('CV', b.resumeTitle!),
                  if (b.jobTitle != null) InfoRow(tr('Việc làm', 'Job'), [b.jobTitle, b.companyName].whereType<String>().join(' · ')),
                ]),
              ),
              if (b.description.isNotEmpty) Section(title: tr('Điều bạn cần giúp', 'What you asked for'), children: [BodyText(b.description)]),
              if (const ['ACCEPTED', 'COMPLETED'].contains(b.status)) _Advice(threadId: b.threadId),
              if (b.rating != null)
                Section(title: tr('Đánh giá của bạn', 'Your rating'), children: [
                  _Stars(value: b.rating!),
                  if (b.ratingComment != null) ...[const SizedBox(height: 8), BodyText(b.ratingComment!)],
                ])
              else if (b.canRate(now))
                _RatingForm(booking: b),
              if (b.canCancel(now)) BigButton(label: tr('Hủy lịch', 'Cancel session'), tone: ButtonTone.danger, busy: _busy, onPressed: () => _cancel(b)),
            ],
    );
  }
}

/// Meeting state in words; same cases as the web's BookingMeetingAccess.
String meetingMessage(Booking b, DateTime now) {
  final ended = b.meetingEndedAt != null || !now.isBefore(b.endsAt) || b.status == 'COMPLETED' || b.meetingStatus == 'ENDED';
  if (!b.validWindow) return tr('Thời lượng lịch chưa hợp lệ. Hãy liên hệ hỗ trợ.', 'The session length is invalid. Contact support.');
  if (const ['CANCELLED', 'DECLINED'].contains(b.status) || b.meetingStatus == 'CANCELLED') return tr('Lịch đã hủy nên không có cuộc họp.', 'The session was cancelled, so there is no meeting.');
  if (ended) return tr('Buổi tư vấn đã kết thúc.', 'The session has ended.');
  if (b.status == 'PENDING') {
    return tr('Khi tư vấn viên tiếp nhận, bạn sẽ có liên kết Google Meet và lời mời trên Google Calendar.', 'When the consultant accepts, you get a Google Meet link and a calendar invitation.');
  }
  if (b.meetingStatus == 'FAILED' || (b.meetingStatus == 'READY' && googleLink(b.meetingUrl, meet: true) == null)) {
    return tr('Chưa tạo được cuộc họp. Hãy thử lại, hoặc liên hệ hỗ trợ nếu vẫn lỗi. Không cần đặt lịch mới.', 'The meeting could not be created. Try again, or contact support. Do not book again.');
  }
  if (const ['PENDING', 'NOT_REQUESTED'].contains(b.meetingStatus)) return tr('Đang tạo Google Meet. Màn hình sẽ tự cập nhật.', 'Creating the Google Meet. This screen updates by itself.');
  if (now.isBefore(b.startsAt)) return tr('Phòng họp mở lúc ${formatTime(b.startsAt)}, ${formatDate(b.startsAt)}. Vào sớm hơn sẽ chưa tham gia được.', 'The room opens at ${formatTime(b.startsAt)}, ${formatDate(b.startsAt)}. You cannot join earlier.');
  if (b.meetingOpenedAt == null) return tr('Đang mở phòng Google Meet. Màn hình sẽ tự cập nhật.', 'Opening the Google Meet room. This screen updates by itself.');
  return tr('Đã đến giờ. Bạn có thể vào Google Meet.', 'It is time. You can join Google Meet.');
}

class _Meeting extends StatelessWidget {
  const _Meeting({required this.booking, required this.now, required this.busy, required this.onRetry});
  final Booking booking;
  final DateTime now;
  final bool busy;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final calendar = booking.calendarLink;
    return Section(title: 'Google Meet', children: [
      BodyText(meetingMessage(booking, now)),
      if (booking.canRetryMeeting(now)) ...[const SizedBox(height: 12), BigButton(label: tr('Tạo lại cuộc họp', 'Try again'), tone: ButtonTone.secondary, busy: busy, onPressed: onRetry)],
      if (calendar != null) ...[const SizedBox(height: 12), BigButton(label: tr('Xem trên Google Calendar', 'View in Google Calendar'), tone: ButtonTone.secondary, onPressed: () => openLink(context, calendar))],
    ]);
  }
}

class _Advice extends ConsumerWidget {
  const _Advice({required this.threadId});
  final String threadId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (threadId.isEmpty) return const SizedBox.shrink();
    final value = ref.watch(adviceProvider(threadId));
    final missing = value.hasError && ApiException.from(value.error!).status == 404;
    final waiting = Section(title: tr('Báo cáo tư vấn nghề nghiệp', 'Career consultation report'), children: [
      BodyText(tr('Chưa có báo cáo tư vấn được công bố.', 'No career consultation report has been published.'), color: AppColors.muted),
    ]);
    if (missing) return waiting;
    return AsyncView(
      value: value,
      onRetry: () => ref.invalidate(adviceProvider(threadId)),
      skeletonRows: 1,
      data: (a) => !a.published
          ? waiting
          : Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              SectionTitle(tr('Báo cáo tư vấn nghề nghiệp', 'Career consultation report')),
              if (a.consultantName case final name?)
                BodyText('${tr('Tư vấn viên', 'Consultant')} · $name', size: 13, color: AppColors.muted),
              for (final (label, value) in [
                (tr('Ngày tư vấn', 'Session date'), a.consultationAt),
                (tr('Công bố', 'Published'), a.publishedAt),
                (tr('Cập nhật', 'Updated'), a.updatedAt),
              ])
                if (value != null) BodyText('$label · ${formatDateTime(value)}', size: 13, color: AppColors.muted),
              for (final s in a.sections) ...[
                const SizedBox(height: 12),
                Section(title: s.title, children: [
                  if (s.summary != null) BodyText(s.summary!),
                  for (final (label, items) in s.groups) ...[const SizedBox(height: 10), FieldLabel(label), BulletList(items)],
                ]),
              ],
              if (a.jobs.isNotEmpty) ...[
                const SizedBox(height: 12),
                Section(title: tr('Công việc đề xuất', 'Recommended jobs'), children: [
                  for (final job in a.jobs)
                    if (str(job, ['id']) case final id?)
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text(str(job, ['title']) ?? tr('Xem công việc', 'View job')),
                        subtitle: switch (str(job, ['company'])) {
                          final company? => Text(company),
                          null => null,
                        },
                        onTap: () => context.push('/jobs/${Uri.encodeComponent(id)}'),
                      ),
                ]),
              ],
            ]),
    );
  }
}

class _Stars extends StatelessWidget {
  const _Stars({required this.value, this.onChanged});
  final int value;
  final ValueChanged<int>? onChanged;

  @override
  Widget build(BuildContext context) => Row(children: [
        for (var i = 1; i <= 5; i++)
          onChanged == null
              ? Icon(i <= value ? Icons.star : Icons.star_border, color: AppColors.warning)
              : IconButton(tooltip: tr('$i sao', '$i stars'), onPressed: () => onChanged!(i), icon: Icon(i <= value ? Icons.star : Icons.star_border, size: 32, color: AppColors.warning)),
      ]);
}

class _RatingForm extends ConsumerStatefulWidget {
  const _RatingForm({required this.booking});
  final Booking booking;
  @override
  ConsumerState<_RatingForm> createState() => _RatingFormState();
}

class _RatingFormState extends ConsumerState<_RatingForm> {
  int _stars = 0;
  final _comment = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    setState(() => _busy = true);
    try {
      await ref.read(repositoryProvider).rateBooking(widget.booking.id, _stars, _comment.text);
      ref.invalidate(bookingsProvider);
      if (mounted) toast(context, tr('Cảm ơn bạn đã đánh giá.', 'Thank you for the rating.'));
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Section(title: tr('Đánh giá buổi tư vấn', 'Rate this session'), children: [
        _Stars(value: _stars, onChanged: (v) => setState(() => _stars = v)),
        const SizedBox(height: 8),
        LabeledField(label: tr('Nhận xét', 'Comment'), controller: _comment, minLines: 2, maxLines: 5, maxLength: 2000, onChanged: (_) => setState(() {})),
        const SizedBox(height: 12),
        BigButton(label: tr('Gửi đánh giá', 'Send rating'), busy: _busy, onPressed: _stars == 0 || _comment.text.trim().isEmpty ? null : _send),
      ]);
}

/// Consultation from before bookings existed: the old messages, read only.
class LegacyConsultationScreen extends ConsumerWidget {
  const LegacyConsultationScreen({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final me = ref.watch(userIdProvider);
    final c = ref.watch(legacyConsultationsProvider).value?.where((c) => c.id == id).firstOrNull;
    return DetailPage(title: c?.topic ?? tr('Tư vấn', 'Consultation'), children: [
      if (c != null && c.description.isNotEmpty) Section(title: tr('Yêu cầu của bạn', 'Your request'), children: [BodyText(c.description)]),
      AsyncView(
        value: ref.watch(consultationMessagesProvider(id)),
        onRetry: () => ref.invalidate(consultationMessagesProvider(id)),
        data: (list) => list.isEmpty
            ? EmptyBox(title: tr('Không có tin nhắn.', 'No messages.'))
            : Column(children: [for (final m in list) ChatBubble(text: m.content, mine: m.senderId == me, name: m.senderName, time: m.sentAt)]),
      ),
      _Advice(threadId: id),
    ]);
  }
}
