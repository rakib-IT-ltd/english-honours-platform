import 'package:flutter/material.dart';

import '../../shared/l10n/strings.dart';
import '../../shared/services/app_services.dart';
import '../../shared/services/app_settings.dart';
import '../../shared/widgets/course_picker.dart';
import '../../shared/widgets/language_menu.dart';
import '../../shared/widgets/page_header.dart';

/// Home tab: choose university, program and level, then open the syllabus and books (Study tab).
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key, required this.services, required this.onViewSyllabus});

  final AppServices services;

  /// Called after the choice is saved; the shell then shows the Study tab.
  final VoidCallback onViewSyllabus;

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  CourseChoice? _choice;

  Future<void> _open() async {
    final choice = _choice;
    if (choice == null) return;
    await widget.services.settings.setCourse(choice);
    widget.onViewSyllabus();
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
            padding: const EdgeInsets.only(bottom: 24),
            children: [
              PageHeader(
                eyebrow: strings['app.tagline'],
                title: strings['home.choose'],
              ),
              Padding(
                padding: const EdgeInsets.all(16),
                child: Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        CoursePicker(
                          services: widget.services,
                          initial: settings.course,
                          onChanged: (choice) => setState(() => _choice = choice),
                        ),
                        const SizedBox(height: 20),
                        FilledButton(
                          onPressed: _choice == null ? null : _open,
                          child: Text(strings['home.viewSyllabus']),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}
