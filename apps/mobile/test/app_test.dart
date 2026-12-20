import 'package:english_honours_app/app.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fakes.dart';

void main() {
  testWidgets('the home page shows the website hero and the universities, in both languages', (
    tester,
  ) async {
    final env = await buildServices({
      'universities': [
        {'id': 'u1', 'nameEn': 'Test University', 'nameBn': 'পরীক্ষা বিশ্ববিদ্যালয়', 'code': 'tu'},
      ],
    });
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();
    expect(find.text('English Honours Learning Platform'), findsOneWidget);
    expect(find.text('Your Academic Journey Starts Here'), findsOneWidget);
    expect(find.text('Choose your university'), findsOneWidget);
    expect(find.text('Test University'), findsOneWidget);
    expect(find.text('TU'), findsOneWidget);

    await env.services.settings.setInterfaceLanguage('bn');
    await tester.pumpAndSettle();
    expect(find.text('আপনার একাডেমিক যাত্রা শুরু হোক এখানে'), findsOneWidget);
    expect(find.text('পরীক্ষা বিশ্ববিদ্যালয়'), findsOneWidget);
  });

  testWidgets('a failed load shows the website message', (tester) async {
    final env = await buildServices({});
    env.server.offline = true;
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();
    expect(
      find.text('Could not load data from the platform. Please try again later.'),
      findsOneWidget,
    );
  });
}
