String? _text(Object? value) => value is String && value.trim().isNotEmpty ? value : null;

String _string(Object? value) => value is String ? value : '';

int? _int(Object? value) => value is int ? value : null;

List<String> _strings(Object? json) => [
      if (json is List)
        for (final entry in json)
          if (entry is String) entry,
    ];

List<T> _list<T>(Object? json, T Function(Map<String, dynamic>) parse) => [
      if (json is List)
        for (final entry in json)
          if (entry is Map<String, dynamic>) parse(entry),
    ];

/// A picture of a writer. The server sends a picture only when its caption, description, source and
/// licence are all recorded and the licence was checked, so every field needed for the credit is here.
class WriterImage {
  const WriterImage({
    required this.id,
    required this.path,
    required this.caption,
    this.altText,
    this.sectionKey,
    required this.isPrimary,
    required this.inGallery,
    this.sourceName,
    this.creator,
    this.licence,
  });

  factory WriterImage.fromJson(Map<String, dynamic> json) => WriterImage(
        id: _string(json['id']),
        path: _string(json['path']),
        caption: _string(json['caption']),
        altText: _text(json['altText']),
        sectionKey: _text(json['sectionKey']),
        isPrimary: json['isPrimary'] == true,
        inGallery: json['inGallery'] == true,
        sourceName: _text(json['sourceName']),
        creator: _text(json['creator']),
        licence: _text(json['licence']),
      );

  final String id;
  final String path;
  final String caption;
  final String? altText;
  final String? sectionKey;
  final bool isPrimary;
  final bool inGallery;
  final String? sourceName;
  final String? creator;
  final String? licence;

  /// "Creator. Source: X. Licence: Y." (parts that are not recorded are left out).
  String get credit {
    final parts = [
      if (creator != null) '$creator.',
      if (sourceName != null) 'Source: $sourceName.',
      if (licence != null) 'Licence: $licence.',
    ];
    return parts.join(' ');
  }
}

/// One writer in the library list.
class WriterCard {
  const WriterCard({
    required this.slug,
    required this.name,
    this.birthYear,
    this.deathYear,
    this.birthLabel,
    this.deathLabel,
    required this.nationality,
    required this.occupation,
    required this.intro,
    this.periods = const [],
    this.categories = const [],
    this.portrait,
  });

  factory WriterCard.fromJson(Map<String, dynamic> json) => WriterCard(
        slug: _string(json['slug']),
        name: _string(json['name']),
        birthYear: _int(json['birthYear']),
        deathYear: _int(json['deathYear']),
        birthLabel: _text(json['birthLabel']),
        deathLabel: _text(json['deathLabel']),
        nationality: _string(json['nationality']),
        occupation: _string(json['occupation']),
        intro: _string(json['intro']),
        periods: _strings(json['periods']),
        categories: _strings(json['categories']),
        portrait: json['portrait'] is Map<String, dynamic>
            ? WriterImage.fromJson(json['portrait'] as Map<String, dynamic>)
            : null,
      );

  final String slug;
  final String name;
  final int? birthYear;
  final int? deathYear;
  final String? birthLabel;
  final String? deathLabel;
  final String nationality;
  final String occupation;
  final String intro;
  final List<String> periods;
  final List<String> categories;
  final WriterImage? portrait;

  String get lifeSpan => lifeSpanOf(birthYear, birthLabel, deathYear, deathLabel);
}

/// "1564–1616" (or a written label such as "c. 1564") for a writer's dates; empty when none are known.
String lifeSpanOf(int? birth, String? birthLabel, int? death, String? deathLabel) {
  final from = birthLabel ?? (birth == null ? null : '$birth');
  final to = deathLabel ?? (death == null ? null : '$death');
  if (from == null && to == null) return '';
  if (to == null) return 'born $from';
  if (from == null) return 'died $to';
  return '$from–$to';
}

/// The answer of `GET /writers`.
class WriterLibrary {
  const WriterLibrary({this.writers = const []});

  factory WriterLibrary.fromJson(Map<String, dynamic> json) =>
      WriterLibrary(writers: _list(json['writers'], WriterCard.fromJson));

  final List<WriterCard> writers;
}

/// A heading and its text (`html` is formatted text; `text` is the plain fallback).
class WriterSectionText {
  const WriterSectionText({required this.key, this.html, required this.text});

  factory WriterSectionText.fromJson(Map<String, dynamic> json) => WriterSectionText(
        key: _string(json['key']),
        html: _text(json['html']),
        text: _string(json['text']),
      );

  final String key;
  final String? html;
  final String text;
}

/// A work in a writer's list of works (and the head of the work page).
class WriterWorkSummary {
  const WriterWorkSummary({
    required this.slug,
    required this.title,
    required this.genre,
    this.publicationInfo,
    required this.certainty,
    this.summary,
    this.bookId,
  });

  factory WriterWorkSummary.fromJson(Map<String, dynamic> json) => WriterWorkSummary(
        slug: _string(json['slug']),
        title: _string(json['title']),
        genre: _string(json['genre']),
        publicationInfo: _text(json['publicationInfo']),
        certainty: _string(json['certainty']),
        summary: _text(json['summary']),
        bookId: _text(json['bookId']),
      );

  final String slug;
  final String title;
  final String genre;
  final String? publicationInfo;

  /// ESTABLISHED, APPROXIMATE, TRADITIONAL or DISPUTED: how sure the date is.
  final String certainty;
  final String? summary;

  /// The library book that carries this text, when there is one.
  final String? bookId;
}

class WriterTimelineEvent {
  const WriterTimelineEvent({required this.yearLabel, required this.text, required this.certainty});

