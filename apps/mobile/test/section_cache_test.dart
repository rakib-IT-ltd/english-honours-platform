import 'package:english_honours_app/shared/services/section_cache.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'support/fakes.dart';

Future<SectionCache> newCache([Map<String, Object> initial = const {}]) async {
  SharedPreferences.setMockInitialValues(initial);
  return SectionCache(await SharedPreferences.getInstance());
}

void main() {
  test('saves, reads back and forgets', () async {
    final cache = await newCache();
    await cache.save(testSection('s1'));
    expect(cache.read('s1')?['titleEn'], 'Test Section s1');
    await cache.forget(['s1']);
    expect(cache.read('s1'), isNull);
  });

  test('keeps only the most recently read sections', () async {
    final cache = await newCache();
    for (var i = 0; i < SectionCache.maxSections + 3; i++) {
      await cache.save(testSection('s$i'));
    }
    expect(cache.read('s0'), isNull);
    expect(cache.read('s${SectionCache.maxSections + 2}'), isNotNull);
    await cache.save(testSection('s3')); // reading it again makes it the newest
    expect(cache.idsOfBook('b1').first, 's3');
  });

  test('a damaged copy counts as missing, and sections are listed per book', () async {
    final cache = await newCache({'ehp.study.section.v1:bad': '{not json'});
    expect(cache.read('bad'), isNull);
    await cache.save(testSection('a', bookId: 'b1'));
    await cache.save(testSection('b', bookId: 'b2'));
    expect(cache.idsOfBook('b2'), ['b']);
  });
}
