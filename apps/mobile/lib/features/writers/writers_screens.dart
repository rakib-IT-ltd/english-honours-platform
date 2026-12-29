import 'package:flutter/material.dart';

import '../../core/theme/palette.dart';
import '../../shared/l10n/strings.dart';
import '../../shared/l10n/writer_labels.dart';
import '../../shared/models/academic.dart';
import '../../shared/models/writers.dart';
import '../../shared/services/app_services.dart';
import '../site/site_widgets.dart';
import '../study/study_centre_screen.dart';
import 'writers_widgets.dart';

/// A tiny loader: spinner, then the page, or "could not load" with "Try again". Nothing is saved on
/// the device; writer pages need a connection.
class _Load<T> extends StatefulWidget {
  const _Load({super.key, required this.strings, required this.load, required this.builder});

  final Strings strings;
  final Future<T> Function() load;
  final Widget Function(T data) builder;

  @override
  State<_Load<T>> createState() => _LoadState<T>();
}

class _LoadState<T> extends State<_Load<T>> {
  T? _data;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    _run();
  }

  Future<void> _run() async {
    setState(() => _failed = false);
    try {
      final data = await widget.load();
      if (mounted) setState(() => _data = data);
    } catch (_) {
      if (mounted) setState(() => _failed = true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final data = _data;
    if (data != null) return widget.builder(data);
    return WriterLoadState(strings: widget.strings, failed: _failed, onRetry: _run);
  }
}

void openWriter(BuildContext context, AppServices services, String slug) {
  Navigator.of(context).push(
    MaterialPageRoute<void>(builder: (_) => WriterScreen(services: services, slug: slug)),
  );
}

void openWriterWork(BuildContext context, AppServices services, String writer, String work) {
  Navigator.of(context).push(
    MaterialPageRoute<void>(
      builder: (_) => WriterWorkScreen(services: services, writerSlug: writer, workSlug: work),
    ),
  );
}

/// The library of writer profiles: search by name, filter by period or category.
class WritersScreen extends StatefulWidget {
  const WritersScreen({super.key, required this.services});

  final AppServices services;

  @override
  State<WritersScreen> createState() => _WritersScreenState();
}

class _WritersScreenState extends State<WritersScreen> {
  final TextEditingController _box = TextEditingController();
  String _q = '';
  String _period = '';
  String _category = '';

  @override
  void dispose() {
    _box.dispose();
    super.dispose();
  }

  Widget _filter(String label, String all, String value, Map<String, String> options,
      void Function(String) onChanged) {
    return InputDecorator(
      decoration: InputDecoration(labelText: label, border: const OutlineInputBorder()),
      child: DropdownButtonHideUnderline(
        child: DropdownButton<String>(
          value: value,
          isExpanded: true,
          isDense: true,
          items: [
            DropdownMenuItem(value: '', child: Text(all)),
            for (final entry in options.entries)
              DropdownMenuItem(value: entry.key, child: Text(entry.value)),
          ],
          onChanged: (next) => setState(() => onChanged(next ?? '')),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final services = widget.services;
    return ListenableBuilder(
      listenable: services.settings,
      builder: (context, _) {
        final strings = Strings.of(services.settings.interfaceLanguage);
        return SitePage(
          services: services,
          children: [
            SiteContainer(
              padding: const EdgeInsets.fromLTRB(16, 36, 16, 40),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  WriterTitle(strings['writers.title']),
                  const SizedBox(height: 8),
                  Text(
                    strings['writers.intro'],
                    style: const TextStyle(color: AppColors.muted, fontSize: 16, height: 1.5),
                  ),
                  const SizedBox(height: 16),
                  TextField(
                    controller: _box,
                    maxLength: 80,
                    textInputAction: TextInputAction.search,
                    onSubmitted: (value) => setState(() => _q = value.trim()),
                    decoration: InputDecoration(
                      labelText: strings['writers.search'],
                      border: const OutlineInputBorder(),
                      suffixIcon: IconButton(
                        tooltip: strings['search.button'],
                        icon: const Icon(Icons.search),
                        onPressed: () => setState(() => _q = _box.text.trim()),
                      ),
                    ),
                  ),
                  const SizedBox(height: 8),
                  _filter(strings['writers.period'], strings['writers.all'], _period, periodLabels,
                      (v) => _period = v),
                  const SizedBox(height: 12),
                  _filter(strings['writers.category'], strings['writers.all'], _category,
                      categoryLabels, (v) => _category = v),
                  const SizedBox(height: 16),
                  _Load<WriterLibrary>(
                    key: ValueKey('$_q|$_period|$_category'),
                    strings: strings,
                    load: () => services.repository.writers(q: _q, period: _period, category: _category),
                    builder: (library) => library.writers.isEmpty
                        ? Text(strings['writers.none'], style: const TextStyle(color: AppColors.muted))
                        : Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              for (final writer in library.writers)
                                _WriterRow(
                                  writer: writer,
                                  onTap: () => openWriter(context, services, writer.slug),
                                ),
                            ],
                          ),
                  ),
                ],
              ),
            ),
          ],
        );
      },
    );
  }
}

