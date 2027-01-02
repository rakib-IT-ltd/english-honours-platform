import 'package:english_honours_app/features/literature/study_items_view.dart';
import 'package:english_honours_app/shared/l10n/strings.dart';
import 'package:english_honours_app/shared/models/study.dart';
import 'package:english_honours_app/shared/services/share_service.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fakes.dart';

Map<String, dynamic> unit(String id, String kind, {String? en, String? bn, String? enNote, String? bnNote}) => {
      'id': id,
      'kind': kind,
      'sequence': 1,
      'languages': {
        'en': en == null && enNote == null ? null : {'text': en, 'note': enNote},
        'bn': bn == null && bnNote == null ? null : {'text': bn, 'note': bnNote},
      },
    };

/// Shows the view with its own little state for the per-unit choices, like the reader does.
class Harness extends StatefulWidget {
  const Harness({super.key, required this.section, this.contentLanguage = 'en', this.onShare});

  final SectionDetail section;
  final ShareText? onShare;
  final String contentLanguage;

  @override
  State<Harness> createState() => _HarnessState();
}

class _HarnessState extends State<Harness> {
  final Map<String, String> choices = {};

  @override
  Widget build(BuildContext context) => MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: StudyItemsView(
              section: widget.section,
              strings: Strings.of('en'),
              contentLanguage: widget.contentLanguage,
              unitLanguage: choices,
              onUnitLanguage: (key, value) => setState(() => choices[key] = value),
              onShare: widget.onShare ?? (text, {subject}) async {},
            ),
          ),
        ),
      );
}

SectionDetail sectionWith(List<Map<String, dynamic>> items) =>
    SectionDetail.fromJson(testSection('s1', items: items));

