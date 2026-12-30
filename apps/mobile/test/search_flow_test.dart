import 'package:english_honours_app/features/home/continue_card.dart';
import 'package:english_honours_app/features/home/word_card.dart';
import 'package:english_honours_app/features/search/search_screen.dart';
import 'package:english_honours_app/shared/models/search.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fakes.dart';

// Clearly labelled TEST data only: not real academic material.
Map<String, Object?> _item({String kind = 'SUMMARY', bool bank = false, String field = 'text'}) => {
      'itemId': 'i1',
      'kind': kind,
      'language': 'en',
      'field': field,
      'snippet': 'A test snippet about irony',
      'sectionId': 's1',
      'sectionTitleEn': 'Test Section',
      'sectionTitleBn': null,
      'isQuestionBank': bank,
      'bookId': 'b1',
      'bookTitleEn': 'Test Book',
      'bookTitleBn': null,
    };

Map<String, Object?> _results() => {
      'query': 'irony',
      'books': [
        {'id': 'b1', 'titleEn': 'Test Book', 'titleBn': null, 'author': 'Test Author'},
      ],
      'sections': [
        {
          'id': 's1',
          'bookId': 'b1',
          'titleEn': 'Test Section',
          'titleBn': null,
          'bookTitleEn': 'Test Book',
          'bookTitleBn': null,
        },
      ],
      'items': [_item(), _item(kind: 'QUESTION_ANSWER', bank: true, field: 'note')],
    };

Map<String, Object?> _me() => {
      'id': 'm1',
      'email': 'a@x.test',
      'displayName': 'Test Student',
      'role': 'STUDENT',
      'preferredLanguage': 'en',
      'contentLanguage': 'en',
      'emailVerified': true,
      'profile': null,
    };

Map<String, Object?> _continue({bool allDone = false}) => {
      'current': {
        'bookId': 'b1',
        'bookTitleEn': 'Test Book',
        'bookTitleBn': null,
        'sectionId': 's2',
        'sectionTitleEn': 'Test Section Two',
        'sectionTitleBn': null,
        'completedSections': allDone ? 4 : 1,
        'totalSections': 4,
        'allDone': allDone,
      },
    };

