/// Firebase settings for the Android app, passed at build time with `--dart-define` (see
/// `docs/ANDROID_SIGN_IN.md`). These are the same kind of public identifiers the website ships; none of
/// them is a secret. When they are missing (for example in tests or a plain `flutter run`), the app
/// simply has no sign-in and says so.
abstract final class FirebaseConfig {
  static const String apiKey = String.fromEnvironment('FIREBASE_API_KEY');
  static const String appId = String.fromEnvironment('FIREBASE_APP_ID');
  static const String projectId = String.fromEnvironment('FIREBASE_PROJECT_ID');
  static const String messagingSenderId = String.fromEnvironment('FIREBASE_MESSAGING_SENDER_ID');

  static bool get isConfigured =>
      apiKey.isNotEmpty &&
      appId.isNotEmpty &&
      projectId.isNotEmpty &&
      messagingSenderId.isNotEmpty;
}
