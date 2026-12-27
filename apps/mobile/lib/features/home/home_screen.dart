import 'package:flutter/material.dart';

import '../../core/theme/palette.dart';
import '../../shared/l10n/strings.dart';
import '../../shared/services/app_services.dart';
import '../site/site_widgets.dart';
import '../syllabus/syllabus_screen.dart';
import 'academic_selector.dart';
import 'continue_card.dart';
import 'word_card.dart';

const TextStyle _serif = TextStyle(fontFamily: serifFamily);

/// The website's home page: hero, the three steps to choose a course, "What happens next?" and
/// "Why choose our platform?".
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key, required this.services});

  final AppServices services;

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final GlobalKey _nextKey = GlobalKey();
  final GlobalKey _whyKey = GlobalKey();
  final GlobalKey _footerKey = GlobalKey();

  @override
  void initState() {
    super.initState();
    homeAnchor.addListener(_scrollToAnchor);
  }

  @override
  void dispose() {
    homeAnchor.removeListener(_scrollToAnchor);
    super.dispose();
  }

  void _scrollToAnchor() {
    final wanted = homeAnchor.value;
    if (wanted == null) return;
    homeAnchor.value = null;
    final key = switch (wanted) {
      'why' => _whyKey,
      'next' => _nextKey,
      'contact' => _footerKey,
      _ => null,
    };
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final target = key?.currentContext;
      if (target != null) {
        Scrollable.ensureVisible(target, duration: const Duration(milliseconds: 300));
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final services = widget.services;
    return ListenableBuilder(
      listenable: Listenable.merge([services.settings, services.account]),
      builder: (context, _) {
        final language = services.settings.interfaceLanguage;
        final strings = Strings.of(language);
        String t(String key) => strings['w.$key'];
        final account = services.account;
        final profile = account.me?.profile;
        final saved = services.settings.course;
        final name = account.me?.displayName ?? account.user?.displayName ?? account.user?.email;

        return SitePage(
          services: services,
          footerKey: _footerKey,
          children: [
            _Hero(strings: strings),
            if (account.signedIn)
              _SignedInNote(
                text: '${t('welcomeBack')} ',
                name: name ?? '',
                tail: profile == null ? ' ${t('completeProfile')} ' : ' ',
              ),
            if (account.signedIn && account.me != null)
              ContinueCard(key: ValueKey(account.me!.id), services: services),
            WordOfTheDayCard(services: services),
            // Starts again once the saved identity arrives, so it becomes the preselection.
            AcademicSelector(
              key: ValueKey(
                profile == null
                    ? 'none'
                    : '${profile.universityId}/${profile.academicProgramId}/${profile.academicLevelId}',
              ),
              services: services,
              initial: saved,
              onLevelChosen: (choice) async {
                await services.settings.setCourse(choice);
                if (!context.mounted) return;
                Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => SyllabusScreen(
                      services: services,
                      university: choice.university,
                      program: choice.program,
                      level: choice.level,
                    ),
                  ),
                );
              },
            ),
            _Next(key: _nextKey, strings: strings),
            _Why(key: _whyKey, strings: strings),
          ],
        );
      },
    );
  }
}

class _Hero extends StatelessWidget {
  const _Hero({required this.strings});

  final Strings strings;

