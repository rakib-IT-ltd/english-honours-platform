import 'package:english_honours_app/app.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fakes.dart';

void main() {
  testWidgets('the home page shows the new hero and level cards, in both languages', (tester) async {
    final env = await buildServices({
      'universities': [
        {'id': 'u1', 'nameEn': 'Test University', 'nameBn': 'পরীক্ষা বিশ্ববিদ্যালয়', 'code': 'tu'},
      ],
    });
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();
    expect(find.text('Learn English.'), findsOneWidget);
    expect(find.text('Move Forward.'), findsOneWidget);
    expect(find.text('Choose Your Academic Level'), findsOneWidget);
    expect(find.text('SSC'), findsOneWidget);
    expect(find.text('HSC'), findsOneWidget);
    expect(find.text('Coming soon'), findsWidgets);
    // The university step opens only after Honours or Masters is chosen.
    expect(find.text('Choose your university'), findsNothing);
    await tester.ensureVisible(find.text('Honours'));
    await tester.tap(find.text('Honours'));
    await tester.pumpAndSettle();
    expect(find.text('Choose your university'), findsOneWidget);
    expect(find.text('Test University'), findsOneWidget);
    expect(find.text('TU'), findsOneWidget);

    await env.services.settings.setInterfaceLanguage('bn');
    await tester.pumpAndSettle();
    expect(find.text('আপনার একাডেমিক স্তর বেছে নিন'), findsOneWidget);
    expect(find.text('পরীক্ষা বিশ্ববিদ্যালয়'), findsOneWidget);
  });

  testWidgets('Masters asks the server for master programs only', (tester) async {
    final env = await buildServices({
      'universities': [
        {'id': 'u1', 'nameEn': 'Test University', 'code': 'tu'},
      ],
      'academic-programs': [
        {'id': 'p1', 'nameEn': 'Test Masters', 'code': 'tm'},
      ],
    });
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Masters'));
    await tester.tap(find.text('Masters'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Test University'));
    await tester.pumpAndSettle();
    final asked = env.server.requests.where((u) => u.path.endsWith('academic-programs'));
    expect(asked.single.queryParameters['programmeType'], 'MASTERS');
  });

  testWidgets('Writer Profiles shows a note until a writer is published', (tester) async {
    final env = await buildServices({
      'writers': {'writers': []},
    });
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();
    expect(find.text('Writer Profiles'), findsOneWidget);
    expect(
      find.text('Writer profiles are being prepared and will appear here soon.'),
      findsOneWidget,
    );
  });

  testWidgets('a failed load shows the website message', (tester) async {
    final env = await buildServices({});
    env.server.offline = true;
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Honours'));
    await tester.tap(find.text('Honours'));
    await tester.pumpAndSettle();
    expect(
      find.text('Could not load data from the platform. Please try again later.'),
      findsOneWidget,
    );
  });
}
