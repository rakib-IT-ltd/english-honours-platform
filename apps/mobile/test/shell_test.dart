import 'dart:convert';

import 'package:english_honours_app/app.dart';
import 'package:english_honours_app/shared/services/auth_service.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fakes.dart';

Finder _navLabel(String text) =>
    find.descendant(of: find.byType(NavigationBar), matching: find.text(text));

Map<String, Object?> _me() => {
      'id': 'm1',
      'email': 'a@x.test',
      'displayName': null,
      'role': 'STUDENT',
      'preferredLanguage': 'en',
      'contentLanguage': 'en',
      'emailVerified': true,
      'profile': null,
    };

void main() {
  testWidgets('the bottom bar has Home, Study and Account', (tester) async {
    final env = await buildServices({});
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();
    expect(_navLabel('Home'), findsOneWidget);
    expect(_navLabel('Study'), findsOneWidget);
    expect(_navLabel('Account'), findsOneWidget);
  });

  testWidgets('Study asks for a course first when none is chosen', (tester) async {
    final env = await buildServices({});
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();
    await tester.tap(_navLabel('Study'));
    await tester.pumpAndSettle();
    expect(
      find.text('Choose your course on the Home tab, then your syllabus and books appear here.'),
      findsOneWidget,
    );
  });

  testWidgets('Study shows the syllabus screen for the saved course', (tester) async {
    final env = await buildServices(
      {},
      savedPrefs: {
        'ehp.settings.course.v1': jsonEncode({
          'university': {'id': 'u1', 'nameEn': 'Test University'},
          'program': {'id': 'p1', 'nameEn': 'Test Program'},
          'level': {'id': 'l1', 'nameEn': 'Test Level'},
        }),
      },
    );
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();
    await tester.tap(_navLabel('Study'));
    await tester.pumpAndSettle();
    expect(find.text('Syllabus and books'), findsOneWidget);
  });

  testWidgets('Account says so when this build has no sign-in', (tester) async {
    final env = await buildServices({}, auth: FakeAuthService(isAvailable: false));
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();
    await tester.tap(_navLabel('Account'));
    await tester.pumpAndSettle();
    expect(find.text('Sign-in is not set up in this version of the app yet.'), findsOneWidget);
  });

  testWidgets('signing in from the Account tab shows the account', (tester) async {
    final env = await buildServices({'me': _me()});
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();
    await tester.tap(_navLabel('Account'));
    await tester.pumpAndSettle();

    await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).at(0), 'a@x.test');
    await tester.enterText(find.byType(TextField).at(1), 'secret1');
    await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
    await tester.pumpAndSettle();

    expect(env.auth.calls, contains('signIn:a@x.test'));
    expect(find.text('Student'), findsOneWidget);
    expect(find.text('a@x.test'), findsWidgets);
    expect(find.text('No name added'), findsOneWidget);
  });

  testWidgets('a wrong password shows a message and stays on the form', (tester) async {
    final env = await buildServices({});
    env.auth.signInError = AuthErrorKind.invalidCredentials;
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();
    await tester.tap(_navLabel('Account'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).at(0), 'a@x.test');
    await tester.enterText(find.byType(TextField).at(1), 'wrong');
    await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
    await tester.pumpAndSettle();
    expect(find.text('The email or password is not correct.'), findsOneWidget);
  });

  testWidgets('empty fields are rejected before anything is sent', (tester) async {
    final env = await buildServices({});
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();
    await tester.tap(_navLabel('Account'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
    await tester.pumpAndSettle();
    expect(find.text('Please enter a valid e-mail address and your password.'), findsOneWidget);
    expect(env.auth.calls, isEmpty);
  });
}
