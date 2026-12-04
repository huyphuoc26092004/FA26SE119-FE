import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../widgets/kit.dart';

final unreadCountProvider = Provider.autoDispose<int>((ref) => ref.watch(notificationsProvider).value?.where((n) => !n.isRead).length ?? 0);

/// Where a notification leads, or null when it is only text. Consultation
/// references are thread ids; the booking screen finds its booking by them.
String? notificationRoute(AppNotification n) {
  final id = n.referenceId;
  if (n.referenceType == 'CONSULTATION_ORDER') return '/consultations';
  if (id == null) return null;
  if (n.referenceType == 'SUPPORT_TICKET') return '/support/$id';
  if (n.referenceType == 'CONSULTATION_BOOKING' || n.referenceType == 'CONSULTATION' || n.type == 'CONSULTATION_BOOKING_MEETING_READY') return '/consultations/$id';
  return null;
}

class NotificationsScreen extends ConsumerWidget {
  const NotificationsScreen({super.key});

  Future<void> _open(BuildContext context, WidgetRef ref, AppNotification n) async {
    final repo = ref.read(repositoryProvider);
    if (!n.isRead) repo.markNotificationRead(n.id).then((_) => ref.invalidate(notificationsProvider), onError: (_) {});
    var route = notificationRoute(n);
    if (route == null) return;
    if (route == '/consultations') return context.go(route);
    if (route.startsWith('/consultations/')) {
      ref.invalidate(bookingsProvider);
      final bookings = await repo.bookings().catchError((_) => <Booking>[]);
      if (bookings.isNotEmpty && !bookings.any((b) => b.threadId == n.referenceId || b.id == n.referenceId)) route = '$route?legacy=1';
    }
    if (context.mounted) await context.push(route);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final announcements = ref.watch(announcementsProvider).value ?? const <Announcement>[];
    return DetailPage(
      title: tr('Thông báo', 'Notifications'),
      onRefresh: () async {
        ref.invalidate(announcementsProvider);
        ref.invalidate(notificationsProvider);
        await ref.read(notificationsProvider.future).then((_) {}, onError: (_) {});
      },
      actions: [
        if (ref.watch(unreadCountProvider) > 0)
          TextButton(
            onPressed: () async {
              try {
                await ref.read(repositoryProvider).markAllNotificationsRead();
                ref.invalidate(notificationsProvider);
              } catch (e) {
                if (context.mounted) showError(context, e);
              }
            },
            child: Text(tr('Đọc hết', 'Mark all read')),
          ),
      ],
      children: [
        for (final a in announcements)
          Section(title: a.title, children: [
            if (a.content.isNotEmpty) BodyText(a.content),
            BodyText(tr('Thông báo từ CCV · ${relativeDate(a.publishedAt)}', 'From CCV · ${relativeDate(a.publishedAt)}'), size: 12, color: AppColors.muted),
          ]),
        AsyncView(
          value: ref.watch(notificationsProvider),
          onRetry: () => ref.invalidate(notificationsProvider),
          data: (list) => list.isEmpty
              ? EmptyBox(title: tr('Bạn chưa có thông báo nào.', 'No notifications yet.'))
              : ListGroup(children: [
                  for (final n in list)
                    InkWell(
                      onTap: () => _open(context, ref, n),
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Padding(
                            padding: const EdgeInsets.only(top: 7, right: 12),
                            child: CircleAvatar(radius: 4, backgroundColor: n.isRead ? Colors.transparent : AppColors.action),
                          ),
                          Expanded(
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Text(n.title, style: TextStyle(fontSize: 15, fontWeight: n.isRead ? FontWeight.w400 : FontWeight.w500)),
                              if (n.content.isNotEmpty) BodyText(n.content, size: 13, color: AppColors.muted),
                              const SizedBox(height: 4),
                              BodyText(relativeDate(n.createdAt), size: 12, color: AppColors.muted),
                            ]),
                          ),
                          if (notificationRoute(n) != null) const Icon(Icons.chevron_right, color: AppColors.subtle),
                        ]),
                      ),
                    ),
                ]),
        ),
      ],
    );
  }
}

/// Bell with an unread badge, shown in the tab bar's top bar.
class NotificationBell extends ConsumerWidget {
  const NotificationBell({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final unread = ref.watch(unreadCountProvider);
    return IconButton(
      tooltip: tr('Thông báo', 'Notifications'),
      onPressed: () => context.push('/notifications'),
      icon: Badge(isLabelVisible: unread > 0, backgroundColor: AppColors.danger, label: Text(unread > 9 ? '9+' : '$unread'), child: const Icon(Icons.notifications_none)),
    );
  }
}
