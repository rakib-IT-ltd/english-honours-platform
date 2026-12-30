import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import '../../core/network/api_client.dart';
import '../models/academic.dart';
import '../models/search.dart';
import '../models/study.dart';
import '../models/word_of_the_day.dart';
import '../models/writers.dart';
import 'section_cache.dart';

/// A section and whether it came from the copy saved on the device (the server was unreachable).
class SectionResult {
  const SectionResult(this.section, {required this.offline});

  final SectionDetail section;
  final bool offline;
}

/// A list and whether it came from the copy saved on the device.
class ListResult<T> {
  const ListResult(this.items, {required this.offline});

  final List<T> items;
  final bool offline;
}

/// Everything the study screens read from the public API. Lists are saved after each successful read
/// and used when there is no connection; a section that is no longer published is deleted from the
/// device and reported as [ApiFailure.notFound].
class StudyRepository {
  StudyRepository(this._api, this._prefs) : _cache = SectionCache(_prefs);

  final ApiClient _api;
  final SharedPreferences _prefs;
  final SectionCache _cache;

  static String _listKey(String path, Map<String, String>? query) {
    final sorted = (query?.entries.toList() ?? [])
      ..sort((a, b) => a.key.compareTo(b.key));
    final tail = sorted.map((e) => '${e.key}=${e.value}').join('&');
    return 'ehp.list.v1:$path?$tail';
  }

  Future<ListResult<T>> _list<T>(
    String path,
    T Function(Map<String, dynamic>) parse, {
    Map<String, String>? query,
  }) async {
    final key = _listKey(path, query);
    try {
      final json = await _api.getJson(path, query: query);
      final items = _parseList(json, parse);
      await _prefs.setString(key, jsonEncode(json));
      return ListResult(items, offline: false);
    } on ApiException catch (error) {
      if (error.failure == ApiFailure.offline) {
        final saved = _prefs.getString(key);
        if (saved != null) {
          try {
            return ListResult(_parseList(jsonDecode(saved), parse), offline: true);
          } catch (_) {
            // damaged copy: report the original problem
          }
        }
      }
      rethrow;
    }
  }

  static List<T> _parseList<T>(Object? json, T Function(Map<String, dynamic>) parse) {
    if (json is! List) throw const ApiException(ApiFailure.server);
    return [
      for (final entry in json)
        if (entry is Map<String, dynamic>) parse(entry),
    ];
  }

  /// Searches the published books, parts and study material. Needs a connection (never saved).
  Future<SearchResults> search(String query) async {
    final json = await _api.getJson('search', query: {'q': query});
    if (json is! Map<String, dynamic>) throw const ApiException(ApiFailure.server);
    return SearchResults.fromJson(json);
  }

  /// The published writers, optionally filtered. Needs a connection (never saved).
  Future<WriterLibrary> writers({String q = '', String period = '', String category = ''}) async {
    final query = {
      if (q.isNotEmpty) 'q': q,
      if (period.isNotEmpty) 'period': period,
      if (category.isNotEmpty) 'category': category,
    };
    final json = await _api.getJson('writers', query: query.isEmpty ? null : query);
    if (json is! Map<String, dynamic>) throw const ApiException(ApiFailure.server);
    return WriterLibrary.fromJson(json);
  }

  Future<WriterProfile> writer(String slug) async {
    final json = await _api.getJson('writers/${Uri.encodeComponent(slug)}');
    if (json is! Map<String, dynamic>) throw const ApiException(ApiFailure.server);
    return WriterProfile.fromJson(json);
  }

  Future<WriterWork> writerWork(String writerSlug, String workSlug) async {
    final json = await _api
        .getJson('writers/${Uri.encodeComponent(writerSlug)}/works/${Uri.encodeComponent(workSlug)}');
    if (json is! Map<String, dynamic>) throw const ApiException(ApiFailure.server);
    return WriterWork.fromJson(json);
  }

  /// Today's word; null until a vocabulary entry has been published. Needs a connection.
  Future<WordOfTheDay?> wordOfTheDay() async =>
      WordOfTheDay.fromJson(await _api.getJson('study/word-of-the-day'));

  Future<ListResult<Named>> universities() => _list('universities', Named.fromJson);

