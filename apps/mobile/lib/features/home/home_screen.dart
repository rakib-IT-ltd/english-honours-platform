import 'package:flutter/material.dart';

import '../../shared/l10n/strings.dart';
import '../../shared/models/academic.dart';
import '../../shared/services/app_services.dart';
import '../../shared/widgets/language_menu.dart';
import '../../shared/widgets/page_header.dart';
import '../../shared/widgets/status_views.dart';
import '../literature/books_screen.dart';

/// First screen: choose university, program and level, then open the syllabus and books.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key, required this.services});

  final AppServices services;

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  List<Named>? _universities;
  List<Named>? _programs;
  List<Named>? _levels;
  Named? _university;
  Named? _program;
  Named? _level;
  bool _loading = true;
  bool _failed = false;
  bool _offline = false;

  @override
  void initState() {
    super.initState();
    _loadUniversities();
  }

  Future<void> _loadUniversities() async {
    setState(() {
      _loading = true;
      _failed = false;
    });
    try {
      final result = await widget.services.repository.universities();
      if (!mounted) return;
      setState(() {
        _universities = result.items;
        _offline = result.offline;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _failed = true;
        _loading = false;
      });
    }
  }

  Future<void> _pickUniversity(Named? university) async {
    setState(() {
      _university = university;
      _program = null;
      _level = null;
      _programs = null;
      _levels = null;
      _failed = false;
    });
    if (university == null) return;
    try {
      final result = await widget.services.repository.programs(university.id);
      if (!mounted || _university?.id != university.id) return;
      setState(() => _programs = result.items);
    } catch (_) {
      if (mounted) setState(() => _failed = true);
    }
  }

  Future<void> _pickProgram(Named? program) async {
    setState(() {
      _program = program;
      _level = null;
      _levels = null;
      _failed = false;
    });
    if (program == null) return;
    try {
      final result = await widget.services.repository.levels(program.id);
      if (!mounted || _program?.id != program.id) return;
      setState(() => _levels = result.items);
    } catch (_) {
      if (mounted) setState(() => _failed = true);
    }
  }

  Widget _menu({
    required Key key,
    required String label,
    required List<Named>? items,
    required Named? selected,
    required String language,
    required ValueChanged<Named?> onSelected,
  }) {
    return DropdownMenu<Named>(
      key: key,
      label: Text(label),
      enabled: items != null,
      expandedInsets: EdgeInsets.zero,
      initialSelection: selected,
      dropdownMenuEntries: [
        for (final item in items ?? const <Named>[])
          DropdownMenuEntry<Named>(value: item, label: item.name(language)),
      ],
      onSelected: onSelected,
    );
  }

  @override
  Widget build(BuildContext context) {
    final settings = widget.services.settings;
    return ListenableBuilder(
      listenable: settings,
      builder: (context, _) {
        final language = settings.interfaceLanguage;
        final strings = Strings.of(language);
        final ready = _university != null && _program != null && _level != null;
        return Scaffold(
          appBar: AppBar(
            title: Text(strings['app.title']),
            actions: [LanguageMenuButton(settings: settings)],
          ),
          body: _loading
              ? LoadingView(strings: strings)
              : _universities == null
                  ? ErrorView(strings: strings, onRetry: _loadUniversities)
                  : ListView(
                      padding: const EdgeInsets.only(bottom: 24),
                      children: [
                        PageHeader(
                          eyebrow: strings['app.tagline'],
                          title: strings['home.choose'],
                        ),
                        if (_offline) NoticeBanner(strings['common.notConnected']),
                        Padding(
                          padding: const EdgeInsets.all(16),
                          child: Card(
                            child: Padding(
                              padding: const EdgeInsets.all(16),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  _menu(
                                    key: const ValueKey('university'),
                                    label: strings['home.university'],
                                    items: _universities,
                                    selected: _university,
                                    language: language,
                                    onSelected: _pickUniversity,
                                  ),
                                  const SizedBox(height: 16),
                                  _menu(
                                    key: ValueKey('program-${_university?.id}'),
                                    label: strings['home.program'],
                                    items: _programs,
                                    selected: _program,
                                    language: language,
                                    onSelected: _pickProgram,
                                  ),
                                  const SizedBox(height: 16),
                                  _menu(
                                    key: ValueKey('level-${_program?.id}'),
                                    label: strings['home.level'],
                                    items: _levels,
                                    selected: _level,
                                    language: language,
                                    onSelected: (level) => setState(() => _level = level),
                                  ),
                                  if (_failed) ...[
                                    const SizedBox(height: 16),
                                    Text(strings['common.loadError']),
                                  ],
                                  const SizedBox(height: 20),
                                  FilledButton(
                                    onPressed: ready
                                        ? () => Navigator.of(context).push(
                                              MaterialPageRoute<void>(
                                                builder: (_) => BooksScreen(
                                                  services: widget.services,
                                                  university: _university!,
                                                  program: _program!,
                                                  level: _level!,
                                                ),
                                              ),
                                            )
                                        : null,
                                    child: Text(strings['home.viewSyllabus']),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
        );
      },
    );
  }
}
