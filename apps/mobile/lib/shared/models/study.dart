import 'academic.dart';

/// The kinds of study material, in the order they are read.
enum StudyKind {
  originalText('ORIGINAL_TEXT'),
  banglaExplanation('BANGLA_EXPLANATION'),
  summary('SUMMARY'),
  criticalAnalysis('CRITICAL_ANALYSIS'),
  centralIdea('CENTRAL_IDEA'),
  quotation('QUOTATION'),
  questionAnswer('QUESTION_ANSWER'),
  vocabulary('VOCABULARY'),

  /// A section written in the Content Studio: one formatted text in English and Bangla.
  notes('NOTES');

  const StudyKind(this.apiName);

  final String apiName;

  /// Null for a kind this version of the app does not know (it is then simply not shown).
  static StudyKind? parse(Object? value) {
    for (final kind in StudyKind.values) {
      if (kind.apiName == value) return kind;
    }
    return null;
  }
}

String? _text(Object? value) => value is String ? value : null;

/// One published version of a study unit in one language.
class LanguageVersion {
  const LanguageVersion({this.text, this.html, this.note});

  /// Always the plain text (also the fallback when there is no formatted version).
  final String? text;

  /// The formatted version, already cleaned by the server; null for plain units.
  final String? html;
  final String? note;

  bool get isEmpty => (text == null || text!.isEmpty) && (note == null || note!.isEmpty);
}

class StudyItem {
  const StudyItem({
    required this.id,
    required this.kind,
    required this.sequence,
    this.en,
    this.bn,
    this.questionType,
  });

  /// Reads the `languages` block (the source of truth); falls back to the flat fields of older replies.
  factory StudyItem.fromJson(Map<String, dynamic> json, StudyKind kind) {
    LanguageVersion? version(String language, String textKey, String noteKey) {
      final block = json['languages'];
      LanguageVersion? found;
      if (block is Map<String, dynamic>) {
        final sent = block[language];
        if (sent is Map<String, dynamic>) {
          found = LanguageVersion(
            text: _text(sent['text']),
            html: _text(sent['html']),
            note: _text(sent['note']),
          );
        }
      } else {
        found = LanguageVersion(text: _text(json[textKey]), note: _text(json[noteKey]));
      }
      return found == null || found.isEmpty ? null : found;
    }

    return StudyItem(
      id: json['id'] as String,
      kind: kind,
      sequence: json['sequence'] is int ? json['sequence'] as int : 0,
      en: version('en', 'textEn', 'noteEn'),
      bn: version('bn', 'textBn', 'noteBn'),
      questionType: switch (json['questionType']) {
        'BRIEF' || 'SHORT' || 'BROAD' => json['questionType'] as String,
        _ => null,
      },
    );
  }

  final String id;
  final StudyKind kind;
  final int sequence;

  /// For a question: 'BRIEF', 'SHORT' or 'BROAD'; null when not sorted yet (or not a question).
  final String? questionType;
  final LanguageVersion? en;
  final LanguageVersion? bn;

  LanguageVersion? version(String language) => language == 'bn' ? bn : en;
}

class SectionSummary {
  const SectionSummary({
    required this.id,
    required this.sequence,
    required this.titleEn,
    this.titleBn,
    this.subtitleEn,
    this.subtitleBn,
    this.isSample = false,
    this.availableKinds = const [],
  });

  factory SectionSummary.fromJson(Map<String, dynamic> json) => SectionSummary(
        id: json['id'] as String,
        sequence: json['sequence'] is int ? json['sequence'] as int : 0,
        titleEn: json['titleEn'] as String,
        titleBn: _text(json['titleBn']),
        subtitleEn: _text(json['subtitleEn']),
        subtitleBn: _text(json['subtitleBn']),
        isSample: json['isSample'] == true,
        availableKinds: [
          if (json['availableKinds'] is List)
            for (final entry in json['availableKinds'] as List)
              if (StudyKind.parse(entry) != null) StudyKind.parse(entry)!,
        ],
      );

  final String id;
  final int sequence;
  final List<StudyKind> availableKinds;
  final String titleEn;
  final String? titleBn;
  final String? subtitleEn;
  final String? subtitleBn;
  final bool isSample;

  String title(String language) => pickTitle(titleEn, titleBn, language);
  String? subtitle(String language) {
    if (language == 'bn' && subtitleBn != null && subtitleBn!.isNotEmpty) return subtitleBn;
    return subtitleEn;
  }
}

class SectionDetail {
  const SectionDetail({
    required this.summary,
    required this.bookId,
    required this.items,
    this.previousSectionId,
    this.nextSectionId,
  });

  factory SectionDetail.fromJson(Map<String, dynamic> json) {
    final items = <StudyItem>[];
    final raw = json['items'];
    if (raw is List) {
      for (final entry in raw) {
        if (entry is! Map<String, dynamic>) continue;
        final kind = StudyKind.parse(entry['kind']);
        if (kind == null) continue; // a newer kind than this app knows
        items.add(StudyItem.fromJson(entry, kind));
      }
    }
    return SectionDetail(
      summary: SectionSummary.fromJson(json),
      bookId: _text(json['bookId']) ?? '',
      items: items,
      previousSectionId: _text(json['previousSectionId']),
      nextSectionId: _text(json['nextSectionId']),
    );
  }

  final SectionSummary summary;
  final String bookId;
  final List<StudyItem> items;
  final String? previousSectionId;
  final String? nextSectionId;

  String get id => summary.id;

  List<StudyItem> ofKind(StudyKind kind) {
    final list = items.where((item) => item.kind == kind).toList();
    list.sort((a, b) => a.sequence.compareTo(b.sequence));
    return list;
  }

  /// The kinds that have at least one item, in reading order.
  List<StudyKind> get kindsPresent =>
      [for (final kind in StudyKind.values) if (items.any((item) => item.kind == kind)) kind];
}

/// One section as listed by a study resource (`books/:id/resources/:KIND`): only the items of that kind.
class ResourceSection {
  const ResourceSection({required this.summary, required this.items});

  factory ResourceSection.fromJson(Map<String, dynamic> json, StudyKind kind) {
    final items = <StudyItem>[];
    final raw = json['items'];
    if (raw is List) {
      for (final entry in raw) {
        if (entry is Map<String, dynamic>) items.add(StudyItem.fromJson(entry, kind));
      }
    }
    return ResourceSection(summary: SectionSummary.fromJson(json), items: items);
  }

  final SectionSummary summary;
  final List<StudyItem> items;

  /// The same items as a section, so the reader's item rendering can be reused.
  SectionDetail asSection(String bookId) =>
      SectionDetail(summary: summary, bookId: bookId, items: items);
}