void _tallScreen(WidgetTester tester) {
  tester.view.physicalSize = const Size(600, 6000);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

void main() {
  group('reading the answers', () {
    test('a search answer is read into books, parts and units', () {
      final results = SearchResults.fromJson(_results());
      expect(results.books.single.author, 'Test Author');
      expect(results.sections.single.bookTitleEn, 'Test Book');
      expect(results.items.map((item) => item.field), ['text', 'note']);
      expect(results.items.last.isQuestionBank, isTrue);
      expect(SearchResults.fromJson({}).isEmpty, isTrue);
    });

    test('"continue" is null until something was opened, and when the answer is not understood', () {
      expect(ContinueReading.fromJson({'current': null}), isNull);
      expect(ContinueReading.fromJson('nonsense'), isNull);
      expect(ContinueReading.fromJson({'current': {'bookId': 'b1'}}), isNull);
      final current = ContinueReading.fromJson(_continue())!;
      expect(current.sectionId, 's2');
      expect(current.completedSections, 1);
      expect(current.allDone, isFalse);
    });
  });

  test('the repository sends the words typed and reads the answer', () async {
    final env = await buildServices({'search': _results()});
    final results = await env.services.repository.search('irony');
    expect(results.books.single.id, 'b1');
    expect(env.server.requests.single.queryParameters['q'], 'irony');
  });

  testWidgets('searching shows books, parts and material; a short word is not sent', (tester) async {
    _tallScreen(tester);
    final env = await buildServices({'search': _results()});
    await tester.pumpWidget(MaterialApp(home: SearchScreen(services: env.services)));
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextField), 'a');
    await tester.tap(find.byIcon(Icons.search));
    await tester.pumpAndSettle();
    expect(find.text('Type at least two letters.'), findsOneWidget);
    expect(env.server.requests, isEmpty);

    await tester.enterText(find.byType(TextField), 'irony');
    await tester.tap(find.byIcon(Icons.search));
    await tester.pumpAndSettle();
    expect(find.text('Books'), findsOneWidget);
    expect(find.text('Parts of books'), findsOneWidget);
    expect(find.text('Study material'), findsOneWidget);
    expect(find.text('A test snippet about irony'), findsNWidgets(2));
    expect(find.textContaining('In the answer'), findsOneWidget);
  });

  testWidgets('when the search cannot be done, a plain message is shown', (tester) async {
    _tallScreen(tester);
    final env = await buildServices({});
    await tester.pumpWidget(MaterialApp(home: SearchScreen(services: env.services)));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'irony');
    await tester.tap(find.byIcon(Icons.search));
    await tester.pumpAndSettle();
    expect(find.text('Search could not be done now. Please try again.'), findsOneWidget);
  });

  testWidgets('the home card goes back to where the student left off', (tester) async {
    _tallScreen(tester);
    final env = await buildServices({'me': _me(), 'me/study/continue': _continue()});
    await env.services.account.signInWithEmail('a@x.test', 'secret1');
    await tester.pumpWidget(
      MaterialApp(home: Scaffold(body: ContinueCard(services: env.services))),
    );
    await tester.pumpAndSettle();
    expect(find.text('Continue where you left off'), findsOneWidget);
    expect(find.text('Test Book · Test Section Two'), findsOneWidget);
    expect(find.text('1 of 4 parts finished'), findsOneWidget);
    expect(find.text('Continue →'), findsOneWidget);
  });

  testWidgets('the home card is not shown before anything was opened', (tester) async {
    _tallScreen(tester);
    final env = await buildServices({'me': _me(), 'me/study/continue': {'current': null}});
    await env.services.account.signInWithEmail('a@x.test', 'secret1');
    await tester.pumpWidget(
      MaterialApp(home: Scaffold(body: ContinueCard(services: env.services))),
    );
    await tester.pumpAndSettle();
    expect(find.text('Continue where you left off'), findsNothing);
  });

  testWidgets('the home page shows the word of the day', (tester) async {
    _tallScreen(tester);
    final env = await buildServices({
      'study/word-of-the-day': {
        'date': '2026-12-26',
        'word': {
          'itemId': 'i1',
          'word': 'TEST-WORD',
          'meaningBn': 'টেস্ট-অর্থ',
          'noteEn': 'TEST note',
          'exampleEn': 'TEST example sentence.',
          'bookId': 'b1',
          'bookTitleEn': 'Test Book',
          'bookTitleBn': null,
          'sectionId': 's1',
          'sectionTitleEn': 'Test Section',
          'sectionTitleBn': null,
        },
      },
    });
    await tester.pumpWidget(
      MaterialApp(home: Scaffold(body: WordOfTheDayCard(services: env.services))),
    );
    await tester.pumpAndSettle();
    expect(find.text('Word of the day'), findsOneWidget);
    expect(find.text('TEST-WORD'), findsOneWidget);
    expect(find.text('টেস্ট-অর্থ'), findsOneWidget);
    expect(find.text('TEST note'), findsOneWidget);
    expect(find.text('TEST example sentence.'), findsOneWidget);
    expect(find.text('From Test Book'), findsNothing); // only the four things
  });

  testWidgets('no word card until a word is published', (tester) async {
    _tallScreen(tester);
    final env = await buildServices({
      'study/word-of-the-day': {'date': '2026-12-26', 'word': null},
    });
    await tester.pumpWidget(
      MaterialApp(home: Scaffold(body: WordOfTheDayCard(services: env.services))),
    );
    await tester.pumpAndSettle();
    expect(find.text('Word of the day'), findsNothing);
  });

  testWidgets('a result opens the part on the tab where the match was found', (tester) async {
    _tallScreen(tester);
    final results = {
      ..._results(),
      'books': [],
      'sections': [],
      'items': [_item(kind: 'VOCABULARY')],
    };
    Map<String, Object?> unit(String id, String kind, String text) => {
          'id': id,
          'kind': kind,
          'sequence': 1,
          'languages': {
            'en': {'text': text, 'note': null},
            'bn': null,
          },
        };
    final env = await buildServices({
      'search': results,
      'sections/s1': testSection('s1', items: [
        unit('i-text', 'ORIGINAL_TEXT', 'TEST original line'),
        unit('i-word', 'VOCABULARY', 'TEST-WORD'),
      ]),
    });
    await tester.pumpWidget(MaterialApp(home: SearchScreen(services: env.services)));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'irony');
    await tester.tap(find.byIcon(Icons.search));
    await tester.pumpAndSettle();
    await tester.tap(find.text('A test snippet about irony'));
    await tester.pumpAndSettle();
    // the vocabulary tab is open, not the first tab (the original text)
    expect(find.text('TEST-WORD'), findsOneWidget);
    expect(find.text('TEST original line'), findsNothing);
  });
}
