import 'package:flutter/material.dart';

import 'core/theme/app_theme.dart';
import 'features/shell/app_shell.dart';
import 'shared/l10n/strings.dart';
import 'shared/services/app_services.dart';

/// The English Honours study app: Home (choose a course), Study (syllabus, books, reading in English
/// or Bangla, with a saved copy for offline) and Account (sign in, profile).
class EnglishHonoursApp extends StatelessWidget {
  const EnglishHonoursApp({super.key, required this.services});

  final AppServices services;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: services.settings,
      builder: (context, _) => MaterialApp(
        title: Strings.of(services.settings.interfaceLanguage)['app.title'],
        theme: buildAppTheme(),
        debugShowCheckedModeBanner: false,
        home: AppShell(services: services),
      ),
    );
  }
}
