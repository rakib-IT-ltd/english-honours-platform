import 'package:flutter/material.dart';

import '../../core/theme/palette.dart';
import '../../shared/l10n/strings.dart';
import '../../shared/models/writers.dart';
import '../../shared/services/app_services.dart';
import '../site/site_widgets.dart';
import '../writers/writers_screens.dart';

/// The parts of the redesigned home page: hero, level cards, writer profiles, feature strip.

/// "Learn English. / Move Forward." with the books picture on the right.
class HomeHero extends StatelessWidget {
  const HomeHero({super.key, required this.strings});

  final Strings strings;

  @override
  Widget build(BuildContext context) {
    String t(String key) => strings['w.$key'];
    return Container(
      width: double.infinity,
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.centerLeft,
          end: Alignment.centerRight,
          colors: [Color(0xFFF4F8FF), Color(0xFFE8F0FF), Color(0xFFDFE9FB)],
        ),
      ),
      child: SiteContainer(
        padding: EdgeInsets.zero,
        child: Stack(
          children: [
            Positioned(
              right: 0,
              top: 0,
              bottom: 0,
              width: 190,
              child: ShaderMask(
                blendMode: BlendMode.dstIn,
                shaderCallback: (rect) => const LinearGradient(
                  colors: [Colors.transparent, Colors.black],
                  stops: [0, 0.3],
                ).createShader(rect),
                child: Image.asset(
                  'assets/images/hero-books.jpg',
                  fit: BoxFit.contain,
                  alignment: Alignment.centerRight,
                  excludeFromSemantics: true,
                ),
              ),
            ),
            SizedBox(
              width: double.infinity,
              child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 26, 16, 30),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    t('homeLine1'),
                    style: const TextStyle(
                      color: AppColors.deep,
                      fontWeight: FontWeight.w800,
                      fontSize: 34,
                      height: 1.05,
                    ),
                  ),
                  Text(
                    t('homeLine2'),
                    style: const TextStyle(
                      color: AppColors.royal,
                      fontWeight: FontWeight.w800,
                      fontSize: 34,
                      height: 1.05,
                    ),
                  ),
                  const SizedBox(height: 12),
                  SizedBox(
                    width: 210,
                    child: Text(
                      t('homeSub'),
                      style: const TextStyle(fontSize: 16, height: 1.4, color: Color(0xFF1C2740)),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Container(
                    width: 72,
                    height: 5,
                    decoration: BoxDecoration(
                      color: AppColors.accent,
                      borderRadius: BorderRadius.circular(3),
                    ),
                  ),
                ],
              ),
            ),
            ),
          ],
        ),
      ),
    );
  }
}

class _LevelLook {
  const _LevelLook(this.background, this.ink, this.icon);

  final Color background;
  final Color ink;
  final IconData icon;
}

const Map<String, _LevelLook> _levelLooks = {
  'ssc': _LevelLook(Color(0xFFE4EEFC), Color(0xFF1D57B5), Icons.menu_book_outlined),
  'hsc': _LevelLook(Color(0xFFDFF5EA), Color(0xFF0F7A4A), Icons.auto_stories_outlined),
  'honours': _LevelLook(Color(0xFFFFF0D4), Color(0xFFD8861A), Icons.school_outlined),
  'masters': _LevelLook(Color(0xFFF1E2F8), Color(0xFF6B2F9A), Icons.workspace_premium_outlined),
};

/// "Choose Your Academic Level": SSC and HSC are shown as "Coming soon"; Honours and Masters open
/// the university step below the cards.
class LevelCards extends StatelessWidget {
  const LevelCards({super.key, required this.strings, required this.track, required this.onTrack});

  final Strings strings;

  /// "HONOURS", "MASTERS" or null.
  final String? track;
  final void Function(String track) onTrack;

