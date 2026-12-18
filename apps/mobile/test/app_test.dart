import 'package:english_honours_app/app.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fakes.dart';

void main() {
  testWidgets('the home screen lists universities and switches language', (tester) async {
    final env = await buildServices({
      'universities': [
        {'id': 'u1', 'nameEn': 'Test University', 'nameBn': 'পরীক্ষা বিশ্ববিদ্যালয়', 'code': 'tu'},
      ],
    });
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();
    expect(find.text('English Honours'), findsOneWidget);
    expect(find.text('Choose your course of study'), findsOneWidget);
    expect(find.text('View syllabus and books'), findsOneWidget);

    await env.services.settings.setInterfaceLanguage('bn');
    await tester.pumpAndSettle();
    expect(find.text('ইংরেজি অনার্স'), findsOneWidget);
    expect(find.text('আপনার পাঠক্রম বেছে নিন'), findsOneWidget);
  });

  testWidgets('a failed load shows a message and "Try again"', (tester) async {
    final env = await buildServices({});
    env.server.offline = true;
    await tester.pumpWidget(EnglishHonoursApp(services: env.services));
    await tester.pumpAndSettle();
    expect(find.text('Could not load this page.'), findsOneWidget);
    expect(find.text('Try again'), findsOneWidget);
  });
}
