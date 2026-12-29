import 'package:english_honours_app/features/search/search_screen.dart';
import 'package:english_honours_app/features/writers/writers_screens.dart';
import 'package:english_honours_app/shared/l10n/strings.dart';
import 'package:english_honours_app/shared/models/search.dart';
import 'package:english_honours_app/shared/models/writers.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fakes.dart';

// Clearly labelled TEST data only: not real academic material.
Map<String, Object?> _card() => {
      'id': 'w1',
      'slug': 'test-writer',
      'name': 'TEST Writer',
      'birthYear': 1800,
      'deathYear': 1870,
      'birthLabel': null,
      'deathLabel': null,
      'nationality': 'Testish',
      'occupation': 'Test author',
      'intro': 'TEST introduction line.',
      'periods': ['VICTORIAN'],
      'categories': ['NOVELIST'],
      'featured': false,
      'portrait': null,
    };

Map<String, Object?> _profile() => {
      ..._card(),
      'fullName': 'TEST Writer Full',
      'sections': [
        {'key': 'introduction', 'html': null, 'text': 'TEST intro body'},
        {'key': 'themes', 'html': '<p>TEST <strong>themes</strong> body</p>', 'text': 'TEST themes body'},
      ],
      'images': [],
      'works': [
        {
          'id': 'k1',
          'slug': 'test-work',
          'title': 'TEST Work',
          'genre': 'NOVEL',
          'publicationInfo': '1850',
          'certainty': 'APPROXIMATE',
          'summary': 'TEST summary',
          'bookId': null,
        },
      ],
      'timeline': [
        {'id': 't1', 'yearLabel': '1800', 'text': 'TEST born', 'certainty': 'ESTABLISHED'},
      ],
      'references': [
        {'id': 'r1', 'citation': 'TEST reference', 'url': null},
      ],
      'examQuestions': [
        {
          'id': 'q1',
          'type': 'SHORT',
          'question': 'TEST question?',
          'answerNotes': 'TEST notes',
          'sourceVerified': false,
          'sourceNote': null,
        },
      ],
    };

Map<String, Object?> _work() => {
      'id': 'k1',
      'slug': 'test-work',
      'title': 'TEST Work',
      'genre': 'NOVEL',
      'publicationInfo': null,
      'certainty': 'ESTABLISHED',
      'summary': null,
      'bookId': null,
      'writer': {'slug': 'test-writer', 'name': 'TEST Writer'},
      'sections': [
        {'key': 'summary', 'html': null, 'text': 'TEST plot summary'},
      ],
    };

