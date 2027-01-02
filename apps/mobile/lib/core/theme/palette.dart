import 'package:flutter/material.dart';

import '../../shared/models/study.dart';

/// The website's colours, so the app and the site look like one product.
abstract final class AppColors {
  static const navy = Color(0xFF2F5597);

  /// The redesigned header, footer and home page: deep navy, gold accent, royal blue.
  static const deep = Color(0xFF062A63);
  static const accent = Color(0xFFF6C026);
  static const royal = Color(0xFF1450B8);
  static const gold = Color(0xFFED7D31);
  static const page = Color(0xFFF4F6FA);
  static const text = Color(0xFF1C2740);
  static const muted = Color(0xFF55627A);
  static const border = Color(0xFFC9D8EE);
  static const onNavyMuted = Color(0xFFD6E2F7);
  static const blueTint = Color(0xFFE2ECFB);
  static const blueInk = Color(0xFF2F5597);
  static const greenTint = Color(0xFFD9F1E3);
  static const greenInk = Color(0xFF1D7342);
  static const goldTint = Color(0xFFFFF0E3);
  static const goldInk = Color(0xFF9C4A0C);

  // The website's own variables (see apps/web/src/styles/globals.css), used by the site pages.
  static const navy2 = Color(0xFF1F3864);
  static const band = Color(0xFFEEF4FC);
  static const siteBlueTint = Color(0xFFEAF3FF);
  static const siteGreenTint = Color(0xFFE8F6F0);
  static const siteGreenBorder = Color(0xFFA9DCC7);
  static const siteGreen = Color(0xFF0F7A58);
  static const ok = Color(0xFF1D6B3A);
  static const warn = Color(0xFF9C4A0C);
  static const menuLine = Color(0xFF5A80CC);
  static const noticeBg = Color(0xFFFAFCFF);
  static const statWarm = Color(0xFFFFF1E6);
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
      StudyKind.notes => const Color(0xFFE7F0FF),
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
      StudyKind.notes => Icons.menu_book_outlined,
    };
