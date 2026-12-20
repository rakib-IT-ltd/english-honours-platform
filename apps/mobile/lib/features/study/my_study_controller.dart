import 'package:flutter/foundation.dart';

import '../../shared/models/my_study.dart';
import '../../shared/services/account_controller.dart';

/// Progress, bookmarks and notes of one book for the signed-in student. When nobody is signed in the
/// data stays empty and [canSave] is false (the screens then offer sign-in). Changes are sent to the
/// server first and shown only when it accepted them.
class MyStudyController extends ChangeNotifier {
  MyStudyController(this._account, this.bookId) {
    _account.addListener(_onAccount);
  }

  final AccountController _account;
  final String bookId;

  MyStudy data = const MyStudy();
  bool failed = false;

  /// True once this student's data has been read from the server.
  bool loaded = false;
  bool _disposed = false;
  String? _loadedFor;

  bool get canSave => _account.signedIn;

  void _notify() {
    if (!_disposed) notifyListeners();
  }

  void _onAccount() {
    final user = _account.user;
    if (user == null) {
      _loadedFor = null;
      loaded = false;
      data = const MyStudy();
      _notify();
    } else if (_loadedFor != user.uid) {
      load();
    }
  }

  Future<void> load() async {
    final user = _account.user;
    if (user == null) return;
    _loadedFor = user.uid;
    try {
      final loaded = await _account.loadMyStudy(bookId);
      if (_account.user?.uid != user.uid) return;
      data = loaded;
      failed = false;
      loaded = true;
    } catch (_) {
      failed = true;
    }
    _notify();
  }

  /// Records that a section was opened. Failures are silent: reading goes on without it.
  Future<void> markOpened(String sectionId) async {
    if (!canSave) return;
    try {
      await _account.setProgress(sectionId, data.completed.contains(sectionId));
      data = data.copyWith(lastSectionId: sectionId);
      _notify();
    } catch (_) {}
  }

  /// These throw when the server refuses or cannot be reached; the caller shows the error.
  Future<void> setCompleted(String sectionId, bool completed) async {
    await _account.setProgress(sectionId, completed);
    final next = {...data.completed};
    completed ? next.add(sectionId) : next.remove(sectionId);
    data = data.copyWith(completed: next, lastSectionId: sectionId);
    _notify();
  }

  Future<void> setBookmarked(String sectionId, bool on) async {
    await _account.setBookmark(sectionId, on);
    final next = {...data.bookmarked};
    on ? next.add(sectionId) : next.remove(sectionId);
    data = data.copyWith(bookmarked: next);
    _notify();
  }

  Future<void> saveNote(String sectionId, String body) async {
    await _account.saveNote(sectionId, body);
    data = data.copyWith(notes: {...data.notes, sectionId: body});
    _notify();
  }

  Future<void> deleteNote(String sectionId) async {
    await _account.deleteNote(sectionId);
    data = data.copyWith(notes: {...data.notes}..remove(sectionId));
    _notify();
  }

  @override
  void dispose() {
    _disposed = true;
    _account.removeListener(_onAccount);
    super.dispose();
  }
}
