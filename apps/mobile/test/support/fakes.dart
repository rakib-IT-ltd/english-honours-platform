import 'dart:convert';

import 'package:english_honours_app/core/network/api_client.dart';
import 'package:english_honours_app/shared/services/app_services.dart';
import 'package:english_honours_app/shared/services/app_settings.dart';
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

  MockClient get client => MockClient((request) async {
        requests.add(request.url);
        if (offline) throw http.ClientException('no connection');
        final path = request.url.path.replaceFirst('/api/v1/', '');
        final query = request.url.query;
        final body = routes['$path?$query'] ?? routes[path];
        if (body == null) return http.Response('{}', 404);
        return http.Response.bytes(
          utf8.encode(jsonEncode(body)),
          200,
          headers: {'content-type': 'application/json; charset=utf-8'},
        );
      });
}

Future<({AppServices services, FakeServer server, SharedPreferences prefs})> buildServices(
  Map<String, Object?> routes, {
  Map<String, Object> savedPrefs = const {},
}) async {
  SharedPreferences.setMockInitialValues(savedPrefs);
  final prefs = await SharedPreferences.getInstance();
  final server = FakeServer(routes);
  final api = ApiClient(baseUrl: 'http://api.test/api/v1', client: server.client);
  return (
    services: AppServices(settings: AppSettings(prefs), repository: StudyRepository(api, prefs)),
    server: server,
    prefs: prefs,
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
