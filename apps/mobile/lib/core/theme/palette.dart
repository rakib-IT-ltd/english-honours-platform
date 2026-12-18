import 'package:flutter/material.dart';

import '../../shared/models/study.dart';

/// The website's colours, so the app and the site look like one product.
abstract final class AppColors {
  static const navy = Color(0xFF0B2A5B);
  static const gold = Color(0xFFF0A830);
  static const page = Color(0xFFF4F6FA);
  static const text = Color(0xFF1C2740);
  static const muted = Color(0xFF55627A);
  static const border = Color(0xFFC9D8EE);
  static const onNavyMuted = Color(0xFFD6E2F7);
  static const blueTint = Color(0xFFE2ECFB);
  static const blueInk = Color(0xFF24539F);
  static const greenTint = Color(0xFFD9F1E3);
  static const greenInk = Color(0xFF1D7342);
  static const goldTint = Color(0xFFFFF4D6);
  static const goldInk = Color(0xFF8A5A00);
}

/// Headings and original literary text use a serif face, as on the website.
const String serifFamily = 'serif';

/// Soft background of each kind of study note (same pastel family as the website).
Color kindTint(StudyKind kind) => switch (kind) {
      StudyKind.originalText => const Color(0xFFFFFFFF),
      StudyKind.banglaExplanation => const Color(0xFFE8F6F0),
      StudyKind.summary => const Color(0xFFE9F1FA),
      StudyKind.criticalAnalysis => const Color(0xFFFFF9E8),
      StudyKind.centralIdea => const Color(0xFFE9F1FA),
      StudyKind.quotation => const Color(0xFFFCF3F6),
      StudyKind.questionAnswer => const Color(0xFFEEF9F8),
      StudyKind.vocabulary => const Color(0xFFFFFAEA),
    };

IconData kindIcon(StudyKind kind) => switch (kind) {
      StudyKind.originalText => Icons.auto_stories_outlined,
      StudyKind.banglaExplanation => Icons.translate,
      StudyKind.summary => Icons.notes,
      StudyKind.criticalAnalysis => Icons.psychology_outlined,
      StudyKind.centralIdea => Icons.lightbulb_outline,
      StudyKind.quotation => Icons.format_quote,
      StudyKind.questionAnswer => Icons.quiz_outlined,
      StudyKind.vocabulary => Icons.spellcheck,
    };
