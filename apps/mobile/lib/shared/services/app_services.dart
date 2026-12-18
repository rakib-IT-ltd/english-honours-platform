import 'app_settings.dart';
import 'study_repository.dart';

/// The pieces the screens share. Built once in `main` (and replaced by fakes in tests).
class AppServices {
  const AppServices({required this.settings, required this.repository});

  final AppSettings settings;
  final StudyRepository repository;
}