  /// [programmeType] ("HONOURS" or "MASTERS") keeps only the programs of that kind.
  Future<ListResult<Named>> programs(String universityId, {String? programmeType}) => _list(
        'academic-programs',
        Named.fromJson,
        query: {'universityId': universityId, if (programmeType != null) 'programmeType': programmeType},
      );

  Future<ListResult<Named>> levels(String programId) =>
      _list('academic-levels', Named.fromJson, query: {'academicProgramId': programId});

  /// The departments of a university (the website shows the program's department). Best effort.
  Future<List<Named>> departments(String universityId) async {
    try {
      return (await _list('departments', Named.fromJson, query: {'universityId': universityId})).items;
    } on ApiException {
      return const [];
    }
  }

  /// The label of an academic session, for example "2022-23". Best effort: null when unavailable.
  Future<String?> sessionLabel(String sessionId) async {
    try {
      final json = await _api.getJson('academic-sessions/$sessionId');
      return json is Map<String, dynamic> && json['label'] is String ? json['label'] as String : null;
    } on ApiException {
      return null;
    }
  }

  /// The current syllabus version for the choice, or null when there is none.
  Future<Syllabus?> currentSyllabus({
    required String universityId,
    required String programId,
    required String levelId,
  }) async {
    final result = await _list(
      'syllabuses',
      Syllabus.fromJson,
      query: {
        'universityId': universityId,
        'academicProgramId': programId,
        'academicLevelId': levelId,
        'isCurrent': 'true',
      },
    );
    return result.items.isEmpty ? null : result.items.first;
  }

  Future<ListResult<Course>> courses(String syllabusId) =>
      _list('courses', Course.fromJson, query: {'syllabusId': syllabusId});

  Future<ListResult<Book>> books(String syllabusId) =>
      _list('books', Book.fromJson, query: {'syllabusId': syllabusId});

  /// Publisher, edition, year and description of one book. Best effort: null when they cannot be
  /// read (the book screen then shows what it already knows).
  Future<BookDetail?> bookDetail(String bookId) async {
    try {
      final json = await _api.getJson('books/$bookId');
      return json is Map<String, dynamic> ? BookDetail.fromJson(json) : null;
    } on ApiException {
      return null;
    }
  }

  Future<ListResult<SectionSummary>> sections(String bookId) =>
      _list('books/$bookId/sections', SectionSummary.fromJson);

  /// The sections of a book that have material of one kind, with that material.
  Future<ListResult<ResourceSection>> resources(String bookId, StudyKind kind) => _list(
        'books/$bookId/resources/${kind.apiName}',
        (json) => ResourceSection.fromJson(json, kind),
      );

  /// One published section: from the server when possible (and saved), else the saved copy.
  Future<SectionResult> loadSection(String id) async {
    try {
      final json = await _api.getJson('sections/$id');
      if (json is! Map<String, dynamic>) throw const ApiException(ApiFailure.server);
      final section = SectionDetail.fromJson(json); // parse first: never save what cannot be read
      await _cache.save(json);
      return SectionResult(section, offline: false);
    } on ApiException catch (error) {
      if (error.failure == ApiFailure.notFound) {
        await _cache.forget([id]);
      } else if (error.failure == ApiFailure.offline) {
        final saved = _cache.read(id);
        if (saved != null) {
          return SectionResult(SectionDetail.fromJson(saved), offline: true);
        }
      }
      rethrow;
    }
  }

  /// The saved copy of a section, shown while the server is asked (null if none).
  SectionDetail? savedSection(String id) {
    final saved = _cache.read(id);
    return saved == null ? null : SectionDetail.fromJson(saved);
  }

  /// Asks the server which saved sections of a book are no longer published and deletes them from
  /// the device. Does nothing when nothing of the book is saved, and never fails the screen.
  Future<void> syncBook(String bookId) async {
    final known = _cache.idsOfBook(bookId);
    if (known.isEmpty) return;
    try {
      final json = await _api.getJson(
        'sync/books/$bookId/manifest',
        query: {'known': known.join(',')},
      );
      if (json is Map<String, dynamic> && json['removed'] is List) {
        await _cache.forget((json['removed'] as List).whereType<String>());
      }
    } on ApiException catch (error) {
      if (error.failure == ApiFailure.notFound) await _cache.forget(known); // the book is gone
    }
  }
}
