import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/providers.dart';
import '../../widgets/kit.dart';

/// Same codes as the web support page.
Map<String, String> get ticketCategories => {
      'technical': tr('Lỗi kỹ thuật', 'Technical issue'),
      'billing': tr('Thanh toán', 'Billing'),
      'ai_accuracy': tr('Kết quả AI chưa đúng', 'Wrong AI result'),
      'consultation': tr('Tư vấn', 'Consultation'),
      'feature_request': tr('Đề xuất tính năng', 'Feature request'),
      'other': tr('Khác', 'Other'),
    };

(String, TagTone) _status(String s) => switch (s) {
      'OPEN' => (tr('Đã gửi', 'Sent'), TagTone.warn),
      'IN_PROGRESS' => (tr('Đang xử lý', 'In progress'), TagTone.brand),
      'RESOLVED' => (tr('Đã giải quyết', 'Resolved'), TagTone.brand),
      'CLOSED' => (tr('Đã đóng', 'Closed'), TagTone.neutral),
      _ => (s, TagTone.neutral),
    };

class SupportListScreen extends ConsumerWidget {
  const SupportListScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) => DetailPage(
        title: tr('Hỗ trợ', 'Support'),
        onRefresh: () => ref.refresh(ticketsProvider.future),
        bottom: BigButton(label: tr('Gửi yêu cầu', 'New request'), onPressed: () => context.push('/support/new')),
        children: [
          AsyncView(
            value: ref.watch(ticketsProvider),
            onRetry: () => ref.invalidate(ticketsProvider),
            data: (list) => list.isEmpty
                ? EmptyBox(title: tr('Bạn chưa gửi yêu cầu nào.', 'No requests yet.'), detail: tr('Gặp lỗi hoặc cần hỏi? Gửi yêu cầu, CCV sẽ trả lời tại đây.', 'Something wrong or a question? Send a request and CCV replies here.'))
                : Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    for (final t in list)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: AppCard(
                          onTap: () => context.push('/support/${t.id}'),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text(t.subject, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w500)),
                            const SizedBox(height: 4),
                            BodyText('${ticketCategories[t.category] ?? t.category} · ${relativeDate(t.createdAt)}', size: 13, color: AppColors.muted),
                            const SizedBox(height: 8),
                            Tag(_status(t.status).$1, tone: _status(t.status).$2),
                          ]),
                        ),
                      ),
                  ]),
          ),
        ],
      );
}

class NewTicketScreen extends ConsumerStatefulWidget {
  const NewTicketScreen({super.key});
  @override
  ConsumerState<NewTicketScreen> createState() => _NewTicketScreenState();
}

class _NewTicketScreenState extends ConsumerState<NewTicketScreen> {
  final _subject = TextEditingController();
  final _text = TextEditingController();
  String _category = 'technical';
  bool _busy = false;
  Object? _error;

  @override
  void dispose() {
    _subject.dispose();
    _text.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final t = await ref.read(repositoryProvider).createTicket(subject: _subject.text, category: _category, description: _text.text);
      ref.invalidate(ticketsProvider);
      if (mounted) context.pushReplacement('/support/${t.id}');
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => DetailPage(
        title: tr('Gửi yêu cầu', 'New request'),
        bottom: BigButton(label: tr('Gửi', 'Send'), busy: _busy, onPressed: _subject.text.trim().isEmpty || _text.text.trim().isEmpty ? null : _send),
        children: [
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            FieldLabel(tr('Loại', 'Type')),
            Wrap(spacing: 8, runSpacing: 8, children: [
              for (final c in ticketCategories.entries) Pill(label: c.value, active: c.key == _category, onTap: () => setState(() => _category = c.key)),
            ]),
          ]),
          LabeledField(label: tr('Tiêu đề', 'Subject'), controller: _subject, maxLength: 255, onChanged: (_) => setState(() {})),
          LabeledField(label: tr('Nội dung', 'Details'), controller: _text, minLines: 5, maxLines: 12, keyboardType: TextInputType.multiline, onChanged: (_) => setState(() {})),
          if (_error != null) ErrorBox(error: _error!),
        ],
      );
}

class TicketScreen extends ConsumerStatefulWidget {
  const TicketScreen({super.key, required this.id});
  final String id;
  @override
  ConsumerState<TicketScreen> createState() => _TicketScreenState();
}

class _TicketScreenState extends ConsumerState<TicketScreen> {
  final _reply = TextEditingController();
  bool _sending = false;

  @override
  void dispose() {
    _reply.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final text = _reply.text.trim();
    if (text.isEmpty) return;
    setState(() => _sending = true);
    try {
      await ref.read(repositoryProvider).replyTicket(widget.id, text);
      _reply.clear();
      ref.invalidate(ticketsProvider);
      ref.invalidate(ticketProvider(widget.id));
      await ref.read(ticketProvider(widget.id).future);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final value = ref.watch(ticketProvider(widget.id));
    final t = value.value;
    return Scaffold(
      appBar: AppBar(title: Text(tr('Yêu cầu hỗ trợ', 'Support request'))),
      body: Column(children: [
        Expanded(
          child: ScreenList(
            onRefresh: () => ref.refresh(ticketProvider(widget.id).future),
            children: t == null
                ? [AsyncView(value: value, onRetry: () => ref.invalidate(ticketProvider(widget.id)), data: (_) => const SizedBox.shrink())]
                : [
                    Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(t.subject, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w500)),
                      const SizedBox(height: 8),
                      Wrap(spacing: 6, runSpacing: 6, children: [
                        Tag(_status(t.status).$1, tone: _status(t.status).$2),
                        Tag(ticketCategories[t.category] ?? t.category),
                        if (t.feature != null) Tag(t.feature!),
                      ]),
                    ]),
                    for (final m in t.messages) ChatBubble(text: m.content, mine: m.mine, name: m.senderName, time: m.createdAt),
                  ],
          ),
        ),
        if (t != null)
          t.isClosed
              ? Padding(padding: const EdgeInsets.all(20), child: BodyText(tr('Yêu cầu này đã đóng.', 'This request is closed.'), color: AppColors.muted))
              : ChatComposer(controller: _reply, onSend: _send, hint: tr('Nhập trả lời', 'Type a reply'), sending: _sending),
      ]),
    );
  }
}
