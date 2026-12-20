import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/theme/palette.dart';
import '../../shared/l10n/strings.dart';
import '../../shared/services/app_services.dart';
import '../site/site_widgets.dart';

const TextStyle _serif = TextStyle(fontFamily: serifFamily);

/// The bottom tabs of the study area.
enum StudyTab { home, reading, notes }

/// The route name of a book's study centre, so the other study pages can return to it.
String studyCentreRoute(String bookId) => 'study-centre:$bookId';

/// The website's study frame: its own navy header (logo, language, home, then the page's heading),
/// the "Study material language" switch, the white content column and the bottom tabs
/// Home / Reading / My Notes.
class StudyFrame extends StatelessWidget {
  const StudyFrame({
    super.key,
    required this.services,
    required this.bookId,
    required this.tab,
    required this.heading,
    required this.children,
    required this.onReading,
    required this.onNotes,
    this.controller,
  });

  final AppServices services;
  final String bookId;
  final StudyTab tab;

  /// What sits under the top bar, in the navy part (white text).
  final Widget heading;
  final List<Widget> children;

  /// The Reading and My Notes tabs (the Home tab returns to the study centre).
  final VoidCallback onReading;
  final VoidCallback onNotes;
  final ScrollController? controller;

  @override
  Widget build(BuildContext context) {
    final settings = services.settings;
    return ListenableBuilder(
      listenable: settings,
      builder: (context, _) {
        final strings = Strings.of(settings.interfaceLanguage);
        return Scaffold(
          backgroundColor: AppColors.page,
          bottomNavigationBar: _BottomTabs(
            strings: strings,
            tab: tab,
            onHome: () {
              final name = studyCentreRoute(bookId);
              Navigator.of(context).popUntil((route) => route.settings.name == name || route.isFirst);
            },
            onReading: onReading,
            onNotes: onNotes,
          ),
          body: AnnotatedRegion<SystemUiOverlayStyle>(
            value: SystemUiOverlayStyle.light,
            child: Column(
              children: [
                Container(
                  color: AppColors.navy,
                  child: SafeArea(
                    bottom: false,
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
                      child: Center(
                        child: ConstrainedBox(
                          constraints: const BoxConstraints(maxWidth: 704),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              _TopBar(services: services, strings: strings),
                              const SizedBox(height: 14),
                              heading,
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
                Expanded(
                  child: SingleChildScrollView(
                    controller: controller,
                    child: Center(
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(maxWidth: 704),
                        child: Container(
                          color: Colors.white,
                          padding: const EdgeInsets.all(16),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              _ContentLanguageBar(services: services, strings: strings),
                              const SizedBox(height: 16),
                              ...children,
                            ],
                          ),
                        ),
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

class _TopBar extends StatelessWidget {
  const _TopBar({required this.services, required this.strings});

  final AppServices services;
  final Strings strings;

  @override
  Widget build(BuildContext context) {
    final settings = services.settings;
    final bangla = settings.interfaceLanguage == 'bn';
    return Row(
      children: [
        const BrandMark(size: 38),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                strings['w.brand'].toUpperCase(),
                style: _serif.copyWith(
                  color: Colors.white,
                  fontWeight: FontWeight.w700,
                  fontSize: 15,
                  letterSpacing: 0.6,
                ),
              ),
              Text(
                bangla ? strings['w.tagline'] : 'LEARN · UNDERSTAND · EXCEL',
                style: const TextStyle(color: AppColors.onNavyMuted, fontSize: 11, letterSpacing: 0.4),
              ),
            ],
          ),
        ),
        const SizedBox(width: 8),
        SitePill(
          label: strings['w.languageSwitch'],
          onTap: () => settings.setInterfaceLanguage(bangla ? 'en' : 'bn'),
        ),
        IconButton(
          tooltip: strings['s.home'],
          color: Colors.white,
          constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
          icon: const Icon(Icons.home_outlined),
          onPressed: () => goHome(context),
        ),
      ],
    );
  }
}

/// "Study material language": EN | বাংলা. Sets the language the study material opens in.
class _ContentLanguageBar extends StatelessWidget {
  const _ContentLanguageBar({required this.services, required this.strings});

  final AppServices services;
  final Strings strings;

  @override
  Widget build(BuildContext context) {
    final settings = services.settings;
    Widget choice(String code, String label) {
      final on = settings.contentLanguage == code;
      return Expanded(
        child: InkWell(
          onTap: () => settings.setContentLanguage(code),
          child: Container(
            constraints: const BoxConstraints(minHeight: 44),
            alignment: Alignment.center,
            color: on ? AppColors.navy : Colors.white,
            child: Text(
              label,
              style: TextStyle(
                color: on ? Colors.white : AppColors.navy,
                fontWeight: FontWeight.w700,
                fontSize: 15,
              ),
            ),
          ),
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: AppColors.band,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppColors.border),
      ),
      child: Row(
        children: [
          Expanded(
            flex: 3,
            child: Text(
              strings['s.contentLanguage'],
              style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.text),
            ),
          ),
          Expanded(
            flex: 2,
            child: ClipRRect(
              borderRadius: BorderRadius.circular(8),
              child: Container(
                decoration: BoxDecoration(border: Border.all(color: AppColors.navy)),
                child: Row(children: [choice('en', 'EN'), choice('bn', 'বাংলা')]),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _BottomTabs extends StatelessWidget {
  const _BottomTabs({
    required this.strings,
    required this.tab,
    required this.onHome,
    required this.onReading,
    required this.onNotes,
  });

  final Strings strings;
  final StudyTab tab;
  final VoidCallback onHome;
  final VoidCallback onReading;
  final VoidCallback onNotes;

  @override
  Widget build(BuildContext context) {
    Widget item(StudyTab value, IconData icon, String label, VoidCallback onTap) {
      final on = value == tab;
      return Expanded(
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(icon, color: on ? AppColors.navy : AppColors.muted),
                Text(
                  label,
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: on ? FontWeight.w700 : FontWeight.w400,
                    color: on ? AppColors.navy : AppColors.muted,
                  ),
                ),
              ],
            ),
          ),
        ),
      );
    }

    return Material(
      color: Colors.white,
      elevation: 8,
      child: SafeArea(
        top: false,
        child: Row(
          children: [
            item(StudyTab.home, Icons.home_outlined, strings['s.home'], onHome),
            item(StudyTab.reading, Icons.menu_book_outlined, strings['s.reading'], onReading),
            item(StudyTab.notes, Icons.edit_note, strings['s.myNotes'], onNotes),
          ],
        ),
      ),
    );
  }
}

/// A white-on-navy heading block: optional small line, a serif title and optional lines below.
class StudyHeading extends StatelessWidget {
  const StudyHeading({super.key, required this.title, this.lines = const [], this.top});

  final String title;
  final List<String> lines;
  final Widget? top;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (top != null) top!,
          Text(
            title,
            style: _serif.copyWith(
              color: Colors.white,
              fontSize: 21.6,
              fontWeight: FontWeight.w700,
              height: 1.25,
            ),
          ),
          for (final line in lines)
            if (line.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(
                  line,
                  style: const TextStyle(color: AppColors.onNavyMuted, fontSize: 14.5, height: 1.4),
                ),
              ),
        ],
      );
}

/// A white card with rounded corners, a thin border and a coloured bar along its top edge (the
/// website's study cards). Built from a bar inside a uniform border, because Flutter cannot paint
/// rounded corners on a border whose sides have different colours.
class AccentCard extends StatelessWidget {
  const AccentCard({super.key, required this.accent, required this.child, this.margin});

  final Color accent;
  final Widget child;
  final EdgeInsetsGeometry? margin;

  @override
  Widget build(BuildContext context) => Container(
        width: double.infinity,
        margin: margin,
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppColors.border),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(height: 4, color: accent),
            Padding(padding: const EdgeInsets.all(14), child: child),
          ],
        ),
      );
}
