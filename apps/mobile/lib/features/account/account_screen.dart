import 'package:flutter/material.dart';

import '../../core/theme/palette.dart';
import '../../shared/l10n/strings.dart';
import '../../shared/models/me.dart';
import '../../shared/services/account_controller.dart';
import '../../shared/services/app_services.dart';
import '../../shared/services/app_settings.dart';
import '../../shared/widgets/status_views.dart';
import '../home/academic_selector.dart';
import '../site/site_widgets.dart';
import 'auth_screen.dart';

/// The profile page, as on the website: "Your academic identity". Signed out it asks to sign in;
/// signed in it shows the account and lets the student choose and save university, program and level.
class AccountScreen extends StatefulWidget {
  const AccountScreen({super.key, required this.services});

  final AppServices services;

  @override
  State<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends State<AccountScreen> {
  CourseChoice? _choice;
  bool _saving = false;
  bool _saved = false;
  bool _failed = false;

  AppServices get services => widget.services;

  void _openAuth(BuildContext context, {required bool register}) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => AuthScreen(services: services, startWithRegister: register),
      ),
    );
  }

  Future<void> _save() async {
    final choice = _choice;
    if (choice == null || _saving) return;
    setState(() {
      _saving = true;
      _saved = false;
      _failed = false;
    });
    try {
      await services.account.saveCourse(choice);
      if (mounted) setState(() => _saved = true);
    } catch (_) {
      if (mounted) setState(() => _failed = true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final settings = services.settings;
    final account = services.account;
    return ListenableBuilder(
      listenable: Listenable.merge([settings, account]),
      builder: (context, _) {
        final strings = Strings.of(settings.interfaceLanguage);
        String t(String key) => strings['w.$key'];
        final me = account.status == AccountStatus.ready ? account.me : null;
        final saved = settings.course;
        return SitePage(
          services: services,
          children: [
            SiteContainer(
              padding: const EdgeInsets.fromLTRB(16, 36, 16, 40),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    t('profileTitle'),
                    style: const TextStyle(
                      fontFamily: serifFamily,
                      fontSize: 32,
                      fontWeight: FontWeight.w700,
                      color: AppColors.navy,
                      height: 1.2,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    t('profileIntro'),
                    style: const TextStyle(color: AppColors.muted, fontSize: 16, height: 1.5),
                  ),
                  const SizedBox(height: 18),
                  if (!account.auth.available)
                    DashedNotice(strings['account.unavailable'])
                  else if (!account.signedIn) ...[
                    DashedNotice(t('profileNeedsSignIn')),
                    Align(
                      alignment: Alignment.centerLeft,
                      child: NavyButton(
                        label: strings['account.signIn'],
                        onPressed: () => _openAuth(context, register: false),
                      ),
                    ),
                    Align(
                      alignment: Alignment.centerLeft,
                      child: TextButton(
                        onPressed: () => _openAuth(context, register: true),
                        child: Text(strings['account.register']),
                      ),
                    ),
                  ] else if (account.status == AccountStatus.loading)
                    Padding(
                      padding: const EdgeInsets.all(24),
                      child: LoadingView(strings: strings),
                    )
                  else if (me == null) ...[
                    ErrorView(strings: strings, onRetry: account.refresh),
                    OutlinedButton(
                      onPressed: account.signOut,
                      child: Text(strings['account.signOut']),
                    ),
                  ] else ...[
                    _identity(context, strings, me),
                    const SizedBox(height: 8),
                    AcademicSelector(
                      key: ValueKey(
                        saved == null
                            ? 'none'
                            : '${saved.university.id}/${saved.program.id}/${saved.level.id}',
                      ),
                      services: services,
                      initial: saved,
                      showResult: false,
                      onLevelChosen: (_) {},
                      onChanged: (choice) => setState(() {
                        _choice = choice;
                        _saved = false;
                        _failed = false;
                      }),
                    ),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
                      child: Wrap(
                        spacing: 16,
                        runSpacing: 8,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          NavyButton(
                            label: _saving ? t('working') : t('profileSave'),
                            onPressed: (_choice ?? saved) == null || _saving ? null : _save,
                          ),
                          if (_saved) ...[
                            Text(
                              t('profileSaved'),
                              style: const TextStyle(color: AppColors.ok),
                            ),
                            InkWell(
                              onTap: () => goHome(context),
                              child: Text(
                                t('backToHome'),
                                style: const TextStyle(
                                  color: AppColors.navy,
                                  decoration: TextDecoration.underline,
                                ),
                              ),
                            ),
                          ],
                          if (_failed)
                            Text(
                              t('profileSaveError'),
                              style: const TextStyle(color: Color(0xFFA32020)),
                            ),
                        ],
                      ),
                    ),
                    if (me.isStaff)
                      Padding(
                        padding: const EdgeInsets.fromLTRB(16, 24, 16, 0),
                        child: DashedNotice(
                          '${strings['account.staffTitle']}: ${strings['account.staffText']}',
                        ),
                      ),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 24, 16, 0),
                      child: Align(
                        alignment: Alignment.centerLeft,
                        child: OutlinedButton(
                          onPressed: account.signOut,
                          child: Text(strings['account.signOut']),
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],
        );
      },
    );
  }

  /// Name (with edit), e-mail and role, in a pale band like the website's "signed in" note.
  Widget _identity(BuildContext context, Strings strings, Me me) {
    final hasName = (me.displayName ?? '').isNotEmpty;
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.band,
        borderRadius: BorderRadius.circular(10),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  strings['account.role.${me.role}'],
                  style: const TextStyle(
                    color: AppColors.muted,
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  hasName ? me.displayName! : strings['account.noName'],
                  style: const TextStyle(
                    color: AppColors.navy,
                    fontSize: 18,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                Text(me.email, style: const TextStyle(color: AppColors.muted)),
              ],
            ),
          ),
          IconButton(
            icon: const Icon(Icons.edit_outlined),
            tooltip: strings['account.editName'],
            onPressed: () => _editName(context, strings, me.displayName ?? ''),
          ),
        ],
      ),
    );
  }

  Future<void> _editName(BuildContext context, Strings strings, String current) async {
    final name = await showDialog<String>(
      context: context,
      builder: (_) => _NameDialog(strings: strings, initial: current),
    );
    if (name == null || !context.mounted) return;
    final messenger = ScaffoldMessenger.of(context);
    try {
      await services.account.updateName(name);
      messenger.showSnackBar(SnackBar(content: Text(strings['account.saved'])));
    } catch (_) {
      messenger.showSnackBar(SnackBar(content: Text(strings['account.saveError'])));
    }
  }
}

class _NameDialog extends StatefulWidget {
  const _NameDialog({required this.strings, required this.initial});

  final Strings strings;
  final String initial;

  @override
  State<_NameDialog> createState() => _NameDialogState();
}

class _NameDialogState extends State<_NameDialog> {
  late final TextEditingController _controller = TextEditingController(text: widget.initial);

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: Text(widget.strings['account.editName']),
      content: TextField(
        controller: _controller,
        maxLength: 100,
        textCapitalization: TextCapitalization.words,
        decoration: InputDecoration(labelText: widget.strings['account.name']),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: Text(widget.strings['account.cancel']),
        ),
        FilledButton(
          onPressed: () => Navigator.of(context).pop(_controller.text),
          child: Text(widget.strings['account.save']),
        ),
      ],
    );
  }
}
