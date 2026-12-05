import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:google_sign_in/google_sign_in.dart';

import '../../core/api_client.dart';
import '../../core/i18n.dart';
import '../../core/json.dart';
import '../../core/theme.dart';
import '../../data/repository.dart';
import '../../widgets/kit.dart';
import 'auth_controller.dart';

class CcvMark extends StatelessWidget {
  const CcvMark({super.key, this.height = 30});
  final double height;

  @override
  Widget build(BuildContext context) => Row(mainAxisSize: MainAxisSize.min, children: [
        Container(
          width: height,
          height: height,
          alignment: Alignment.center,
          decoration: BoxDecoration(color: AppColors.ink, borderRadius: BorderRadius.circular(height * .28)),
          child: Text('C', style: TextStyle(color: AppColors.mint, fontSize: height * .55, fontWeight: FontWeight.w600)),
        ),
        const SizedBox(width: 8),
        Text('CCV', style: TextStyle(fontSize: height * .6, fontWeight: FontWeight.w600, letterSpacing: .5)),
      ]);
}

/// Busy flag and error text shared by the sign-in forms.
mixin _FormRunner<W extends ConsumerStatefulWidget> on ConsumerState<W> {
  bool busy = false;
  ApiException? error;

  Future<void> run(Future<void> Function() action) async {
    if (busy) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await action();
    } catch (e) {
      if (mounted) setState(() => error = ApiException.from(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Widget get errorCard => error == null ? const SizedBox.shrink() : Padding(padding: const EdgeInsets.only(bottom: 16), child: ErrorBox(error: error!));
}

class PasswordField extends StatefulWidget {
  const PasswordField({super.key, required this.label, required this.controller, this.hint, this.onChanged, this.onSubmitted, this.isNew = false});
  final String label;
  final TextEditingController controller;
  final String? hint;
  final ValueChanged<String>? onChanged, onSubmitted;
  final bool isNew;

  @override
  State<PasswordField> createState() => _PasswordFieldState();
}

class _PasswordFieldState extends State<PasswordField> {
  bool _show = false;

  @override
  Widget build(BuildContext context) => LabeledField(
        label: widget.label,
        controller: widget.controller,
        hint: widget.hint,
        obscure: !_show,
        onChanged: widget.onChanged,
        onSubmitted: widget.onSubmitted,
        autofillHints: [widget.isNew ? AutofillHints.newPassword : AutofillHints.password],
        suffix: IconButton(
          tooltip: _show ? tr('Ẩn mật khẩu', 'Hide password') : tr('Hiện mật khẩu', 'Show password'),
          icon: Icon(_show ? Icons.visibility_off_outlined : Icons.visibility_outlined, color: AppColors.subtle),
          onPressed: () => setState(() => _show = !_show),
        ),
      );
}

String? newPasswordProblem(String value) =>
    value.length < 10 ? tr('Mật khẩu cần ít nhất 10 ký tự.', 'The password needs at least 10 characters.') : null;

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});
  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> with _FormRunner {
  final _email = TextEditingController();
  final _password = TextEditingController();
  static const _serverClientId = String.fromEnvironment('GOOGLE_CLIENT_ID');
  static const _iosClientId = String.fromEnvironment('GOOGLE_IOS_CLIENT_ID');
  static Future<void>? _googleInitialization;
  bool _googleAttempt = false;

  Future<void> _loginWithGoogle() => run(() async {
        _googleAttempt = true;
        final isIos = defaultTargetPlatform == TargetPlatform.iOS;
        if (_serverClientId.isEmpty || (isIos && _iosClientId.isEmpty)) {
          throw ApiException(tr('Ứng dụng chưa được cấu hình đăng nhập Google.', 'Google sign-in has not been configured for this app.'));
        }
        final google = GoogleSignIn.instance;
        try {
          _googleInitialization ??= google.initialize(
            clientId: isIos ? _iosClientId : null,
            serverClientId: _serverClientId,
          );
          await _googleInitialization;
        } catch (_) {
          _googleInitialization = null;
          rethrow;
        }

        final String? idToken;
        try {
          idToken = (await google.authenticate()).authentication.idToken;
        } on GoogleSignInException catch (e) {
          if (e.code == GoogleSignInExceptionCode.canceled) return;
          throw ApiException(tr('Không thể đăng nhập Google. Vui lòng thử lại.', 'Google sign-in failed. Please try again.'));
        }
        if (!mounted) return;
        if (idToken == null || idToken.isEmpty) {
          throw ApiException(tr('Không nhận được mã xác thực Google.', 'Google did not return an ID token.'));
        }
        final pending = await ref.read(authProvider.notifier).loginWithGoogle(idToken);
        if (mounted && pending != null) {
          await context.push<void>('/register', extra: pending);
        }
      });

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final canSubmit = _email.text.trim().isNotEmpty && _password.text.isNotEmpty;
    Future<void> submit() => run(() {
          _googleAttempt = false;
          return ref.read(authProvider.notifier).login(_email.text, _password.text);
        });
    final unverified = !_googleAttempt && error?.status == 403;
    final supportsGoogle = !kIsWeb &&
        (defaultTargetPlatform == TargetPlatform.android || defaultTargetPlatform == TargetPlatform.iOS);
    return Scaffold(
      body: SafeArea(
        child: AutofillGroup(
          child: ListView(
            padding: const EdgeInsets.fromLTRB(20, 24, 20, 24),
            children: [
              Row(children: [
                const CcvMark(),
                const Spacer(),
                TextButton(
                  onPressed: AppLanguage.toggle,
                  style: TextButton.styleFrom(foregroundColor: AppColors.muted),
                  child: Text(tr('English', 'Tiếng Việt')),
                ),
              ]),
              const SizedBox(height: 48),
              Text(tr('Đăng nhập', 'Sign in'), style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w500, height: 1.2)),
              const SizedBox(height: 8),
              BodyText(tr('Dùng chung tài khoản với CCV trên web.', 'Use the same account as CCV on the web.'), color: AppColors.muted, size: 15),
              const SizedBox(height: 32),
              LabeledField(
                label: 'Email',
                controller: _email,
                hint: 'ten@email.com',
                keyboardType: TextInputType.emailAddress,
                autofillHints: const [AutofillHints.email],
                textInputAction: TextInputAction.next,
                onChanged: (_) => setState(() {}),
              ),
              const SizedBox(height: 16),
              PasswordField(
                label: tr('Mật khẩu', 'Password'),
                controller: _password,
                onChanged: (_) => setState(() {}),
                onSubmitted: (_) => canSubmit && !busy ? submit() : null,
              ),
              Align(
                alignment: Alignment.centerRight,
                child: TextButton(onPressed: busy ? null : () => context.push('/forgot-password'), child: Text(tr('Quên mật khẩu?', 'Forgot password?'))),
              ),
              errorCard,
              BigButton(label: tr('Đăng nhập', 'Sign in'), busy: busy && !_googleAttempt, onPressed: canSubmit && !busy ? submit : null),
              if (supportsGoogle) ...[
                const SizedBox(height: 12),
                BigButton(
                  label: tr('Đăng nhập bằng Google', 'Sign in with Google'),
                  tone: ButtonTone.secondary,
                  busy: busy && _googleAttempt,
                  onPressed: busy ? null : _loginWithGoogle,
                ),
              ],
              if (unverified) ...[
                const SizedBox(height: 12),
                BigButton(
                  label: tr('Xác minh email', 'Verify email'),
                  tone: ButtonTone.secondary,
                  onPressed: () => context.push('/register', extra: (email: _email.text.trim(), password: _password.text)),
                ),
              ],
              const SizedBox(height: 32),
              Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                Text(tr('Chưa có tài khoản?', "Don't have an account?"), style: const TextStyle(color: AppColors.muted)),
                TextButton(onPressed: busy ? null : () => context.push('/register'), child: Text(tr('Đăng ký', 'Sign up'))),
              ]),
            ],
          ),
        ),
      ),
    );
  }
}

