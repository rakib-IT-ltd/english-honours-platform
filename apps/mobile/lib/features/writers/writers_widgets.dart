import 'package:flutter/material.dart';

import '../../core/theme/palette.dart';
import '../../shared/l10n/strings.dart';
import '../../shared/models/writers.dart';
import '../../shared/rich_text/rich_html.dart';

const TextStyle _body = TextStyle(fontSize: 16, height: 1.55, color: AppColors.text);

/// A page title in the serif face the rest of the app uses.
class WriterTitle extends StatelessWidget {
  const WriterTitle(this.text, {super.key, this.size = 32});

  final String text;
  final double size;

  @override
  Widget build(BuildContext context) => Text(
        text,
        style: TextStyle(
          fontFamily: serifFamily,
          fontSize: size,
          fontWeight: FontWeight.w700,
          color: AppColors.navy,
          height: 1.2,
        ),
      );
}

/// A section heading with its text: formatted when the server sent `html`, plain otherwise.
class WriterSectionView extends StatelessWidget {
  const WriterSectionView({super.key, required this.title, required this.section});

  final String title;
  final WriterSectionText section;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            WriterTitle(title, size: 22),
            const SizedBox(height: 8),
            if (section.html != null)
              RichHtml(html: section.html!, style: _body)
            else
              Text(section.text, style: _body),
          ],
        ),
      );
}

/// A picture with its caption and credit. A picture that cannot be loaded shows its description.
class WriterPicture extends StatelessWidget {
  const WriterPicture({super.key, required this.image});

  final WriterImage image;

  @override
  Widget build(BuildContext context) {
    final url = pictureUrl(image.path);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (url != null)
            Center(
              child: ClipRRect(
                borderRadius: BorderRadius.circular(6),
                child: Image.network(
                  url,
                  fit: BoxFit.contain,
                  height: 260,
                  semanticLabel: image.altText ?? '',
                  errorBuilder: (context, error, stackTrace) => Padding(
                    padding: const EdgeInsets.all(8),
                    child: Text(
                      image.altText ?? image.caption,
                      style: const TextStyle(color: AppColors.muted, fontStyle: FontStyle.italic),
                    ),
                  ),
                ),
              ),
            ),
          const SizedBox(height: 6),
          Text(image.caption, style: const TextStyle(fontSize: 14, height: 1.4)),
          if (image.credit.isNotEmpty)
            Text(image.credit, style: const TextStyle(color: AppColors.muted, fontSize: 12)),
        ],
      ),
    );
  }
}

/// Shown while a page loads, or when it could not be loaded.
class WriterLoadState extends StatelessWidget {
  const WriterLoadState({super.key, required this.strings, required this.failed, this.onRetry});

  final Strings strings;
  final bool failed;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 24),
        child: Center(
          child: failed
              ? Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(strings['writers.error'], textAlign: TextAlign.center),
                    if (onRetry != null)
                      TextButton(onPressed: onRetry, child: Text(strings['common.retry'])),
                  ],
                )
              : const CircularProgressIndicator(),
        ),
      );
}
