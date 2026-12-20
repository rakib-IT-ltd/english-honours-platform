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

const TextStyle _serif = TextStyle(fontFamily: serifFamily);

/// One kind of material across the whole book (for example every summary), one card per section; or,
/// for the notes resource, the student's own notes with a link to each section.
class ResourcePage extends StatefulWidget {
  const ResourcePage({
    super.key,
    required this.services,
    required this.book,
    required this.resource,
    this.detail,
  });

  final AppServices services;
  final Book book;
  final BookDetail? detail;
  final StudyResource resource;

  @override
  State<ResourcePage> createState() => _ResourcePageState();
}

class _ResourcePageState extends State<ResourcePage> {
  late final MyStudyController _study = MyStudyController(widget.services.account, widget.book.id);
  final Map<String, String> _unitLanguage = {};
  List<ResourceSection>? _items; // for a kind
  List<SectionSummary>? _sections; // for the notes
  bool _offline = false;
  bool _failed = false;

  bool get _isNotes => widget.resource.kind == null;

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
    try {
      if (_isNotes) {
        final result = await repository.sections(widget.book.id);
        if (!mounted) return;
        setState(() {
          _sections = [...result.items]..sort((a, b) => a.sequence.compareTo(b.sequence));
          _offline = result.offline;
        });
      } else {
        final result = await repository.resources(widget.book.id, widget.resource.kind!);
        if (!mounted) return;
        setState(() {
          _items = [...result.items]..sort((a, b) => a.summary.sequence.compareTo(b.summary.sequence));
          _offline = result.offline;
        });
      }
    } on ApiException {
      if (mounted) setState(() => _failed = true);
    }
  }

  void _read(String sectionId) =>
      openReader(context, widget.services, widget.book, widget.detail, sectionId);

  @override
  Widget build(BuildContext context) {
    final settings = widget.services.settings;
    return ListenableBuilder(
      listenable: Listenable.merge([settings, widget.services.account, _study]),
      builder: (context, _) {
        final language = settings.interfaceLanguage;
        final strings = Strings.of(language);
        final book = widget.book;
        final resource = widget.resource;
        final loaded = _isNotes ? _sections != null : _items != null;

        return StudyFrame(
          services: widget.services,
          bookId: book.id,
          tab: _isNotes ? StudyTab.notes : StudyTab.reading,
          onReading: () => Navigator.of(context).popUntil(
            (route) => route.settings.name == studyCentreRoute(book.id) || route.isFirst,
          ),
          onNotes: () {
            if (!_isNotes) openResource(context, widget.services, book, widget.detail, notesResource);
          },
          heading: StudyHeading(
            title: strings['s.resourceNames.${resource.id}'],
            lines: [book.title(language)],
          ),
          children: [
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton(
                onPressed: () => Navigator.of(context).popUntil(
                  (route) => route.settings.name == studyCentreRoute(book.id) || route.isFirst,
                ),
                child: Text('← ${strings['s.studyCentre']}'),
              ),
            ),
            _chips(strings),
            const SizedBox(height: 12),
            if (_offline) NoticeBanner(strings['s.savedCopy']),
            if (_failed && !loaded)
              ErrorView(strings: strings, onRetry: _load)
            else if (!loaded)
              LoadingView(strings: strings)
            else if (_isNotes)
              ..._notes(strings, language)
            else
              ..._cards(strings, language),
          ],
        );
      },
    );
  }

  Widget _chips(Strings strings) {
    final all = [...studyResources];
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        for (final other in all)
          ChoiceChip(
            label: Text(strings['s.resourceNames.${other.id}']),
            selected: other.id == widget.resource.id,
            showCheckmark: false,
            selectedColor: other.accent,
            backgroundColor: other.background,
            side: BorderSide(color: other.accent.withValues(alpha: 0.4)),
            labelStyle: TextStyle(
              color: other.id == widget.resource.id ? Colors.white : other.accent,
              fontWeight: FontWeight.w700,
            ),
            onSelected: (_) {
              if (other.id != widget.resource.id) {
                openResource(context, widget.services, widget.book, widget.detail, other, replace: true);
              }
            },
          ),
      ],
    );
  }

  List<Widget> _cards(Strings strings, String language) {
    final items = _items!;
    if (items.isEmpty) {
      return [Padding(padding: const EdgeInsets.all(8), child: Text(strings['s.noMaterial']))];
    }
    final accent = widget.resource.accent;
    return [
      for (final entry in items)
        Container(
          width: double.infinity,
          margin: const EdgeInsets.only(bottom: 12),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(12),
            border: Border(
              top: BorderSide(color: accent, width: 4),
              left: const BorderSide(color: AppColors.border),
              right: const BorderSide(color: AppColors.border),
              bottom: const BorderSide(color: AppColors.border),
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Container(
                    width: 36,
                    height: 36,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: widget.resource.background,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Text(
                      '${entry.summary.sequence}',
                      style: TextStyle(fontWeight: FontWeight.w700, color: accent),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      entry.summary.title(language),
                      style: _serif.copyWith(fontSize: 17, fontWeight: FontWeight.w700, color: AppColors.navy),
                    ),
                  ),
                ],
              ),
              if (entry.summary.isSample)
                Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: Text(strings['s.sample'], style: const TextStyle(fontSize: 12.5, color: AppColors.warn)),
                ),
              const SizedBox(height: 10),
              StudyItemsView(
                section: entry.asSection(widget.book.id),
                strings: strings,
                only: widget.resource.kind,
                contentLanguage: widget.services.settings.contentLanguage,
                unitLanguage: _unitLanguage,
                onUnitLanguage: (key, value) => setState(() => _unitLanguage[key] = value),
              ),
              Align(
                alignment: Alignment.centerRight,
                child: TextButton(
                  onPressed: () => _read(entry.summary.id),
                  child: Text('${strings['s.openSection']} ›'),
                ),
              ),
            ],
          ),
        ),
    ];
  }

  List<Widget> _notes(Strings strings, String language) {
    if (!_study.canSave) {
      return [Text(strings['s.signInToSave'], style: const TextStyle(color: AppColors.muted))];
    }
    final sections = _sections!;
    final noted = [
      for (final section in sections)
        if ((_study.data.notes[section.id] ?? '').isNotEmpty) section,
    ];
    if (noted.isEmpty) {
      return [Padding(padding: const EdgeInsets.all(8), child: Text(strings['s.noNotes']))];
    }
    return [
      for (final section in noted)
        Container(
          width: double.infinity,
          margin: const EdgeInsets.only(bottom: 12),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(12),
            border: Border(
              top: BorderSide(color: widget.resource.accent, width: 4),
              left: const BorderSide(color: AppColors.border),
              right: const BorderSide(color: AppColors.border),
              bottom: const BorderSide(color: AppColors.border),
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                '${section.sequence}. ${section.title(language)}',
                style: _serif.copyWith(fontSize: 17, fontWeight: FontWeight.w700, color: AppColors.navy),
              ),
              const SizedBox(height: 8),
              Text(_study.data.notes[section.id]!, style: const TextStyle(height: 1.5)),
              Align(
                alignment: Alignment.centerRight,
                child: TextButton(
                  onPressed: () => _read(section.id),
                  child: Text('${strings['s.openSection']} →'),
                ),
              ),
            ],
          ),
        ),
    ];
  }
}
