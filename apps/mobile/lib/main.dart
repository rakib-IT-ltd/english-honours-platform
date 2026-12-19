import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'app.dart';
import 'core/config/app_config.dart';
import 'core/network/api_client.dart';
import 'shared/services/account_controller.dart';
import 'shared/services/app_services.dart';
import 'shared/services/app_settings.dart';
import 'shared/services/auth_service.dart';
import 'shared/services/firebase_auth_service.dart';
import 'shared/services/study_repository.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final prefs = await SharedPreferences.getInstance();
  final api = ApiClient(baseUrl: AppConfig.apiBaseUrl);
  final settings = AppSettings(prefs);
  final repository = StudyRepository(api, prefs);
  // Without Firebase settings in the build the app still works; it just has no sign-in.
  final AuthService auth = await FirebaseAuthService.create() ?? const UnavailableAuthService();
  runApp(
    EnglishHonoursApp(
      services: AppServices(
        settings: settings,
        repository: repository,
        account: AccountController(
          auth: auth,
          api: api,
          repository: repository,
          settings: settings,
        ),
      ),
    ),
  );
}
