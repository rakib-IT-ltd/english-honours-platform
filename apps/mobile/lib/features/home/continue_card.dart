import 'package:flutter/material.dart';

import '../../core/theme/palette.dart';
import '../../shared/l10n/strings.dart';
import '../../shared/models/academic.dart';
import '../../shared/models/search.dart';
import '../../shared/services/app_services.dart';
import '../site/site_widgets.dart';
import '../study/study_nav.dart';

/// For a signed-in student who has opened something: a card that goes straight back to it. It is a
/// convenience; when the server cannot be reached the card is simply not shown.
class ContinueCard extends StatefulWidget {
  const ContinueCard({super.key, required this.services});

  final AppServices services;

  @override
  State<ContinueCard> createState() => _ContinueCardState();
}

class _ContinueCardState extends State<ContinueCard> {
  ContinueReading? _current;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final current = await widget.services.account.loadContinue();
      if (mounted) setState(() => _current = current);
    } catch (_) {
      if (mounted) setState(() => _current = null);
    }
  }

  Future<void> _open(ContinueReading current) async {
    final book = Book(
      id: current.bookId,
      courseId: '',
      titleEn: current.bookTitleEn,
      titleBn: current.bookTitleBn,
    );
    await openReader(context, widget.services, book, null, current.sectionId);
    if (mounted) _load(); // the reading just done moves the card on
  }

  @override
  Widget build(BuildContext context) {
    final current = _current;
    if (current == null) return const SizedBox.shrink();
    return ListenableBuilder(
      listenable: widget.services.settings,
      builder: (context, _) {
        final strings = Strings.of(widget.services.settings.interfaceLanguage);
        final bn = widget.services.settings.interfaceLanguage == 'bn';
        String pick(String en, String? other) => bn && other != null && other.isNotEmpty ? other : en;
        final percent = current.totalSections == 0
            ? 0.0
            : (current.completedSections / current.totalSections).clamp(0.0, 1.0);
        final progress = current.allDone
            ? strings['continue.finished']
            : strings['continue.progress']
                .replaceAll('{done}', '${current.completedSections}')
                .replaceAll('{total}', '${current.totalSections}');
        return SiteContainer(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
          child: Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AppColors.band,
              borderRadius: BorderRadius.circular(12),
              border: const Border(left: BorderSide(color: AppColors.gold, width: 4)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  strings['continue.title'],
                  style: const TextStyle(
                    fontFamily: serifFamily,
                    fontSize: 18,
                    fontWeight: FontWeight.w700,
                    color: AppColors.navy,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  '${pick(current.bookTitleEn, current.bookTitleBn)} · '
                  '${pick(current.sectionTitleEn, current.sectionTitleBn)}',
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
                Text(progress, style: const TextStyle(color: AppColors.muted)),
                const SizedBox(height: 8),
                ClipRRect(
                  borderRadius: BorderRadius.circular(999),
                  child: LinearProgressIndicator(
                    value: percent,
                    minHeight: 8,
                    backgroundColor: const Color(0xFFDBE5F5),
                    color: AppColors.navy,
                  ),
                ),
                const SizedBox(height: 10),
                Align(
                  alignment: Alignment.centerLeft,
                  child: FilledButton(
                    onPressed: () => _open(current),
                    child: Text(
                      '${strings[current.allDone ? 'continue.review' : 'continue.button']} →',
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
