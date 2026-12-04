import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/models.dart';
import '../../data/providers.dart';
import '../../widgets/choice_fields.dart';
import '../../widgets/kit.dart';

class AssistantListScreen extends ConsumerStatefulWidget {
  const AssistantListScreen({super.key});
  @override
  ConsumerState<AssistantListScreen> createState() => _AssistantListScreenState();
}

class _AssistantListScreenState extends ConsumerState<AssistantListScreen> {
  bool _busy = false;

  Future<void> _new() async {
    setState(() => _busy = true);
    try {
      final chat = await ref.read(repositoryProvider).createConversation();
      ref.invalidate(conversationsProvider);
      if (mounted) await context.push('/assistant/${chat.id}');
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => DetailPage(
        title: tr('Trợ lý AI', 'AI assistant'),
        onRefresh: () => ref.refresh(conversationsProvider.future),
        bottom: BigButton(label: tr('Cuộc trò chuyện mới', 'New chat'), busy: _busy, onPressed: _new),
        children: [
          AsyncView(
            value: ref.watch(conversationsProvider),
            onRetry: () => ref.invalidate(conversationsProvider),
            data: (list) => list.isEmpty
                ? EmptyBox(title: tr('Chưa có cuộc trò chuyện nào.', 'No chats yet.'), detail: tr('Hỏi về CV, phỏng vấn, lương hay hướng đi nghề nghiệp.', 'Ask about your CV, interviews, salary or career direction.'))
                : ListGroup(children: [
                    for (final c in list)
                      ListRowTile(icon: Icons.chat_bubble_outline, title: c.title, detail: relativeDate(c.updatedAt), onTap: () => context.push('/assistant/${c.id}')),
                  ]),
          ),
        ],
      );
}

class AssistantChatScreen extends ConsumerStatefulWidget {
  const AssistantChatScreen({super.key, required this.id});
  final String id;
  @override
  ConsumerState<AssistantChatScreen> createState() => _AssistantChatScreenState();
}

class _AssistantChatScreenState extends ConsumerState<AssistantChatScreen> {
  final _input = TextEditingController();
  final _scroll = ScrollController();

  /// The question on its way to the backend, shown until the chat is read again.
  String? _pending;
  final _feedback = <String, String?>{};

  @override
  void dispose() {
    _input.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _reload() async {
    ref.invalidate(conversationProvider(widget.id));
    await ref.read(conversationProvider(widget.id).future);
  }

  Future<void> _send([String? question]) async {
    final text = (question ?? _input.text).trim();
    if (text.isEmpty || _pending != null) return;
    _input.clear();
    setState(() => _pending = text);
    if (_scroll.hasClients) _scroll.jumpTo(0);
    try {
      await ref.read(repositoryProvider).ask(widget.id, text);
      await _reload();
      ref.invalidate(conversationsProvider);
      ref.invalidate(subscriptionProvider);
    } catch (e) {
      if (!mounted) return;
      showError(context, e);
      if (_input.text.isEmpty) _input.text = text;
    } finally {
      if (mounted) setState(() => _pending = null);
    }
  }

  Future<void> _rate(ChatMessage m, String value) async {
    final before = _feedback.containsKey(m.id) ? _feedback[m.id] : m.feedback;
    final next = before == value ? null : value;
    setState(() => _feedback[m.id] = next);
    try {
      await ref.read(repositoryProvider).setMessageFeedback(m.id, next);
    } catch (e) {
      if (!mounted) return;
      setState(() => _feedback[m.id] = before);
      showError(context, e);
    }
  }

  Future<void> _try(Future<void> Function() work) async {
    try {
      await work();
      ref.invalidate(conversationsProvider);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Future<void> _menu(String action, ChatConversation chat) async {
    final repo = ref.read(repositoryProvider);
    switch (action) {
      case 'rename':
        final title = await showAppSheet<String>(context, title: tr('Đổi tên', 'Rename'), builder: (_) => _RenameSheet(chat.title));
        if (title == null || title.trim().isEmpty) return;
        await _try(() async {
          await repo.renameConversation(chat.id, title);
          await _reload();
        });
      case 'clear':
        if (!await confirm(context, title: tr('Xóa hết tin nhắn?', 'Clear all messages?'), body: tr('Không lấy lại được.', 'This cannot be undone.'), action: tr('Xóa tin nhắn', 'Clear messages'))) return;
        await _try(() async {
          await repo.clearConversation(chat.id);
          await _reload();
        });
      case 'delete':
        if (!await confirm(context, title: tr('Xóa cuộc trò chuyện?', 'Delete this chat?'), body: tr('Không lấy lại được.', 'This cannot be undone.'), action: tr('Xóa', 'Delete'))) return;
        await _try(() async {
          await repo.deleteConversation(chat.id);
          if (mounted) context.pop();
        });
    }
  }

  @override
  Widget build(BuildContext context) {
    final value = ref.watch(conversationProvider(widget.id));
    final chat = value.value;
    final messages = chat?.messages ?? const <ChatMessage>[];
    // Newest first: the list is drawn from the bottom up.
    final rows = <Widget>[
      if (_pending != null) ...[
        Align(alignment: Alignment.centerLeft, child: Padding(padding: const EdgeInsets.only(bottom: 10), child: AiWaiting(tr('AI đang trả lời…', 'AI is replying…')))),
        ChatBubble(text: _pending!, mine: true),
      ],
      for (final m in messages.reversed) ChatBubble(text: m.text, mine: m.fromUser, time: m.createdAt, footer: m.fromUser ? null : _footer(m)),
    ];
    final ideas = chat?.jobId != null
        ? [tr('Việc này có hợp với tôi không?', 'Does this job suit me?'), tr('Tôi nên chuẩn bị gì cho phỏng vấn?', 'How should I prepare for the interview?')]
        : [tr('CV của tôi nên sửa gì trước?', 'What should I fix first in my CV?'), tr('Tôi nên học gì tiếp theo?', 'What should I learn next?'), tr('Làm sao để đàm phán lương?', 'How do I negotiate salary?')];

    return Scaffold(
      appBar: AppBar(
        title: Text(chat?.title ?? tr('Trợ lý AI', 'AI assistant')),
        actions: [
          if (chat != null)
            PopupMenuButton<String>(
              onSelected: (v) => _menu(v, chat),
              itemBuilder: (_) => [
                PopupMenuItem(value: 'rename', child: Text(tr('Đổi tên', 'Rename'))),
                PopupMenuItem(value: 'clear', child: Text(tr('Xóa hết tin nhắn', 'Clear messages'))),
                PopupMenuItem(value: 'delete', child: Text(tr('Xóa cuộc trò chuyện', 'Delete chat'), style: const TextStyle(color: AppColors.danger))),
              ],
            ),
        ],
      ),
      body: Column(children: [
        if (chat != null) _ContextBar(chat: chat, onChanged: () => _try(_reload)),
        Expanded(
          child: chat == null
              ? ScreenList(children: [AsyncView(value: value, onRetry: () => ref.invalidate(conversationProvider(widget.id)), data: (_) => const SizedBox.shrink())])
              : rows.isEmpty
                  ? ScreenList(children: [
                      BodyText(tr('Bạn muốn hỏi gì?', 'What would you like to ask?'), size: 18),
                      for (final q in ideas) AppCard(onTap: () => _send(q), child: Row(children: [Expanded(child: BodyText(q)), const Icon(Icons.arrow_upward, size: 18, color: AppColors.action)])),
                    ])
                  : ListView(controller: _scroll, reverse: true, padding: const EdgeInsets.all(16), keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag, children: rows),
        ),
        ChatComposer(controller: _input, onSend: _send, hint: tr('Nhập câu hỏi', 'Type a question'), sending: _pending != null),
      ]),
    );
  }

  Widget _footer(ChatMessage m) {
    final value = _feedback.containsKey(m.id) ? _feedback[m.id] : m.feedback;
    Widget thumb(String v, IconData on, IconData off, String label) => IconButton(
          visualDensity: VisualDensity.compact,
          tooltip: label,
          onPressed: () => _rate(m, v),
          icon: Icon(value == v ? on : off, size: 18, color: value == v ? AppColors.action : AppColors.muted),
        );
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      for (final (label, url) in m.sources)
        InkWell(
          onTap: () => openLink(context, url),
          child: Padding(padding: const EdgeInsets.only(top: 6), child: Text(label, style: const TextStyle(fontSize: 13, color: AppColors.action, decoration: TextDecoration.underline))),
        ),
      Row(mainAxisSize: MainAxisSize.min, children: [
        thumb('like', Icons.thumb_up, Icons.thumb_up_outlined, tr('Hữu ích', 'Helpful')),
        thumb('dislike', Icons.thumb_down, Icons.thumb_down_outlined, tr('Chưa hữu ích', 'Not helpful')),
      ]),
    ]);
  }
}

/// What the AI knows about in this chat: one CV and one job.
class _ContextBar extends ConsumerWidget {
  const _ContextBar({required this.chat, required this.onChanged});
  final ChatConversation chat;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final cv = chat.resumeId == null ? null : ref.watch(resumesProvider).value?.where((r) => r.id == chat.resumeId).firstOrNull?.name ?? 'CV';
    final job = chat.jobId == null ? null : ref.watch(jobProvider(chat.jobId!)).value?.title ?? tr('Việc làm', 'Job');
    final text = [cv, job].whereType<String>().join(' · ');
    return Material(
      color: AppColors.surface,
      child: InkWell(
        onTap: () async {
          final saved = await showAppSheet<bool>(context, title: tr('AI dựa vào', 'AI looks at'), builder: (_) => _ContextSheet(chat));
          if (saved == true) onChanged();
        },
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
          decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: AppColors.border))),
          child: Row(children: [
            const Icon(Icons.attach_file, size: 18, color: AppColors.action),
            const SizedBox(width: 8),
            Expanded(child: Text(text.isEmpty ? tr('Đính kèm CV hoặc việc làm', 'Attach a CV or job') : text, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13))),
            Text(text.isEmpty ? tr('Chọn', 'Choose') : tr('Đổi', 'Change'), style: const TextStyle(fontSize: 13, color: AppColors.action)),
          ]),
        ),
      ),
    );
  }
}

