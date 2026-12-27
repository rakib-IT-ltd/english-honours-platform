import 'dart:async';

import 'dart:typed_data';

import 'package:flutter/foundation.dart';

import '../../core/network/api_client.dart';
import '../models/academic.dart';
import '../models/me.dart';
import '../models/my_study.dart';
import '../models/search.dart';
import 'app_settings.dart';
import 'auth_service.dart';
import 'study_repository.dart';

enum AccountStatus { signedOut, loading, ready, failed }

/// Who is signed in and what the API knows about them (`/me`). Public study reading never needs
/// this; it only adds the account tab, the saved course and (in later slices) saved progress.
class AccountController extends ChangeNotifier {
  AccountController({
    required this.auth,
    required ApiClient api,
    required StudyRepository repository,
    required AppSettings settings,
  })  : _api = api,
        _repository = repository,
        _settings = settings,
        _status = auth.currentUser == null ? AccountStatus.signedOut : AccountStatus.loading,
        _user = auth.currentUser {
    _subscription = auth.userChanges.listen(_onUser);
  }

  final AuthService auth;
  final ApiClient _api;
  final StudyRepository _repository;
  final AppSettings _settings;

  StreamSubscription<SignedInUser?>? _subscription;
  AccountStatus _status;
  SignedInUser? _user;
  Me? _me;
  String? _pendingName;

  AccountStatus get status => _status;
  SignedInUser? get user => _user;
  Me? get me => _me;
  bool get signedIn => _user != null;

  Future<void> _onUser(SignedInUser? user) async {
    _user = user;
    _me = null;
    _photo = null;
    _photoVersion = null;
    if (user == null) {
      _status = AccountStatus.signedOut;
      notifyListeners();
      return;
    }
    _status = AccountStatus.loading;
    notifyListeners();
    await refresh();
  }

  Future<String> _token() async {
    final token = await auth.idToken();
    if (token == null) throw const ApiException(ApiFailure.unauthorized);
    return token;
  }

  /// Loads (or reloads) the student's account from the API.
  Future<void> refresh() async {
    final user = _user;
    if (user == null) return;
    try {
      final token = await _token();
      var me = _parseMe(await _api.getJson('me', token: token));
      final name = _pendingName;
      _pendingName = null;
      if (name != null && name.trim().isNotEmpty && (me.displayName ?? '').isEmpty) {
        try {
          me = _parseMe(
            await _api.sendJson('PATCH', 'me', body: {'displayName': name.trim()}, token: token),
          );
        } catch (_) {
          // the name can be added later from the account tab
        }
      }
      if (_user?.uid != user.uid) return; // signed out (or switched) while loading
      _me = me;
      _status = AccountStatus.ready;
      notifyListeners();
      await _adoptProfileCourse(me);
    } catch (_) {
      if (_user?.uid != user.uid) return;
      _status = AccountStatus.failed;
      notifyListeners();
    }
  }

  static Me _parseMe(Object? json) {
    if (json is! Map<String, dynamic>) throw const ApiException(ApiFailure.server);
    return Me.fromJson(json);
  }

  /// Changes the display name. Throws [ApiException] when the server refuses or cannot be reached.
  Future<void> updateName(String name) async {
    final json = await _api.sendJson(
      'PATCH',
      'me',
      body: {'displayName': name.trim().isEmpty ? null : name.trim()},
      token: await _token(),
    );
    _me = _parseMe(json);
    notifyListeners();
  }

  /// Saves the optional personal and study details. An empty text clears that detail.
  /// Throws [ApiException] when the server refuses (for example a malformed phone number).
  Future<void> updateDetails({
    required String phone,
    required String collegeName,
    required String sessionLabel,
    required String rollNumber,
    required String registrationNumber,
  }) async {
    String? clean(String value) => value.trim().isEmpty ? null : value.trim();
    final json = await _api.sendJson(
      'PATCH',
      'me',
      body: {
        'phone': clean(phone),
        'collegeName': clean(collegeName),
        'sessionLabel': clean(sessionLabel),
        'rollNumber': clean(rollNumber),
        'registrationNumber': clean(registrationNumber),
      },
      token: await _token(),
    );
    _me = _parseMe(json);
    notifyListeners();
  }

  Uint8List? _photo;
  String? _photoVersion;