typedef PendingLogin = ({String email, String password});

/// Sign up, then enter the 6-digit code sent by email. With [pending] (an
/// account that was never verified) it opens on the code step.
class RegisterScreen extends ConsumerStatefulWidget {
  const RegisterScreen({super.key, this.pending, this.pendingGoogle});
  final PendingLogin? pending;
  final PendingGoogleLogin? pendingGoogle;
  @override
  ConsumerState<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends ConsumerState<RegisterScreen> with _FormRunner {
  final _name = TextEditingController();
  late final _email = TextEditingController(text: widget.pendingGoogle?.email ?? widget.pending?.email);
  late final _password = TextEditingController(text: widget.pending?.password);
  late final _code = TextEditingController(text: widget.pendingGoogle?.developmentCode);
  late bool _codeStep = widget.pending != null || widget.pendingGoogle != null;
  bool _googleEmailVerified = false;

  ApiClient get _api => ref.read(apiClientProvider);

  @override
  void initState() {
    super.initState();
    if (_codeStep && widget.pendingGoogle?.codeSent != true) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _resend();
      });
    }
  }

  @override
  void dispose() {
    for (final c in [_name, _email, _password, _code]) {
      c.dispose();
    }
    super.dispose();
  }

  /// A development backend returns the code instead of emailing it.
  void _fillCode(dynamic body) => _code.text = str(asMap(body), ['developmentCode']) ?? _code.text;

  Future<void> _register() => run(() async {
        final problem = newPasswordProblem(_password.text);
        if (problem != null) throw ApiException(problem);
        _fillCode(await _api.post('/auth/register', auth: false, data: {
          'email': _email.text.trim(),
          'password': _password.text,
          'fullName': _name.text.trim(),
          'preferredLanguage': apiLanguage,
        }));
        if (mounted) setState(() => _codeStep = true);
      });

  Future<void> _verify() => run(() async {
        final pendingGoogle = widget.pendingGoogle;
        if (_googleEmailVerified) {
          context.pop();
          return;
        }
        await _api.post('/auth/verify-email', auth: false, data: {'email': _email.text.trim(), 'code': _code.text.trim()});
        if (!mounted) return;
        if (pendingGoogle != null) {
          _googleEmailVerified = true;
          final pending = await ref.read(authProvider.notifier).loginWithGoogle(pendingGoogle.idToken);
          if (pending != null) {
            throw ApiException(tr('Vui lòng quay lại và đăng nhập bằng Google.', 'Go back and sign in with Google.'));
          }
          return;
        }
        await ref.read(authProvider.notifier).login(_email.text, _password.text);
      });

  Future<void> _resend() => run(() async {
        _fillCode(await _api.post('/auth/resend-code', auth: false, data: {'email': _email.text.trim()}));
        if (mounted) toast(context, tr('Đã gửi mã xác minh.', 'Verification code sent.'));
      });

  @override
  Widget build(BuildContext context) {
    void refresh(String _) => setState(() {});
    final ready = _codeStep
        ? RegExp(r'^\d{6}$').hasMatch(_code.text.trim())
        : _name.text.trim().isNotEmpty && _email.text.trim().isNotEmpty && _password.text.isNotEmpty;
    return DetailPage(title: _codeStep ? tr('Xác minh email', 'Verify email') : tr('Tạo tài khoản', 'Create account'), children: [
      if (_codeStep) ...[
        if (_googleEmailVerified)
          BodyText(tr('Email đã được xác minh. Hãy quay lại và đăng nhập bằng Google.', 'Email verified. Go back and sign in with Google.'))
        else ...[
          BodyText(tr('Nhập mã 6 số đã gửi tới ${_email.text.trim()}.', 'Enter the 6-digit code sent to ${_email.text.trim()}.'), size: 15),
          LabeledField(
            label: tr('Mã xác minh', 'Verification code'),
            controller: _code,
            hint: '000000',
            maxLength: 6,
            keyboardType: TextInputType.number,
            autofillHints: const [AutofillHints.oneTimeCode],
            onChanged: refresh,
          ),
        ],
      ] else ...[
        LabeledField(label: tr('Họ và tên', 'Full name'), controller: _name, onChanged: refresh, autofillHints: const [AutofillHints.name]),
        LabeledField(label: 'Email', controller: _email, keyboardType: TextInputType.emailAddress, onChanged: refresh, autofillHints: const [AutofillHints.email]),
        PasswordField(label: tr('Mật khẩu', 'Password'), hint: tr('Ít nhất 10 ký tự', 'At least 10 characters'), controller: _password, isNew: true, onChanged: refresh),
      ],
      Column(children: [
        errorCard,
        BigButton(
          label: _googleEmailVerified
              ? tr('Quay lại đăng nhập', 'Back to sign in')
              : _codeStep
                  ? tr('Xác minh và đăng nhập', 'Verify and sign in')
                  : tr('Đăng ký', 'Sign up'),
          busy: busy,
          onPressed: ready || _googleEmailVerified ? (_codeStep ? _verify : _register) : null,
        ),
        if (_codeStep && !_googleEmailVerified) TextButton(onPressed: busy ? null : _resend, child: Text(tr('Gửi lại mã', 'Resend code'))),
      ]),
    ]);
  }
}

