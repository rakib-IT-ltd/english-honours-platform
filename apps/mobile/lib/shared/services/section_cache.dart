import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

/// Keeps the last sections a student read, so they open at once and still open without a connection.
/// Only PUBLISHED study text is stored (never notes, bookmarks or progress). The app always asks the
/// server as well; this copy is shown first, or when the server cannot be reached.
class SectionCache {
  SectionCache(this._prefs);

  final SharedPreferences _prefs;

  /// The most sections kept; the least recently read are dropped first.
  static const int maxSections = 12;
  static const String _indexKey = 'ehp.study.index.v1';

  static String _key(String id) => 'ehp.study.section.v1:$id';

  List<String> get _index => _prefs.getStringList(_indexKey) ?? const [];

  /// The saved section as sent by the API, or null (a damaged copy counts as missing).
  Map<String, dynamic>? read(String id) {
    final raw = _prefs.getString(_key(id));
    if (raw == null) return null;
    try {
      final decoded = jsonDecode(raw);
      if (decoded is Map<String, dynamic> && decoded['id'] == id) return decoded;
    } catch (_) {
      // fall through
    }
    return null;
  }

  Future<void> save(Map<String, dynamic> section) async {
    final id = section['id'];
    if (id is! String) return;
    try {
      final order = [id, ..._index.where((other) => other != id)];
      await _prefs.setString(_key(id), jsonEncode(section));
      for (final dropped in order.skip(maxSections)) {
        await _prefs.remove(_key(dropped));
      }
      await _prefs.setStringList(_indexKey, order.take(maxSections).toList());
    } catch (_) {
      // out of space: the app simply works online-only
    }
  }

  Future<void> forget(Iterable<String> ids) async {
    final gone = ids.toSet();
    if (gone.isEmpty) return;
    for (final id in gone) {
      await _prefs.remove(_key(id));
    }
    await _prefs.setStringList(_indexKey, _index.where((id) => !gone.contains(id)).toList());
  }

  /// Ids of the saved sections that belong to one book.
  List<String> idsOfBook(String bookId) => [
        for (final id in _index)
          if (read(id)?['bookId'] == bookId) id,
      ];
}