  factory WriterTimelineEvent.fromJson(Map<String, dynamic> json) => WriterTimelineEvent(
        yearLabel: _string(json['yearLabel']),
        text: _string(json['text']),
        certainty: _string(json['certainty']),
      );

  final String yearLabel;
  final String text;
  final String certainty;
}

class WriterReference {
  const WriterReference({required this.citation, this.url});

  factory WriterReference.fromJson(Map<String, dynamic> json) =>
      WriterReference(citation: _string(json['citation']), url: _text(json['url']));

  final String citation;
  final String? url;
}

class WriterExamQuestion {
  const WriterExamQuestion({
    required this.type,
    required this.question,
    this.answerNotes,
    required this.sourceVerified,
    this.sourceNote,
  });

  factory WriterExamQuestion.fromJson(Map<String, dynamic> json) => WriterExamQuestion(
        type: _string(json['type']),
        question: _string(json['question']),
        answerNotes: _text(json['answerNotes']),
        sourceVerified: json['sourceVerified'] == true,
        sourceNote: _text(json['sourceNote']),
      );

  final String type;
  final String question;
  final String? answerNotes;

  /// Only a question whose source was checked may be called a previous examination question.
  final bool sourceVerified;
  final String? sourceNote;
}

/// The answer of `GET /writers/:slug`.
class WriterProfile {
  const WriterProfile({
    required this.slug,
    required this.name,
    required this.fullName,
    this.birthYear,
    this.deathYear,
    this.birthLabel,
    this.deathLabel,
    required this.nationality,
    required this.occupation,
    this.periods = const [],
    this.categories = const [],
    this.sections = const [],
    this.images = const [],
    this.works = const [],
    this.timeline = const [],
    this.references = const [],
    this.examQuestions = const [],
  });

  factory WriterProfile.fromJson(Map<String, dynamic> json) => WriterProfile(
        slug: _string(json['slug']),
        name: _string(json['name']),
        fullName: _string(json['fullName']),
        birthYear: _int(json['birthYear']),
        deathYear: _int(json['deathYear']),
        birthLabel: _text(json['birthLabel']),
        deathLabel: _text(json['deathLabel']),
        nationality: _string(json['nationality']),
        occupation: _string(json['occupation']),
        periods: _strings(json['periods']),
        categories: _strings(json['categories']),
        sections: _list(json['sections'], WriterSectionText.fromJson),
        images: _list(json['images'], WriterImage.fromJson),
        works: _list(json['works'], WriterWorkSummary.fromJson),
        timeline: _list(json['timeline'], WriterTimelineEvent.fromJson),
        references: _list(json['references'], WriterReference.fromJson),
        examQuestions: _list(json['examQuestions'], WriterExamQuestion.fromJson),
      );

  final String slug;
  final String name;
  final String fullName;
  final int? birthYear;
  final int? deathYear;
  final String? birthLabel;
  final String? deathLabel;
  final String nationality;
  final String occupation;
  final List<String> periods;
  final List<String> categories;
  final List<WriterSectionText> sections;
  final List<WriterImage> images;
  final List<WriterWorkSummary> works;
  final List<WriterTimelineEvent> timeline;
  final List<WriterReference> references;
  final List<WriterExamQuestion> examQuestions;

  String get lifeSpan => lifeSpanOf(birthYear, birthLabel, deathYear, deathLabel);

  WriterImage? get portrait {
    for (final image in images) {
      if (image.isPrimary) return image;
    }
    return null;
  }
}

/// The answer of `GET /writers/:slug/works/:work`.
class WriterWork {
  const WriterWork({
    required this.head,
    required this.writerSlug,
    required this.writerName,
    this.sections = const [],
  });

  factory WriterWork.fromJson(Map<String, dynamic> json) {
    final writer = json['writer'] is Map<String, dynamic>
        ? json['writer'] as Map<String, dynamic>
        : const <String, dynamic>{};
    return WriterWork(
      head: WriterWorkSummary.fromJson(json),
      writerSlug: _string(writer['slug']),
      writerName: _string(writer['name']),
      sections: _list(json['sections'], WriterSectionText.fromJson),
    );
  }

  final WriterWorkSummary head;
  final String writerSlug;
  final String writerName;
  final List<WriterSectionText> sections;
}

/// A writer found by the search.
class SearchWriter {
  const SearchWriter({
    required this.slug,
    required this.name,
    required this.nationality,
    required this.occupation,
  });

  factory SearchWriter.fromJson(Map<String, dynamic> json) => SearchWriter(
        slug: _string(json['slug']),
        name: _string(json['name']),
        nationality: _string(json['nationality']),
        occupation: _string(json['occupation']),
      );

  final String slug;
  final String name;
  final String nationality;
  final String occupation;
}

/// A work of a writer found by the search.
class SearchWriterWork {
  const SearchWriterWork({
    required this.slug,
    required this.title,
    required this.genre,
    required this.writerSlug,
    required this.writerName,
  });

  factory SearchWriterWork.fromJson(Map<String, dynamic> json) => SearchWriterWork(
        slug: _string(json['slug']),
        title: _string(json['title']),
        genre: _string(json['genre']),
        writerSlug: _string(json['writerSlug']),
        writerName: _string(json['writerName']),
      );

  final String slug;
  final String title;
  final String genre;
  final String writerSlug;
  final String writerName;
}

List<SearchWriter> parseSearchWriters(Object? json) => _list(json, SearchWriter.fromJson);

List<SearchWriterWork> parseSearchWriterWorks(Object? json) => _list(json, SearchWriterWork.fromJson);