  @override
  Widget build(BuildContext context) {
    String t(String key) => strings['w.$key'];
    final ids = <String>[];
    while (strings.has('w.levelCards.${ids.length}.id')) {
      ids.add(t('levelCards.${ids.length}.id'));
    }
    return SiteContainer(
      padding: const EdgeInsets.fromLTRB(16, 26, 16, 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            t('levelsTitle'),
            textAlign: TextAlign.center,
            style: const TextStyle(
              color: AppColors.deep,
              fontWeight: FontWeight.w800,
              fontSize: 23,
              height: 1.2,
            ),
          ),
          const SizedBox(height: 16),
          LayoutBuilder(
            builder: (context, box) {
              final columns = box.maxWidth >= 720 ? 4 : 2;
              final width = (box.maxWidth - 14 * (columns - 1)) / columns;
              return Wrap(
                spacing: 14,
                runSpacing: 14,
                children: [
                  for (var i = 0; i < ids.length; i++)
                    SizedBox(
                      width: width,
                      child: _LevelCard(
                        id: ids[i],
                        name: t('levelCards.$i.name'),
                        sub: t('levelCards.$i.sub'),
                        soon: t('comingSoon'),
                        selected: (ids[i] == 'honours' && track == 'HONOURS') ||
                            (ids[i] == 'masters' && track == 'MASTERS'),
                        onTap: ids[i] == 'honours'
                            ? () => onTrack('HONOURS')
                            : ids[i] == 'masters'
                                ? () => onTrack('MASTERS')
                                : null,
                      ),
                    ),
                ],
              );
            },
          ),
        ],
      ),
    );
  }
}

class _LevelCard extends StatelessWidget {
  const _LevelCard({
    required this.id,
    required this.name,
    required this.sub,
    required this.soon,
    required this.selected,
    required this.onTap,
  });

  final String id;
  final String name;
  final String sub;
  final String soon;
  final bool selected;

