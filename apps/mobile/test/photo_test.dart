import 'dart:typed_data';

import 'package:english_honours_app/features/account/account_screen.dart';
import 'package:english_honours_app/features/account/photo_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fakes.dart';

// Clearly labelled TEST data only.
Map<String, Object?> _me({bool photo = false}) => {
      'id': 'm1',
      'email': 'a@x.test',
      'displayName': 'Test Student',
      'role': 'STUDENT',
      'preferredLanguage': 'en',
      'contentLanguage': 'en',
      'emailVerified': true,
      'profile': null,
      'hasPhoto': photo,
      'photoUpdatedAt': photo ? '2026-12-26T10:00:00.000Z' : null,
    };

/// The first bytes of a JPEG file, then padding: enough to be recognised as a picture.
Uint8List _jpeg() => Uint8List.fromList([0xFF, 0xD8, 0xFF, 0xE0, ...List.filled(20, 1)]);

void _tallScreen(WidgetTester tester) {
  tester.view.physicalSize = const Size(600, 6000);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

void main() {
  test('the picture type is read from the file itself', () {
    expect(sniffImageType(_jpeg()), 'image/jpeg');
    expect(
      sniffImageType(Uint8List.fromList([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0])),
      'image/png',
    );
    expect(
      sniffImageType(
        Uint8List.fromList([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]),
      ),
      'image/webp',
    );
    expect(sniffImageType(Uint8List.fromList([1, 2, 3, 4, 5])), isNull);
    expect(sniffImageType(Uint8List(0)), isNull);
  });

  test('saving a photo sends the file itself and keeps the new account details', () async {
    final env = await buildServices({'me': _me(), 'PUT me/photo': _me(photo: true)});
    await env.services.account.signInWithEmail('a@x.test', 'secret1');
    await pumpEventQueue();
    expect(env.services.account.me?.hasPhoto, isFalse);

    await env.services.account.savePhoto(_jpeg(), 'image/jpeg');

    final put = env.server.sent.lastWhere((request) => request.method == 'PUT');
    expect(put.headers['Content-Type'], 'image/jpeg');
    expect(put.bodyBytes, _jpeg());
    expect(put.headers['Authorization'], 'Bearer test-token');
    expect(env.services.account.me?.hasPhoto, isTrue);
    // the picture just saved is used as it is, without asking the server again
    expect(await env.services.account.loadPhoto(), _jpeg());
    expect(env.server.sent.where((request) => request.url.path.endsWith('me/photo') && request.method == 'GET'), isEmpty);
  });

  test('a saved photo is fetched once and then kept; removing it clears it', () async {
    final env = await buildServices({
      'me': _me(photo: true),
      'me/photo': {'x': 1},
      'DELETE me/photo': _me(),
    });
    await env.services.account.signInWithEmail('a@x.test', 'secret1');
    await pumpEventQueue();

    expect(await env.services.account.loadPhoto(), isNotNull);
    await env.services.account.loadPhoto();
    expect(
      env.server.sent.where((request) => request.method == 'GET' && request.url.path.endsWith('me/photo')),
      hasLength(1),
    );

    await env.services.account.removePhoto();
    expect(env.services.account.me?.hasPhoto, isFalse);
    expect(await env.services.account.loadPhoto(), isNull);
  });

  testWidgets('choosing a picture on the profile page saves it', (tester) async {
    _tallScreen(tester);
    final env = await buildServices({'me': _me(), 'PUT me/photo': _me(photo: true)});
    await env.services.account.signInWithEmail('a@x.test', 'secret1');
    await tester.pumpWidget(
      MaterialApp(
        home: AccountScreen(services: env.services, chooseNewPhoto: () async => _jpeg()),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Add photo'));
    await tester.pumpAndSettle();

    expect(find.text('Photo saved.'), findsOneWidget);
    expect(env.server.sent.where((request) => request.method == 'PUT' && request.url.path.endsWith('me/photo')), hasLength(1));
    expect(find.text('Change photo'), findsOneWidget);
    expect(find.text('Remove photo'), findsOneWidget);
  });

  testWidgets('a file that is not a picture is refused before anything is sent', (tester) async {
    _tallScreen(tester);
    final env = await buildServices({'me': _me()});
    await env.services.account.signInWithEmail('a@x.test', 'secret1');
    await tester.pumpWidget(
      MaterialApp(
        home: AccountScreen(
          services: env.services,
          chooseNewPhoto: () async => Uint8List.fromList([1, 2, 3, 4]),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Add photo'));
    await tester.pumpAndSettle();

    expect(find.text('Please choose a JPEG, PNG or WebP picture.'), findsOneWidget);
    expect(env.server.sent.where((request) => request.method == 'PUT'), isEmpty);
  });

  testWidgets('choosing nothing changes nothing', (tester) async {
    _tallScreen(tester);
    final env = await buildServices({'me': _me()});
    await env.services.account.signInWithEmail('a@x.test', 'secret1');
    await tester.pumpWidget(
      MaterialApp(
        home: AccountScreen(services: env.services, chooseNewPhoto: () async => null),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Add photo'));
    await tester.pumpAndSettle();
    expect(env.server.sent.where((request) => request.method == 'PUT'), isEmpty);
    expect(find.byType(SnackBar), findsNothing);
  });
}
