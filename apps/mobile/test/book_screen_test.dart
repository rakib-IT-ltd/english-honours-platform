import 'package:english_honours_app/features/literature/book_screen.dart';
import 'package:english_honours_app/shared/models/academic.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fakes.dart';

// Clearly labelled TEST data only: not real academic material.
const _course = Course(id: 'c1', code: 'T-101', titleEn: 'Test Course');
const _book = Book(id: 'b1', courseId: 'c1', titleEn: 'Test Book', author: 'Test Author');

Map<String, Object?> _routes({List<Object?> sections = const []}) => {
      'books/b1': {
        'id': 'b1',
        'titleEn': 'Test Book',
        'author': 'Test Author',
        'publisher': 'Test Publisher',
        'edition': 'Test Edition',
        'publicationYear': 1999,
        'description': 'A test description.',
      },
      'books/b1/sections': sections,
    };

void main() {
  testWidgets('shows the book facts and opens the sections from Study centre', (tester) async {
    final env = await buildServices(_routes(sections: [testSection('s1')]));
    await tester.pumpWidget(
      MaterialApp(home: BookScreen(services: env.services, book: _book, course: _course)),
    );
    await tester.pumpAndSettle();

    expect(find.text('Test Book'), findsOneWidget);
    expect(find.text('T-101 · Test Course'), findsOneWidget);
    expect(find.text('Test Publisher'), findsOneWidget);
    expect(find.text('Test Edition'), findsOneWidget);
    expect(find.text('1999'), findsOneWidget);
    expect(find.text('A test description.'), findsOneWidget);

    await tester.tap(find.text('Study centre'));
    await tester.pumpAndSettle();
    expect(find.text('Test Section s1'), findsOneWidget);
  });

  testWidgets('says material is coming soon when the book has no sections', (tester) async {
    final env = await buildServices(_routes());
    await tester.pumpWidget(
      MaterialApp(home: BookScreen(services: env.services, book: _book, course: _course)),
    );
    await tester.pumpAndSettle();
    expect(find.text('Notes, summaries and questions for this book are coming soon.'), findsOneWidget);
  });

  testWidgets('still shows the known facts when the details cannot be read', (tester) async {
    final env = await buildServices({});
    await tester.pumpWidget(
      MaterialApp(home: BookScreen(services: env.services, book: _book, course: _course)),
    );
    await tester.pumpAndSettle();
    expect(find.text('Test Author'), findsWidgets);
    expect(find.text('Study centre'), findsOneWidget);
  });
}