void main() {
  testWidgets('a question can be shared with its answer and a link to the website', (tester) async {
    final sent = <String>[];
    final section = sectionWith([
      unit('q1', 'QUESTION_ANSWER', en: 'Test question?', enNote: 'Test answer.'),
    ]);
    await tester.pumpWidget(Harness(section: section, onShare: (text, {subject}) async => sent.add(text)));
    await tester.tap(find.textContaining('Test question?'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Share'));
    await tester.pump();

    expect(sent, hasLength(1));
    expect(sent.single, startsWith('Test question?\n\nTest answer.\n\n— Master English\n'));
    expect(sent.single, contains('/study/resource?book=b1&kind=qa'));
  });

  test('a very long answer is cut in the shared message', () {
    final message = questionShareMessage(
      question: 'Q?',
      answer: 'x' * (maxSharedAnswer + 100),
      link: 'https://example.test/x',
    );
    expect(message, contains('…'));
    expect(message.length, lessThan(maxSharedAnswer + 100));
    expect(
      questionShareMessage(question: ' Q? ', link: 'L'),
      'Q?\n\n— Master English\nL',
    );
  });

  testWidgets('questions sit under brief, short and broad headings; unsorted ones come last', (tester) async {
    final section = sectionWith([
      {...unit('q1', 'QUESTION_ANSWER', en: 'Test other question'), 'sequence': 1},
      {...unit('q2', 'QUESTION_ANSWER', en: 'Test broad question'), 'sequence': 2, 'questionType': 'BROAD'},
      {...unit('q3', 'QUESTION_ANSWER', en: 'Test brief question'), 'sequence': 3, 'questionType': 'BRIEF'},
    ]);
    await tester.pumpWidget(Harness(section: section));

    expect(find.text('Brief questions'), findsOneWidget);
    expect(find.text('Broad questions'), findsOneWidget);
    expect(find.text('Short questions'), findsNothing); // an empty group is not shown
    expect(find.text('Other questions'), findsOneWidget);
    double top(String text) => tester.getTopLeft(find.text(text)).dy;
    expect(top('Brief questions'), lessThan(top('Broad questions')));
    expect(top('Broad questions'), lessThan(top('Other questions')));
  });

  testWidgets('a book with no sorted question keeps the plain list without headings', (tester) async {
    final section = sectionWith([unit('q1', 'QUESTION_ANSWER', en: 'Test question')]);
    await tester.pumpWidget(Harness(section: section));

    expect(find.textContaining('Test question'), findsOneWidget);
    expect(find.text('Other questions'), findsNothing);
  });

  testWidgets('one unit switches on its own, the others stay', (tester) async {
    final section = sectionWith([
      unit('a', 'SUMMARY', en: 'Test summary A', bn: 'পরীক্ষা এ'),
    ]);
    await tester.pumpWidget(Harness(section: section));
    expect(find.text('Test summary A'), findsOneWidget);
    await tester.tap(find.text('বাং'));
    await tester.pump();
    expect(find.text('পরীক্ষা এ'), findsOneWidget);
    expect(find.text('Test summary A'), findsNothing);
  });

  testWidgets('a missing Bangla version shows English with a notice, never an empty block', (tester) async {
    final section = sectionWith([unit('a', 'SUMMARY', en: 'Test summary A')]);
    await tester.pumpWidget(Harness(section: section, contentLanguage: 'bn'));
    expect(find.text('Test summary A'), findsOneWidget);
    expect(find.text('The Bangla version is not available yet.'), findsOneWidget);
    expect(find.text('BN'), findsNothing); // no switch when only one language exists
  });

  testWidgets('the study material default language decides what opens first', (tester) async {
    final section = sectionWith([unit('a', 'SUMMARY', en: 'Test summary A', bn: 'পরীক্ষা এ')]);
    await tester.pumpWidget(Harness(section: section, contentLanguage: 'bn'));
    expect(find.text('পরীক্ষা এ'), findsOneWidget);
  });

  testWidgets('original text: Bangla shows the explanation, labelled as not a translation', (tester) async {
    final section = sectionWith([
      unit('o', 'ORIGINAL_TEXT', en: 'Test original paragraph.'),
      unit('x', 'BANGLA_EXPLANATION', bn: 'পরীক্ষামূলক ব্যাখ্যা'),
    ]);
    await tester.pumpWidget(Harness(section: section));
    expect(find.text('Test original paragraph.'), findsOneWidget);
    await tester.tap(find.text('বাং'));
    await tester.pump();
    expect(find.text('Bangla explanation (not a translation)'), findsOneWidget);
    expect(find.text('পরীক্ষামূলক ব্যাখ্যা'), findsWidgets);
    expect(find.text('Test original paragraph.'), findsNothing);
  });

  testWidgets('original text with no Bangla explanation shows English and a notice', (tester) async {
    final section = sectionWith([unit('o', 'ORIGINAL_TEXT', en: 'Test original paragraph.')]);
    await tester.pumpWidget(Harness(section: section, contentLanguage: 'bn'));
    expect(find.text('Test original paragraph.'), findsOneWidget);
    expect(find.text('The Bangla version is not available yet.'), findsOneWidget);
  });
  testWidgets('formatted text is drawn with its formatting; plain units are unchanged', (tester) async {
    final section = sectionWith([
      {
        'id': 'f',
        'kind': 'SUMMARY',
        'sequence': 1,
        'languages': {
          'en': {'text': 'Test plain twin', 'html': '<p>Test <strong>formatted</strong> text</p>', 'note': null},
          'bn': null,
        },
      },
      unit('p', 'SUMMARY', en: 'Test plain unit'),
    ]);
    await tester.pumpWidget(Harness(section: section));
    expect(find.textContaining('Test formatted text', findRichText: true), findsOneWidget);
    expect(find.text('Test plain twin'), findsNothing);
    expect(find.text('Test plain unit'), findsOneWidget);
  });
  testWidgets('a Content Studio section is shown as formatted text, English or Bangla', (tester) async {
    final section = sectionWith([
      {
        'id': 'n',
        'kind': 'NOTES',
        'sequence': 1,
        'languages': {
          'en': {'text': 'Test studio plain', 'html': '<p>Test <strong>studio</strong> words</p>', 'note': null},
          'bn': {'text': 'পরীক্ষা', 'html': '<p>পরীক্ষা লেখা</p>', 'note': null},
        },
      },
    ]);
    expect(StudyKind.parse('NOTES'), StudyKind.notes);
    await tester.pumpWidget(Harness(section: section));
    expect(find.textContaining('Test studio words', findRichText: true), findsOneWidget);
    expect(find.text('Test studio plain'), findsNothing);
    await tester.tap(find.text('বাং'));
    await tester.pump();
    expect(find.textContaining('পরীক্ষা লেখা', findRichText: true), findsOneWidget);
  });
}
