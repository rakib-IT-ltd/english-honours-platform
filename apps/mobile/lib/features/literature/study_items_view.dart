import 'package:flutter/material.dart';

import '../../core/config/app_config.dart';
import '../../core/theme/palette.dart';
import '../../shared/l10n/strings.dart';
import '../../shared/models/study.dart';
import '../../shared/rich_text/rich_html.dart';
import '../../shared/services/share_service.dart';

/// The study material of one section, one expandable block per kind. Which language each unit shows
/// is separate from the app language: the study-material setting is the default and each unit has its
/// own English | বাংলা switch (only when both languages are published). A missing language shows the
/// other one with a notice, never an empty block and never a machine translation.
class StudyItemsView extends StatelessWidget {
  const StudyItemsView({
    super.key,
    required this.section,
    required this.strings,
    required this.contentLanguage,
    required this.unitLanguage,
    required this.onUnitLanguage,
    this.only,
    this.onShare = shareViaPhone,
  });

  /// When set, only this kind is shown, flat (no expandable block): the reader's tab panel and the
  /// resource pages put it in their own card.
  final StudyKind? only;

  final SectionDetail section;
  final Strings strings;

  /// The study-material default ('en' or 'bn').
  final String contentLanguage;

  /// This reading's per-unit choices (unit id or switch key -> 'en' | 'bn').
  final Map<String, String> unitLanguage;
  final void Function(String key, String language) onUnitLanguage;

  /// Opens the share sheet; replaced in tests.
  final ShareText onShare;

  String _requested(String key) => unitLanguage[key] ?? contentLanguage;

