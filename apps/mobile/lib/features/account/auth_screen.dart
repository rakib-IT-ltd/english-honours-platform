import 'package:flutter/material.dart';

import '../../core/theme/palette.dart';
import '../../shared/l10n/strings.dart';
import '../../shared/services/app_services.dart';
import '../../shared/services/auth_service.dart';
import '../../shared/widgets/language_menu.dart';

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
    return ListenableBuilder(
      listenable: settings,
      builder: (context, _) {
        final strings = Strings.of(settings.interfaceLanguage);
        return Scaffold(
          appBar: AppBar(
            title: Text(strings['app.title']),
            actions: [LanguageMenuButton(settings: settings)],
          ),
          body: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(
                _register ? strings['auth.registerTitle'] : strings['auth.signInTitle'],
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const SizedBox(height: 16),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (_register) ...[
                        TextField(
                          controller: _name,
                          textCapitalization: TextCapitalization.words,
                          autofillHints: const [AutofillHints.name],
                          decoration: InputDecoration(
                            labelText: strings['auth.name'],
                            border: const OutlineInputBorder(),
                          ),
                        ),
                        const SizedBox(height: 14),
                      ],
                      TextField(
                        controller: _email,
                        keyboardType: TextInputType.emailAddress,
                        autofillHints: const [AutofillHints.email],
                        decoration: InputDecoration(
                          labelText: strings['auth.email'],
                          border: const OutlineInputBorder(),
                        ),
                      ),
                      const SizedBox(height: 14),
                      TextField(
                        controller: _password,
                        obscureText: true,
                        autofillHints: [
                          _register ? AutofillHints.newPassword : AutofillHints.password,
                        ],
                        decoration: InputDecoration(
                          labelText: strings['auth.password'],
                          helperText: _register ? strings['auth.passwordHint'] : null,
                          border: const OutlineInputBorder(),
                        ),
                        onSubmitted: (_) => _busy ? null : _submit(),
                      ),
                      if (_error != null) ...[
                        const SizedBox(height: 12),
                        Text(_error!, style: const TextStyle(color: Color(0xFFB3261E))),
                      ],
                      if (_info != null) ...[
                        const SizedBox(height: 12),
                        Text(_info!, style: const TextStyle(color: AppColors.greenInk)),
                      ],
                      const SizedBox(height: 16),
                      FilledButton(
                        onPressed: _busy ? null : _submit,
                        child: Text(
                          _busy
                              ? strings['auth.working']
                              : (_register
                                  ? strings['auth.submitRegister']
                                  : strings['auth.submitSignIn']),
                        ),
                      ),
                      if (!_register)
                        TextButton(
                          onPressed: _busy ? null : _forgot,
                          child: Text(strings['auth.forgot']),
                        ),
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          const Expanded(child: Divider(color: AppColors.border)),
                          Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 12),
                            child: Text(strings['auth.or']),
                          ),
                          const Expanded(child: Divider(color: AppColors.border)),
                        ],
                      ),
                      const SizedBox(height: 12),
                      OutlinedButton.icon(
                        onPressed: _busy
                            ? null
                            : () => _run(() => widget.services.account.signInWithGoogle()),
                        icon: const Icon(Icons.account_circle_outlined),
                        label: Text(strings['auth.google']),
                      ),
                    ],
                  ),
                ),
              ),
              TextButton(
                onPressed: _busy
                    ? null
                    : () => setState(() {
                          _register = !_register;
                          _error = null;
                          _info = null;
                        }),
                child: Text(_register ? strings['auth.toSignIn'] : strings['auth.toRegister']),
              ),
            ],
          ),
        );
      },
    );
  }
}
