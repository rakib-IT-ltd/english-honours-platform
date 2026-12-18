import 'package:english_honours_app/shared/l10n/strings.dart';
import 'package:english_honours_app/shared/models/study.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('English and Bangla define exactly the same keys', () {
    expect(Strings.banglaKeys, Strings.englishKeys);
  });

  test('every kind has a name in both languages', () {
    for (final language in ['en', 'bn']) {
      final strings = Strings.of(language);
      for (final kind in StudyKind.values) {
        expect(strings.kindName(kind), isNot(startsWith('kind.')));
      }
    }
  });

  test('an unknown key falls back to English, then to the key itself', () {
    expect(Strings.of('bn')['no.such.key'], 'no.such.key');
  });
}
