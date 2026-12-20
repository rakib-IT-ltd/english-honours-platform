String? _text(Object? value) => value is String ? value : null;

num? _number(Object? value) => value is num ? value : null;

/// A university, program or level: they all have an id, an English name and an optional Bangla name.
class Named {
  const Named({
    required this.id,
    required this.nameEn,
    this.nameBn,
    this.code,
    this.sequence,
    this.departmentId,
  });

  factory Named.fromJson(Map<String, dynamic> json) => Named(
        id: json['id'] as String,
        nameEn: json['nameEn'] as String,
        nameBn: _text(json['nameBn']),
        code: _text(json['code']),
        sequence: json['sequence'] is int ? json['sequence'] as int : null,
        departmentId: _text(json['departmentId']),
      );

  final String id;
  final String nameEn;
  final String? nameBn;
  final String? code;
  final int? sequence;

  /// Only programs have this: the department they belong to.
  final String? departmentId;

  String name(String language) => pickTitle(nameEn, nameBn, language);

  Map<String, Object?> toJson() => {
        'id': id,
        'nameEn': nameEn,
        'nameBn': nameBn,
        'code': code,
        'sequence': sequence,
      };

  /// Two entries are the same when they have the same id (so a drop-down can match a saved choice).
  @override
  bool operator ==(Object other) => other is Named && other.id == id;

  @override
  int get hashCode => id.hashCode;
}

/// Bangla when asked for and available, otherwise English.
String pickTitle(String english, String? bangla, String language) {
  if (language == 'bn' && bangla != null && bangla.trim().isNotEmpty) {
    return bangla;
  }
  return english;
}

class Syllabus {
  const Syllabus({
    required this.id,
    required this.versionLabel,
    required this.verified,
    this.academicSessionId,
  });

  factory Syllabus.fromJson(Map<String, dynamic> json) => Syllabus(
        id: json['id'] as String,
        versionLabel: _text(json['versionLabel']) ?? '',
        verified: json['verificationStatus'] == 'VERIFIED',
        academicSessionId: _text(json['academicSessionId']),
      );

  final String id;
  final String versionLabel;

  /// True only when the API says the syllabus was checked against an official document.
  final bool verified;

  /// The academic session (for example 2022-23) this syllabus belongs to.
  final String? academicSessionId;
}

class Course {
  const Course({
    required this.id,
    required this.code,
    required this.titleEn,
    this.titleBn,
    this.credits,
    this.marks,
    this.classHours,
    this.sequence = 0,
  });

  factory Course.fromJson(Map<String, dynamic> json) => Course(
        id: json['id'] as String,
        code: _text(json['code']) ?? '',
        titleEn: json['titleEn'] as String,
        titleBn: _text(json['titleBn']),
        credits: _number(json['credits']),
        marks: _number(json['marks']),
        classHours: _number(json['classHours']),
        sequence: json['sequence'] is int ? json['sequence'] as int : 0,
      );

  final String id;
  final String code;
  final String titleEn;
  final String? titleBn;
  final num? credits;
  final num? marks;
  final num? classHours;
  final int sequence;

  String title(String language) => pickTitle(titleEn, titleBn, language);
}

class Book {
  const Book({
    required this.id,
    required this.courseId,
    required this.titleEn,
    this.titleBn,
    this.author,
    this.genre,
    this.publisher,
    this.sequence = 0,
  });

  factory Book.fromJson(Map<String, dynamic> json) => Book(
        id: json['id'] as String,
        courseId: _text(json['courseId']) ?? '',
        titleEn: json['titleEn'] as String,
        titleBn: _text(json['titleBn']),
        author: _text(json['author']),
        genre: _text(json['genre']),
        publisher: _text(json['publisher']),
        sequence: json['sequence'] is int ? json['sequence'] as int : 0,
      );

  final String id;
  final String courseId;
  final String titleEn;
  final String? titleBn;
  final String? author;
  final String? genre;
  final String? publisher;
  final int sequence;

  String title(String language) => pickTitle(titleEn, titleBn, language);
}

/// The extra facts the website shows on a book's own page.
class BookDetail {
  const BookDetail({
    this.publisher,
    this.edition,
    this.publicationYear,
    this.description,
    this.courseCode,
    this.courseTitleEn,
    this.courseTitleBn,
  });

  factory BookDetail.fromJson(Map<String, dynamic> json) => BookDetail(
        publisher: _text(json['publisher']),
        edition: _text(json['edition']),
        publicationYear: json['publicationYear'] is int ? json['publicationYear'] as int : null,
        description: _text(json['description']),
        courseCode: json['course'] is Map<String, dynamic> ? _text((json['course'] as Map<String, dynamic>)['code']) : null,
        courseTitleEn: json['course'] is Map<String, dynamic> ? _text((json['course'] as Map<String, dynamic>)['titleEn']) : null,
        courseTitleBn: json['course'] is Map<String, dynamic> ? _text((json['course'] as Map<String, dynamic>)['titleBn']) : null,
      );

  final String? courseCode;
  final String? courseTitleEn;
  final String? courseTitleBn;
  final String? publisher;
  final String? edition;
  final int? publicationYear;
  final String? description;
}
