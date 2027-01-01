import 'package:english_honours_app/app.dart';
import 'package:english_honours_app/features/site/site_widgets.dart';
import 'package:english_honours_app/shared/services/auth_service.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fakes.dart';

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

Finder _inHeader(String text) =>
    find.descendant(of: find.byType(SiteHeader), matching: find.text(text));

Future<void> _openMenu(WidgetTester tester) async {
  await tester.tap(find.byTooltip('Menu'));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('the menu button opens Home, About, Help, Contact and the buttons', (tester) async {
    final env = await buildServices({});
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();
    expect(_inHeader('About'), findsNothing);

    await _openMenu(tester);
    expect(_inHeader('Home'), findsOneWidget);
    expect(_inHeader('About'), findsOneWidget);
    expect(_inHeader('Help'), findsOneWidget);
    expect(_inHeader('Contact'), findsOneWidget);
    expect(_inHeader('বাংলা'), findsOneWidget);
    expect(_inHeader('Sign In'), findsOneWidget);
  });

  testWidgets('the language button in the menu switches the page to Bangla', (tester) async {
    final env = await buildServices({});
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();
    await _openMenu(tester);
    await tester.tap(_inHeader('বাংলা'));
    await tester.pumpAndSettle();
    expect(find.text('আপনার শেখার যাত্রা শুরু হোক এখানে।'), findsOneWidget);
    expect(env.services.settings.interfaceLanguage, 'bn');
  });

  testWidgets('the home page ends with the website footer', (tester) async {
    final env = await buildServices({});
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();
    expect(find.text('Better Learning. Brighter Future.'), findsOneWidget);
    expect(find.text('Why choose our platform?'), findsOneWidget);
    expect(find.text('What happens next?'), findsOneWidget);
  });

  testWidgets('Sign In is not available when this build has no sign-in', (tester) async {
    final env = await buildServices({}, auth: FakeAuthService(isAvailable: false));
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();
    await _openMenu(tester);
    await tester.tap(_inHeader('Sign In'));
    await tester.pumpAndSettle();
    expect(find.byType(TextField), findsNothing);
  });

  testWidgets('signing in from the menu shows the account, then signing out', (tester) async {
    final env = await buildServices({'me': _me()});
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();
    await _openMenu(tester);
    await tester.tap(_inHeader('Sign In'));
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextField).at(0), 'a@x.test');
    await tester.enterText(find.byType(TextField).at(1), 'secret1');
    await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
    await tester.pumpAndSettle();

    expect(env.auth.calls, contains('signIn:a@x.test'));
    // The home page no longer shows a "Signed in as" card; the menu shows the account instead.
    expect(find.textContaining('Signed in as', findRichText: true), findsNothing);

    await _openMenu(tester);
    expect(_inHeader('My profile'), findsOneWidget);
    await tester.tap(_inHeader('My profile'));
    await tester.pumpAndSettle();
    expect(find.text('Student'), findsOneWidget);
    expect(find.text('No name added'), findsOneWidget);

    await _openMenu(tester);
    await tester.tap(_inHeader('Sign out'));
    await tester.pumpAndSettle();
    expect(env.auth.calls, contains('signOut'));
  });

  testWidgets('a wrong password shows a message and stays on the form', (tester) async {
    final env = await buildServices({});
    env.auth.signInError = AuthErrorKind.invalidCredentials;
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();
    await _openMenu(tester);
    await tester.tap(_inHeader('Sign In'));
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
    await _openMenu(tester);
    await tester.tap(_inHeader('Sign In'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
    await tester.pumpAndSettle();
    expect(find.text('Please enter a valid e-mail address and your password.'), findsOneWidget);
    expect(env.auth.calls, isEmpty);
  });
}
