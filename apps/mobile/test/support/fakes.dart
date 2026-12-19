import 'dart:async';
import 'dart:convert';

import 'package:english_honours_app/core/network/api_client.dart';
import 'package:english_honours_app/shared/services/app_services.dart';
import 'package:english_honours_app/shared/services/account_controller.dart';
import 'package:english_honours_app/shared/services/app_settings.dart';
import 'package:english_honours_app/shared/services/auth_service.dart';
import 'package:english_honours_app/shared/services/study_repository.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// A scripted server: maps "path?query" (path without the /api/v1 prefix) to a JSON value.
/// A path that is missing answers 404. Set [offline] to make every request fail to connect.
class FakeServer {
  FakeServer(this.routes);

  final Map<String, Object?> routes;
  bool offline = false;
  final List<Uri> requests = [];
  final List<http.Request> sent = [];

  MockClient get client => MockClient((request) async {
        requests.add(request.url);
        sent.add(request);
        if (offline) throw http.ClientException('no connection');
        final path = request.url.path.replaceFirst('/api/v1/', '');
        final query = request.url.query;
        final body = routes['${request.method} $path?$query'] ??
            routes['${request.method} $path'] ??
            routes['$path?$query'] ??
            routes[path];
        if (body == null) return http.Response('{}', 404);
        if (body is int) return http.Response('{}', body);
        return http.Response.bytes(
          utf8.encode(jsonEncode(body)),
          200,
          headers: {'content-type': 'application/json; charset=utf-8'},
        );
      });
}

/// A scripted sign-in service. [signInError] makes the next sign-in fail.
class FakeAuthService implements AuthService {
  FakeAuthService({this.isAvailable = true, SignedInUser? user}) : _user = user;

  final bool isAvailable;
  SignedInUser? _user;
  AuthErrorKind? signInError;
  final StreamController<SignedInUser?> _changes = StreamController<SignedInUser?>.broadcast();
  final List<String> calls = [];

  @override
  bool get available => isAvailable;

  @override
  SignedInUser? get currentUser => _user;

  @override
  Stream<SignedInUser?> get userChanges => _changes.stream;

  @override
  Future<String?> idToken() async => _user == null ? null : 'test-token';

  void _set(SignedInUser? user) {
    _user = user;
    _changes.add(user);
  }

  void _maybeFail() {
    final error = signInError;
    if (error != null) throw AuthFailure(error);
  }

  @override
  Future<void> signInWithEmail(String email, String password) async {
    calls.add('signIn:$email');
    _maybeFail();
    _set(SignedInUser(uid: 'u1', email: email));
  }

  @override
  Future<void> register(String email, String password) async {
    calls.add('register:$email');
    _maybeFail();
    _set(SignedInUser(uid: 'u1', email: email));
  }

  @override
  Future<bool> signInWithGoogle() async {
    calls.add('google');
    _maybeFail();
    _set(const SignedInUser(uid: 'u1', email: 'g@example.test'));
    return true;
  }

  @override
  Future<void> sendPasswordReset(String email) async => calls.add('reset:$email');

  @override
  Future<void> signOut() async {
    calls.add('signOut');
    _set(null);
  }
}

Future<({AppServices services, FakeServer server, SharedPreferences prefs, FakeAuthService auth})>
    buildServices(
  Map<String, Object?> routes, {
  Map<String, Object> savedPrefs = const {},
  FakeAuthService? auth,
}) async {
  SharedPreferences.setMockInitialValues(savedPrefs);
  final prefs = await SharedPreferences.getInstance();
  final server = FakeServer(routes);
  final api = ApiClient(baseUrl: 'http://api.test/api/v1', client: server.client);
  final authService = auth ?? FakeAuthService();
  final settings = AppSettings(prefs);
  final repository = StudyRepository(api, prefs);
  return (
    services: AppServices(
      settings: settings,
      repository: repository,
      account: AccountController(
        auth: authService,
        api: api,
        repository: repository,
        settings: settings,
      ),
    ),
    server: server,
    prefs: prefs,
    auth: authService,
  );
}

// Clearly labelled TEST data only: not real academic material.
Map<String, dynamic> testSection(String id, {String bookId = 'b1', List<Map<String, dynamic>>? items}) => {
      'id': id,
      'bookId': bookId,
      'sequence': 1,
      'titleEn': 'Test Section $id',
      'titleBn': null,
      'subtitleEn': null,
      'subtitleBn': null,
      'isSample': false,
      'items': items ??
          [
            {
              'id': 'i-$id',
              'kind': 'SUMMARY',
              'sequence': 1,
              'languages': {
                'en': {'text': 'Test summary of $id.', 'note': null},
                'bn': {'text': 'পরীক্ষামূলক সারসংক্ষেপ', 'note': null},
              },
            },
          ],
      'previousSectionId': null,
      'nextSectionId': null,
    };
