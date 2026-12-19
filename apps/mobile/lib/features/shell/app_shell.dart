import 'package:flutter/material.dart';

import '../../shared/l10n/strings.dart';
import '../../shared/services/app_services.dart';
import '../account/account_screen.dart';
import '../home/home_screen.dart';
import '../study/study_tab.dart';

/// The three tabs with the bottom bar: Home (choose a course), Study (syllabus, books, reading) and
/// Account (sign in, profile). Each tab keeps its place while you switch.
class AppShell extends StatefulWidget {
  const AppShell({super.key, required this.services});

  final AppServices services;

  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> {
  int _index = 0;

  void _select(int index) => setState(() => _index = index);

  @override
  Widget build(BuildContext context) {
    final settings = widget.services.settings;
    return ListenableBuilder(
      listenable: settings,
      builder: (context, _) {
        final strings = Strings.of(settings.interfaceLanguage);
        return Scaffold(
          body: IndexedStack(
            index: _index,
            children: [
              HomeScreen(services: widget.services, onViewSyllabus: () => _select(1)),
              StudyTab(services: widget.services, onChooseCourse: () => _select(0)),
              AccountScreen(services: widget.services),
            ],
          ),
          bottomNavigationBar: NavigationBar(
            selectedIndex: _index,
            onDestinationSelected: _select,
            destinations: [
              NavigationDestination(
                icon: const Icon(Icons.home_outlined),
                selectedIcon: const Icon(Icons.home),
                label: strings['nav.home'],
              ),
              NavigationDestination(
                icon: const Icon(Icons.menu_book_outlined),
                selectedIcon: const Icon(Icons.menu_book),
                label: strings['nav.study'],
              ),
              NavigationDestination(
                icon: const Icon(Icons.person_outline),
                selectedIcon: const Icon(Icons.person),
                label: strings['nav.account'],
              ),
            ],
          ),
        );
      },
    );
  }
}