  /// Null for a level that is not available yet.
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final look = _levelLooks[id] ?? _levelLooks['ssc']!;
    return Material(
      color: look.background,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Container(
          constraints: const BoxConstraints(minHeight: 128),
          padding: const EdgeInsets.fromLTRB(14, 12, 12, 12),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: selected ? AppColors.deep : Colors.transparent, width: 2),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(look.icon, size: 30, color: look.ink),
              const SizedBox(height: 6),
              Text(
                name,
                style: const TextStyle(
                  color: AppColors.deep,
                  fontWeight: FontWeight.w800,
                  fontSize: 21,
                  height: 1.15,
                ),
              ),
              Text(sub, style: const TextStyle(color: Color(0xFF2A3A5A), fontSize: 13.5)),
              const SizedBox(height: 8),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Expanded(
                    child: onTap == null
                        ? Text(
                            soon,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              color: Color(0xFF55627A),
                              fontWeight: FontWeight.w700,
                              fontSize: 12,
                            ),
                          )
                        : const SizedBox.shrink(),
                  ),
                  Opacity(
                    opacity: onTap == null ? 0.55 : 1,
                    child: Container(
                      width: 30,
                      height: 30,
                      decoration: BoxDecoration(color: look.ink, shape: BoxShape.circle),
                      child: const Icon(Icons.arrow_forward, size: 18, color: Colors.white),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// "Writer Profiles" under the level cards. It always shows; until a writer is published it holds
/// a plain note. A failed load hides it.
class HomeWriters extends StatefulWidget {
  const HomeWriters({super.key, required this.services, required this.strings});

  final AppServices services;
  final Strings strings;

  @override
  State<HomeWriters> createState() => _HomeWritersState();
}

class _HomeWritersState extends State<HomeWriters> {
  List<WriterCard>? _writers;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final library = await widget.services.repository.writers();
      if (mounted) setState(() => _writers = library.writers);
    } catch (_) {
      // Hidden while loading and when the list cannot be loaded.
    }
  }

  @override
  Widget build(BuildContext context) {
    final writers = _writers;
    if (writers == null) return const SizedBox.shrink();
    String t(String key) => widget.strings['w.$key'];
    final shown = writers.take(4).toList();
    return SiteContainer(
      padding: const EdgeInsets.fromLTRB(16, 18, 16, 8),
      child: Container(
        padding: const EdgeInsets.fromLTRB(14, 18, 14, 16),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(20),
          gradient: const LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [Color(0xFFE8F1FF), Color(0xFFF1F6FF)],
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              t('writersTitle'),
              textAlign: TextAlign.center,
              style: const TextStyle(
                color: AppColors.deep,
                fontWeight: FontWeight.w800,
                fontSize: 22,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              t('writersSub'),
              textAlign: TextAlign.center,
              style: const TextStyle(color: AppColors.muted, fontSize: 14.5, height: 1.45),
            ),
            const SizedBox(height: 14),
            if (shown.isEmpty)
              Text(
                t('writersSoon'),
                textAlign: TextAlign.center,
                style: const TextStyle(color: AppColors.muted, fontSize: 15, height: 1.5),
              )
            else ...[
              for (final writer in shown)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Material(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(12),
                    child: InkWell(
                      borderRadius: BorderRadius.circular(12),
                      onTap: () => openWriter(context, widget.services, writer.slug),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              writer.name,
                              style: const TextStyle(
                                color: AppColors.deep,
                                fontWeight: FontWeight.w700,
                                fontSize: 16.5,
                              ),
                            ),
                            if (writer.lifeSpan.isNotEmpty)
                              Text(
                                writer.lifeSpan,
                                style: const TextStyle(color: AppColors.muted, fontSize: 13),
                              ),
                            Text(
                              '${writer.nationality} · ${writer.occupation}',
                              style: const TextStyle(fontSize: 13.5),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              const SizedBox(height: 4),
              Center(
                child: TextButton(
                  onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => WritersScreen(services: widget.services),
                    ),
                  ),
                  child: Text(
                    t('writersAll'),
                    style: const TextStyle(
                      color: AppColors.royal,
                      fontWeight: FontWeight.w700,
                      fontSize: 15.5,
                    ),
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// Study Materials, Video Lectures, Exam Preparation, Useful Links. Study Materials scrolls to the
/// level cards; the others are not available yet.
class FeatureStrip extends StatelessWidget {
  const FeatureStrip({super.key, required this.strings, required this.onStudyMaterials});

  final Strings strings;
  final VoidCallback onStudyMaterials;

  static const _icons = [
    Icons.menu_book_outlined,
    Icons.play_circle_outline,
    Icons.edit_note_outlined,
    Icons.link,
  ];

  @override
  Widget build(BuildContext context) {
    String t(String key) => strings['w.$key'];
    final count = _icons.length;
    return SiteContainer(
      padding: const EdgeInsets.fromLTRB(16, 18, 16, 24),
      child: LayoutBuilder(
        builder: (context, box) {
          final columns = box.maxWidth >= 720 ? 4 : 2;
          final width = (box.maxWidth - 12 * (columns - 1)) / columns;
          return Wrap(
            spacing: 12,
            runSpacing: 12,
            children: [
              for (var i = 0; i < count; i++)
                SizedBox(
                  width: width,
                  child: Material(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(14),
                    child: InkWell(
                      borderRadius: BorderRadius.circular(14),
                      onTap: i == 0 ? onStudyMaterials : null,
                      child: Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: AppColors.border),
                        ),
                        child: Row(
                          children: [
                            Icon(_icons[i], size: 28, color: AppColors.royal),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    t('featureItems.$i.title'),
                                    style: const TextStyle(
                                      color: AppColors.deep,
                                      fontWeight: FontWeight.w700,
                                      fontSize: 14.5,
                                    ),
                                  ),
                                  Text(
                                    i == 0 ? t('featureItems.$i.sub') : t('comingSoon'),
                                    style: const TextStyle(color: AppColors.muted, fontSize: 12.5),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}