class _ContextSheet extends ConsumerStatefulWidget {
  const _ContextSheet(this.chat);
  final ChatConversation chat;
  @override
  ConsumerState<_ContextSheet> createState() => _ContextSheetState();
}

class _ContextSheetState extends ConsumerState<_ContextSheet> {
  late String? _resumeId = widget.chat.resumeId;
  late String? _jobId = widget.chat.jobId;
  bool _busy = false;
  Object? _error;

  Future<void> _save() async {
    setState(() => _busy = true);
    try {
      await ref.read(repositoryProvider).setConversationContext(widget.chat.id, jobId: _jobId, resumeId: _resumeId);
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Column(children: [
        ResumeField(label: 'CV', value: _resumeId, noneLabel: tr('Không đính kèm', 'None'), onChanged: (v) => setState(() => _resumeId = v)),
        const SizedBox(height: 16),
        JobField(label: tr('Việc làm', 'Job'), value: _jobId, optional: true, onChanged: (v) => setState(() => _jobId = v)),
        const SizedBox(height: 20),
        if (_error != null) ...[ErrorBox(error: _error!), const SizedBox(height: 16)],
        BigButton(label: tr('Lưu', 'Save'), busy: _busy, onPressed: _save),
      ]);
}

class _RenameSheet extends StatefulWidget {
  const _RenameSheet(this.title);
  final String title;
  @override
  State<_RenameSheet> createState() => _RenameSheetState();
}

class _RenameSheetState extends State<_RenameSheet> {
  late final _title = TextEditingController(text: widget.title);

  @override
  void dispose() {
    _title.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Column(children: [
        LabeledField(label: tr('Tên cuộc trò chuyện', 'Chat name'), controller: _title, maxLength: 255),
        const SizedBox(height: 16),
        BigButton(label: tr('Lưu', 'Save'), onPressed: () => Navigator.of(context).pop(_title.text)),
      ]);
}
