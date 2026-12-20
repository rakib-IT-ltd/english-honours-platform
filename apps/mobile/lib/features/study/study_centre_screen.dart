import 'package:flutter/material.dart';

import '../../core/network/api_client.dart';
import '../../core/theme/palette.dart';
import '../../shared/l10n/strings.dart';
import '../../shared/models/academic.dart';
import '../../shared/models/study.dart';
import '../../shared/services/app_services.dart';
import '../../shared/widgets/status_views.dart';
import 'my_study_controller.dart';
import 'study_frame.dart';
import 'study_nav.dart';
import 'study_resources.dart';

const TextStyle _serif = TextStyle(fontFamily: serifFamily);

/// The website's study centre of one book: continue-learning card, the study resources and the
/// book's structure (its sections) with progress and bookmarks.
class StudyCentreScreen extends StatefulWidget {
  const StudyCentreScreen({super.key, required this.services, required this.book});

  final AppServices services;
  final Book book;

  @override
  State<StudyCentreScreen> createState() => _StudyCentreScreenState();
}

class _StudyCentreScreenState extends State<StudyCentreScreen> {
  late final MyStudyController _study = MyStudyController(widget.services.account, widget.book.id);
  List<SectionSummary>? _sections;
  BookDetail? _detail;
  bool _offline = false;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    _load();
    _study.load();
  }

  @override
  void dispose() {
    _study.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _failed = false);
    final repository = widget.services.repository;
    repository.bookDetail(widget.book.id).then((detail) {
      if (mounted) setState(() => _detail = detail);
    });
    try {
      final result = await repository.sections(widget.book.id);
      await repository.syncBook(widget.book.id); // saved sections no longer published are dropped
      if (!mounted) return;
      setState(() {
        _sections = [...result.items]..sort((a, b) => a.sequence.compareTo(b.sequence));
        _offline = result.offline;
      });
    } on ApiException {
      if (mounted) setState(() => _failed = true);
    }
  }

  Future<void> _read(String sectionId) async {
    await openReader(context, widget.services, widget.book, _detail, sectionId);
    if (mounted) _study.load(); // progress and bookmarks may have changed
  }

  Future<void> _resource(StudyResource resource) async {
    await openResource(context, widget.services, widget.book, _detail, resource);
    if (mounted) _study.load();
  }

  @override
  Widget build(BuildContext context) {
    final settings = widget.services.settings;
    return ListenableBuilder(
      listenable: Listenable.merge([settings, widget.services.account, _study]),
      builder: (context, _) {
        final strings = Strings.of(settings.interfaceLanguage);
        final language = settings.interfaceLanguage;
        final sections = _sections;
        final book = widget.book;
        final detail = _detail;
        final data = _study.data;

        SectionSummary? current() {
          if (sections == null || sections.isEmpty) return null;
          final last = data.lastSectionId;
          for (final section in sections) {
            if (section.id == last) return section;
          }
          return null;
        }

        final resumeTarget = current() ?? (sections != null && sections.isNotEmpty ? sections.first : null);
        final course = detail?.courseCode == null
            ? null
            : [
                detail!.courseCode!,
                pickTitle(detail.courseTitleEn ?? '', detail.courseTitleBn, language),
              ].where((part) => part.isNotEmpty).join(' · ');

        return StudyFrame(
          services: widget.services,
          bookId: book.id,
          tab: StudyTab.home,
          onReading: () {
            if (resumeTarget != null) _read(resumeTarget.id);
          },
          onNotes: () => _resource(notesResource),
          heading: StudyHeading(
            title: book.title(language),
            lines: [
              [
                if (book.author != null) book.author!,
                if (detail?.publicationYear != null) '${detail!.publicationYear}',
              ].join(' · '),
              course ?? '',
            ],
            top: null,
          ),
          children: [
            Text(
              strings['s.yourStudyCentre'],
              style: _serif.copyWith(fontSize: 22, fontWeight: FontWeight.w700, color: AppColors.navy),
            ),
            const SizedBox(height: 4),
            Text(strings['s.exploreEssay'], style: const TextStyle(color: AppColors.muted, height: 1.5)),
            const SizedBox(height: 14),
            if (_offline) NoticeBanner(strings['s.savedCopy']),
            if (sections != null && sections.any((section) => section.isSample))
              NoticeBanner(strings['s.sampleBanner']),
            if (_failed && sections == null)
              ErrorView(strings: strings, onRetry: _load)
            else if (sections == null)
              LoadingView(strings: strings)
            else ...[
              if (sections.isEmpty)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 12),
                  child: Text(strings['s.noSections']),
                )
              else if (resumeTarget != null)
                _ContinueCard(
                  strings: strings,
                  language: language,
                  bookTitle: book.title(language),
                  section: resumeTarget,
                  started: current() != null,
                  done: sections.where((s) => data.completed.contains(s.id)).length,
                  total: sections.length,
                  onTap: () => _read(resumeTarget.id),
                ),
              if (!_study.canSave) _SignInHint(strings['s.signInToSave']),
              const SizedBox(height: 18),
              Text(
                strings['s.studyResources'],
                style: _serif.copyWith(fontSize: 19, fontWeight: FontWeight.w700, color: AppColors.navy),
              ),
              const SizedBox(height: 10),
              _ResourceGrid(
                strings: strings,
                sections: sections,
                onOpen: _resource,
              ),
              if (sections.isNotEmpty) ...[
                const SizedBox(height: 22),
                Text(
                  '${strings['s.structure']} · ${sections.length} ${strings['s.sectionsWord']}',
                  style: _serif.copyWith(fontSize: 19, fontWeight: FontWeight.w700, color: AppColors.navy),
                ),
                const SizedBox(height: 10),
                for (final section in sections)
                  _SectionRow(
                    section: section,
                    language: language,
                    done: data.completed.contains(section.id),
                    bookmarked: data.bookmarked.contains(section.id),
                    onTap: () => _read(section.id),
                  ),
              ],
            ],
            const SizedBox(height: 16),
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton(
                onPressed: () => Navigator.of(context).pop(),
                child: Text('← ${strings['w.backToSyllabus']}'),
              ),
            ),
          ],
        );
      },
    );
  }
}

