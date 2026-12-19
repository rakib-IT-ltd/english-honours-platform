import 'package:flutter/material.dart';

import '../../shared/l10n/strings.dart';
import '../../shared/models/academic.dart';
import '../../shared/models/study.dart';
import '../../shared/services/app_services.dart';
import '../../shared/widgets/async_body.dart';
import '../../shared/widgets/home_button.dart';
import '../../shared/widgets/language_menu.dart';
import '../../shared/widgets/page_header.dart';
import '../../shared/widgets/status_views.dart';
import 'reader_screen.dart';

class _SectionsData {
  const _SectionsData(this.sections, this.offline);

  final List<SectionSummary> sections;
  final bool offline;
}

/// The published sections of one book.
class SectionsScreen extends StatelessWidget {
  const SectionsScreen({super.key, required this.services, required this.book});

  final AppServices services;
  final Book book;

  Future<_SectionsData> _load() async {
    final result = await services.repository.sections(book.id);
    // Saved sections the server no longer publishes are removed from the device (best effort).
    await services.repository.syncBook(book.id);
    final sorted = [...result.items]..sort((a, b) => a.sequence.compareTo(b.sequence));
    return _SectionsData(sorted, result.offline);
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
            title: Text(strings['app.title']),
            actions: [
              HomeButton(tooltip: strings['nav.home']),
              LanguageMenuButton(settings: settings),
            ],
          ),
          body: AsyncBody<_SectionsData>(
            strings: strings,
            load: _load,
            builder: (context, data) {
              if (data.sections.isEmpty) {
                return Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Text(strings['sections.none'], textAlign: TextAlign.center),
                  ),
                );
              }
              return ListView(
                padding: const EdgeInsets.only(bottom: 24),
                children: [
                  PageHeader(
                    eyebrow: book.author,
                    title: book.title(language),
                  ),
                  if (data.offline) NoticeBanner(strings['common.notConnected']),
                  if (data.sections.any((section) => section.isSample))
                    NoticeBanner(strings['sample.banner']),
                  const SizedBox(height: 14),
                  for (final section in data.sections)
                    ListCard(
                      leading: LeadingBox(label: '${section.sequence}'),
                      title: section.title(language),
                      subtitle: section.subtitle(language),
                      onTap: () => Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) => ReaderScreen(services: services, sectionId: section.id),
                        ),
                      ),
                    ),
                ],
              );
            },
          ),
        );
      },
    );
  }
}