  @override
  Widget build(BuildContext context) {
    String t(String key) => strings['w.$key'];
    return Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment(-1, -0.2),
          end: Alignment(1, 0.2),
          stops: [0, 0.6, 1],
          colors: [Color(0xFFFFF6EE), Color(0xFFF3F8FF), Color(0xFFE6F0FD)],
        ),
      ),
      padding: const EdgeInsets.fromLTRB(16, 26, 16, 26),
      child: SiteContainer(
        padding: EdgeInsets.zero,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
              decoration: BoxDecoration(
                color: const Color(0xFFCFE3FB),
                borderRadius: BorderRadius.circular(999),
              ),
              child: Text(
                t('heroBadge'),
                style: const TextStyle(
                  color: AppColors.navy,
                  fontWeight: FontWeight.w600,
                  fontSize: 14.4,
                ),
              ),
            ),
            const SizedBox(height: 13),
            Text(
              Strings.of('en')['w.heroTitle'],
              style: _serif.copyWith(
                color: AppColors.navy,
                fontWeight: FontWeight.w700,
                fontSize: 32,
                height: 1.1,
              ),
            ),
            const SizedBox(height: 16),
            Text(
              t('heroText'),
              style: const TextStyle(fontSize: 16.8, height: 1.6, color: AppColors.text),
            ),
            const SizedBox(height: 21),
            for (var i = 0; i < 3; i++)
              Padding(
                padding: EdgeInsets.only(bottom: i == 2 ? 0 : 11),
                child: Container(
                  padding: const EdgeInsets.only(left: 14),
                  decoration: const BoxDecoration(
                    border: Border(left: BorderSide(color: AppColors.gold, width: 3)),
                  ),
                  child: Text(
                    t('heroPoints.$i'),
                    style: const TextStyle(
                      color: AppColors.navy,
                      fontWeight: FontWeight.w600,
                      fontSize: 16,
                      height: 1.3,
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _SignedInNote extends StatelessWidget {
  const _SignedInNote({required this.text, required this.name, required this.tail});

  final String text;
  final String name;
  final String tail;

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(top: 19),
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 11),
        decoration: BoxDecoration(
          color: AppColors.band,
          borderRadius: BorderRadius.circular(10),
        ),
        child: Text.rich(
          TextSpan(
            style: const TextStyle(fontSize: 16, height: 1.6, color: AppColors.text),
            children: [
              TextSpan(text: text),
              TextSpan(text: name, style: const TextStyle(fontWeight: FontWeight.w700)),
              const TextSpan(text: '.'),
              TextSpan(text: tail),
            ],
          ),
        ),
      );
}

class _Next extends StatelessWidget {
  const _Next({super.key, required this.strings});

  final Strings strings;

  @override
  Widget build(BuildContext context) {
    String t(String key) => strings['w.$key'];
    return SiteContainer(
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 32),
      child: Container(
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(
          color: AppColors.band,
          borderRadius: BorderRadius.circular(14),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              t('nextTitle'),
              style: _serif.copyWith(
                color: AppColors.navy,
                fontWeight: FontWeight.w700,
                fontSize: 20.8,
              ),
            ),
            const SizedBox(height: 5),
            Text(t('nextText'), style: const TextStyle(fontSize: 16, height: 1.6)),
            const SizedBox(height: 24),
            Text(
              t('nextNote'),
              style: _serif.copyWith(
                fontStyle: FontStyle.italic,
                color: AppColors.navy2,
                fontSize: 17.6,
                height: 1.6,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Why extends StatelessWidget {
  const _Why({super.key, required this.strings});

  final Strings strings;

  @override
  Widget build(BuildContext context) {
    String t(String key) => strings['w.$key'];
    final items = <int>[];
    while (strings.has('w.whyItems.${items.length}.title')) {
      items.add(items.length);
    }
    return Container(
      color: AppColors.band,
      padding: const EdgeInsets.fromLTRB(0, 32, 0, 40),
      child: SiteContainer(
        child: LayoutBuilder(
          builder: (context, box) {
            // As many columns as fit with at least 220 px each, like the website's grid.
            final columns = ((box.maxWidth + 24) / (220 + 24)).floor().clamp(1, items.isEmpty ? 1 : items.length);
            final width = (box.maxWidth - 24 * (columns - 1)) / columns;
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  t('whyTitle'),
                  style: _serif.copyWith(
                    color: AppColors.navy,
                    fontWeight: FontWeight.w700,
                    fontSize: 25.6,
                  ),
                ),
                const SizedBox(height: 19),
                Wrap(
                  spacing: 24,
                  runSpacing: 24,
                  children: [
                    for (final i in items)
                      SizedBox(
                        width: width,
                        child: Column(
                          children: [
                            Text(
                              t('whyItems.$i.title'),
                              textAlign: TextAlign.center,
                              style: _serif.copyWith(
                                color: AppColors.navy,
                                fontWeight: FontWeight.w700,
                                fontSize: 17.6,
                              ),
                            ),
                            const SizedBox(height: 5),
                            Text(
                              t('whyItems.$i.text'),
                              textAlign: TextAlign.center,
                              style: const TextStyle(color: AppColors.muted, fontSize: 16, height: 1.6),
                            ),
                            if (strings.has('w.whyItems.$i.soon') && t('whyItems.$i.soon') == '1')
                              Container(
                                margin: const EdgeInsets.only(top: 6),
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 1),
                                decoration: BoxDecoration(
                                  color: Colors.white,
                                  border: Border.all(color: AppColors.border),
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                child: Text(
                                  t('comingSoon'),
                                  style: const TextStyle(color: AppColors.navy, fontSize: 12.8),
                                ),
                              ),
                          ],
                        ),
                      ),
                  ],
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}
