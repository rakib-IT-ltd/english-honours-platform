String? _text(Object? value) => value is String ? value : null;

/// The student's saved course (ids only; names come from the public lists).
class StudentProfile {
  const StudentProfile({
    required this.universityId,
    required this.academicProgramId,
    required this.academicLevelId,
  });

  factory StudentProfile.fromJson(Map<String, dynamic> json) => StudentProfile(
        universityId: json['universityId'] as String,
        academicProgramId: json['academicProgramId'] as String,
        academicLevelId: json['academicLevelId'] as String,
      );

  final String universityId;
  final String academicProgramId;
  final String academicLevelId;
}

/// The signed-in student as the API describes them (`GET /me`).
class Me {
  const Me({
    required this.id,
    required this.email,
    required this.role,
    this.displayName,
    this.emailVerified = false,
    this.profile,
    this.phone,
    this.collegeName,
    this.sessionLabel,
    this.rollNumber,
    this.registrationNumber,
    this.hasPhoto = false,
    this.photoUpdatedAt,
  });

  factory Me.fromJson(Map<String, dynamic> json) => Me(
        id: json['id'] as String,
        email: json['email'] as String,
        displayName: _text(json['displayName']),
        role: _text(json['role']) ?? 'STUDENT',
        emailVerified: json['emailVerified'] == true,
        profile: json['profile'] is Map<String, dynamic>
            ? StudentProfile.fromJson(json['profile'] as Map<String, dynamic>)
            : null,
        phone: _text(json['phone']),
        collegeName: _text(json['collegeName']),
        sessionLabel: _text(json['sessionLabel']),
        rollNumber: _text(json['rollNumber']),
        registrationNumber: _text(json['registrationNumber']),
        hasPhoto: json['hasPhoto'] == true,
        photoUpdatedAt: _text(json['photoUpdatedAt']),
      );

  final String id;
  final String email;
  final String? displayName;

  /// 'STUDENT', 'EDITOR' or 'OWNER'.
  final String role;
  final bool emailVerified;
  final StudentProfile? profile;

  /// Optional details the student chose to add (all may be absent).
  final String? phone;
  final String? collegeName;
  final String? sessionLabel;
  final String? rollNumber;
  final String? registrationNumber;

  /// Whether a profile photo was saved; [photoUpdatedAt] changes whenever it does.
  final bool hasPhoto;
  final String? photoUpdatedAt;

  bool get isStaff => role == 'OWNER' || role == 'EDITOR';
}
