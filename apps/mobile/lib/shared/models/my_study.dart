/// The signed-in student's progress, bookmarks and notes for one book (`GET /me/study/books/:id`).
class MyStudy {
  const MyStudy({
    this.completed = const {},
    this.lastSectionId,
    this.bookmarked = const {},
    this.notes = const {},
  });

  factory MyStudy.fromJson(Object? json) {
    if (json is! Map<String, dynamic>) return const MyStudy();
    Set<String> ids(Object? value) =>
        value is List ? {for (final entry in value) if (entry is String) entry} : <String>{};
    final notes = <String, String>{};
    final raw = json['notes'];
    if (raw is List) {
      for (final entry in raw) {
        if (entry is Map<String, dynamic> &&
            entry['sectionId'] is String &&
            entry['body'] is String) {
          notes[entry['sectionId'] as String] = entry['body'] as String;
        }
      }
    }
    return MyStudy(
      completed: ids(json['completedSectionIds']),
      lastSectionId: json['lastSectionId'] is String ? json['lastSectionId'] as String : null,
      bookmarked: ids(json['bookmarkedSectionIds']),
      notes: notes,
    );
  }

  final Set<String> completed;
  final String? lastSectionId;
  final Set<String> bookmarked;

  /// Section id -> the student's note text.
  final Map<String, String> notes;

  MyStudy copyWith({
    Set<String>? completed,
    String? lastSectionId,
    Set<String>? bookmarked,
    Map<String, String>? notes,
  }) =>
      MyStudy(
        completed: completed ?? this.completed,
        lastSectionId: lastSectionId ?? this.lastSectionId,
        bookmarked: bookmarked ?? this.bookmarked,
        notes: notes ?? this.notes,
      );
}
