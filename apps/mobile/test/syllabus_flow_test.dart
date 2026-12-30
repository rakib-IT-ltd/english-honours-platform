import 'package:english_honours_app/app.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fakes.dart';

// Clearly labelled TEST data only: not real academic material.
Map<String, Object?> _routes() => {
      'universities': [
        {'id': 'u1', 'nameEn': 'Test University', 'code': 'tu'},
      ],
      'academic-programs': [
        {'id': 'p1', 'nameEn': 'Test Program', 'code': 'tp', 'departmentId': 'd1'},
      ],
      'academic-levels': [
        {'id': 'l1', 'nameEn': 'Test Level', 'sequence': 1},
      ],
      'departments': [
        {'id': 'd1', 'nameEn': 'Test Department'},
      ],
      'syllabuses': [
        {
          'id': 's1',
          'versionLabel': 'TEST v1',
          'verificationStatus': 'UNVERIFIED',
          'academicSessionId': 'a1',
        },
      ],
      'academic-sessions/a1': {'id': 'a1', 'label': 'TEST 2000-01'},
      'courses': [
        {
          'id': 'c1',
          'code': 'T-101',
          'titleEn': 'Test Course',
          'credits': 4,
          'marks': 100,
          'classHours': 60,
          'sequence': 1,
        },
      ],
      'books': [
        {
          'id': 'b1',
          'courseId': 'c1',
          'titleEn': 'Test Book',
          'author': 'Test Author',
          'publisher': 'Test Publisher',
          'sequence': 1,
        },
      ],
    };

void _tallScreen(WidgetTester tester) {
  tester.view.physicalSize = const Size(600, 6000);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

Future<void> _chooseHonours(WidgetTester tester) async {
  await tester.ensureVisible(find.text('Honours'));
  await tester.tap(find.text('Honours'));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('choosing university, program and level opens the syllabus page', (tester) async {
    _tallScreen(tester);
    final env = await buildServices(_routes());
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();

    expect(find.text('Choose your program'), findsNothing);
    await _chooseHonours(tester);
    await tester.tap(find.text('Test University'));
    await tester.pumpAndSettle();
    // Honours has exactly one program here, so it is chosen and the program step is skipped.
    expect(find.text('Choose your program'), findsNothing);
    expect(find.text('Choose your level'), findsOneWidget);
    // The result panel shows the version for the choice once the level is chosen.
    await tester.tap(find.text('Test Level'));
    await tester.pumpAndSettle();

    expect(find.text('Selected University: Test University'), findsOneWidget);
    expect(find.text('Test Level'), findsWidgets);
    expect(find.text('Book list'), findsOneWidget);
    expect(find.text('Test Book'), findsOneWidget);
    expect(find.text('by Test Author'), findsOneWidget);
    expect(find.text('Publisher: Test Publisher'), findsOneWidget);
    expect(find.text('Study centre →'), findsOneWidget);
    expect(find.textContaining('TEST 2000-01'), findsOneWidget);
    expect(find.text('Department: Test Department'), findsOneWidget);
    expect(find.text('Not yet verified'), findsWidgets);

    // The choice is kept on this phone.
    expect(env.services.settings.course?.level.id, 'l1');
  });

  testWidgets('the Course Details tab lists credits, marks and class hours', (tester) async {
    _tallScreen(tester);
    final env = await buildServices(_routes());
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();
    await _chooseHonours(tester);
    await tester.tap(find.text('Test University'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Test Level'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Course Details'));
    await tester.pumpAndSettle();
    expect(find.text('T-101'), findsOneWidget);
    expect(find.text('Test Course'), findsOneWidget);
    expect(find.text('Credits: 4 · Marks: 100 · Class hours: 60'), findsOneWidget);
  });

  testWidgets('a saved course starts preselected on the home page', (tester) async {
    _tallScreen(tester);
    final env = await buildServices(_routes());
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();
    await _chooseHonours(tester);
    await tester.tap(find.text('Test University'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Test Level'));
    await tester.pumpAndSettle();
    // The syllabus page has no top bar (like the website); the phone's back button goes back.
    tester.state<NavigatorState>(find.byType(Navigator).first).pop();
    await tester.pumpAndSettle();

    expect(find.text('Choose your program'), findsOneWidget);
    expect(find.text('Choose your level'), findsOneWidget);
    expect(find.text('Version: TEST v1'), findsOneWidget);
    expect(find.text('View syllabus and books →'), findsOneWidget);
  });
}
