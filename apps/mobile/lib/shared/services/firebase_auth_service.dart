import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart' as fb;
import 'package:firebase_core/firebase_core.dart';

import '../../core/config/firebase_config.dart';
import 'auth_service.dart';

/// Firebase Authentication (e-mail + password and Google), the same service the website uses.
class FirebaseAuthService implements AuthService {
  FirebaseAuthService._(this._auth);

  final fb.FirebaseAuth _auth;

  /// Starts Firebase from the build-time settings. Returns null when it cannot start, so the app
  /// still opens (without sign-in).
  static Future<FirebaseAuthService?> create() async {
    if (!FirebaseConfig.isConfigured) return null;
    try {
      await Firebase.initializeApp(
        options: const FirebaseOptions(
          apiKey: FirebaseConfig.apiKey,
          appId: FirebaseConfig.appId,
          projectId: FirebaseConfig.projectId,
          messagingSenderId: FirebaseConfig.messagingSenderId,
        ),
      );
      return FirebaseAuthService._(fb.FirebaseAuth.instance);
    } catch (_) {
      return null;
    }
  }

  static SignedInUser? _map(fb.User? user) => user == null
      ? null
      : SignedInUser(uid: user.uid, email: user.email, displayName: user.displayName);

  @override
  bool get available => true;

  @override
  SignedInUser? get currentUser => _map(_auth.currentUser);

  @override
  Stream<SignedInUser?> get userChanges => _auth.authStateChanges().map(_map);

  @override
  Future<String?> idToken() async => _auth.currentUser?.getIdToken();

  Future<T> _guard<T>(Future<T> Function() action) async {
    try {
      return await action();
    } on fb.FirebaseAuthException catch (error) {
      final kind = _kind(error.code);
      // For a problem the app does not recognise, keep Firebase's own wording too (shortened), so the
      // real cause (a blocked API key, a missing fingerprint, a disabled method...) can be read.
      throw AuthFailure(kind, kind == AuthErrorKind.unknown ? _withDetail(error) : error.code);
    } catch (error) {
      throw AuthFailure(AuthErrorKind.unknown, _shorten('${error.runtimeType}: $error'));
    }
  }

  static String _withDetail(fb.FirebaseAuthException error) {
    final message = error.message;
    return message == null || message.isEmpty
        ? error.code
        : _shorten('${error.code}: $message');
  }

  static String _shorten(String text) {
    final flat = text.replaceAll(RegExp(r'\s+'), ' ').trim();
    return flat.length <= 200 ? flat : '${flat.substring(0, 200)}…';
  }

  static AuthErrorKind _kind(String code) {
    switch (code) {
      case 'invalid-credential':
      case 'wrong-password':
      case 'user-not-found':
      case 'invalid-login-credentials':
        return AuthErrorKind.invalidCredentials;
      case 'email-already-in-use':
        return AuthErrorKind.emailInUse;
      case 'weak-password':
        return AuthErrorKind.weakPassword;
      case 'invalid-email':
        return AuthErrorKind.invalidEmail;
      case 'network-request-failed':
        return AuthErrorKind.network;
      case 'canceled':
      case 'cancelled':
      case 'web-context-canceled':
      case 'popup-closed-by-user':
        return AuthErrorKind.cancelled;
      case 'account-exists-with-different-credential':
        return AuthErrorKind.accountExists;
      default:
        return AuthErrorKind.unknown;
    }
  }

  @override
  Future<void> signInWithEmail(String email, String password) => _guard(
        () => _auth.signInWithEmailAndPassword(email: email.trim(), password: password),
      );

  @override
  Future<void> register(String email, String password) => _guard(
        () => _auth.createUserWithEmailAndPassword(email: email.trim(), password: password),
      );

  @override
  Future<bool> signInWithGoogle() => _guard(() async {
        final provider = fb.GoogleAuthProvider()
          ..setCustomParameters({'prompt': 'select_account'});
        final credential = await _auth.signInWithProvider(provider);
        return credential.additionalUserInfo?.isNewUser ?? false;
      });

  @override
  Future<void> sendPasswordReset(String email) =>
      _guard(() => _auth.sendPasswordResetEmail(email: email.trim()));

  @override
  Future<void> signOut() => _guard(_auth.signOut);
}
