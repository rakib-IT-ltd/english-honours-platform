import 'package:flutter/material.dart';

import '../../core/network/api_client.dart';
import '../../core/theme/palette.dart';
import '../../shared/l10n/strings.dart';
import '../../shared/l10n/writer_labels.dart';
import '../../shared/models/academic.dart';
import '../../shared/models/search.dart';
import '../../shared/models/study.dart';
import '../../shared/services/app_services.dart';
import '../site/site_widgets.dart';
import '../study/study_centre_screen.dart';
import '../writers/writers_screens.dart';
import '../study/study_nav.dart';
import '../study/study_resources.dart';

const int _minLetters = 2;

/// Search over the published books, their parts and the study material. Needs a connection.
class SearchScreen extends StatefulWidget {
  const SearchScreen({super.key, required this.services});

  final AppServices services;

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  final TextEditingController _box = TextEditingController();
  SearchResults? _results;
  bool _busy = false;
  bool _failed = false;
  bool _tooShort = false;

  AppServices get services => widget.services;

  @override
  void dispose() {
    _box.dispose();
    super.dispose();
  }

  Future<void> _run() async {
    final query = _box.text.trim();
    if (query.runes.length < _minLetters) {
      setState(() {
        _tooShort = true;
        _results = null;
        _failed = false;
      });
      return;
    }
    setState(() {
      _busy = true;
      _tooShort = false;
      _failed = false;
    });
    try {
      final results = await services.repository.search(query);
      if (mounted) setState(() => _results = results);
    } on ApiException {
      if (mounted) {
        setState(() {
          _failed = true;
          _results = null;
        });
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String _title(String en, String? bn) =>
      services.settings.interfaceLanguage == 'bn' && bn != null && bn.isNotEmpty ? bn : en;

  /// A book needs only its id and title to open the study centre; the rest is loaded there.
  Book _book(String id, String titleEn, String? titleBn, {String? author}) =>
      Book(id: id, courseId: '', titleEn: titleEn, titleBn: titleBn, author: author);

  void _openItem(SearchItem item) {
    final book = _book(item.bookId, item.bookTitleEn, item.bookTitleBn);
    final kind = StudyKind.parse(item.kind);
    if (kind == StudyKind.questionAnswer && item.isQuestionBank) {
      final resource = studyResources.firstWhere((entry) => entry.kind == kind);
      openResource(context, services, book, null, resource);
    } else {
      openReader(context, services, book, null, item.sectionId,
          tab: kind == null ? null : resourceOfKind(kind).id);
    }
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: services.settings,
      builder: (context, _) {
        final strings = Strings.of(services.settings.interfaceLanguage);
        final results = _results;
        return SitePage(
          services: services,
          children: [
            SiteContainer(
              padding: const EdgeInsets.fromLTRB(16, 36, 16, 40),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    strings['search.title'],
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
                    strings['search.intro'],
                    style: const TextStyle(color: AppColors.muted, fontSize: 16, height: 1.5),
                  ),
                  const SizedBox(height: 16),
                  TextField(
                    controller: _box,
                    maxLength: 80,
                    textInputAction: TextInputAction.search,
                    onSubmitted: (_) => _run(),
                    decoration: InputDecoration(
                      labelText: strings['search.label'],
                      border: const OutlineInputBorder(),
                      suffixIcon: IconButton(
                        tooltip: strings['search.button'],
                        icon: const Icon(Icons.search),
                        onPressed: _busy ? null : _run,
                      ),
                    ),
                  ),
                  if (_busy)
                    const Padding(
                      padding: EdgeInsets.all(16),
                      child: Center(child: CircularProgressIndicator()),
                    )
                  else if (_tooShort)
                    Text(strings['search.tooShort'], style: const TextStyle(color: AppColors.muted))
                  else if (_failed)
                    Text(
                      strings['search.error'],
                      style: const TextStyle(color: Color(0xFFA32020)),
                    )
                  else if (results != null && results.isEmpty)
                    Text(strings['search.none'], style: const TextStyle(color: AppColors.muted))
                  else if (results != null) ...[
                    if (results.writers.isNotEmpty) ...[
                      _heading(strings['search.writers']),
                      for (final writer in results.writers)
                        _Result(
                          title: writer.name,
                          detail: '${writer.nationality} · ${writer.occupation}',
                          onTap: () => openWriter(context, services, writer.slug),
                        ),
                    ],
                    if (results.writerWorks.isNotEmpty) ...[
                      _heading(strings['search.writerWorks']),
                      for (final work in results.writerWorks)
                        _Result(
                          title: work.title,
                          detail: '${labelOf(genreLabels, work.genre)} · ${work.writerName}',
                          onTap: () =>
                              openWriterWork(context, services, work.writerSlug, work.slug),
                        ),
                    ],
                    if (results.books.isNotEmpty) ...[
                      _heading(strings['search.books']),
                      for (final book in results.books)
                        _Result(
                          title: _title(book.titleEn, book.titleBn),
                          detail: book.author,
                          onTap: () => Navigator.of(context).push(
                            MaterialPageRoute<void>(
                              builder: (_) => StudyCentreScreen(
                                services: services,
                                book: _book(book.id, book.titleEn, book.titleBn, author: book.author),
                              ),
                            ),
                          ),
                        ),
                    ],
                    if (results.sections.isNotEmpty) ...[
                      _heading(strings['search.sections']),
                      for (final section in results.sections)
                        _Result(
                          title: _title(section.titleEn, section.titleBn),
                          detail:
                              '${strings['search.inBook']} ${_title(section.bookTitleEn, section.bookTitleBn)}',
                          onTap: () => openReader(
                            context,
                            services,
                            _book(section.bookId, section.bookTitleEn, section.bookTitleBn),
                            null,
                            section.id,
                          ),
                        ),
                    ],
                    if (results.items.isNotEmpty) ...[
                      _heading(strings['search.material']),
                      for (final item in results.items)
                        _Result(
                          title: item.snippet,
                          detail: _where(strings, item),
                          onTap: () => _openItem(item),
                        ),
                    ],
                  ],
                ],
              ),
            ),
          ],
        );
      },
    );
  }

  String _where(Strings strings, SearchItem item) {
    final kind = StudyKind.parse(item.kind);
    final parts = [
      if (kind != null) strings.kindName(kind) else item.kind,
      if (kind == StudyKind.questionAnswer)
        strings[item.field == 'note' ? 'search.inAnswer' : 'search.inQuestion'],
      _title(item.bookTitleEn, item.bookTitleBn),
      if (!item.isQuestionBank) _title(item.sectionTitleEn, item.sectionTitleBn),
    ];
    return parts.join(' · ');
  }

  Widget _heading(String text) => Padding(
        padding: const EdgeInsets.fromLTRB(0, 24, 0, 4),
        child: Text(
          text,
          style: const TextStyle(
            fontFamily: serifFamily,
            fontSize: 20,
            fontWeight: FontWeight.w700,
            color: AppColors.navy,
          ),
        ),
      );
}

class _Result extends StatelessWidget {
  const _Result({required this.title, this.detail, required this.onTap});

  final String title;
  final String? detail;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => InkWell(
        onTap: onTap,
        child: Container(
          width: double.infinity,
          padding: const EdgeInsets.symmetric(vertical: 10),
          decoration: const BoxDecoration(
            border: Border(bottom: BorderSide(color: AppColors.border)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: const TextStyle(color: AppColors.blueInk, fontSize: 16, height: 1.4),
              ),
              if (detail != null && detail!.isNotEmpty)
                Text(detail!, style: const TextStyle(color: AppColors.muted, fontSize: 13)),
            ],
          ),
        ),
      );
}
