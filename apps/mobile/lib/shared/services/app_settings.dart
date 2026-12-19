import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/academic.dart';

/// The course the student chose: university, program and level.
class CourseChoice {
  const CourseChoice({required this.university, required this.program, required this.level});

  final Named university;
  final Named program;
  final Named level;

  Map<String, Object?> toJson() => {
        'university': university.toJson(),
        'program': program.toJson(),
        'level': level.toJson(),
      };
}


/// The two language settings, kept apart on purpose (as on the website): the language of menus and
/// labels (interface) and the language study material opens in (content). Each unit of study material
/// can still be switched on its own while reading.
class AppSettings extends ChangeNotifier {
  AppSettings(this._prefs)
      : _interfaceLanguage = _read(_prefs, _interfaceKey),
        _contentLanguage = _read(_prefs, _contentKey),
        _course = _readCourse(_prefs);

  static const String _interfaceKey = 'ehp.settings.interfaceLanguage';
  static const String _contentKey = 'ehp.settings.contentLanguage';
  static const String _courseKey = 'ehp.settings.course.v1';

  final SharedPreferences _prefs;
  String _interfaceLanguage;
  String _contentLanguage;
  CourseChoice? _course;

  static String _read(SharedPreferences prefs, String key) =>
      prefs.getString(key) == 'bn' ? 'bn' : 'en';

  static CourseChoice? _readCourse(SharedPreferences prefs) {
    final saved = prefs.getString(_courseKey);
    if (saved == null) return null;
    try {
      final json = jsonDecode(saved) as Map<String, dynamic>;
      return CourseChoice(
        university: Named.fromJson(json['university'] as Map<String, dynamic>),
        program: Named.fromJson(json['program'] as Map<String, dynamic>),
        level: Named.fromJson(json['level'] as Map<String, dynamic>),
      );
    } catch (_) {
      return null;
    }
  }

  /// The course last chosen on this phone (or saved in the student's profile). Null if none yet.
  CourseChoice? get course => _course;

  String get interfaceLanguage => _interfaceLanguage;
  String get contentLanguage => _contentLanguage;

  Future<void> setInterfaceLanguage(String language) async {
    _interfaceLanguage = language == 'bn' ? 'bn' : 'en';
    notifyListeners();
    await _prefs.setString(_interfaceKey, _interfaceLanguage);
  }

  Future<void> setContentLanguage(String language) async {
    _contentLanguage = language == 'bn' ? 'bn' : 'en';
    notifyListeners();
    await _prefs.setString(_contentKey, _contentLanguage);
  }

  Future<void> setCourse(CourseChoice? course) async {
    _course = course;
    notifyListeners();
    if (course == null) {
      await _prefs.remove(_courseKey);
    } else {
      await _prefs.setString(_courseKey, jsonEncode(course.toJson()));
    }
  }
}