class _WriterRow extends StatelessWidget {
  const _WriterRow({required this.writer, required this.onTap});

  final WriterCard writer;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final tags = [
      ...writer.periods.map((c) => labelOf(periodLabels, c)),
      ...writer.categories.map((c) => labelOf(categoryLabels, c)),
    ].join(' · ');
    return InkWell(
      onTap: onTap,
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.symmetric(vertical: 12),
        decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: AppColors.border))),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              writer.name,
              style: const TextStyle(
                  color: AppColors.blueInk, fontSize: 18, fontWeight: FontWeight.w600),
            ),
            if (writer.lifeSpan.isNotEmpty)
              Text(writer.lifeSpan, style: const TextStyle(color: AppColors.muted, fontSize: 13)),
            Text('${writer.nationality} · ${writer.occupation}',
                style: const TextStyle(fontSize: 14)),
            if (tags.isNotEmpty)
              Text(tags, style: const TextStyle(color: AppColors.muted, fontSize: 13)),
            if (writer.intro.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(writer.intro, maxLines: 3, overflow: TextOverflow.ellipsis),
              ),
          ],
        ),
      ),
    );
  }
}

/// One writer's profile: head, sections, works, timeline, gallery, practice questions, references.
class WriterScreen extends StatelessWidget {
  const WriterScreen({super.key, required this.services, required this.slug});

  final AppServices services;
  final String slug;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: services.settings,
      builder: (context, _) {
        final strings = Strings.of(services.settings.interfaceLanguage);
        return SitePage(
          services: services,
          children: [
            SiteContainer(
              padding: const EdgeInsets.fromLTRB(16, 28, 16, 40),
              child: _Load<WriterProfile>(
                strings: strings,
                load: () => services.repository.writer(slug),
                builder: (writer) => _Profile(services: services, strings: strings, writer: writer),
              ),
            ),
          ],
        );
      },
    );
  }
}

class _Profile extends StatelessWidget {
  const _Profile({required this.services, required this.strings, required this.writer});

  final AppServices services;
  final Strings strings;
  final WriterProfile writer;

  @override
  Widget build(BuildContext context) {
    final portrait = writer.portrait;
    final gallery = writer.images.where((i) => i.inGallery).toList();
    final tags = [
      ...writer.periods.map((c) => labelOf(periodLabels, c)),
      ...writer.categories.map((c) => labelOf(categoryLabels, c)),
    ].join(' · ');
    final genres = <String>[
      for (final work in writer.works)
        if (!writer.works.takeWhile((w) => w != work).any((w) => w.genre == work.genre)) work.genre,
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        WriterTitle(writer.name),
        if (writer.fullName.isNotEmpty && writer.fullName != writer.name)
          Text(writer.fullName, style: const TextStyle(color: AppColors.muted)),
        if (writer.lifeSpan.isNotEmpty) Text(writer.lifeSpan),
        Text('${writer.nationality} · ${writer.occupation}'),
        if (tags.isNotEmpty) Text(tags, style: const TextStyle(color: AppColors.muted)),
        if (portrait != null) WriterPicture(image: portrait),
        for (final section in writer.sections) ...[
          WriterSectionView(
            title: labelOf(writerSectionLabels, section.key),
            section: section,
          ),
          for (final image in writer.images.where((i) => i.sectionKey == section.key && !i.isPrimary))
            WriterPicture(image: image),
        ],
        if (writer.works.isNotEmpty) ...[
          const SizedBox(height: 24),
          WriterTitle(strings['writers.works'], size: 22),
          for (final genre in genres) ...[
            Padding(
              padding: const EdgeInsets.only(top: 12),
              child: Text(labelOf(genreLabels, genre),
                  style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
            ),
            for (final work in writer.works.where((w) => w.genre == genre))
              _WorkRow(
                work: work,
                strings: strings,
                onOpen: () => openWriterWork(context, services, writer.slug, work.slug),
                onStudy: work.bookId == null ? null : () => _openBook(context, work),
              ),
          ],
        ],
        if (writer.timeline.isNotEmpty) ...[
          const SizedBox(height: 24),
          WriterTitle(strings['writers.timeline'], size: 22),
          const SizedBox(height: 8),
          for (final event in writer.timeline)
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: Text.rich(
                TextSpan(children: [
                  TextSpan(
                      text: '${event.yearLabel}  ',
                      style: const TextStyle(fontWeight: FontWeight.w700)),
                  TextSpan(text: event.text),
                  if (event.certainty != 'ESTABLISHED' && event.certainty.isNotEmpty)
                    TextSpan(
                      text: ' (${labelOf(certaintyLabels, event.certainty).toLowerCase()})',
                      style: const TextStyle(color: AppColors.muted),
                    ),
                ]),
              ),
            ),
        ],
        if (gallery.isNotEmpty) ...[
          const SizedBox(height: 24),
          WriterTitle(strings['writers.gallery'], size: 22),
          for (final image in gallery) WriterPicture(image: image),
        ],
        if (writer.examQuestions.isNotEmpty) ...[
          const SizedBox(height: 24),
          WriterTitle(strings['writers.practice'], size: 22),
          for (final question in writer.examQuestions) _Question(question: question, strings: strings),
        ],
        if (writer.references.isNotEmpty) ...[
          const SizedBox(height: 24),
          WriterTitle(strings['writers.references'], size: 22),
          const SizedBox(height: 8),
          for (final reference in writer.references)
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: SelectableText(
                reference.url == null ? reference.citation : '${reference.citation} ${reference.url}',
                style: const TextStyle(fontSize: 14),
              ),
            ),
        ],
      ],
    );
  }

  void _openBook(BuildContext context, WriterWorkSummary work) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => StudyCentreScreen(
          services: services,
          book: Book(id: work.bookId!, courseId: '', titleEn: work.title),
        ),
      ),
    );
  }
}

