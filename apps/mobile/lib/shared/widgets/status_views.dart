import 'package:flutter/material.dart';

import '../../core/theme/palette.dart';
import '../l10n/strings.dart';

/// A centered spinner with the word "Loading…".
class LoadingView extends StatelessWidget {
  const LoadingView({super.key, required this.strings});

  final Strings strings;

  @override
  Widget build(BuildContext context) => Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const CircularProgressIndicator(),
            const SizedBox(height: 12),
            Text(strings['common.loading']),
          ],
        ),
      );
}

/// An error message with a "Try again" button.
class ErrorView extends StatelessWidget {
  const ErrorView({
    super.key,
    required this.strings,
    required this.onRetry,
    this.message,
  });

  final Strings strings;
  final VoidCallback onRetry;
  final String? message;

  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(message ?? strings['common.loadError'], textAlign: TextAlign.center),
              const SizedBox(height: 12),
              FilledButton(onPressed: onRetry, child: Text(strings['common.retry'])),
            ],
          ),
        ),
      );
}

/// A one-line notice, for example "You are offline…".
class NoticeBanner extends StatelessWidget {
  const NoticeBanner(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.fromLTRB(16, 12, 16, 4),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        decoration: BoxDecoration(
          color: AppColors.goldTint,
          borderRadius: BorderRadius.circular(12),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Padding(
              padding: EdgeInsets.only(top: 2),
              child: Icon(Icons.info_outline, size: 18, color: AppColors.goldInk),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                text,
                style: const TextStyle(fontSize: 14, color: AppColors.goldInk, height: 1.4),
              ),
            ),
          ],
        ),
      );
}
