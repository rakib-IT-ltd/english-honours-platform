import 'package:flutter/material.dart';

import '../../core/network/api_client.dart';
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
import 'photo_picker.dart';
import 'profile_avatar.dart';

/// The profile page, as on the website: "Your academic identity". Signed out it asks to sign in;
/// signed in it shows the account and lets the student choose and save university, program and level.
class AccountScreen extends StatefulWidget {
  const AccountScreen({super.key, required this.services, this.chooseNewPhoto = chooseFromGallery});

  final AppServices services;

  /// Opens the picture chooser; replaced in tests.
  final PhotoChooser chooseNewPhoto;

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
                    const SizedBox(height: 12),
                    _details(context, strings, me),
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
          Padding(
            padding: const EdgeInsets.only(right: 14),
            child: Column(
              children: [
                ProfileAvatar(account: services.account, me: me),
                TextButton(
                  onPressed: () => _changePhoto(context, strings),
                  child: Text(strings[me.hasPhoto ? 'account.changePhoto' : 'account.addPhoto']),
                ),
                if (me.hasPhoto)
                  TextButton(
                    onPressed: () => _removePhoto(context, strings),
                    child: Text(strings['account.removePhoto']),
                  ),
              ],
            ),
          ),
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

  Future<void> _changePhoto(BuildContext context, Strings strings) async {
    final messenger = ScaffoldMessenger.of(context);
    void say(String key) => messenger.showSnackBar(SnackBar(content: Text(strings[key])));
    try {
      final bytes = await widget.chooseNewPhoto();
      if (bytes == null) return; // nothing was chosen
      final type = sniffImageType(bytes);
      if (type == null) return say('account.photoType');
      if (bytes.length > maxPhotoBytes) return say('account.photoBig');
      await services.account.savePhoto(bytes, type);
      say('account.photoSaved');
    } on ApiException {
      say('account.photoFailed');
    } catch (_) {
      say('account.photoFailed');
    }
  }

  Future<void> _removePhoto(BuildContext context, Strings strings) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      await services.account.removePhoto();
      messenger.showSnackBar(SnackBar(content: Text(strings['account.photoRemoved'])));
    } catch (_) {
      messenger.showSnackBar(SnackBar(content: Text(strings['account.photoFailed'])));
    }
  }

  /// Optional phone, college, session, roll and registration, edited in one dialog.
  Widget _details(BuildContext context, Strings strings, Me me) {
    final rows = <MapEntry<String, String?>>[
      MapEntry(strings['account.phone'], me.phone),
      MapEntry(strings['account.college'], me.collegeName),
      MapEntry(strings['account.session'], me.sessionLabel),
      MapEntry(strings['account.roll'], me.rollNumber),
      MapEntry(strings['account.registration'], me.registrationNumber),
    ].where((row) => (row.value ?? '').isNotEmpty).toList();
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        border: Border.all(color: AppColors.band),
        borderRadius: BorderRadius.circular(10),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  strings['account.details'],
                  style: const TextStyle(
                    color: AppColors.navy,
                    fontSize: 16,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              TextButton(
                onPressed: () => _editDetails(context, strings, me),
                child: Text(strings['account.editDetails']),
              ),
            ],
          ),
          if (rows.isEmpty)
            Text(strings['account.detailsNone'], style: const TextStyle(color: AppColors.muted))
          else
            for (final row in rows)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Text.rich(
                  TextSpan(
                    children: [
                      TextSpan(
                        text: '${row.key}: ',
                        style: const TextStyle(color: AppColors.muted),
                      ),
                      TextSpan(text: row.value),
                    ],
                  ),
                ),
              ),
        ],
      ),
    );
  }

  Future<void> _editDetails(BuildContext context, Strings strings, Me me) async {
    final result = await showDialog<List<String>>(
      context: context,
      builder: (_) => _DetailsDialog(strings: strings, me: me),
    );
    if (result == null || !context.mounted) return;
    final messenger = ScaffoldMessenger.of(context);
    try {
      await services.account.updateDetails(
        phone: result[0],
        collegeName: result[1],
        sessionLabel: result[2],
        rollNumber: result[3],
        registrationNumber: result[4],
      );
      messenger.showSnackBar(SnackBar(content: Text(strings['account.saved'])));
    } on ApiException catch (error) {
      final bad = error.statusCode == 400;
      messenger.showSnackBar(SnackBar(
        content: Text(strings[bad ? 'account.phoneInvalid' : 'account.saveError']),
      ));
    } catch (_) {
      messenger.showSnackBar(SnackBar(content: Text(strings['account.saveError'])));
    }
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

class _DetailsDialog extends StatefulWidget {
  const _DetailsDialog({required this.strings, required this.me});

  final Strings strings;
  final Me me;

  @override
  State<_DetailsDialog> createState() => _DetailsDialogState();
}

class _DetailsDialogState extends State<_DetailsDialog> {
  late final List<TextEditingController> _controllers = [
    widget.me.phone,
    widget.me.collegeName,
    widget.me.sessionLabel,
    widget.me.rollNumber,
    widget.me.registrationNumber,
  ].map((value) => TextEditingController(text: value ?? '')).toList();

  @override
  void dispose() {
    for (final controller in _controllers) {
      controller.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final strings = widget.strings;
    final labels = [
      strings['account.phone'],
      strings['account.college'],
      strings['account.session'],
      strings['account.roll'],
      strings['account.registration'],
    ];
    return AlertDialog(
      title: Text(strings['account.editDetails']),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (var i = 0; i < _controllers.length; i++)
              TextField(
                controller: _controllers[i],
                maxLength: i == 0 ? 20 : 100,
                keyboardType: i == 0 ? TextInputType.phone : TextInputType.text,
                decoration: InputDecoration(labelText: labels[i]),
              ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: Text(strings['account.cancel']),
        ),
        FilledButton(
          onPressed: () => Navigator.of(context).pop([for (final c in _controllers) c.text]),
          child: Text(strings['account.save']),
        ),
      ],
    );
  }
}