class _WorkRow extends StatelessWidget {
  const _WorkRow({required this.work, required this.strings, required this.onOpen, this.onStudy});

  final WriterWorkSummary work;
  final Strings strings;
  final VoidCallback onOpen;
  final VoidCallback? onStudy;

  @override
  Widget build(BuildContext context) {
    final detail = [
      if (work.publicationInfo != null) work.publicationInfo!,
      if (work.certainty.isNotEmpty && work.certainty != 'ESTABLISHED')
        '${labelOf(certaintyLabels, work.certainty).toLowerCase()} date',
    ].join(' · ');
    return Padding(
      padding: const EdgeInsets.only(top: 6),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          InkWell(
            onTap: onOpen,
            child: Text(work.title,
                style: const TextStyle(color: AppColors.blueInk, fontSize: 16, height: 1.5)),
          ),
          if (detail.isNotEmpty)
            Text(detail, style: const TextStyle(color: AppColors.muted, fontSize: 13)),
          if (work.summary != null) Text(work.summary!),
          if (onStudy != null)
            TextButton(onPressed: onStudy, child: Text(strings['writers.studyText'])),
        ],
      ),
    );
  }
}

class _Question extends StatelessWidget {
  const _Question({required this.question, required this.strings});

  final WriterExamQuestion question;
  final Strings strings;

  @override
  Widget build(BuildContext context) {
    final previous = question.sourceVerified && question.sourceNote != null;
    return Padding(
      padding: const EdgeInsets.only(top: 10),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            '${labelOf(questionTypeLabels, question.type)}'
            '${previous ? ' · ${strings['writers.previousExam']}' : ''}',
            style: const TextStyle(color: AppColors.muted, fontSize: 13),
          ),
          Text(question.question, style: const TextStyle(fontWeight: FontWeight.w600)),
          if (question.answerNotes != null)
            ExpansionTile(
              tilePadding: EdgeInsets.zero,
              title: Text(strings['writers.answerNotes']),
              children: [Align(alignment: Alignment.centerLeft, child: Text(question.answerNotes!))],
            ),
          if (previous)
            Text(question.sourceNote!, style: const TextStyle(color: AppColors.muted, fontSize: 12)),
        ],
      ),
    );
  }
}

/// One work of a writer, with its sections.
class WriterWorkScreen extends StatelessWidget {
  const WriterWorkScreen({
    super.key,
    required this.services,
    required this.writerSlug,
    required this.workSlug,
  });

  final AppServices services;
  final String writerSlug;
  final String workSlug;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: services.settings,
      builder: (context, _) {
        final strings = Strings.of(services.settings.interfaceLanguage);
        return SitePage(
          services: services,
          children: [
            SiteContainer(
              padding: const EdgeInsets.fromLTRB(16, 28, 16, 40),
              child: _Load<WriterWork>(
                strings: strings,
                load: () => services.repository.writerWork(writerSlug, workSlug),
                builder: (work) {
                  final head = work.head;
                  final detail = [
                    labelOf(genreLabels, head.genre),
                    if (head.publicationInfo != null) head.publicationInfo!,
                    if (head.certainty.isNotEmpty && head.certainty != 'ESTABLISHED')
                      '${labelOf(certaintyLabels, head.certainty).toLowerCase()} date',
                  ].join(' · ');
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      WriterTitle(head.title),
                      InkWell(
                        onTap: () => openWriter(context, services, work.writerSlug),
                        child: Text(work.writerName,
                            style: const TextStyle(color: AppColors.blueInk, fontSize: 16)),
                      ),
                      Text(detail, style: const TextStyle(color: AppColors.muted)),
                      if (head.summary != null)
                        Padding(padding: const EdgeInsets.only(top: 8), child: Text(head.summary!)),
                      if (head.bookId != null)
                        Align(
                          alignment: Alignment.centerLeft,
                          child: TextButton(
                            onPressed: () => Navigator.of(context).push(
                              MaterialPageRoute<void>(
                                builder: (_) => StudyCentreScreen(
                                  services: services,
                                  book: Book(id: head.bookId!, courseId: '', titleEn: head.title),
                                ),
                              ),
                            ),
                            child: Text(strings['writers.studyText']),
                          ),
                        ),
                      for (final section in work.sections)
                        WriterSectionView(
                          title: labelOf(workSectionLabels, section.key),
                          section: section,
                        ),
                    ],
                  );
                },
              ),
            ),
          ],
        );
      },
    );
  }
}
