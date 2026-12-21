import 'package:flutter/material.dart';

import '../../core/theme/palette.dart';
import '../../shared/l10n/strings.dart';
import '../../shared/services/app_services.dart';
import '../../shared/services/auth_service.dart';
import '../site/site_widgets.dart';

/// Sign in or create an account (e-mail and password, or Google).
class AuthScreen extends StatefulWidget {
  const AuthScreen({super.key, required this.services, this.startWithRegister = false});

  final AppServices services;
  final bool startWithRegister;

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _name = TextEditingController();
  late bool _register = widget.startWithRegister;
  bool _busy = false;
  String? _error;
  String? _info;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    _name.dispose();
    super.dispose();
  }

  Strings get _strings => Strings.of(widget.services.settings.interfaceLanguage);

  String _message(AuthErrorKind kind) => switch (kind) {
        AuthErrorKind.invalidCredentials => _strings['auth.error.invalidCredentials'],
        AuthErrorKind.emailInUse => _strings['auth.error.emailInUse'],
        AuthErrorKind.weakPassword => _strings['auth.error.weakPassword'],
        AuthErrorKind.invalidEmail => _strings['auth.error.invalidEmail'],
        AuthErrorKind.network => _strings['auth.error.network'],
        AuthErrorKind.cancelled => _strings['auth.error.cancelled'],
        AuthErrorKind.accountExists => _strings['auth.error.accountExists'],
        AuthErrorKind.unavailable => _strings['auth.error.unavailable'],
        AuthErrorKind.unknown => _strings['auth.error.unknown'],
      };

  /// The message for a failure; an unexpected problem also shows its technical code.
  String? _failureText(AuthFailure failure) {
    final text = _message(failure.kind);
    if (failure.kind == AuthErrorKind.unknown && failure.code != null) {
      return '$text (${failure.code})';
    }
    return text;
  }

  Future<void> _run(Future<void> Function() action) async {
    setState(() {
      _busy = true;
      _error = null;
      _info = null;
    });
    try {
      await action();
      if (mounted) Navigator.of(context).pop();
    } on AuthFailure catch (failure) {
      if (mounted) setState(() => _error = _failureText(failure));
    } catch (_) {
      if (mounted) setState(() => _error = _message(AuthErrorKind.unknown));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  bool get _fieldsOk =>
      _email.text.contains('@') && _email.text.trim().length > 3 && _password.text.isNotEmpty;

  void _submit() {
    if (!_fieldsOk) {
      setState(() => _error = _strings['auth.fillFields']);
      return;
    }
    final account = widget.services.account;
    _run(() => _register
        ? account.register(_email.text, _password.text, name: _name.text)
        : account.signInWithEmail(_email.text, _password.text));
  }

  Future<void> _forgot() async {
    if (!_email.text.contains('@')) {
      setState(() => _error = _strings['auth.fillFields']);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
      _info = null;
    });
    try {
      await widget.services.account.sendPasswordReset(_email.text);
      if (mounted) setState(() => _info = _strings['auth.resetSent']);
    } on AuthFailure catch (failure) {
      // An unknown address is answered like a known one, so the form never reveals who has an account.
      if (mounted) {
        setState(() => failure.kind == AuthErrorKind.invalidCredentials
            ? _info = _strings['auth.resetSent']
            : _error = _failureText(failure));
      }
    } catch (_) {
      if (mounted) setState(() => _error = _message(AuthErrorKind.unknown));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final settings = widget.services.settings;
    final account = widget.services.account;
    return ListenableBuilder(
      listenable: Listenable.merge([settings, account]),
      builder: (context, _) {
        final strings = Strings.of(settings.interfaceLanguage);
        String t(String key) => strings['w.$key'];
        return SitePage(
          services: widget.services,
          children: [
            SiteContainer(
              maxWidth: 460,
              padding: const EdgeInsets.fromLTRB(20, 40, 20, 48),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    _register ? t('signUpTitle') : t('signInTitle'),
                    style: const TextStyle(
                      fontFamily: serifFamily,
                      fontSize: 32,
                      fontWeight: FontWeight.w700,
                      color: AppColors.navy,
                      height: 1.2,
                    ),
                  ),
                  const SizedBox(height: 10),
                  if (!account.auth.available)
                    DashedNotice(t('authNotConfigured'))
                  else ...[
                    if (_error != null)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: Text(_error!, style: const TextStyle(color: _errorColor)),
                      ),
                    if (_info != null)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: Text(_info!, style: const TextStyle(color: AppColors.greenInk)),
                      ),
                    _GoogleButton(
                      label: strings['auth.google'],
                      onTap: _busy
                          ? null
                          : () => _run(() => widget.services.account.signInWithGoogle()),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      t('googleHint'),
                      textAlign: TextAlign.center,
                      style: const TextStyle(color: AppColors.muted, fontSize: 13, height: 1.4),
                    ),
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 16),
                      child: Row(
                        children: [
                          const Expanded(child: Divider(color: Color(0xFFDFE3E8), height: 1)),
                          Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 12),
                            child: Text(
                              t('orDivider'),
                              style: const TextStyle(color: Color(0xFF6B7280)),
                            ),
                          ),
                          const Expanded(child: Divider(color: Color(0xFFDFE3E8), height: 1)),
                        ],
                      ),
                    ),
                    if (_register) ...[
                      LabeledField(
                        label: t('displayName'),
                        controller: _name,
                        capitalization: TextCapitalization.words,
                        autofillHints: const [AutofillHints.name],
                      ),
                      const SizedBox(height: 16),
                    ],
                    LabeledField(
                      label: t('email'),
                      controller: _email,
                      keyboardType: TextInputType.emailAddress,
                      autofillHints: const [AutofillHints.email],
                    ),
                    const SizedBox(height: 16),
                    LabeledField(
                      label: t('password'),
                      controller: _password,
                      obscure: true,
                      hint: _register ? t('passwordHint') : null,
                      autofillHints: [
                        _register ? AutofillHints.newPassword : AutofillHints.password,
                      ],
                      onSubmitted: (_) => _busy ? null : _submit(),
                    ),
                    const SizedBox(height: 18),
                    NavyButton(
                      label: _busy
                          ? t('working')
                          : (_register ? t('signUpTitle') : strings['auth.submitSignIn']),
                      onPressed: _busy ? null : _submit,
                    ),
                    if (!_register)
                      Align(
                        alignment: Alignment.centerLeft,
                        child: TextButton(
                          onPressed: _busy ? null : _forgot,
                          child: Text(strings['auth.forgot']),
                        ),
                      ),
                  ],
                  const SizedBox(height: 16),
                  Align(
                    alignment: Alignment.centerLeft,
                    child: InkWell(
                      onTap: _busy
                          ? null
                          : () => setState(() {
                                _register = !_register;
                                _error = null;
                                _info = null;
                              }),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(vertical: 10),
                        child: Text(
                          _register ? t('signInLink') : t('signUpLink'),
                          style: const TextStyle(
                            color: AppColors.navy,
                            decoration: TextDecoration.underline,
                            fontSize: 16,
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        );
      },
    );
  }
}