  /// The profile photo, or null when there is none (or it cannot be read now). A photo already
  /// read is kept until the server says it changed.
  Future<Uint8List?> loadPhoto() async {
    final me = _me;
    if (me == null || !me.hasPhoto) return null;
    if (_photo != null && _photoVersion == me.photoUpdatedAt) return _photo;
    try {
      final bytes = await _api.getBytes('me/photo', token: await _token());
      _photo = bytes;
      _photoVersion = me.photoUpdatedAt;
      return bytes;
    } catch (_) {
      return null;
    }
  }

  /// Saves a new profile photo (a JPEG, PNG or WebP picture of at most 400 KB).
  /// Throws [ApiException] when the server refuses it.
  Future<void> savePhoto(Uint8List bytes, String contentType) async {
    final json = await _api.putBytes(
      'me/photo',
      bytes,
      contentType: contentType,
      token: await _token(),
    );
    _photo = bytes;
    _me = _parseMe(json);
    _photoVersion = _me?.photoUpdatedAt;
    notifyListeners();
  }

  Future<void> removePhoto() async {
    final json = await _api.sendJson('DELETE', 'me/photo', token: await _token());
    _photo = null;
    _photoVersion = null;
    _me = _parseMe(json);
    notifyListeners();
  }

  /// Saves the course in the profile and as the course shown in the Study tab.
  Future<void> saveCourse(CourseChoice choice) async {
    final json = await _api.sendJson(
      'PUT',
      'me/profile',
      body: {
        'universityId': choice.university.id,
        'academicProgramId': choice.program.id,
        'academicLevelId': choice.level.id,
      },
      token: await _token(),
    );
    _me = _parseMe(json);
    await _settings.setCourse(choice);
    notifyListeners();
  }

  /// A course saved in the profile (for example on another phone) becomes this phone's course.
  Future<void> _adoptProfileCourse(Me me) async {
    final profile = me.profile;
    if (profile == null) return;
    final current = _settings.course;
    if (current != null &&
        current.university.id == profile.universityId &&
        current.program.id == profile.academicProgramId &&
        current.level.id == profile.academicLevelId) {
      return;
    }
    try {
      final university = _find((await _repository.universities()).items, profile.universityId);
      final program = _find((await _repository.programs(profile.universityId)).items, profile.academicProgramId);
      final level = _find((await _repository.levels(profile.academicProgramId)).items, profile.academicLevelId);
      if (university == null || program == null || level == null) return;
      await _settings.setCourse(CourseChoice(university: university, program: program, level: level));
    } catch (_) {
      // not critical: the student can pick the course again
    }
  }

  static Named? _find(List<Named> items, String id) {
    for (final item in items) {
      if (item.id == id) return item;
    }
    return null;
  }

  /// The student's progress, bookmarks and notes for one book.
  Future<MyStudy> loadMyStudy(String bookId) async =>
      MyStudy.fromJson(await _api.getJson('me/study/books/$bookId', token: await _token()));

  /// Where the student left off, across all books; null before anything was opened.
  Future<ContinueReading?> loadContinue() async =>
      ContinueReading.fromJson(await _api.getJson('me/study/continue', token: await _token()));

  Future<void> setProgress(String sectionId, bool completed) async {
    await _api.sendJson(
      'PUT',
      'me/study/sections/$sectionId/progress',
      body: {'completed': completed},
      token: await _token(),
    );
  }

  Future<void> setBookmark(String sectionId, bool on) async {
    await _api.sendJson(on ? 'PUT' : 'DELETE', 'me/study/sections/$sectionId/bookmark',
        token: await _token());
  }

  Future<void> saveNote(String sectionId, String body) async {
    await _api.sendJson('PUT', 'me/study/sections/$sectionId/note',
        body: {'body': body}, token: await _token());
  }

  Future<void> deleteNote(String sectionId) async {
    await _api.sendJson('DELETE', 'me/study/sections/$sectionId/note', token: await _token());
  }

  Future<void> signInWithEmail(String email, String password) =>
      auth.signInWithEmail(email, password);

  Future<void> register(String email, String password, {String? name}) async {
    _pendingName = name;
    try {
      await auth.register(email, password);
    } catch (_) {
      _pendingName = null;
      rethrow;
    }
  }

  /// Returns true when Google created a new account.
  Future<bool> signInWithGoogle() => auth.signInWithGoogle();

  Future<void> sendPasswordReset(String email) => auth.sendPasswordReset(email);

  Future<void> signOut() => auth.signOut();

  @override
  void dispose() {
    _subscription?.cancel();
    super.dispose();
  }
}
