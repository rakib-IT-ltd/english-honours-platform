import 'package:flutter/material.dart';

import 'core/theme/app_theme.dart';
import 'features/home/home_screen.dart';
import 'shared/l10n/strings.dart';
import 'shared/services/app_services.dart';

/// The English Honours study app, built to look like the website: Home (choose a course), the
/// syllabus and book list, and reading in English or Bangla (with a saved copy for offline). Sign-in
/// and the profile are in the header menu.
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
        home: HomeScreen(services: services),
      ),
    );
  }
}
