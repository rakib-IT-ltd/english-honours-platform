import 'package:english_honours_app/app.dart';
import 'package:english_honours_app/features/account/account_screen.dart';
import 'package:english_honours_app/features/site/site_widgets.dart';
import 'package:english_honours_app/shared/services/auth_service.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fakes.dart';

// Clearly labelled TEST data only: not real academic material.
Map<String, Object?> _me({Map<String, Object?>? profile}) => {
      'id': 'm1',
      'email': 'a@x.test',
      'displayName': 'Test Student',
      'role': 'STUDENT',
      'preferredLanguage': 'en',
      'contentLanguage': 'en',
      'emailVerified': true,
      'profile': profile,
    };

Map<String, Object?> _routes() => {
      'me': _me(),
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
      'syllabuses': <Object?>[],
      'PUT me/profile': _me(
        profile: {'universityId': 'u1', 'academicProgramId': 'p1', 'academicLevelId': 'l1'},
      ),
    };

void _tallScreen(WidgetTester tester) {
  tester.view.physicalSize = const Size(600, 6000);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

void main() {
  testWidgets('signed out: the profile page asks the student to sign in', (tester) async {
    _tallScreen(tester);
    final env = await buildServices({});
    await tester.pumpWidget(MaterialApp(home: AccountScreen(services: env.services)));
    await tester.pumpAndSettle();
    expect(find.text('Your academic identity'), findsOneWidget);
    expect(find.text('Please sign in to set up your profile.'), findsOneWidget);
    expect(find.byType(SiteHeader), findsOneWidget);
  });

  testWidgets('signed in: choosing university, program and level saves the profile', (tester) async {
    _tallScreen(tester);
    final auth = FakeAuthService(user: const SignedInUser(uid: 'u1', email: 'a@x.test'));
    final env = await buildServices(_routes(), auth: auth);
    await env.services.account.refresh(); // the app does this once at start
    await tester.pumpWidget(MaterialApp(home: AccountScreen(services: env.services)));
    await tester.pumpAndSettle();

    expect(find.text('Test Student'), findsOneWidget);
    // The save button waits for a complete choice.
    expect(tester.widget<FilledButton>(find.widgetWithText(FilledButton, 'Save my profile')).onPressed,
        isNull);

    await tester.tap(find.text('Test University'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Test Program'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Test Level'));
    await tester.pumpAndSettle();
    // Choosing a level here does not open the syllabus (the profile page only saves the choice).
    expect(find.text('Your academic identity'), findsOneWidget);

    await tester.tap(find.widgetWithText(FilledButton, 'Save my profile'));
    await tester.pumpAndSettle();

    final puts = env.server.sent.where((r) => r.method == 'PUT' && r.url.path.endsWith('me/profile'));
    expect(puts, hasLength(1));
    expect(puts.first.body, contains('"academicLevelId":"l1"'));
    expect(find.text('Your profile has been saved.'), findsOneWidget);
    expect(find.text('Back to home'), findsOneWidget);
  });
}
