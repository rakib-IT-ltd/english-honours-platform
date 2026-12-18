import 'package:english_honours_app/core/network/api_client.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fakes.dart';

void main() {
  test('a section is read from the server and saved', () async {
    final env = await buildServices({'sections/s1': testSection('s1')});
    final result = await env.services.repository.loadSection('s1');
    expect(result.offline, isFalse);
    expect(result.section.summary.titleEn, 'Test Section s1');
    expect(env.services.repository.savedSection('s1'), isNotNull);
  });

  test('without a connection the saved copy is returned and marked offline', () async {
    final env = await buildServices({'sections/s1': testSection('s1')});
    await env.services.repository.loadSection('s1');
    env.server.offline = true;
    final result = await env.services.repository.loadSection('s1');
    expect(result.offline, isTrue);
    expect(result.section.items.single.en?.text, 'Test summary of s1.');
  });

  test('without a connection and nothing saved it fails as offline', () async {
    final env = await buildServices({});
    env.server.offline = true;
    expect(
      env.services.repository.loadSection('s1'),
      throwsA(isA<ApiException>().having((e) => e.failure, 'failure', ApiFailure.offline)),
    );
  });

  test('a section that is no longer published is deleted from the device', () async {
    final env = await buildServices({'sections/s1': testSection('s1')});
    await env.services.repository.loadSection('s1');
    env.server.routes.remove('sections/s1');
    await expectLater(
      env.services.repository.loadSection('s1'),
      throwsA(isA<ApiException>().having((e) => e.failure, 'failure', ApiFailure.notFound)),
    );
    expect(env.services.repository.savedSection('s1'), isNull);
  });

  test('a reply that cannot be read is never saved', () async {
    final env = await buildServices({
      'sections/s1': {'id': 's1'}, // missing required fields
    });
    await expectLater(env.services.repository.loadSection('s1'), throwsA(anything));
    expect(env.services.repository.savedSection('s1'), isNull);
  });

  test('lists are saved and used when offline', () async {
    final env = await buildServices({
      'universities': [
        {'id': 'u1', 'nameEn': 'Test University', 'nameBn': null, 'code': 'tu'},
      ],
    });
    final online = await env.services.repository.universities();
    expect(online.offline, isFalse);
    env.server.offline = true;
    final offline = await env.services.repository.universities();
    expect(offline.offline, isTrue);
    expect(offline.items.single.nameEn, 'Test University');
  });

  test('syncBook sends the saved ids and deletes the ones the server reports removed', () async {
    final env = await buildServices({
      'sections/keep': testSection('keep'),
      'sections/gone': testSection('gone'),
    });
    await env.services.repository.loadSection('keep');
    await env.services.repository.loadSection('gone');
    env.server.routes['sync/books/b1/manifest'] = {'bookId': 'b1', 'sections': [], 'removed': ['gone']};
    await env.services.repository.syncBook('b1');
    expect(env.services.repository.savedSection('gone'), isNull);
    expect(env.services.repository.savedSection('keep'), isNotNull);
    final call = env.server.requests.firstWhere((u) => u.path.endsWith('/manifest'));
    expect(call.queryParameters['known'], 'gone,keep');
  });

  test('syncBook asks nothing when nothing is saved, and forgets a book that is gone', () async {
    final env = await buildServices({'sections/a': testSection('a')});
    await env.services.repository.syncBook('b1');
    expect(env.server.requests, isEmpty);
    await env.services.repository.loadSection('a');
    await env.services.repository.syncBook('b1'); // the manifest answers 404: the book is no longer public
    expect(env.services.repository.savedSection('a'), isNull);
  });

  test('syncBook never fails the screen when offline', () async {
    final env = await buildServices({'sections/a': testSection('a')});
    await env.services.repository.loadSection('a');
    env.server.offline = true;
    await env.services.repository.syncBook('b1');
    expect(env.services.repository.savedSection('a'), isNotNull);
  });
}
