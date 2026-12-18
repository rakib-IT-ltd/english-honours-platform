import 'package:english_honours_app/shared/models/academic.dart';
import 'package:english_honours_app/shared/models/study.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fakes.dart';

void main() {
  test('Named picks Bangla only when it exists', () {
    const both = Named(id: '1', nameEn: 'English', nameBn: 'বাংলা');
    const onlyEnglish = Named(id: '2', nameEn: 'English');
    expect(both.name('bn'), 'বাংলা');
    expect(both.name('en'), 'English');
    expect(onlyEnglish.name('bn'), 'English');
  });

  test('a syllabus is verified only when the API says VERIFIED', () {
    expect(Syllabus.fromJson({'id': 's', 'versionLabel': 'v1', 'verificationStatus': 'VERIFIED'}).verified, isTrue);
    expect(Syllabus.fromJson({'id': 's', 'versionLabel': 'v1', 'verificationStatus': 'UNVERIFIED'}).verified, isFalse);
    expect(Syllabus.fromJson({'id': 's'}).verified, isFalse);
  });

  test('a section reads the languages block and skips kinds it does not know', () {
    final json = testSection('s1');
    (json['items'] as List).add({'id': 'x', 'kind': 'FUTURE_KIND', 'sequence': 9});
    final section = SectionDetail.fromJson(json);
    expect(section.items, hasLength(1));
    final item = section.items.single;
    expect(item.kind, StudyKind.summary);
    expect(item.en?.text, 'Test summary of s1.');
    expect(item.bn?.text, 'পরীক্ষামূলক সারসংক্ষেপ');
    expect(section.kindsPresent, [StudyKind.summary]);
  });

  test('older replies without a languages block still work', () {
    final item = StudyItem.fromJson(
      {'id': 'a', 'sequence': 1, 'textEn': 'Test English', 'textBn': null, 'noteEn': null, 'noteBn': null},
      StudyKind.summary,
    );
    expect(item.en?.text, 'Test English');
    expect(item.bn, isNull);
  });

  test('a language that is not published is null, not an empty block', () {
    final item = StudyItem.fromJson(
      {'id': 'a', 'sequence': 1, 'languages': {'en': {'text': 'T', 'note': null}, 'bn': null}},
      StudyKind.summary,
    );
    expect(item.bn, isNull);
    expect(item.version('bn'), isNull);
    expect(item.version('en')?.text, 'T');
  });

  test('items of a kind come in order and kinds in reading order', () {
    final section = SectionDetail.fromJson(testSection('s', items: [
      {'id': 'b', 'kind': 'VOCABULARY', 'sequence': 1, 'languages': {'en': {'text': 'w', 'note': null}, 'bn': null}},
      {'id': 'c', 'kind': 'SUMMARY', 'sequence': 2, 'languages': {'en': {'text': 'two', 'note': null}, 'bn': null}},
      {'id': 'd', 'kind': 'SUMMARY', 'sequence': 1, 'languages': {'en': {'text': 'one', 'note': null}, 'bn': null}},
    ]));
    expect(section.kindsPresent, [StudyKind.summary, StudyKind.vocabulary]);
    expect(section.ofKind(StudyKind.summary).map((i) => i.id), ['d', 'c']);
  });
}