const Color _errorColor = Color(0xFFA32020);

/// A text field with a bold label above it, as in the website's forms.
class LabeledField extends StatelessWidget {
  const LabeledField({
    super.key,
    required this.label,
    required this.controller,
    this.hint,
    this.obscure = false,
    this.keyboardType,
    this.capitalization = TextCapitalization.none,
    this.autofillHints,
    this.onSubmitted,
  });

  final String label;
  final TextEditingController controller;
  final String? hint;
  final bool obscure;
  final TextInputType? keyboardType;
  final TextCapitalization capitalization;
  final Iterable<String>? autofillHints;
  final ValueChanged<String>? onSubmitted;

  @override
  Widget build(BuildContext context) {
    final border = OutlineInputBorder(
      borderRadius: BorderRadius.circular(8),
      borderSide: const BorderSide(color: AppColors.border),
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.text, fontSize: 16),
        ),
        const SizedBox(height: 4),
        TextField(
          controller: controller,
          obscureText: obscure,
          keyboardType: keyboardType,
          textCapitalization: capitalization,
          autofillHints: autofillHints,
          onSubmitted: onSubmitted,
          style: const TextStyle(color: AppColors.text, fontSize: 16),
          decoration: InputDecoration(
            filled: true,
            fillColor: Colors.white,
            isDense: true,
            contentPadding: const EdgeInsets.symmetric(horizontal: 11, vertical: 11),
            border: border,
            enabledBorder: border,
            focusedBorder: border.copyWith(
              borderSide: const BorderSide(color: AppColors.navy, width: 1.5),
            ),
          ),
        ),
        if (hint != null)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text(hint!, style: const TextStyle(color: AppColors.muted, fontSize: 13)),
          ),
      ],
    );
  }
}

/// The website's primary button: navy, white text, rounded.
class NavyButton extends StatelessWidget {
  const NavyButton({super.key, required this.label, required this.onPressed});

  final String label;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) => Opacity(
        opacity: onPressed == null ? 0.55 : 1,
        child: FilledButton(
          onPressed: onPressed,
          style: FilledButton.styleFrom(
            backgroundColor: AppColors.navy,
            foregroundColor: Colors.white,
            disabledBackgroundColor: AppColors.navy,
            disabledForegroundColor: Colors.white,
            minimumSize: const Size(0, 48),
            padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 12),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
            textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
          ),
          child: Text(label),
        ),
      );
}

class _GoogleButton extends StatelessWidget {
  const _GoogleButton({required this.label, required this.onTap});

  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Opacity(
        opacity: onTap == null ? 0.6 : 1,
        child: OutlinedButton(
          onPressed: onTap,
          style: OutlinedButton.styleFrom(
            backgroundColor: Colors.white,
            foregroundColor: const Color(0xFF1F2937),
            minimumSize: const Size(0, 44),
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
            side: const BorderSide(color: Color(0xFFC9CED6)),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
            textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              SizedBox(width: 20, height: 20, child: CustomPaint(painter: _GooglePainter())),
              const SizedBox(width: 10),
              Flexible(child: Text(label)),
            ],
          ),
        ),
      );
}

/// A simple four-colour "G" (the website draws the same mark).
class _GooglePainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final c = size.center(Offset.zero);
    final r = size.width / 2 - size.width * 0.1;
    final ring = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = size.width * 0.2;
    final rect = Rect.fromCircle(center: c, radius: r);
    const pi = 3.14159265;
    void arc(Color color, double start, double sweep) =>
        canvas.drawArc(rect, start, sweep, false, ring..color = color);
    arc(const Color(0xFFEA4335), -pi * 0.85, pi * 0.6);
    arc(const Color(0xFFFBBC05), pi * 0.75, pi * 0.4);
    arc(const Color(0xFF34A853), pi * 0.25, pi * 0.5);
    arc(const Color(0xFF4285F4), -pi * 0.25, pi * 0.5);
    canvas.drawRect(
      Rect.fromLTWH(c.dx, c.dy - size.width * 0.1, r + size.width * 0.1, size.width * 0.2),
      Paint()..color = const Color(0xFF4285F4),
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