class _SignInHint extends StatelessWidget {
  const _SignInHint(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 10),
        child: Text(text, style: const TextStyle(color: AppColors.muted, fontSize: 14.5)),
      );
}

class _ContinueCard extends StatelessWidget {
  const _ContinueCard({
    required this.strings,
    required this.language,
    required this.bookTitle,
    required this.section,
    required this.started,
    required this.done,
    required this.total,
    required this.onTap,
  });

  final Strings strings;
  final String language;
  final String bookTitle;
  final SectionSummary section;
  final bool started;
  final int done;
  final int total;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final percent = total == 0 ? 0.0 : done / total;
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: const Color(0xFFE7F0FF),
        borderRadius: BorderRadius.circular(14),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(20),
            ),
            child: Text(
              strings['s.continueLearning'],
              style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: AppColors.navy),
            ),
          ),
          const SizedBox(height: 10),
          Text(bookTitle, style: _serif.copyWith(fontSize: 18, fontWeight: FontWeight.w700, color: AppColors.navy)),
          const SizedBox(height: 4),
          Text(
            '${strings['s.currentSection']}: ${section.title(language)}',
            style: const TextStyle(color: AppColors.text, height: 1.4),
          ),
          const SizedBox(height: 12),
          Text(
            '${strings['s.readingProgress']} · $done/$total',
            style: const TextStyle(fontSize: 13, color: AppColors.muted),
          ),
          const SizedBox(height: 6),
          ClipRRect(
            borderRadius: BorderRadius.circular(6),
            child: LinearProgressIndicator(
              value: percent,
              minHeight: 8,
              backgroundColor: const Color(0xFFD3E1F7),
              color: AppColors.navy2,
            ),
          ),
          const SizedBox(height: 14),
          SizedBox(
            width: double.infinity,
            child: FilledButton(
              style: FilledButton.styleFrom(
                backgroundColor: const Color(0xFF0D1117),
                minimumSize: const Size.fromHeight(48),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
              ),
              onPressed: onTap,
              child: Text('${strings[started ? 's.continueReading' : 's.startReading']} →'),
            ),
          ),
        ],
      ),
    );
  }
}

