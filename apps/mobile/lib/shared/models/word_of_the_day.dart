/// One published vocabulary entry, the same for everybody all day (`GET study/word-of-the-day`).
class WordOfTheDay {
  const WordOfTheDay({
    required this.word,
    this.meaningBn,
    this.noteEn,
    this.exampleEn,
    required this.bookTitleEn,
    this.bookTitleBn,
  });

  /// Null when no vocabulary has been published yet (`{"word": null}`) or the answer is not
  /// understood.
  static WordOfTheDay? fromJson(Object? json) {
    final entry = json is Map<String, dynamic> ? json['word'] : null;
    if (entry is! Map<String, dynamic>) return null;
    final word = entry['word'];
    if (word is! String || word.trim().isEmpty) return null;
    String? text(Object? value) => value is String && value.trim().isNotEmpty ? value : null;
    return WordOfTheDay(
      word: word,
      meaningBn: text(entry['meaningBn']),
      noteEn: text(entry['noteEn']),
      exampleEn: text(entry['exampleEn']),
      bookTitleEn: text(entry['bookTitleEn']) ?? '',
      bookTitleBn: text(entry['bookTitleBn']),
    );
  }

  final String word;
  final String? meaningBn;
  final String? noteEn;

  /// An example sentence, when one was written.
  final String? exampleEn;
  final String bookTitleEn;
  final String? bookTitleBn;
}
