import 'package:flutter/material.dart';

import '../../shared/l10n/strings.dart';
import '../../shared/services/app_services.dart';
import '../../shared/widgets/language_menu.dart';
import '../literature/books_screen.dart';

/// Study tab: the syllabus and books of the chosen course, or a prompt to choose one first.
class StudyTab extends StatelessWidget {
  const StudyTab({super.key, required this.services, required this.onChooseCourse});

  final AppServices services;
  final VoidCallback onChooseCourse;

  @override
  Widget build(BuildContext context) {
    final settings = services.settings;
    return ListenableBuilder(
      listenable: settings,
      builder: (context, _) {
        final course = settings.course;
        if (course != null) {
          return BooksScreen(
            key: ValueKey('${course.university.id}/${course.program.id}/${course.level.id}'),
            services: services,
            university: course.university,
            program: course.program,
            level: course.level,
          );
        }
        final strings = Strings.of(settings.interfaceLanguage);
        return Scaffold(
          appBar: AppBar(
            title: Text(strings['nav.study']),
            actions: [LanguageMenuButton(settings: settings)],
          ),
          body: Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(strings['study.empty'], textAlign: TextAlign.center),
                  const SizedBox(height: 16),
                  FilledButton(
                    onPressed: onChooseCourse,
                    child: Text(strings['study.goChoose']),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}
