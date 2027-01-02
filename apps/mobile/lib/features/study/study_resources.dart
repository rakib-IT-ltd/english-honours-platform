import 'package:flutter/material.dart';

import '../../shared/models/study.dart';

/// One of the website's study resources: the kind it lists (null for the student's own notes) and
/// its soft colours.
class StudyResource {
  const StudyResource(this.id, this.kind, this.background, this.accent);

  /// The API name, also the key of its name and hint in the strings ("s.resourceNames.<id>").
  final String id;
  final StudyKind? kind;
  final Color background;
  final Color accent;
}

const List<StudyResource> studyResources = [
  StudyResource('ORIGINAL_TEXT', StudyKind.originalText, Color(0xFFE7F0FF), Color(0xFF24539F)),
  StudyResource('BANGLA_EXPLANATION', StudyKind.banglaExplanation, Color(0xFFF0EAFE), Color(0xFF5A3FA6)),
  StudyResource('SUMMARY', StudyKind.summary, Color(0xFFE5F5EA), Color(0xFF1D7342)),
  StudyResource('CRITICAL_ANALYSIS', StudyKind.criticalAnalysis, Color(0xFFFFF0E3), Color(0xFFA64F17)),
  StudyResource('QUOTATION', StudyKind.quotation, Color(0xFFFCEAF0), Color(0xFFA82A56)),
  StudyResource('QUESTION_ANSWER', StudyKind.questionAnswer, Color(0xFFE4F5F4), Color(0xFF14706C)),
  StudyResource('VOCABULARY', StudyKind.vocabulary, Color(0xFFFFF7DF), Color(0xFF7F6200)),
  StudyResource('NOTES', null, Color(0xFFECEFF3), Color(0xFF424D5E)),
];

/// Only in the reader (a section's central ideas have no resource page of their own).
const StudyResource centralIdeaResource =
    StudyResource('CENTRAL_IDEA', StudyKind.centralIdea, Color(0xFFE9F1FA), Color(0xFF1F3864));

/// A section written in the Content Studio: read on its own tab, never a tile of the study centre.
const StudyResource studioResource =
    StudyResource('STUDIO', StudyKind.notes, Color(0xFFE7F0FF), Color(0xFF24539F));

StudyResource get notesResource => studyResources.last;

StudyResource resourceOfKind(StudyKind kind) {
  if (kind == StudyKind.centralIdea) return centralIdeaResource;
  if (kind == StudyKind.notes) return studioResource;
  return studyResources.firstWhere((resource) => resource.kind == kind);
}
