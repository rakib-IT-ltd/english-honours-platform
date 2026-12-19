import 'dart:async';

/// Who is signed in, as far as the app needs to know.
class SignedInUser {
  const SignedInUser({required this.uid, this.email, this.displayName});

  final String uid;
  final String? email;
  final String? displayName;
}

enum AuthErrorKind {
  invalidCredentials,
  emailInUse,
  weakPassword,
  invalidEmail,
  network,
  cancelled,
  accountExists,
  unavailable,
  unknown,
}

class AuthFailure implements Exception {
  const AuthFailure(this.kind, [this.code]);

  final AuthErrorKind kind;

  /// The technical code from the sign-in service (for example "operation-not-allowed"). It is shown
  /// next to a general "something went wrong" message so a problem can be traced.
  final String? code;

  @override
  String toString() => 'AuthFailure($kind${code == null ? '' : ', $code'})';
}

/// The sign-in service. The real one talks to Firebase Authentication; tests use a fake.
abstract class AuthService {
  /// False when this build has no Firebase settings: sign-in is then not offered.
  bool get available;

  SignedInUser? get currentUser;

  /// Emits the current user (or null) now and after every sign-in and sign-out.
  Stream<SignedInUser?> get userChanges;

  /// A fresh ID token for the API, or null when nobody is signed in.
  Future<String?> idToken();

  Future<void> signInWithEmail(String email, String password);
  Future<void> register(String email, String password);

  /// Opens Google's sign-in in the browser. Returns true when the account was just created.
  Future<bool> signInWithGoogle();

  Future<void> sendPasswordReset(String email);
  Future<void> signOut();
}

/// Used when the build has no Firebase settings.
class UnavailableAuthService implements AuthService {
  const UnavailableAuthService();

  @override
  bool get available => false;

  @override
  SignedInUser? get currentUser => null;

  @override
  Stream<SignedInUser?> get userChanges => Stream<SignedInUser?>.value(null);

  @override
  Future<String?> idToken() async => null;

  Never _fail() => throw const AuthFailure(AuthErrorKind.unavailable);

  @override
  Future<void> signInWithEmail(String email, String password) async => _fail();

  @override
  Future<void> register(String email, String password) async => _fail();

  @override
  Future<bool> signInWithGoogle() async => _fail();

  @override
  Future<void> sendPasswordReset(String email) async => _fail();

  @override
  Future<void> signOut() async {}
}
