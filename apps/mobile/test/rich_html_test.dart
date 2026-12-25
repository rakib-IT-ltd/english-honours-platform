import 'package:english_honours_app/core/config/app_config.dart';
import 'package:english_honours_app/shared/models/study.dart';
import 'package:english_honours_app/shared/rich_text/rich_html.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

Widget host(String html) => MaterialApp(
      home: Scaffold(body: SingleChildScrollView(child: RichHtml(html: html))),
    );

void main() {
  group('reading the html', () {
    test('builds a tree and decodes entities', () {
      final nodes = parseHtml('<p>A &amp; B &lt;ok&gt;</p><p>Two</p>');
      expect(nodes.length, 2);
      expect(nodes.first.tag, 'p');
      expect(nodes.first.children.first.text, 'A & B <ok>');
    });

    test('keeps nesting, void tags and attributes', () {
      final nodes = parseHtml('<p style="text-align: center">x<br>y<strong>z</strong></p><hr />');
      expect(nodes.length, 2);
      expect(nodes.first.css['text-align'], 'center');
      expect(nodes.first.children.map((n) => n.tag).toList(), ['', 'br', '', 'strong']);
      expect(nodes.last.tag, 'hr');
    });

    test('never throws on broken markup', () {
      expect(() => parseHtml('<p><strong>open'), returnsNormally);
      expect(() => parseHtml('</p></div>text<'), returnsNormally);
      expect(() => parseHtml(''), returnsNormally);
    });

    test('reads colours and lengths', () {
      expect(parseCssColour('#0b2a5b'), const Color(0xFF0B2A5B));
      expect(parseCssColour('#fff'), const Color(0xFFFFFFFF));
      expect(parseCssColour('rgb(255, 0, 0)'), const Color(0xFFFF0000));
      expect(parseCssColour('url(x)'), isNull);
      expect(parseCssLength('2em', 16), 32);
      expect(parseCssLength('18px', 16), 18);
      expect(parseCssLength('auto', 16), isNull);
    });
  });

  group('drawing the html', () {
    testWidgets('shows English and Bangla text, bold and lists', (tester) async {
      await tester.pumpWidget(host(
        '<p>Test <strong>bold</strong> text</p><p>পরীক্ষার লেখা</p>'
        '<ul><li><p>One</p></li><li><p>Two</p></li></ul>'
        '<ol><li><p>First</p></li></ol>',
      ));
      expect(find.textContaining('Test bold text', findRichText: true), findsOneWidget);
      expect(find.textContaining('পরীক্ষার লেখা', findRichText: true), findsOneWidget);
      expect(find.text('One', findRichText: true), findsOneWidget);
      expect(find.text('Two', findRichText: true), findsOneWidget);
      expect(find.text('\u2022'), findsNWidgets(2));
      expect(find.text('1.'), findsOneWidget);
    });

    testWidgets('shows headings, quotes, dividers and tables', (tester) async {
      await tester.pumpWidget(host(
        '<h2>Test heading</h2><blockquote><p>Test quote</p></blockquote><hr />'
        '<table><tbody><tr><th>Head</th><th>Two</th></tr><tr><td>Cell</td><td>Cell two</td></tr></tbody></table>',
      ));
      expect(find.textContaining('Test heading', findRichText: true), findsOneWidget);
      expect(find.textContaining('Test quote', findRichText: true), findsOneWidget);
      expect(find.byType(Divider), findsOneWidget);
      expect(find.byType(Table), findsOneWidget);
      expect(find.text('Cell two', findRichText: true), findsOneWidget);
    });

    testWidgets('a ragged table does not break', (tester) async {
      await tester.pumpWidget(host(
        '<table><tr><td>A</td><td>B</td></tr><tr><td>C</td></tr></table>',
      ));
      expect(tester.takeException(), isNull);
      expect(find.byType(Table), findsOneWidget);
    });

    testWidgets('nested lists and mixed marks draw', (tester) async {
      await tester.pumpWidget(host(
        '<ul><li><p>Outer</p><ul><li><p>Inner</p></li></ul></li></ul>'
        '<p><u><s>both</s></u> <mark>marked</mark> <span style="color: #b3261e">red</span></p>',
      ));
      expect(tester.takeException(), isNull);
      expect(find.text('Inner', findRichText: true), findsOneWidget);
      expect(find.textContaining('both marked red', findRichText: true), findsOneWidget);
    });
  });

  group('pictures', () {
    test('only our own stored pictures get an address', () {
      expect(
        pictureUrl('/study-images/abc', base: 'https://api.example/api/v1'),
        'https://api.example/api/v1/study-images/abc',
      );
      expect(
        pictureUrl('/study-images/abc', base: 'https://api.example/api/v1/'),
        'https://api.example/api/v1/study-images/abc',
      );
      expect(pictureUrl('https://evil.example/x.png'), isNull);
      expect(pictureUrl('data:image/png;base64,AAAA'), isNull);
      expect(pictureUrl('/study-images/'), isNull);
      expect(pictureUrl(null), isNull);
    });

    testWidgets('draws a stored picture between paragraphs, and nothing for other addresses',
        (tester) async {
      await tester.pumpWidget(host(
        '<p>Before</p><img src="/study-images/abc" alt="A map">'
        '<img src="https://evil.example/x.png" alt="bad"><p>After</p>',
      ));
      expect(find.byType(Image), findsOneWidget);
      final image = tester.widget<Image>(find.byType(Image));
      expect((image.image as NetworkImage).url, '${AppConfig.apiBaseUrl}/study-images/abc');
      expect(find.text('Before', findRichText: true), findsOneWidget);
      expect(find.text('After', findRichText: true), findsOneWidget);
    });
  });

  group('the study model', () {
    test('keeps the formatted version next to the plain text', () {
      final item = StudyItem.fromJson({
        'id': 'a',
        'sequence': 1,
        'languages': {
          'en': {'text': 'Test plain', 'html': '<p>Test <strong>plain</strong></p>', 'note': null},
          'bn': null,
        },
      }, StudyKind.summary);
      expect(item.en?.text, 'Test plain');
      expect(item.en?.html, '<p>Test <strong>plain</strong></p>');
    });

    test('older replies without html still read', () {
      final item = StudyItem.fromJson({
        'id': 'a',
        'sequence': 1,
        'languages': {
          'en': {'text': 'Test plain', 'note': null},
          'bn': null,
        },
      }, StudyKind.summary);
      expect(item.en?.html, isNull);
    });
  });
}
