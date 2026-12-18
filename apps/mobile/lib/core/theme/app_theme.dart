import 'package:flutter/material.dart';

/// One calm theme for the whole app. Study text is large and has generous line spacing because most
/// students read on a phone.
ThemeData buildAppTheme() {
  final base = ThemeData(
    colorSchemeSeed: const Color(0xFF24539F),
    useMaterial3: true,
  );
  return base.copyWith(
    textTheme: base.textTheme.copyWith(
      bodyLarge: base.textTheme.bodyLarge?.copyWith(height: 1.6, fontSize: 17),
    ),
  );
}