class _ResourceGrid extends StatelessWidget {
  const _ResourceGrid({required this.strings, required this.sections, required this.onOpen});

  final Strings strings;
  final List<SectionSummary> sections;
  final void Function(StudyResource) onOpen;

  bool _enabled(StudyResource resource) {
    final kind = resource.kind;
    if (kind == null) return true; // the student's notes
    return sections.any((section) => section.availableKinds.contains(kind));
  }

  @override
  Widget build(BuildContext context) {
    final tiles = [
      for (final resource in studyResources)
        _ResourceTile(
          strings: strings,
          resource: resource,
          enabled: _enabled(resource),
          onTap: () => onOpen(resource),
        ),
    ];
    return Column(
      children: [
        for (var i = 0; i < tiles.length; i += 2)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Expanded(child: tiles[i]),
                  const SizedBox(width: 10),
                  Expanded(child: i + 1 < tiles.length ? tiles[i + 1] : const SizedBox.shrink()),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

class _ResourceTile extends StatelessWidget {
  const _ResourceTile({
    required this.strings,
    required this.resource,
    required this.enabled,
    required this.onTap,
  });

  final Strings strings;
  final StudyResource resource;
  final bool enabled;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Opacity(
        opacity: enabled ? 1 : 0.55,
        child: Material(
          color: resource.background,
          borderRadius: BorderRadius.circular(14),
          child: InkWell(
            borderRadius: BorderRadius.circular(14),
            onTap: enabled ? onTap : null,
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(
                    resource.kind == null ? Icons.edit_note : kindIcon(resource.kind!),
                    color: resource.accent,
                  ),
                  const SizedBox(height: 6),
                  Text(
                    strings['s.resourceNames.${resource.id}'],
                    style: TextStyle(fontWeight: FontWeight.w700, color: resource.accent, height: 1.25),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    enabled ? strings['s.resourceHints.${resource.id}'] : strings['s.notAvailableYet'],
                    style: const TextStyle(fontSize: 12.5, color: AppColors.muted, height: 1.3),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
}

class _SectionRow extends StatelessWidget {
  const _SectionRow({
    required this.section,
    required this.language,
    required this.done,
    required this.bookmarked,
    required this.onTap,
  });

  final SectionSummary section;
  final String language;
  final bool done;
  final bool bookmarked;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final subtitle = section.subtitle(language);
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Material(
        color: Colors.white,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: const BorderSide(color: AppColors.border),
        ),
        child: InkWell(
          borderRadius: BorderRadius.circular(12),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(10),
            child: Row(
              children: [
                Container(
                  width: 40,
                  height: 40,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: done ? const Color(0xFFD9F1E3) : const Color(0xFFE2ECFB),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Text(
                    done ? '✓' : '${section.sequence}',
                    style: TextStyle(
                      fontWeight: FontWeight.w700,
                      color: done ? AppColors.ok : AppColors.navy,
                    ),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        section.title(language),
                        style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.text),
                      ),
                      if (subtitle != null && subtitle.isNotEmpty)
                        Text(subtitle, style: const TextStyle(fontSize: 13, color: AppColors.muted)),
                    ],
                  ),
                ),
                if (bookmarked) const Icon(Icons.bookmark, color: AppColors.gold, size: 20),
                const Icon(Icons.chevron_right, color: AppColors.muted),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
