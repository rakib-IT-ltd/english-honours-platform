import 'dart:convert';

import 'package:english_honours_app/shared/models/academic.dart';
import 'package:english_honours_app/shared/services/account_controller.dart';
import 'package:english_honours_app/shared/services/app_settings.dart';
import 'package:english_honours_app/shared/services/auth_service.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fakes.dart';

Map<String, Object?> meJson({String? name, Map<String, Object?>? profile}) => {
      'id': 'm1',
      'email': 'a@x.test',
      'displayName': name,
      'role': 'STUDENT',
      'preferredLanguage': 'en',
      'contentLanguage': 'en',
      'emailVerified': true,
      'profile': profile,
    };

void main() {
  test('signed out at first; signing in loads the account with the token', () async {
    final env = await buildServices({'me': meJson()});
    final account = env.services.account;
    expect(account.status, AccountStatus.signedOut);

    await account.signInWithEmail('a@x.test', 'secret1');
    await pumpEventQueue();

    expect(account.status, AccountStatus.ready);
    expect(account.me?.email, 'a@x.test');
    final request = env.server.sent.firstWhere((r) => r.url.path.endsWith('/me'));
    expect(request.headers['Authorization'], 'Bearer test-token');
  });

  test('public reads never carry a token', () async {
    final env = await buildServices({
      'universities': [
        {'id': 'u1', 'nameEn': 'Test University'},
      ],
    });
    await env.services.repository.universities();
    expect(env.server.sent.single.headers.containsKey('Authorization'), isFalse);
  });

  test('a server error while loading the account shows as failed, signing out clears it', () async {
    final env = await buildServices({'me': 500});
    final account = env.services.account;
    await account.signInWithEmail('a@x.test', 'secret1');
    await pumpEventQueue();
    expect(account.status, AccountStatus.failed);

    await account.signOut();
    await pumpEventQueue();
    expect(account.status, AccountStatus.signedOut);
    expect(account.me, isNull);
  });

  test('a name given at registration is saved once the account exists', () async {
    final env = await buildServices({
      'me': meJson(),
      'PATCH me': meJson(name: 'Test Student'),
    });
    final account = env.services.account;
    await account.register('a@x.test', 'secret1', name: 'Test Student');
    await pumpEventQueue();

    expect(account.me?.displayName, 'Test Student');
    final patch = env.server.sent.firstWhere((r) => r.method == 'PATCH');
    expect((jsonDecode(patch.body) as Map)['displayName'], 'Test Student');
  });

  test('saving details sends trimmed values, an empty one clears, and the reply is kept', () async {
    final env = await buildServices({
      'me': meJson(),
      'PATCH me': {
        ...meJson(),
        'phone': '+8801700000000',
        'collegeName': 'Test College',
        'rollNumber': null,
      },
    });
    final account = env.services.account;
    await account.signInWithEmail('a@x.test', 'secret1');
    await pumpEventQueue();

    await account.updateDetails(
      phone: ' +8801700000000 ',
      collegeName: 'Test College',
      sessionLabel: '',
      rollNumber: '  ',
      registrationNumber: '',
    );

    final body = jsonDecode(env.server.sent.lastWhere((r) => r.method == 'PATCH').body) as Map;
    expect(body['phone'], '+8801700000000');
    expect(body['sessionLabel'], isNull);
    expect(body['rollNumber'], isNull);
    expect(account.me?.phone, '+8801700000000');
    expect(account.me?.collegeName, 'Test College');
    expect(account.me?.rollNumber, isNull);
  });

  test('saving the course sends the ids and remembers the choice on the phone', () async {
    final env = await buildServices({
      'me': meJson(),
      'PUT me/profile': meJson(
        profile: {'universityId': 'u1', 'academicProgramId': 'p1', 'academicLevelId': 'l1'},
      ),
    });
    final account = env.services.account;
    await account.signInWithEmail('a@x.test', 'secret1');
    await pumpEventQueue();

    await account.saveCourse(
      const CourseChoice(
        university: Named(id: 'u1', nameEn: 'Test University'),
        program: Named(id: 'p1', nameEn: 'Test Program'),
        level: Named(id: 'l1', nameEn: 'Test Level'),
      ),
    );

    expect(account.me?.profile?.academicLevelId, 'l1');
    expect(env.services.settings.course?.level.id, 'l1');
    final put = env.server.sent.firstWhere((r) => r.method == 'PUT');
    expect(jsonDecode(put.body), {
      'universityId': 'u1',
      'academicProgramId': 'p1',
      'academicLevelId': 'l1',
    });
  });

  test('a course saved in the profile becomes the course on this phone', () async {
    final env = await buildServices({
      'me': meJson(
        profile: {'universityId': 'u1', 'academicProgramId': 'p1', 'academicLevelId': 'l1'},
      ),
      'universities': [
        {'id': 'u1', 'nameEn': 'Test University'},
      ],
      'academic-programs?universityId=u1': [
        {'id': 'p1', 'nameEn': 'Test Program'},
      ],
      'academic-levels?academicProgramId=p1': [
        {'id': 'l1', 'nameEn': 'Test Level'},
      ],
    });
    await env.services.account.signInWithEmail('a@x.test', 'secret1');
    await pumpEventQueue();

    expect(env.services.settings.course?.level.nameEn, 'Test Level');
  });

  test('a sign-in problem reaches the caller as an AuthFailure', () async {
    final env = await buildServices({});
    env.auth.signInError = AuthErrorKind.invalidCredentials;
    await expectLater(
      env.services.account.signInWithEmail('a@x.test', 'wrong'),
      throwsA(isA<AuthFailure>().having((e) => e.kind, 'kind', AuthErrorKind.invalidCredentials)),
    );
    expect(env.services.account.status, AccountStatus.signedOut);
  });

  test('the chosen course survives a restart', () async {
    final env = await buildServices({});
    await env.services.settings.setCourse(
      const CourseChoice(
        university: Named(id: 'u1', nameEn: 'Test University', nameBn: 'পরীক্ষা'),
        program: Named(id: 'p1', nameEn: 'Test Program'),
        level: Named(id: 'l1', nameEn: 'Test Level'),
      ),
    );
    final reopened = AppSettings(env.prefs);
    expect(reopened.course?.university.nameBn, 'পরীক্ষা');
    expect(reopened.course?.level.id, 'l1');
  });

  test('an AuthFailure can carry the technical code', () {
    const failure = AuthFailure(AuthErrorKind.unknown, 'operation-not-allowed');
    expect(failure.kind, AuthErrorKind.unknown);
    expect(failure.code, 'operation-not-allowed');
    expect(const AuthFailure(AuthErrorKind.network).code, isNull);
  });
}
