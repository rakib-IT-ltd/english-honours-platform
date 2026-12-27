import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:http/http.dart' as http;

/// Why a request did not give an answer.
enum ApiFailure {
  /// The server answered 404: the page is not (or no longer) published.
  notFound,

  /// The server answered 401 or 403: not signed in, or not allowed.
  unauthorized,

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

  Map<String, String> _headers(String? token, {bool json = false}) => {
        'Accept': 'application/json',
        if (json) 'Content-Type': 'application/json',
        if (token != null) 'Authorization': 'Bearer $token',
      };

  /// The decoded JSON body of a GET. Throws [ApiException] on any problem. A [token] (the signed-in
  /// student's Firebase ID token) is sent only when given: public reads never carry one.
  Future<Object?> getJson(String path, {Map<String, String>? query, String? token}) {
    return _handle(() => _client.get(uri(path, query), headers: _headers(token)));
  }

  /// A request with a JSON body (PUT, PATCH, POST). Same error rules as [getJson].
  Future<Object?> sendJson(
    String method,
    String path, {
    Object? body,
    String? token,
  }) {
    return _handle(() async {
      final request = http.Request(method, uri(path))
        ..headers.addAll(_headers(token, json: true))
        ..body = jsonEncode(body ?? <String, Object?>{});
      return http.Response.fromStream(await _client.send(request));
    });
  }

  /// A GET whose answer is a file (the profile photo): its bytes, or null when there is none (404).
  Future<Uint8List?> getBytes(String path, {String? token}) async {
    final http.Response response;
    try {
      response = await _client.get(uri(path), headers: _headers(token)).timeout(timeout);
    } catch (_) {
      throw const ApiException(ApiFailure.offline);
    }
    if (response.statusCode == 404) return null;
    if (response.statusCode == 401 || response.statusCode == 403) {
      throw ApiException(ApiFailure.unauthorized, response.statusCode);
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(ApiFailure.server, response.statusCode);
    }
    return response.bodyBytes;
  }

  /// A PUT whose body is a file (the profile photo). The answer is JSON, as for [sendJson].
  Future<Object?> putBytes(
    String path,
    Uint8List bytes, {
    required String contentType,
    String? token,
  }) {
    return _handle(() async {
      final request = http.Request('PUT', uri(path))
        ..headers.addAll(_headers(token))
        ..headers['Content-Type'] = contentType
        ..bodyBytes = bytes;
      return http.Response.fromStream(await _client.send(request));
    });
  }

  Future<Object?> _handle(Future<http.Response> Function() call) async {
    final http.Response response;
    try {
      response = await call().timeout(timeout);
    } catch (_) {
      throw const ApiException(ApiFailure.offline);
    }
    if (response.statusCode == 404) {
      throw const ApiException(ApiFailure.notFound, 404);
    }
    if (response.statusCode == 401 || response.statusCode == 403) {
      throw ApiException(ApiFailure.unauthorized, response.statusCode);
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(ApiFailure.server, response.statusCode);
    }
    if (response.bodyBytes.isEmpty) return null; // e.g. 204 after a delete
    try {
      return jsonDecode(utf8.decode(response.bodyBytes));
    } catch (_) {
      throw ApiException(ApiFailure.server, response.statusCode);
    }
  }

  void close() => _client.close();
}
