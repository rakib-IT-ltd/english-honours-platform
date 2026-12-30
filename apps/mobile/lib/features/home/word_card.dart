import 'package:flutter/material.dart';

import '../../core/theme/palette.dart';
import '../../shared/l10n/strings.dart';
import '../../shared/models/word_of_the_day.dart';
import '../../shared/services/app_services.dart';
import '../site/site_widgets.dart';

/// One vocabulary entry a day, for everybody. A convenience: until a word is published, or when
/// the server cannot be reached, the card is simply not shown.
class WordOfTheDayCard extends StatefulWidget {
  const WordOfTheDayCard({super.key, required this.services});

  final AppServices services;

  @override
  State<WordOfTheDayCard> createState() => _WordOfTheDayCardState();
}

class _WordOfTheDayCardState extends State<WordOfTheDayCard> {
  WordOfTheDay? _word;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final word = await widget.services.repository.wordOfTheDay();
      if (mounted) setState(() => _word = word);
    } catch (_) {
      if (mounted) setState(() => _word = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final word = _word;
    if (word == null) return const SizedBox.shrink();
    return ListenableBuilder(
      listenable: widget.services.settings,
      builder: (context, _) {
        final language = widget.services.settings.interfaceLanguage;
        final strings = Strings.of(language);
        return SiteContainer(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
          child: Container(
            width: double.infinity,
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  strings['word.title'],
                  style: const TextStyle(
                    fontFamily: serifFamily,
                    fontSize: 18,
                    fontWeight: FontWeight.w700,
                    color: AppColors.navy,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  word.word,
                  style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700),
                ),
                if (word.meaningBn != null)
                  Text(
                    word.meaningBn!,
                    style: const TextStyle(fontSize: 18, color: AppColors.navy2),
                  ),
                if (word.noteEn != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Text(word.noteEn!, style: const TextStyle(color: AppColors.muted)),
                  ),
                if (word.exampleEn != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Container(
                      padding: const EdgeInsets.only(left: 10),
                      decoration: const BoxDecoration(
                        border: Border(left: BorderSide(color: AppColors.accent, width: 3)),
                      ),
                      child: Text(
                        word.exampleEn!,
                        style: const TextStyle(
                          color: AppColors.muted,
                          fontStyle: FontStyle.italic,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        );
      },
    );
  }
}
