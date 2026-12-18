import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// The two language settings, kept apart on purpose (as on the website): the language of menus and
/// labels (interface) and the language study material opens in (content). Each unit of study material
/// can still be switched on its own while reading.
class AppSettings extends ChangeNotifier {
  AppSettings(this._prefs)
      : _interfaceLanguage = _read(_prefs, _interfaceKey),
        _contentLanguage = _read(_prefs, _contentKey);

  static const String _interfaceKey = 'ehp.settings.interfaceLanguage';
  static const String _contentKey = 'ehp.settings.contentLanguage';

  final SharedPreferences _prefs;
  String _interfaceLanguage;
  String _contentLanguage;

  static String _read(SharedPreferences prefs, String key) =>
      prefs.getString(key) == 'bn' ? 'bn' : 'en';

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
}
