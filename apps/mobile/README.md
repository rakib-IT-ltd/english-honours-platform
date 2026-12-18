# apps/mobile — Flutter (Android)

This directory holds the Dart sources (`lib/`, `test/`, `pubspec.yaml`, lints). The Android platform
folder (`android/`) is **not generated yet**, because the Flutter SDK could not be installed in the
environment where the foundation was created. Generate it once on a machine with Flutter:

```bash
cd apps/mobile
flutter create --platforms android --org <your.reverse.domain> --project-name english_honours_app .
git diff   # flutter create should only ADD files; review that pubspec.yaml / lib/main.dart are unchanged
flutter pub get
flutter analyze
flutter test
```

Choose a real `--org` (it becomes the Android application ID, e.g. `bd.example.englishhonours`);
changing it later is painful once the app is published.

Run against a local API (Android emulator reaches the host at `10.0.2.2`):

```bash
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3001/api/v1
```

Never commit `android/app/google-services.json`, signing keys or `key.properties` (ignored by Git).

## What the app does (slice 1)

Read-only study: choose university, programme and year, then browse the current syllabus, its
books, sections and study notes, in English or Bangla (separate interface and content language).
The last 12 opened sections are saved on the phone and stay readable offline; sections the
university has withdrawn are removed on the next online visit. Sign-in, bookmarks, notes and
progress come in later slices.

Only two packages were added: `http` and `shared_preferences`. Nothing in the app can be compiled
in the environment where it was written, so the first run on a machine with Flutter is the first
real check. Paste any `flutter analyze` / `flutter test` errors back to get them fixed.

Run against the live API from a real phone:

```bash
flutter run --dart-define=API_BASE_URL=https://ehp-api.onrender.com/api/v1
```

The free Render API sleeps when idle, so the first request can take about a minute.
