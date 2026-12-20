import 'package:english_honours_app/features/study/study_centre_screen.dart';
import 'package:english_honours_app/shared/models/academic.dart';
import 'package:english_honours_app/shared/services/auth_service.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fakes.dart';

// Clearly labelled TEST data only: not real academic material.
const _book = Book(id: 'b1', courseId: 'c1', titleEn: 'Test Book', author: 'Test Author');

Map<String, dynamic> _summary(String id, int sequence) => {
      ...testSection(id),
      'sequence': sequence,
      'availableKinds': ['SUMMARY'],
    };

Map<String, Object?> _routes({Map<String, Object?> extra = const {}}) => {
      'books/b1': {
        'id': 'b1',
        'titleEn': 'Test Book',
        'publicationYear': 1999,
        'course': {'code': 'T-101', 'titleEn': 'Test Course', 'titleBn': null},
      },
      'books/b1/sections': [_summary('s1', 1), _summary('s2', 2)],
      'sections/s1': testSection('s1'),
      'sections/s2': {...testSection('s2'), 'sequence': 2},
      'books/b1/resources/SUMMARY': [
        {
          ..._summary('s1', 1),
          'items': testSection('s1')['items'],
        },
      ],
      ...extra,
    };

void _tallScreen(WidgetTester tester) {
  tester.view.physicalSize = const Size(600, 6000);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

Future<void> _open(WidgetTester tester, env) async {
  await tester.pumpWidget(
    MaterialApp(home: StudyCentreScreen(services: env.services, book: _book)),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('study centre shows the book, resources and structure; sign-in hint when signed out',
      (tester) async {
    _tallScreen(tester);
    final env = await buildServices(_routes());
    await _open(tester, env);

    expect(find.text('Test Book'), findsWidgets);
    expect(find.text('T-101 · Test Course'), findsOneWidget);
    expect(find.text('Your study centre'), findsOneWidget);
    expect(find.text('Structure · 2 sections'), findsOneWidget);
    expect(find.text('Test Section s1'), findsOneWidget);
    expect(find.text('Sign in to save your progress, bookmarks and notes.'), findsOneWidget);
    expect(find.text('Start reading →'), findsOneWidget);
    // Only the summary has material; the other kinds are marked as not available yet.
    expect(find.text('Not available yet'), findsNWidgets(6));
  });

  testWidgets('a section opens in the reader with its material; saving is off when signed out',
      (tester) async {
    _tallScreen(tester);
    final env = await buildServices(_routes());
    await _open(tester, env);

    await tester.tap(find.text('Test Section s1'));
    await tester.pumpAndSettle();
    expect(find.text('Test summary of s1.'), findsOneWidget);
    final complete = find.widgetWithText(FilledButton, 'Mark section as complete');
    expect(tester.widget<FilledButton>(complete).onPressed, isNull);
  });

  testWidgets('a resource page lists the material of every section', (tester) async {
    _tallScreen(tester);
    final env = await buildServices(_routes());
    await _open(tester, env);

    await tester.tap(find.text('Short and detailed summary'));
    await tester.pumpAndSettle();
    expect(find.text('Test summary of s1.'), findsOneWidget);
    expect(find.text('Open section ›'), findsOneWidget);
  });

  testWidgets('signed in: progress shows, a section can be completed and a note saved', (tester) async {
    _tallScreen(tester);
    final auth = FakeAuthService(user: const SignedInUser(uid: 'u1', email: 'a@example.test'));
    final env = await buildServices(
      _routes(extra: {
        'me/study/books/b1': {
          'completedSectionIds': ['s1'],
          'lastSectionId': 's2',
          'bookmarkedSectionIds': [],
          'notes': [],
        },
        'PUT me/study/sections/s2/progress': {},
        'PUT me/study/sections/s2/note': {'sectionId': 's2', 'body': 'My test note', 'updatedAt': 'x'},
      }),
      auth: auth,
    );
    await _open(tester, env);

    expect(find.text('✓'), findsOneWidget); // s1 is done
    expect(find.text('Continue reading →'), findsOneWidget);
    expect(find.text('Sign in to save your progress, bookmarks and notes.'), findsNothing);

    await tester.tap(find.text('Continue reading →'));
    await tester.pumpAndSettle();
    expect(find.text('Test summary of s2.'), findsOneWidget);

    await tester.tap(find.text('Mark section as complete'));
    await tester.pumpAndSettle();
    final puts = env.server.sent
        .where((r) => r.method == 'PUT' && r.url.path.endsWith('sections/s2/progress'))
        .map((r) => r.body)
        .toList();
    expect(puts.any((body) => body.contains('"completed":true')), isTrue);
    expect(find.textContaining('Completed'), findsWidgets);

    await tester.tap(find.text('My Study Notes'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'My test note');
    await tester.tap(find.text('Save note'));
    await tester.pumpAndSettle();
    expect(
      env.server.sent.any((r) =>
          r.method == 'PUT' && r.url.path.endsWith('sections/s2/note') && r.body.contains('My test note')),
      isTrue,
    );
    expect(find.text('Saved'), findsOneWidget);
  });
}
