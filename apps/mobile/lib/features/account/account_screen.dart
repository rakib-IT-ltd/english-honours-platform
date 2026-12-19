import 'package:flutter/material.dart';

import '../../core/theme/palette.dart';
import '../../shared/l10n/strings.dart';
import '../../shared/services/account_controller.dart';
import '../../shared/services/app_services.dart';
import '../../shared/services/app_settings.dart';
import '../../shared/widgets/course_picker.dart';
import '../../shared/widgets/language_menu.dart';
import '../../shared/widgets/page_header.dart';
import '../../shared/widgets/status_views.dart';
import 'auth_screen.dart';

/// Account tab: sign in or create an account; once signed in, the name, the saved course, the
/// language settings and sign out.
class AccountScreen extends StatelessWidget {
  const AccountScreen({super.key, required this.services});

  final AppServices services;

  void _openAuth(BuildContext context, {required bool register}) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => AuthScreen(services: services, startWithRegister: register),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final settings = services.settings;
    final account = services.account;
    return ListenableBuilder(
      listenable: Listenable.merge([settings, account]),
      builder: (context, _) {
        final strings = Strings.of(settings.interfaceLanguage);
        final me = account.status == AccountStatus.ready ? account.me : null;
        final title = me != null
            ? ((me.displayName ?? '').isNotEmpty ? me.displayName! : me.email)
            : strings['account.signedOutTitle'];
        return Scaffold(
          appBar: AppBar(
            title: Text(strings['account.title']),
            actions: [LanguageMenuButton(settings: settings)],
          ),
          body: ListView(
            padding: const EdgeInsets.only(bottom: 24),
            children: [
              PageHeader(
                eyebrow: me != null ? strings['account.role.${me.role}'] : null,
                title: title,
                subtitle: me?.email,
              ),
              const SizedBox(height: 16),
              if (!account.auth.available)
                _card(Text(strings['account.unavailable']))
              else if (!account.signedIn)
                _card(
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(strings['account.signedOutText']),
                      const SizedBox(height: 16),
                      FilledButton(
                        onPressed: () => _openAuth(context, register: false),
                        child: Text(strings['account.signIn']),
                      ),
                      const SizedBox(height: 10),
                      OutlinedButton(
                        onPressed: () => _openAuth(context, register: true),
                        child: Text(strings['account.register']),
                      ),
                    ],
                  ),
                )
              else if (account.status == AccountStatus.loading)
                Padding(
                  padding: const EdgeInsets.all(32),
                  child: LoadingView(strings: strings),
                )
              else if (me == null) ...[
                ErrorView(strings: strings, onRetry: account.refresh),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: OutlinedButton(
                    onPressed: account.signOut,
                    child: Text(strings['account.signOut']),
                  ),
                ),
              ] else ...[
                _card(
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(strings['account.name']),
                    subtitle: Text(
                      (me.displayName ?? '').isNotEmpty
                          ? me.displayName!
                          : strings['account.noName'],
                    ),
                    trailing: IconButton(
                      icon: const Icon(Icons.edit_outlined),
                      tooltip: strings['account.editName'],
                      onPressed: () => _editName(context, strings, me.displayName ?? ''),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                _card(_courseSection(context, strings, settings.course, settings.interfaceLanguage)),
                if (me.isStaff) ...[
                  const SizedBox(height: 12),
                  _card(
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          strings['account.staffTitle'],
                          style: Theme.of(context).textTheme.titleMedium,
                        ),
                        const SizedBox(height: 6),
                        SelectableText(strings['account.staffText']),
                      ],
                    ),
                  ),
                ],
                const SizedBox(height: 16),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  child: OutlinedButton(
                    onPressed: account.signOut,
                    child: Text(strings['account.signOut']),
                  ),
                ),
              ],
            ],
          ),
        );
      },
    );
  }

  Widget _card(Widget child) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16),
        child: Card(
          child: Padding(padding: const EdgeInsets.all(16), child: child),
        ),
      );

  Widget _courseSection(
    BuildContext context,
    Strings strings,
    CourseChoice? course,
    String language,
  ) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(strings['account.course'], style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 6),
        Text(
          course == null
              ? strings['account.courseNone']
              : '${course.university.name(language)} · ${course.program.name(language)} · ${course.level.name(language)}',
          style: const TextStyle(color: AppColors.muted, height: 1.4),
        ),
        const SizedBox(height: 12),
        OutlinedButton(
          onPressed: () => showModalBottomSheet<void>(
            context: context,
            isScrollControlled: true,
            showDragHandle: true,
            builder: (_) => _CourseSheet(services: services),
          ),
          child: Text(strings['account.changeCourse']),
        ),
      ],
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

class _CourseSheet extends StatefulWidget {
  const _CourseSheet({required this.services});

  final AppServices services;

  @override
  State<_CourseSheet> createState() => _CourseSheetState();
}

class _CourseSheetState extends State<_CourseSheet> {
  CourseChoice? _choice;
  bool _saving = false;
  bool _failed = false;

  Future<void> _save() async {
    final choice = _choice;
    if (choice == null) return;
    setState(() {
      _saving = true;
      _failed = false;
    });
    try {
      await widget.services.account.saveCourse(choice);
      if (mounted) Navigator.of(context).pop();
    } catch (_) {
      if (mounted) {
        setState(() {
          _saving = false;
          _failed = true;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final settings = widget.services.settings;
    final strings = Strings.of(settings.interfaceLanguage);
    return Padding(
      padding: EdgeInsets.fromLTRB(
        16,
        0,
        16,
        16 + MediaQuery.of(context).viewInsets.bottom,
      ),
      child: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            CoursePicker(
              services: widget.services,
              initial: settings.course,
              onChanged: (choice) => setState(() => _choice = choice),
            ),
            if (_failed) ...[
              const SizedBox(height: 12),
              Text(strings['account.saveError'], style: const TextStyle(color: Color(0xFFB3261E))),
            ],
            const SizedBox(height: 16),
            FilledButton(
              onPressed: _choice == null || _saving ? null : _save,
              child: Text(strings['account.saveCourse']),
            ),
          ],
        ),
      ),
    );
  }
}
