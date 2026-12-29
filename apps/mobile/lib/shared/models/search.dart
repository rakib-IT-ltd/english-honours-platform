import 'writers.dart';

String? _text(Object? value) => value is String ? value : null;

String _string(Object? value) => value is String ? value : '';

List<T> _list<T>(Object? json, T Function(Map<String, dynamic>) parse) => [
      if (json is List)
        for (final entry in json)
          if (entry is Map<String, dynamic>) parse(entry),
    ];

/// A book found by the search.
class SearchBook {
  const SearchBook({required this.id, required this.titleEn, this.titleBn, this.author});

  factory SearchBook.fromJson(Map<String, dynamic> json) => SearchBook(
        id: _string(json['id']),
        titleEn: _string(json['titleEn']),
        titleBn: _text(json['titleBn']),
        author: _text(json['author']),
      );

  final String id;
  final String titleEn;
  final String? titleBn;
  final String? author;
}

/// A part of a book found by its title.
class SearchSection {
  const SearchSection({
    required this.id,
    required this.bookId,
    required this.titleEn,
    this.titleBn,
    required this.bookTitleEn,
    this.bookTitleBn,
  });

  factory SearchSection.fromJson(Map<String, dynamic> json) => SearchSection(
        id: _string(json['id']),
        bookId: _string(json['bookId']),
        titleEn: _string(json['titleEn']),
        titleBn: _text(json['titleBn']),
        bookTitleEn: _string(json['bookTitleEn']),
        bookTitleBn: _text(json['bookTitleBn']),
      );

  final String id;
  final String bookId;
  final String titleEn;
  final String? titleBn;
  final String bookTitleEn;
  final String? bookTitleBn;
}

/// A study unit found by its words (the question or the answer, a summary, a note...).
class SearchItem {
  const SearchItem({
    required this.itemId,
    required this.kind,
    required this.field,
    required this.snippet,
    required this.sectionId,
    required this.sectionTitleEn,
    this.sectionTitleBn,
    required this.isQuestionBank,
    required this.bookId,
    required this.bookTitleEn,
    this.bookTitleBn,
  });

  factory SearchItem.fromJson(Map<String, dynamic> json) => SearchItem(
        itemId: _string(json['itemId']),
        kind: _string(json['kind']),
        field: json['field'] == 'note' ? 'note' : 'text',
        snippet: _string(json['snippet']),
        sectionId: _string(json['sectionId']),
        sectionTitleEn: _string(json['sectionTitleEn']),
        sectionTitleBn: _text(json['sectionTitleBn']),
        isQuestionBank: json['isQuestionBank'] == true,
        bookId: _string(json['bookId']),
        bookTitleEn: _string(json['bookTitleEn']),
        bookTitleBn: _text(json['bookTitleBn']),
      );

  final String itemId;

  /// The API name of the kind, for example 'SUMMARY' or 'QUESTION_ANSWER'.
  final String kind;

  /// 'text' (the question, the paragraph...) or 'note' (the answer, the meaning...).
  final String field;
  final String snippet;
  final String sectionId;
  final String sectionTitleEn;
  final String? sectionTitleBn;
  final bool isQuestionBank;
  final String bookId;
  final String bookTitleEn;
  final String? bookTitleBn;
}

/// The answer of `GET /search`.
class SearchResults {
  const SearchResults({
    this.books = const [],
    this.sections = const [],
    this.items = const [],
    this.writers = const [],
    this.writerWorks = const [],
  });

  factory SearchResults.fromJson(Map<String, dynamic> json) => SearchResults(
        books: _list(json['books'], SearchBook.fromJson),
        sections: _list(json['sections'], SearchSection.fromJson),
        items: _list(json['items'], SearchItem.fromJson),
        writers: parseSearchWriters(json['writers']),
        writerWorks: parseSearchWriterWorks(json['works']),
      );

  final List<SearchBook> books;
  final List<SearchSection> sections;
  final List<SearchItem> items;

  /// Writer profiles and their works (empty from an older server).
  final List<SearchWriter> writers;
  final List<SearchWriterWork> writerWorks;

  bool get isEmpty =>
      books.isEmpty && sections.isEmpty && items.isEmpty && writers.isEmpty && writerWorks.isEmpty;
}

/// Where the signed-in student left off (`GET /me/study/continue`).
class ContinueReading {
  const ContinueReading({
    required this.bookId,
    required this.bookTitleEn,
    this.bookTitleBn,
    required this.sectionId,
    required this.sectionTitleEn,
    this.sectionTitleBn,
    required this.completedSections,
    required this.totalSections,
    required this.allDone,
  });

  /// Null when nothing was opened yet (`{"current": null}`) or the answer is not understood.
  static ContinueReading? fromJson(Object? json) {
    final current = json is Map<String, dynamic> ? json['current'] : null;
    if (current is! Map<String, dynamic>) return null;
    final bookId = _string(current['bookId']);
    final sectionId = _string(current['sectionId']);
    if (bookId.isEmpty || sectionId.isEmpty) return null;
    int number(Object? value) => value is int ? value : 0;
    return ContinueReading(
      bookId: bookId,
      bookTitleEn: _string(current['bookTitleEn']),
      bookTitleBn: _text(current['bookTitleBn']),
      sectionId: sectionId,
      sectionTitleEn: _string(current['sectionTitleEn']),
      sectionTitleBn: _text(current['sectionTitleBn']),
      completedSections: number(current['completedSections']),
      totalSections: number(current['totalSections']),
      allDone: current['allDone'] == true,
    );
  }

  final String bookId;
  final String bookTitleEn;
  final String? bookTitleBn;
  final String sectionId;
  final String sectionTitleEn;
  final String? sectionTitleBn;
  final int completedSections;
  final int totalSections;
  final bool allDone;
}