  @override
  Widget build(BuildContext context) {
    final only = this.only;
    if (only != null) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: _body(context, only),
      );
    }
    final kinds = section.kindsPresent;
    final rounded = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(14),
      side: BorderSide(color: Colors.black.withValues(alpha: 0.06)),
    );
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16),
      child: Column(
        children: [
          for (var index = 0; index < kinds.length; index++)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: ExpansionTile(
                key: PageStorageKey<String>('${section.id}:${kinds[index].apiName}'),
                initiallyExpanded: index == 0,
                backgroundColor: kindTint(kinds[index]),
                collapsedBackgroundColor: kindTint(kinds[index]),
                shape: rounded,
                collapsedShape: rounded,
                clipBehavior: Clip.antiAlias,
                leading: Icon(kindIcon(kinds[index]), color: AppColors.navy),
                title: Text(
                  strings.kindName(kinds[index]),
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                expandedCrossAxisAlignment: CrossAxisAlignment.start,
                children: _body(context, kinds[index]),
              ),
            ),
        ],
      ),
    );
  }

  List<Widget> _body(BuildContext context, StudyKind kind) {
    final items = section.ofKind(kind);
    switch (kind) {
      case StudyKind.originalText:
        return _original(context, items);
      case StudyKind.banglaExplanation:
        return [
          for (final item in items)
            if (item.bn?.text != null)
              ..._paragraphs(context, item.bn!.text!, 'bn', html: item.bn!.html),
        ];
      case StudyKind.vocabulary:
        return [
          for (final item in items)
            Container(
              width: double.infinity,
              margin: const EdgeInsets.only(bottom: 8),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFFFFF6EE),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    item.en?.text ?? '',
                    style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16),
                  ),
                  if (_vocabMeaning(item).isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(top: 2),
                      child: Text(
                        _vocabMeaning(item),
                        style: const TextStyle(color: AppColors.muted, height: 1.5),
                      ),
                    ),
                ],
              ),
            ),
        ];
      case StudyKind.quotation:
        return [for (final item in items) _quotation(context, item)];
      case StudyKind.questionAnswer:
        return _questionGroups(context, items);
      case StudyKind.summary:
      case StudyKind.criticalAnalysis:
      case StudyKind.centralIdea:
      case StudyKind.notes:
        return [for (final item in items) ..._unit(context, item)];
    }
  }

  String _vocabMeaning(StudyItem item) => [
        if (item.bn?.text != null) item.bn!.text!,
        if (item.en?.note != null) item.en!.note!,
      ].join('\n');

  List<Widget> _paragraphs(
    BuildContext context,
    String text,
    String language, {
    bool serif = false,
    String? html,
  }) {
    final base = Theme.of(context).textTheme.bodyLarge;
    final style = base?.copyWith(
      fontFamily: serif ? serifFamily : null,
      height: language == 'bn' ? 1.85 : (serif ? 1.75 : 1.65),
    );
    // Formatted text (from the website's editor) is drawn by the small reader; plain text as before.
    if (html != null && html.trim().isNotEmpty) {
      return [RichHtml(html: html, style: style)];
    }
    return [
      for (final paragraph in text.split(RegExp(r'\n{2,}')).map((p) => p.trim()).where((p) => p.isNotEmpty))
        Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: Text(paragraph, style: style),
        ),
    ];
  }

  Widget _switch(String key, String shown) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: SegmentedButton<String>(
        showSelectedIcon: false,
        style: SegmentedButton.styleFrom(visualDensity: VisualDensity.compact),
        segments: const [
          ButtonSegment(value: 'en', label: Text('EN')),
          ButtonSegment(value: 'bn', label: Text('বাং')),
        ],
        selected: {shown},
        onSelectionChanged: (selection) => onUnitLanguage(key, selection.first),
      ),
    );
  }

  Widget _unavailable(BuildContext context, String requested) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Text(
        requested == 'bn'
            ? strings['reader.banglaUnavailable']
            : strings['reader.englishUnavailable'],
        style: Theme.of(context).textTheme.bodySmall,
      ),
    );
  }

  /// Summary, critical analysis, central idea: one language at a time, each unit with its own switch.
  List<Widget> _unit(BuildContext context, StudyItem item) {
    final requested = _requested(item.id);
    final en = item.en?.text == null ? null : item.en;
    final bn = item.bn?.text == null ? null : item.bn;
    final shown = requested == 'bn'
        ? (bn != null ? 'bn' : (en != null ? 'en' : null))
        : (en != null ? 'en' : (bn != null ? 'bn' : null));
    if (shown == null) return const [];
    final text = (shown == 'bn' ? bn : en)!.text!;
    final body = [
      if (en != null && bn != null) _switch(item.id, shown),
      ..._paragraphs(context, text, shown, html: (shown == 'bn' ? bn : en)!.html),
      if (shown != requested) _unavailable(context, requested),
    ];
    if (item.kind != StudyKind.centralIdea) return body;
    return [
      Container(
        width: double.infinity,
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.fromLTRB(12, 10, 12, 0),
        decoration: const BoxDecoration(
          color: Color(0xFFE9F1FA),
          border: Border(left: BorderSide(color: AppColors.navy, width: 4)),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: body),
      ),
    ];
  }

  /// The original text of a section. Bangla shows the section's linked Bangla explanation, labelled as
  /// an explanation and not a translation; the English original stays the authoritative text.
  List<Widget> _original(BuildContext context, List<StudyItem> items) {
    final key = 'original:${section.id}';
    final explanation = section
        .ofKind(StudyKind.banglaExplanation)
        .where((item) => item.bn?.text != null)
        .toList();
    final requested = _requested(key);
    final showExplanation = requested == 'bn' && explanation.isNotEmpty;
    final missing = requested == 'bn' && explanation.isEmpty;
    return [
      if (explanation.isNotEmpty) _switch(key, showExplanation ? 'bn' : 'en'),
      if (showExplanation) ...[
        Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: Text(
            strings['reader.banglaExplanationLabel'],
            style: Theme.of(context).textTheme.labelLarge,
          ),
        ),
        for (final item in explanation)
          ..._paragraphs(context, item.bn!.text!, 'bn', html: item.bn!.html),
      ] else
        for (final item in items)
          if (item.en?.text != null)
            ..._paragraphs(context, item.en!.text!, 'en', serif: true, html: item.en!.html),
      if (missing) _unavailable(context, 'bn'),
    ];
  }

  Widget _quotation(BuildContext context, StudyItem item) {
    // The quotation stays in its original language; only its meaning changes language.
    final quote = item.en?.text ?? item.bn?.text;
    if (quote == null) return const SizedBox.shrink();
    final requested = _requested(item.id);
    final meanings = {'en': item.en?.note, 'bn': item.bn?.note};
    final other = requested == 'bn' ? 'en' : 'bn';
    final shown = meanings[requested] != null
        ? requested
        : (meanings[other] != null ? other : null);
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: const Color(0xFFFCF3F6),
        borderRadius: BorderRadius.circular(10),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.only(left: 12),
            decoration: BoxDecoration(
              border: Border(
                left: BorderSide(color: AppColors.gold, width: 3),
              ),
            ),
            child: Text(
              quote,
              style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                fontStyle: FontStyle.italic,
                fontFamily: serifFamily,
              ),
            ),
          ),
          const SizedBox(height: 8),
          if (meanings['en'] != null && meanings['bn'] != null) _switch(item.id, shown ?? requested),
          if (shown != null)
            Text('${strings['reader.meaning']}: ${meanings[shown]}'),
          if (shown != null && shown != requested) _unavailable(context, requested),
        ],
      ),
    );
  }

  /// Brief, short and broad questions under their own headings; questions not sorted yet come last.
  /// A book with no sorted question keeps the plain list, without headings.
  List<Widget> _questionGroups(BuildContext context, List<StudyItem> items) {
    final groups = [
      for (final type in const ['BRIEF', 'SHORT', 'BROAD'])
        (key: type, rows: items.where((item) => item.questionType == type).toList()),
      (key: 'OTHER', rows: items.where((item) => item.questionType == null).toList()),
    ].where((group) => group.rows.isNotEmpty).toList();
    final plain = groups.length == 1 && groups.first.key == 'OTHER';
    return [
      for (final group in groups) ...[
        if (!plain)
          Padding(
            padding: const EdgeInsets.fromLTRB(0, 12, 0, 6),
            child: Text(
              strings['questions.${group.key}'],
              style: const TextStyle(
                fontFamily: serifFamily,
                fontSize: 18,
                fontWeight: FontWeight.w700,
                color: AppColors.navy,
              ),
            ),
          ),
        for (final item in group.rows) _questionAnswer(context, item),
      ],
    ];
  }

  Widget _questionAnswer(BuildContext context, StudyItem item) {
    final requested = _requested(item.id);
    final first = item.version(requested);
    final second = item.version(requested == 'bn' ? 'en' : 'bn');
    final question = first?.text ?? second?.text;
    if (question == null) return const SizedBox.shrink();
    final answer = first?.note ?? second?.note;
    final fellBack = first?.text == null || (answer != null && first?.note == null);
    return ExpansionTile(
      backgroundColor: const Color(0xFFEEF9F8),
      collapsedBackgroundColor: const Color(0xFFEEF9F8),
      tilePadding: const EdgeInsets.symmetric(horizontal: 12),
      childrenPadding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
      expandedCrossAxisAlignment: CrossAxisAlignment.start,
      title: Text('${strings['reader.question']}: $question'),
      children: [
        if (item.en != null && item.bn != null) _switch(item.id, requested),
        Text(
          answer == null
              ? strings['reader.answerNotAdded']
              : '${strings['reader.answer']}: $answer',
        ),
        if (fellBack) _unavailable(context, requested),
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton.icon(
            icon: const Icon(Icons.share_outlined, size: 18),
            label: Text(strings['share.button']),
            onPressed: () => onShare(
              questionShareMessage(
                question: question,
                answer: answer,
                link: '${AppConfig.webBaseUrl}/study/resource?book=${section.bookId}&kind=qa',
              ),
              subject: question,
            ),
          ),
        ),
      ],
    );
  }
}