void _tall(WidgetTester tester) {
  tester.view.physicalSize = const Size(600, 6000);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

void main() {
  group('reading the answers', () {
    test('a profile is read, and a damaged answer does not crash', () {
      final writer = WriterProfile.fromJson(_profile());
      expect(writer.lifeSpan, '1800–1870');
      expect(writer.sections.map((s) => s.key), ['introduction', 'themes']);
      expect(writer.works.single.certainty, 'APPROXIMATE');
      expect(writer.examQuestions.single.sourceVerified, isFalse);
      final empty = WriterProfile.fromJson({'name': 5, 'works': 'x', 'sections': [1, 2]});
      expect(empty.name, '');
      expect(empty.works, isEmpty);
      expect(empty.sections, isEmpty);
    });

    test('dates: labels win, one-sided dates read plainly, none is empty', () {
      expect(lifeSpanOf(null, 'c. 1564', 1616, null), 'c. 1564–1616');
      expect(lifeSpanOf(1900, null, null, null), 'born 1900');
      expect(lifeSpanOf(null, null, 1616, null), 'died 1616');
      expect(lifeSpanOf(null, null, null, null), '');
    });

    test('a picture credit lists only what is recorded', () {
      final image = WriterImage.fromJson({
        'id': 'i', 'path': '/study-images/abc', 'caption': 'c', 'isPrimary': true,
        'sourceName': 'TEST source', 'licence': 'TEST licence',
      });
      expect(image.credit, 'Source: TEST source. Licence: TEST licence.');
    });

    test('a search answer carries writers and works, and an old server is fine', () {
      final results = SearchResults.fromJson({
        'writers': [
          {'slug': 'test-writer', 'name': 'TEST Writer', 'nationality': 'Testish', 'occupation': 'x'},
        ],
        'works': [
          {'slug': 'test-work', 'title': 'TEST Work', 'genre': 'NOVEL', 'writerSlug': 'test-writer', 'writerName': 'TEST Writer'},
        ],
      });
      expect(results.isEmpty, isFalse);
      expect(results.writers.single.slug, 'test-writer');
      expect(results.writerWorks.single.writerSlug, 'test-writer');
      expect(SearchResults.fromJson({'books': []}).writers, isEmpty);
    });

    test('English and Bangla still define the same words', () {
      expect(Strings.banglaKeys, Strings.englishKeys);
    });
  });

  testWidgets('the library lists writers and sends the words typed', (tester) async {
    _tall(tester);
    final env = await buildServices({
      'writers': {'total': 1, 'writers': [_card()], 'facets': {}},
    });
    await tester.pumpWidget(MaterialApp(home: WritersScreen(services: env.services)));
    await tester.pumpAndSettle();
    expect(find.text('TEST Writer'), findsOneWidget);
    expect(find.text('1800–1870'), findsOneWidget);
    await tester.enterText(find.byType(TextField), 'test');
    await tester.tap(find.byIcon(Icons.search));
    await tester.pumpAndSettle();
    expect(env.server.requests.last.queryParameters['q'], 'test');
  });

  testWidgets('a profile shows its parts; a not-sure date and an unchecked question are marked',
      (tester) async {
    _tall(tester);
    final env = await buildServices({'writers/test-writer': _profile()});
    await tester.pumpWidget(
        MaterialApp(home: WriterScreen(services: env.services, slug: 'test-writer')));
    await tester.pumpAndSettle();
    expect(find.text('TEST Writer'), findsOneWidget);
    expect(find.text('Introduction'), findsOneWidget);
    expect(find.text('TEST intro body'), findsOneWidget);
    expect(find.text('Themes'), findsOneWidget);
    expect(find.text('TEST Work'), findsOneWidget);
    expect(find.textContaining('approximate date'), findsOneWidget);
    expect(find.text('Previous examination question'), findsNothing);
    expect(find.textContaining('TEST born'), findsOneWidget);
  });

  testWidgets('a writer that is not available shows a plain message with Try again', (tester) async {
    _tall(tester);
    final env = await buildServices({});
    await tester.pumpWidget(
        MaterialApp(home: WriterScreen(services: env.services, slug: 'missing')));
    await tester.pumpAndSettle();
    expect(find.textContaining('Could not load this page'), findsOneWidget);
    expect(find.text('Try again'), findsOneWidget);
  });

  testWidgets('a work page shows its writer and sections', (tester) async {
    _tall(tester);
    final env = await buildServices({'writers/test-writer/works/test-work': _work()});
    await tester.pumpWidget(MaterialApp(
      home: WriterWorkScreen(services: env.services, writerSlug: 'test-writer', workSlug: 'test-work'),
    ));
    await tester.pumpAndSettle();
    expect(find.text('TEST Work'), findsOneWidget);
    expect(find.text('TEST Writer'), findsOneWidget);
    expect(find.text('TEST plot summary'), findsOneWidget);
  });

  testWidgets('search lists writers and their works', (tester) async {
    _tall(tester);
    final env = await buildServices({
      'search': {
        'query': 'test',
        'books': [], 'sections': [], 'items': [],
        'writers': [
          {'slug': 'test-writer', 'name': 'TEST Writer', 'nationality': 'Testish', 'occupation': 'Test author'},
        ],
        'works': [
          {'slug': 'test-work', 'title': 'TEST Work', 'genre': 'NOVEL', 'writerSlug': 'test-writer', 'writerName': 'TEST Writer'},
        ],
      },
    });
    await tester.pumpWidget(MaterialApp(home: SearchScreen(services: env.services)));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'test');
    await tester.tap(find.byIcon(Icons.search));
    await tester.pumpAndSettle();
    expect(find.text('Writers'), findsOneWidget);
    expect(find.text('Works of writers'), findsOneWidget);
    expect(find.text('Testish · Test author'), findsOneWidget);
    expect(find.text('Novel · TEST Writer'), findsOneWidget);
  });
}
