import 'package:flutter/material.dart';

import '../../core/network/api_client.dart';
import '../../core/theme/palette.dart';
import '../../shared/l10n/strings.dart';
import '../../shared/models/academic.dart';
import '../../shared/models/study.dart';
import '../../shared/services/app_services.dart';
import '../../shared/widgets/status_views.dart';
import '../literature/study_items_view.dart';
import 'my_study_controller.dart';
import 'study_frame.dart';
import 'study_nav.dart';
import 'study_resources.dart';

/// The website's reader: one section, with a tab per kind of material, the student's own note,
/// bookmark, "mark complete" and previous/next. A copy saved on the device shows at once and is
/// replaced by the server's answer; offline it stays with a notice.
class ReaderPage extends StatefulWidget {
  const ReaderPage({
    super.key,
    required this.services,
    required this.book,
    required this.sectionId,
    this.detail,
  });

  final AppServices services;
  final Book book;
  final BookDetail? detail;
  final String sectionId;

  @override
  State<ReaderPage> createState() => _ReaderPageState();
}

class _ReaderPageState extends State<ReaderPage> {
  late final MyStudyController _study = MyStudyController(widget.services.account, widget.book.id);
  final TextEditingController _note = TextEditingController();
  final Map<String, String> _unitLanguage = {};
  SectionDetail? _section;
  bool _offline = false;
  bool _gone = false;
  bool _failed = false;
  String? _tab; // a StudyResource id
  bool _noteLoaded = false;
  String? _noteMessage;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _section = widget.services.repository.savedSection(widget.sectionId);
    _refresh();
    _study.load().then((_) => _study.markOpened(widget.sectionId));
  }

  @override
  void dispose() {
    _note.dispose();
    _study.dispose();
    super.dispose();
  }

  Future<void> _refresh() async {
    setState(() {
      _failed = false;
      _gone = false;
    });
    try {
      final result = await widget.services.repository.loadSection(widget.sectionId);
      if (!mounted) return;
      setState(() {
        _section = result.section;
        _offline = result.offline;
      });
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() {
        if (error.failure == ApiFailure.notFound) {
          _section = null;
          _gone = true;
        } else {
          _failed = _section == null;
        }
      });
    } catch (_) {
      if (mounted) setState(() => _failed = _section == null);
    }
  }

  Future<void> _run(Future<void> Function() action, Strings strings) async {
    setState(() {
      _busy = true;
      _noteMessage = null;
    });
    try {
      await action();
    } catch (_) {
      if (mounted) setState(() => _noteMessage = strings['s.noteError']);
    }
    if (mounted) setState(() => _busy = false);
  }

  void _sibling(String id) =>
      openReader(context, widget.services, widget.book, widget.detail, id, replace: true);

  List<StudyResource> _tabs(SectionDetail section) => [
        for (final kind in section.kindsPresent) resourceOfKind(kind),
        notesResource,
      ];

  @override
  Widget build(BuildContext context) {
    final settings = widget.services.settings;
    return ListenableBuilder(
      listenable: Listenable.merge([settings, widget.services.account, _study]),
      builder: (context, _) {
        final language = settings.interfaceLanguage;
        final strings = Strings.of(language);
        final section = _section;
        final book = widget.book;
        final bookmarked = section != null && _study.data.bookmarked.contains(section.id);

        final tabs = section == null ? const <StudyResource>[] : _tabs(section);
        final selected = tabs.isEmpty
            ? null
            : tabs.firstWhere((tab) => tab.id == _tab, orElse: () => tabs.first);

        if (section != null && selected == notesResource && !_noteLoaded) {
          _note.text = _study.data.notes[section.id] ?? '';
          _noteLoaded = _study.loaded;
        }

        return StudyFrame(
          services: widget.services,
          bookId: book.id,
          tab: StudyTab.reading,
          onReading: () {},
          onNotes: () => openResource(context, widget.services, book, widget.detail, notesResource),
          heading: _heading(context, strings, language, section, bookmarked),
          children: [
            if (_gone)
              ErrorView(strings: strings, onRetry: _refresh, message: strings['reader.gone'])
            else if (section == null)
              (_failed ? ErrorView(strings: strings, onRetry: _refresh) : LoadingView(strings: strings))
            else ...[
              if (_offline) NoticeBanner(strings['s.savedCopy']),
              if (section.summary.isSample) NoticeBanner(strings['s.sampleBanner']),
              if (!_study.canSave)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Text(strings['s.signInToSave'],
                      style: const TextStyle(color: AppColors.muted, fontSize: 14.5)),
                ),
              _chips(strings, tabs, selected),
              const SizedBox(height: 12),
              if (selected != null) _panel(context, strings, section, selected),
              const SizedBox(height: 14),
              _completeButton(strings, section),
              const SizedBox(height: 8),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  OutlinedButton(
                    onPressed: section.previousSectionId == null
                        ? null
                        : () => _sibling(section.previousSectionId!),
                    child: Text('← ${strings['s.previous']}'),
                  ),
                  OutlinedButton(
                    onPressed:
                        section.nextSectionId == null ? null : () => _sibling(section.nextSectionId!),
                    child: Text('${strings['s.next']} →'),
                  ),
                ],
              ),
            ],
          ],
        );
      },
    );
  }

  Widget _heading(BuildContext context, Strings strings, String language, SectionDetail? section,
      bool bookmarked) {
    final subtitle = section?.summary.subtitle(language);
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: StudyHeading(
            title: section?.summary.title(language) ?? widget.book.title(language),
            top: Padding(
              padding: const EdgeInsets.only(bottom: 4),
              child: InkWell(
                onTap: () => Navigator.of(context).popUntil(
                  (route) => route.settings.name == studyCentreRoute(widget.book.id) || route.isFirst,
                ),
                child: Text(
                  '← ${widget.book.title(language)}',
                  style: const TextStyle(color: AppColors.onNavyMuted, fontSize: 14),
                ),
              ),
            ),
            lines: [
              if (section != null)
                [
                  '${strings['s.sectionWord']} ${section.summary.sequence}',
                  if (subtitle != null && subtitle.isNotEmpty) subtitle,
                ].join(' · '),
            ],
          ),
        ),
        if (section != null)
          IconButton(
            tooltip: strings[bookmarked ? 's.bookmarked' : 's.bookmark'],
            constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
            color: bookmarked ? AppColors.gold : Colors.white,
            icon: Icon(bookmarked ? Icons.bookmark : Icons.bookmark_border),
            onPressed: !_study.canSave || _busy
                ? null
                : () => _run(() => _study.setBookmarked(section.id, !bookmarked), strings),
          ),
      ],
    );
  }

  Widget _chips(Strings strings, List<StudyResource> tabs, StudyResource? selected) => Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          for (final tab in tabs)
            ChoiceChip(
              label: Text(
                tab == centralIdeaResource
                    ? strings['s.centralIdeas']
                    : strings['s.resourceNames.${tab.id}'],
              ),
              selected: tab == selected,
              showCheckmark: false,
              selectedColor: tab.accent,
              backgroundColor: tab.background,
              side: BorderSide(color: tab.accent.withValues(alpha: 0.4)),
              labelStyle: TextStyle(
                color: tab == selected ? Colors.white : tab.accent,
                fontWeight: FontWeight.w700,
              ),
              onSelected: (_) => setState(() => _tab = tab.id),
            ),
        ],
      );

  Widget _panel(BuildContext context, Strings strings, SectionDetail section, StudyResource tab) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12),
        border: Border(
          top: BorderSide(color: tab.accent, width: 4),
          left: const BorderSide(color: AppColors.border),
          right: const BorderSide(color: AppColors.border),
          bottom: const BorderSide(color: AppColors.border),
        ),
      ),
      child: tab.kind == null
          ? _notes(strings, section)
          : StudyItemsView(
              section: section,
              strings: strings,
              only: tab.kind,
              contentLanguage: widget.services.settings.contentLanguage,
              unitLanguage: _unitLanguage,
              onUnitLanguage: (key, value) => setState(() => _unitLanguage[key] = value),
            ),
    );
  }

  Widget _notes(Strings strings, SectionDetail section) {
    if (!_study.canSave) {
      return Text(strings['s.signInToSave'], style: const TextStyle(color: AppColors.muted));
    }
    final has = _study.data.notes.containsKey(section.id);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        TextField(
          controller: _note,
          maxLength: 5000,
          minLines: 5,
          maxLines: 12,
          decoration: InputDecoration(
            hintText: strings['s.notePlaceholder'],
            border: const OutlineInputBorder(),
          ),
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            FilledButton(
              onPressed: _busy
                  ? null
                  : () => _run(() async {
                        await _study.saveNote(section.id, _note.text);
                        if (mounted) setState(() => _noteMessage = strings['s.noteSaved']);
                      }, strings),
              child: Text(strings['s.saveNote']),
            ),
            if (has)
              OutlinedButton(
                onPressed: _busy
                    ? null
                    : () => _run(() async {
                          await _study.deleteNote(section.id);
                          _note.clear();
                        }, strings),
                child: Text(strings['s.deleteNote']),
              ),
            if (_noteMessage != null)
              Text(_noteMessage!, style: const TextStyle(color: AppColors.muted)),
          ],
        ),
      ],
    );
  }

  Widget _completeButton(Strings strings, SectionDetail section) {
    final done = _study.data.completed.contains(section.id);
    return SizedBox(
      width: double.infinity,
      child: FilledButton(
        style: FilledButton.styleFrom(
          backgroundColor: done ? AppColors.ok : const Color(0xFF0D1117),
          minimumSize: const Size.fromHeight(48),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
        ),
        onPressed: !_study.canSave || _busy
            ? null
            : () => _run(() => _study.setCompleted(section.id, !done), strings),
        child: Text(done
            ? '✓ ${strings['s.completed']} · ${strings['s.reopen']}'
            : strings['s.markComplete']),
      ),
    );
  }
}
