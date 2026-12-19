import 'package:flutter/material.dart';

import '../l10n/strings.dart';
import '../models/academic.dart';
import '../services/app_services.dart';
import '../services/app_settings.dart';
import 'status_views.dart';

/// Three linked drop-downs: university, then its programs, then the levels of that program.
/// [onChanged] gets the complete choice, or null while it is incomplete.
class CoursePicker extends StatefulWidget {
  const CoursePicker({
    super.key,
    required this.services,
    required this.onChanged,
    this.initial,
  });

  final AppServices services;
  final CourseChoice? initial;
  final ValueChanged<CourseChoice?> onChanged;

  @override
  State<CoursePicker> createState() => _CoursePickerState();
}

class _CoursePickerState extends State<CoursePicker> {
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
    _load();
  }

  void _report() {
    final u = _university;
    final p = _program;
    final l = _level;
    widget.onChanged(u != null && p != null && l != null
        ? CourseChoice(university: u, program: p, level: l)
        : null);
  }

  static Named? _find(List<Named> items, String? id) {
    if (id == null) return null;
    for (final item in items) {
      if (item.id == id) return item;
    }
    return null;
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failed = false;
    });
    try {
      final repository = widget.services.repository;
      final universities = await repository.universities();
      List<Named>? programs;
      List<Named>? levels;
      Named? university;
      Named? program;
      Named? level;
      final initial = widget.initial;
      if (initial != null) {
        university = _find(universities.items, initial.university.id);
        if (university != null) {
          programs = (await repository.programs(university.id)).items;
          program = _find(programs, initial.program.id);
          if (program != null) {
            levels = (await repository.levels(program.id)).items;
            level = _find(levels, initial.level.id);
          }
        }
      }
      if (!mounted) return;
      setState(() {
        _universities = universities.items;
        _offline = universities.offline;
        _programs = programs;
        _levels = levels;
        _university = university;
        _program = program;
        _level = level;
        _loading = false;
      });
      _report();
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
    });
    _report();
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
    });
    _report();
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
        if (_loading) {
          return Padding(
            padding: const EdgeInsets.all(24),
            child: Center(child: LoadingView(strings: strings)),
          );
        }
        if (_universities == null) {
          return ErrorView(strings: strings, onRetry: _load);
        }
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (_offline) Text(strings['common.notConnected']),
            if (_offline) const SizedBox(height: 12),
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
              onSelected: (level) {
                setState(() => _level = level);
                _report();
              },
            ),
            if (_failed) ...[
              const SizedBox(height: 16),
              Text(strings['common.loadError']),
            ],
          ],
        );
      },
    );
  }
}
