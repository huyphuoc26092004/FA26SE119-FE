import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_client.dart';
import '../../core/i18n.dart';
import '../../core/theme.dart';
import '../../data/providers.dart';
import '../../widgets/kit.dart';
import '../auth/auth_controller.dart';
import '../auth/auth_screens.dart';

class EditProfileScreen extends ConsumerStatefulWidget {
  const EditProfileScreen({super.key});
  @override
  ConsumerState<EditProfileScreen> createState() => _EditProfileScreenState();
}

class _EditProfileScreenState extends ConsumerState<EditProfileScreen> {
  late final _name = TextEditingController(text: ref.read(authProvider).user?.name);
  late final _github = TextEditingController(text: ref.read(authProvider).user?.githubUrl);
  late final _phone = TextEditingController(text: ref.read(authProvider).user?.phone);
  late final _contactEmail = TextEditingController(text: ref.read(authProvider).user?.contactEmail);
  late String? _dateOfBirth = ref.read(authProvider).user?.dateOfBirth;
  bool _busy = false;

  @override
  void dispose() {
    _name.dispose();
    _github.dispose();
    _phone.dispose();
    _contactEmail.dispose();
    super.dispose();
  }

  Future<void> _pickBirthDate() async {
    final now = DateTime.now();
    final yesterday = DateTime(now.year, now.month, now.day - 1);
    final selected = await showDatePicker(
      context: context,
      firstDate: DateTime(1900),
      lastDate: yesterday,
      initialDate: DateTime.tryParse(_dateOfBirth ?? '') ?? DateTime(now.year - 18),
    );
    if (selected != null && mounted) {
      setState(() => _dateOfBirth = selected.toIso8601String().split('T').first);
    }
  }

  Future<void> _save() async {
    setState(() => _busy = true);
    try {
      await ref.read(repositoryProvider).updateMe(
        ref.read(authProvider).user!,
        fullName: _name.text,
        githubUrl: _github.text,
        dateOfBirth: _dateOfBirth,
        phone: _phone.text.trim(),
        contactEmail: _contactEmail.text.trim().isEmpty ? null : _contactEmail.text.trim(),
      );
      await ref.read(authProvider.notifier).reloadUser();
      if (!mounted) return;
      toast(context, tr('Đã lưu.', 'Saved.'));
      context.pop();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => DetailPage(
        title: tr('Thông tin tài khoản', 'Account details'),
        bottom: BigButton(label: tr('Lưu', 'Save'), busy: _busy, onPressed: _name.text.trim().isEmpty ? null : _save),
        children: [
          if (ref.watch(authProvider).user?.name.trim().isNotEmpty ?? false)
            PickField(label: tr('Họ và tên', 'Full name'), value: _name.text, onTap: null)
          else
            LabeledField(label: tr('Họ và tên', 'Full name'), controller: _name, onChanged: (_) => setState(() {})),
          PickField(label: tr('Email đăng nhập', 'Sign-in email'), value: ref.watch(authProvider).user?.email, onTap: null),
          PickField(label: tr('Ngày sinh', 'Date of birth'), value: _dateOfBirth, onTap: ref.watch(authProvider).user?.dateOfBirth == null ? _pickBirthDate : null),
          LabeledField(label: tr('Số điện thoại', 'Phone number'), controller: _phone, keyboardType: TextInputType.phone),
          LabeledField(label: tr('Email liên hệ trên CV', 'CV contact email'), controller: _contactEmail, keyboardType: TextInputType.emailAddress),
          LabeledField(label: 'GitHub', controller: _github, hint: 'https://github.com/…', keyboardType: TextInputType.url),
        ],
      );
}

class ChangePasswordScreen extends ConsumerStatefulWidget {
  const ChangePasswordScreen({super.key});
  @override
  ConsumerState<ChangePasswordScreen> createState() => _ChangePasswordScreenState();
}

class _ChangePasswordScreenState extends ConsumerState<ChangePasswordScreen> {
  final _current = TextEditingController();
  final _next = TextEditingController();
  final _repeat = TextEditingController();
  bool _busy = false;
  Object? _error;

  @override
  void dispose() {
    for (final c in [_current, _next, _repeat]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    final problem = newPasswordProblem(_next.text) ?? (_next.text != _repeat.text ? tr('Hai mật khẩu chưa giống nhau.', 'The passwords do not match.') : null);
    if (problem != null) return setState(() => _error = ApiException(problem));
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(repositoryProvider).changePassword(_current.text, _next.text);
      // Every session was just ended by the backend: sign in again with the new password.
      final email = ref.read(authProvider).user!.email;
      final password = _next.text;
      final auth = ref.read(authProvider.notifier);
      if (mounted) toast(context, tr('Đã đổi mật khẩu. Các thiết bị khác đã đăng xuất.', 'Password changed. Other devices were signed out.'));
      await auth.login(email, password).catchError((_) => auth.forget());
      if (mounted) context.pop();
    } catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    void refresh(String _) => setState(() {});
    return DetailPage(
      title: tr('Đổi mật khẩu', 'Change password'),
      bottom: BigButton(
        label: tr('Đổi mật khẩu', 'Change password'),
        busy: _busy,
        onPressed: [_current, _next, _repeat].any((c) => c.text.isEmpty) ? null : _save,
      ),
      children: [
        PasswordField(label: tr('Mật khẩu hiện tại', 'Current password'), controller: _current, onChanged: refresh),
        PasswordField(label: tr('Mật khẩu mới', 'New password'), hint: tr('Ít nhất 10 ký tự', 'At least 10 characters'), controller: _next, isNew: true, onChanged: refresh),
        PasswordField(label: tr('Nhập lại mật khẩu mới', 'Repeat new password'), controller: _repeat, isNew: true, onChanged: refresh),
        if (_error != null) ErrorBox(error: _error!),
      ],
    );
  }
}

class SessionsScreen extends ConsumerWidget {
  const SessionsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) => DetailPage(
        title: tr('Phiên đăng nhập', 'Signed-in sessions'),
        onRefresh: () => ref.refresh(sessionsProvider.future),
        children: [
          BodyText(
            tr('Mỗi dòng là một lần đăng nhập còn hiệu lực trên web hoặc ứng dụng. Kết thúc phiên bạn không nhận ra.',
                'Each row is an active sign-in on the web or app. End any you do not recognise.'),
            color: AppColors.muted,
          ),
          AsyncView(
            value: ref.watch(sessionsProvider),
            onRetry: () => ref.invalidate(sessionsProvider),
            data: (sessions) => sessions.isEmpty
                ? EmptyBox(title: tr('Không có phiên nào.', 'No sessions.'))
                : ListGroup(children: [
                    for (final s in sessions)
                      ListTile(
                        title: Text(tr('Đăng nhập lúc ${formatDateTime(s.createdAt)}', 'Signed in ${formatDateTime(s.createdAt)}'), style: const TextStyle(fontSize: 15)),
                        subtitle: Text(tr('Hết hạn ${formatDate(s.expiresAt)}', 'Expires ${formatDate(s.expiresAt)}'), style: const TextStyle(color: AppColors.muted)),
                        trailing: TextButton(
                          style: TextButton.styleFrom(foregroundColor: AppColors.danger),
                          onPressed: () async {
                            try {
                              await ref.read(repositoryProvider).revokeSession(s.id);
                              ref.invalidate(sessionsProvider);
                            } catch (e) {
                              if (context.mounted) showError(context, e);
                            }
                          },
                          child: Text(tr('Kết thúc', 'End')),
                        ),
                      ),
                  ]),
          ),
        ],
      );
}
