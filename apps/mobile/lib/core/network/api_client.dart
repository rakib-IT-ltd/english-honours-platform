import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

/// Why a request did not give an answer.
enum ApiFailure {
  /// The server answered 404: the page is not (or no longer) published.
  notFound,

  /// The server could not be reached (no connection, timeout).
  offline,

  /// The server answered with some other error (including "too many requests").
  server,
}

class ApiException implements Exception {
  const ApiException(this.failure, [this.statusCode]);

  final ApiFailure failure;
  final int? statusCode;

  @override
  String toString() => 'ApiException($failure, $statusCode)';
}

/// Minimal JSON-over-HTTP client for the public API. No secrets live here; the base URL comes from
/// `--dart-define=API_BASE_URL=...` (see AppConfig).
class ApiClient {
  ApiClient({
    required this.baseUrl,
    http.Client? client,
    this.timeout = const Duration(seconds: 20),
  }) : _client = client ?? http.Client();

  final String baseUrl;
  final Duration timeout;
  final http.Client _client;

  Uri uri(String path, [Map<String, String>? query]) {
    final base = baseUrl.endsWith('/')
        ? baseUrl.substring(0, baseUrl.length - 1)
        : baseUrl;
    final full = Uri.parse('$base/$path');
    if (query == null || query.isEmpty) return full;
    return full.replace(queryParameters: query);
  }

  /// The decoded JSON body of a GET. Throws [ApiException] on any problem.
  Future<Object?> getJson(String path, {Map<String, String>? query}) async {
    final http.Response response;
    try {
      response = await _client
          .get(uri(path, query), headers: const {'Accept': 'application/json'})
          .timeout(timeout);
    } catch (_) {
      throw const ApiException(ApiFailure.offline);
    }
    if (response.statusCode == 404) {
      throw const ApiException(ApiFailure.notFound, 404);
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(ApiFailure.server, response.statusCode);
    }
    try {
      return jsonDecode(utf8.decode(response.bodyBytes));
    } catch (_) {
      throw ApiException(ApiFailure.server, response.statusCode);
    }
  }

  void close() => _client.close();
}
