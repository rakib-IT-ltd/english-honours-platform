import 'package:flutter/material.dart';

import '../../shared/l10n/strings.dart';
import '../../shared/models/academic.dart';
import '../../shared/services/app_services.dart';
import '../../shared/widgets/async_body.dart';
import '../../core/theme/palette.dart';
import '../../shared/widgets/language_menu.dart';
import '../../shared/widgets/page_header.dart';
import '../../shared/widgets/status_views.dart';
import 'book_screen.dart';

class _BooksData {
  const _BooksData(this.syllabus, this.courses, this.books, this.offline);

  final Syllabus? syllabus;
  final List<Course> courses;
  final List<Book> books;
  final bool offline;
}

/// The current syllabus for the chosen university, program and level, with the books of each course.
class BooksScreen extends StatelessWidget {
  const BooksScreen({
    super.key,
    required this.services,
    required this.university,
    required this.program,
    required this.level,
  });

  final AppServices services;
  final Named university;
  final Named program;
  final Named level;

  Future<_BooksData> _load() async {
    final repository = services.repository;
    final syllabus = await repository.currentSyllabus(
      universityId: university.id,
      programId: program.id,
      levelId: level.id,
    );
    if (syllabus == null) return const _BooksData(null, [], [], false);
    final (courses, books) = await (
      repository.courses(syllabus.id),
      repository.books(syllabus.id),
    ).wait;
    return _BooksData(
      syllabus,
      courses.items,
      books.items,
      courses.offline || books.offline,
    );
  }

  @override
  Widget build(BuildContext context) {
    final settings = services.settings;
    return ListenableBuilder(
      listenable: settings,
      builder: (context, _) {
        final language = settings.interfaceLanguage;
        final strings = Strings.of(language);
        return Scaffold(
          appBar: AppBar(
            title: Text(strings['books.title']),
            actions: [LanguageMenuButton(settings: settings)],
          ),
          body: AsyncBody<_BooksData>(
            strings: strings,
            load: _load,
            builder: (context, data) {
              if (data.syllabus == null) {
                return Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Text(strings['books.noSyllabus'], textAlign: TextAlign.center),
                  ),
                );
              }
              final courses = [...data.courses]
                ..sort((a, b) => a.sequence.compareTo(b.sequence));
              return ListView(
                padding: const EdgeInsets.only(bottom: 24),
                children: [
                  PageHeader(
                    eyebrow: '${university.name(language)} · ${program.name(language)}',
                    title: level.name(language),
                    subtitle: data.syllabus!.versionLabel,
                    badge: StatusPill(
                      text: data.syllabus!.verified
                          ? strings['books.verified']
                          : strings['books.unverified'],
                      good: data.syllabus!.verified,
                    ),
                  ),
                  if (data.offline) NoticeBanner(strings['common.notConnected']),
                  for (final course in courses) ..._course(context, course, data, strings, language),
                ],
              );
            },
          ),
        );
      },
    );
  }

  List<Widget> _course(
    BuildContext context,
    Course course,
    _BooksData data,
    Strings strings,
    String language,
  ) {
    final books = data.books.where((book) => book.courseId == course.id).toList()
      ..sort((a, b) => a.sequence.compareTo(b.sequence));
    return [
      Padding(
        padding: const EdgeInsets.fromLTRB(16, 20, 16, 10),
        child: Row(
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
              decoration: BoxDecoration(
                color: AppColors.blueTint,
                borderRadius: BorderRadius.circular(8),
              ),
              child: Text(
                course.code,
                style: const TextStyle(
                  color: AppColors.blueInk,
                  fontWeight: FontWeight.w700,
                  fontSize: 13,
                ),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                course.title(language),
                style: Theme.of(context).textTheme.titleSmall,
              ),
            ),
          ],
        ),
      ),
      if (books.isEmpty)
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: Text(strings['books.noBooks'], style: Theme.of(context).textTheme.bodySmall),
        ),
      for (final book in books)
        ListCard(
          leading: const LeadingBox(icon: Icons.menu_book_outlined),
          title: book.title(language),
          subtitle: book.author,
          onTap: () => Navigator.of(context).push(
            MaterialPageRoute<void>(
              builder: (_) => BookScreen(services: services, book: book, course: course),
            ),
          ),
        ),
    ];
  }
}
