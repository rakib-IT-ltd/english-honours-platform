import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'app.dart';
import 'core/config/app_config.dart';
import 'core/network/api_client.dart';
import 'shared/services/app_services.dart';
import 'shared/services/app_settings.dart';
import 'shared/services/study_repository.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final prefs = await SharedPreferences.getInstance();
  final api = ApiClient(baseUrl: AppConfig.apiBaseUrl);
  runApp(
    EnglishHonoursApp(
      services: AppServices(
        settings: AppSettings(prefs),
        repository: StudyRepository(api, prefs),
      ),
    ),
  );
}