/// The backend emails a link with a token; pasting the link or the token here
/// sets the new password without leaving the app.
class ForgotPasswordScreen extends ConsumerStatefulWidget {
  const ForgotPasswordScreen({super.key});
  @override
  ConsumerState<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends ConsumerState<ForgotPasswordScreen> with _FormRunner {
  final _email = TextEditingController();
  final _token = TextEditingController();
  final _password = TextEditingController();
  final _repeat = TextEditingController();
  bool _tokenStep = false;

  @override
  void dispose() {
    for (final c in [_email, _token, _password, _repeat]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _request() => run(() async {
        final body = asMap(await ref.read(apiClientProvider).post('/auth/forgot-password', auth: false, data: {'email': _email.text.trim()}));
        _token.text = str(body, ['developmentToken']) ?? _token.text;
        if (mounted) setState(() => _tokenStep = true);
      });

  Future<void> _reset() => run(() async {
        final problem = newPasswordProblem(_password.text) ??
            (_password.text != _repeat.text ? tr('Hai mật khẩu chưa giống nhau.', 'The passwords do not match.') : null);
        if (problem != null) throw ApiException(problem);
        await ref.read(apiClientProvider).post('/auth/reset-password', auth: false, data: {
          'token': resetToken(_token.text),
          'newPassword': _password.text,
          'newPasswordConfirmation': _repeat.text,
        });
        await ref.read(authProvider.notifier).login(_email.text, _password.text);
      });

  @override
  Widget build(BuildContext context) {
    void refresh(String _) => setState(() {});
    final ready = _tokenStep ? _token.text.trim().isNotEmpty && _password.text.isNotEmpty && _repeat.text.isNotEmpty : _email.text.trim().isNotEmpty;
    return DetailPage(title: tr('Quên mật khẩu', 'Forgot password'), children: [
      if (!_tokenStep) ...[
        BodyText(tr('Nhập email đã đăng ký. CCV sẽ gửi liên kết đặt lại mật khẩu.', 'Enter your account email. CCV sends you a reset link.'), size: 15),
        LabeledField(label: 'Email', controller: _email, keyboardType: TextInputType.emailAddress, onChanged: refresh),
      ] else ...[
        BodyText(
          tr('Mở email gửi tới ${_email.text.trim()}, giữ nút trong email để sao chép liên kết rồi dán vào đây. Bạn cũng có thể bấm nút đó để đặt lại trên web.',
              'Open the email sent to ${_email.text.trim()}, copy the link and paste it here. You can also open it to reset on the web.'),
          size: 15,
        ),
        LabeledField(label: tr('Liên kết hoặc mã đặt lại', 'Reset link or code'), controller: _token, keyboardType: TextInputType.url, onChanged: refresh),
        PasswordField(label: tr('Mật khẩu mới', 'New password'), hint: tr('Ít nhất 10 ký tự', 'At least 10 characters'), controller: _password, isNew: true, onChanged: refresh),
        PasswordField(label: tr('Nhập lại mật khẩu mới', 'Repeat new password'), controller: _repeat, isNew: true, onChanged: refresh),
      ],
      Column(children: [
        errorCard,
        BigButton(
          label: _tokenStep ? tr('Đặt mật khẩu mới', 'Set new password') : tr('Gửi liên kết', 'Send link'),
          busy: busy,
          onPressed: ready ? (_tokenStep ? _reset : _request) : null,
        ),
        if (_tokenStep) TextButton(onPressed: busy ? null : _request, child: Text(tr('Gửi lại email', 'Send the email again'))),
      ]),
    ]);
  }
}

/// The token from a whole reset link, or the text itself.
String resetToken(String input) {
  final raw = input.trim();
  final uri = Uri.tryParse(raw);
  if (uri == null) return raw;
  final fragment = Uri.tryParse(uri.fragment.startsWith('token=') ? '?${uri.fragment}' : uri.fragment);
  return uri.queryParameters['token'] ?? fragment?.queryParameters['token'] ?? raw;
}
