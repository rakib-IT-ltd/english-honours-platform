import 'package:flutter/material.dart';

import '../../core/network/api_client.dart';
import '../../core/theme/palette.dart';
import '../../shared/l10n/strings.dart';
import '../../shared/models/academic.dart';
import '../../shared/services/app_services.dart';
import '../../shared/widgets/async_body.dart';
import '../../shared/widgets/home_button.dart';
import '../../shared/widgets/language_menu.dart';
import '../../shared/widgets/page_header.dart';
import '../../shared/widgets/status_views.dart';
import 'sections_screen.dart';

class _BookPageData {
  const _BookPageData(this.detail, this.hasStudy);

  final BookDetail? detail;

  /// Whether the book has published study material; null when that could not be checked.
  final bool? hasStudy;
}

/// One book, like the website's book page: its facts and a "Study centre" button to its sections.
class BookScreen extends StatelessWidget {
  const BookScreen({
    super.key,
    required this.services,
    required this.book,
    required this.course,
  });

  final AppServices services;
  final Book book;
  final Course course;

  Future<_BookPageData> _load() async {
    final repository = services.repository;
    final detail = await repository.bookDetail(book.id);
    bool? hasStudy;
    try {
      hasStudy = (await repository.sections(book.id)).items.isNotEmpty;
    } on ApiException {
      hasStudy = null;
    }
    return _BookPageData(detail, hasStudy);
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
          body: AsyncBody<_BookPageData>(
            strings: strings,
            load: _load,
            builder: (context, data) {
              final facts = <(String, String)>[
                (strings['book.course'], '${course.code} · ${course.title(language)}'),
                if (_has(book.author)) (strings['book.author'], book.author!),
                if (_has(data.detail?.publisher)) (strings['book.publisher'], data.detail!.publisher!),
                if (_has(data.detail?.edition)) (strings['book.edition'], data.detail!.edition!),
                if (data.detail?.publicationYear != null)
                  (strings['book.year'], '${data.detail!.publicationYear}'),
              ];
              final description = data.detail?.description;
              return ListView(
                padding: const EdgeInsets.only(bottom: 24),
                children: [
                  PageHeader(eyebrow: book.author, title: book.title(language)),
                  Card(
                    margin: const EdgeInsets.fromLTRB(16, 16, 16, 0),
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          for (var i = 0; i < facts.length; i++) ...[
                            if (i > 0) const SizedBox(height: 12),
                            Text(
                              facts[i].$1,
                              style: const TextStyle(
                                color: AppColors.muted,
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(facts[i].$2, style: Theme.of(context).textTheme.bodyLarge),
                          ],
                        ],
                      ),
                    ),
                  ),
                  if (_has(description))
                    Padding(
                      padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
                      child: Text(description!, style: Theme.of(context).textTheme.bodyMedium),
                    ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 20, 16, 0),
                    child: SizedBox(
                      width: double.infinity,
                      child: FilledButton.icon(
                        icon: const Icon(Icons.arrow_forward),
                        label: Text(strings['book.studyCentre']),
                        onPressed: () => Navigator.of(context).push(
                          MaterialPageRoute<void>(
                            builder: (_) => SectionsScreen(services: services, book: book),
                          ),
                        ),
                      ),
                    ),
                  ),
                  if (data.hasStudy == false) NoticeBanner(strings['book.materialsSoon']),
                ],
              );
            },
          ),
        );
      },
    );
  }

  static bool _has(String? value) => value != null && value.trim().isNotEmpty;
}
