import 'package:flutter/material.dart';

import '../../core/theme/palette.dart';
import '../../shared/l10n/strings.dart';
import '../../shared/models/academic.dart';
import '../../shared/services/app_services.dart';
import '../../shared/services/app_settings.dart';
import '../../shared/services/study_repository.dart';
import '../site/site_widgets.dart';

enum _Status { idle, loading, ok, error }

class _Res<T> {
  const _Res(this.status, [this.data]);

  final _Status status;
  final T? data;
}

const TextStyle _serif = TextStyle(fontFamily: serifFamily);

/// University -> program -> level, as the website's three numbered steps. Everything comes from the
/// API. Choosing a level (the last step) calls [onLevelChosen].
class AcademicSelector extends StatefulWidget {
  const AcademicSelector({
    super.key,
    required this.services,
    required this.onLevelChosen,
    this.initial,
    this.showResult = true,
    this.onChanged,
    this.track,
  });

  /// "HONOURS" or "MASTERS": only programs of that kind are offered, and when exactly one matches
  /// it is chosen for the student (the program step is skipped), like the website.
  final String? track;

  final AppServices services;

  /// A saved choice (this phone's, or the signed-in student's profile) that starts preselected.
  final CourseChoice? initial;

  final void Function(CourseChoice choice) onLevelChosen;

  /// False hides the "View syllabus and books" panel (the profile page only saves the choice).
  final bool showResult;

  /// Called with the complete choice, or null while the choice is incomplete.
  final void Function(CourseChoice? choice)? onChanged;

  @override
  State<AcademicSelector> createState() => _AcademicSelectorState();
}

class _AcademicSelectorState extends State<AcademicSelector> {
  StudyRepository get _repository => widget.services.repository;

  Named? _university;
  Named? _program;
  Named? _level;

  _Res<ListResult<Named>> _universities = const _Res(_Status.loading);
  _Res<ListResult<Named>> _programs = const _Res(_Status.idle);
  _Res<List<Named>> _departments = const _Res(_Status.idle);
  _Res<ListResult<Named>> _levels = const _Res(_Status.idle);
  _Res<Syllabus?> _syllabus = const _Res(_Status.idle);

  @override
  void initState() {
    super.initState();
    final initial = widget.initial;
    if (initial != null) {
      _university = initial.university;
      _program = initial.program;
      _level = initial.level;
    }
    _run<ListResult<Named>>(_repository.universities, (r) => _universities = r, () => true);
    if (_university != null) _loadPrograms(_university!);
    if (_program != null) _loadLevels(_program!);
    if (_level != null) _loadSyllabus();
  }

  Future<void> _run<T>(
    Future<T> Function() task,
    void Function(_Res<T>) assign,
    bool Function() current,
  ) async {
    assign(_Res<T>(_Status.loading));
    try {
      final value = await task();
      if (mounted && current()) setState(() => assign(_Res<T>(_Status.ok, value)));
    } catch (_) {
      if (mounted && current()) setState(() => assign(_Res<T>(_Status.error)));
    }
  }

  void _loadPrograms(Named university) {
    _run<ListResult<Named>>(
      () => _repository.programs(university.id, programmeType: widget.track),
      (r) => _programs = r,
      () => _university == university,
    ).then((_) {
      final items = _programs.data?.items ?? const <Named>[];
      if (widget.track == null || !mounted || _university != university) return;
      if (_programs.status == _Status.ok && items.length == 1 && _program == null) {
        setState(() {
          _program = items.first;
          _loadLevels(items.first);
        });
      }
    });
    _run<List<Named>>(
      () => _repository.departments(university.id),
      (r) => _departments = r,
      () => _university == university,
    );
  }

  void _loadLevels(Named program) {
    _run<ListResult<Named>>(
      () => _repository.levels(program.id),
      (r) => _levels = r,
      () => _program == program,
    );
  }

  void _loadSyllabus() {
    final university = _university!;
    final program = _program!;
    final level = _level!;
    _run<Syllabus?>(
      () => _repository.currentSyllabus(
        universityId: university.id,
        programId: program.id,
        levelId: level.id,
      ),
      (r) => _syllabus = r,
      () => _level == level,
    );
  }

  void _chooseUniversity(Named university) {
    setState(() {
      _university = university;
      _program = null;
      _level = null;
      _programs = const _Res(_Status.idle);
      _levels = const _Res(_Status.idle);
      _syllabus = const _Res(_Status.idle);
      _loadPrograms(university);
    });
    widget.onChanged?.call(null);
  }

  void _chooseProgram(Named program) {
    setState(() {
      _program = program;
      _level = null;
      _levels = const _Res(_Status.idle);
      _syllabus = const _Res(_Status.idle);
      _loadLevels(program);
    });
    widget.onChanged?.call(null);
  }

  void _chooseLevel(Named level) {
    setState(() {
      _level = level;
      _loadSyllabus();
    });
    final choice = CourseChoice(university: _university!, program: _program!, level: level);
    widget.onChanged?.call(choice);
    if (widget.showResult) widget.onLevelChosen(choice);
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: widget.services.settings,
      builder: (context, _) {
        final language = widget.services.settings.interfaceLanguage;
        final strings = Strings.of(language);
        String t(String key) => strings['w.$key'];

        final universities = _universities.data?.items ?? const <Named>[];
        final programs = _programs.data?.items ?? const <Named>[];
        final levels = _levels.data?.items ?? const <Named>[];

        // The department of the chosen program (or the university's only department).
        Named? department;
        final departments = _departments.data ?? const <Named>[];
        final departmentId = programs.where((p) => p.id == _program?.id).firstOrNull?.departmentId;
        department = departments.where((d) => d.id == departmentId).firstOrNull ??
            (departments.length == 1 ? departments.first : null);

        String? message;
        if (_universities.status == _Status.error) {
          message = t('loadError');
        } else if (_universities.status == _Status.ok && universities.isEmpty) {
          message = t('noUniversities');
        } else if (_programs.status == _Status.error || _levels.status == _Status.error) {
          message = t('loadError');
        } else if (_programs.status == _Status.ok && programs.isEmpty) {
          message = t(widget.track == null ? 'noPrograms' : 'noTrackPrograms');
        }

        return SiteContainer(
          padding: const EdgeInsets.fromLTRB(16, 22, 16, 8),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _Step(
                number: 1,
                title: t('step1Title'),
                text: t('step1Text'),
                children: [
                  if (_universities.status == _Status.loading)
                    Text(t('loading'), style: const TextStyle(color: AppColors.muted)),
                  _ChoiceCards(
                    items: universities,
                    selectedId: _university?.id,
                    language: language,
                    badge: (item) => (item.code ?? '').padRight(2).substring(0, 2).trim().toUpperCase(),
                    onSelect: _chooseUniversity,
                  ),
                  if (message != null) DashedNotice(message),
                ],
              ),
              if (_university != null && !(widget.track != null && programs.length == 1))
                _Step(
                  number: 2,
                  title: t('step2Title'),
                  text: t('step2Text'),
                  caption: department?.name(language),
                  children: [
                    if (_programs.status == _Status.loading)
                      Text(t('loading'), style: const TextStyle(color: AppColors.muted)),
                    _ChoiceCards(
                      items: programs,
                      selectedId: _program?.id,
                      language: language,
                      badge: (item) => (item.code ?? '').padRight(2).substring(0, 2).trim().toUpperCase(),
                      onSelect: _chooseProgram,
                    ),
                  ],
                ),
              if (_program != null)
                _Step(
                  number: widget.track != null && programs.length == 1 ? 2 : 3,
                  title: t('step3Title'),
                  text: t('step3Text'),
                  children: [
                    if (_levels.status == _Status.loading)
                      Text(t('loading'), style: const TextStyle(color: AppColors.muted)),
                    _ChoiceCards(
                      items: levels,
                      selectedId: _level?.id,
                      language: language,
                      badge: (item) => '${item.sequence ?? ''}',
                      onSelect: _chooseLevel,
                    ),
                  ],
                ),
              if (widget.showResult)
                _ResultPanel(
                strings: strings,
                syllabus: _syllabus,
                complete: _university != null && _program != null && _level != null,
                onOpen: () {
                  final university = _university;
                  final program = _program;
                  final level = _level;
                  if (university == null || program == null || level == null) return;
                  widget.onLevelChosen(
                    CourseChoice(university: university, program: program, level: level),
                  );
                },
              ),
            ],
          ),
        );
      },
    );
  }
}

class _Step extends StatelessWidget {
  const _Step({
    required this.number,
    required this.title,
    required this.text,
    required this.children,
    this.caption,
  });

  final int number;
  final String title;
  final String text;
  final String? caption;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 29),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.only(bottom: 16),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 38,
                    height: 38,
                    alignment: Alignment.center,
                    decoration: const BoxDecoration(color: AppColors.navy, shape: BoxShape.circle),
                    child: Text(
                      '$number',
                      style: _serif.copyWith(color: Colors.white, fontSize: 18.4),
                    ),
                  ),
                  const SizedBox(width: 11),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          title,
                          style: _serif.copyWith(
                            color: AppColors.navy,
                            fontWeight: FontWeight.w700,
                            fontSize: 21.6,
                            height: 1.2,
                          ),
                        ),
                        Text(text, style: const TextStyle(color: AppColors.muted, fontSize: 16, height: 1.5)),
                        if (caption != null)
                          Padding(
                            padding: const EdgeInsets.only(top: 2),
                            child: Text(
                              caption!,
                              style: const TextStyle(
                                color: AppColors.navy2,
                                fontWeight: FontWeight.w600,
                                fontSize: 16,
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            ...children,
          ],
        ),
      );
}

class _ChoiceCards extends StatelessWidget {
  const _ChoiceCards({
    required this.items,
    required this.selectedId,
    required this.language,
    required this.badge,
    required this.onSelect,
  });

  final List<Named> items;
  final String? selectedId;
  final String language;
  final String Function(Named) badge;
  final void Function(Named) onSelect;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (var i = 0; i < items.length; i++)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: _ChoiceCard(
                name: items[i].name(language),
                badge: badge(items[i]),
                green: i.isOdd,
                selected: items[i].id == selectedId,
                onTap: () => onSelect(items[i]),
              ),
            ),
        ],
      );
}

class _ChoiceCard extends StatelessWidget {
  const _ChoiceCard({
    required this.name,
    required this.badge,
    required this.green,
    required this.selected,
    required this.onTap,
  });

  final String name;
  final String badge;
  final bool green;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ink = green ? AppColors.siteGreen : AppColors.navy;
    return Semantics(
      button: true,
      selected: selected,
      child: Container(
        // The gold ring of a chosen card sits just outside the card, as on the website.
        padding: const EdgeInsets.all(1),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: selected ? AppColors.gold : Colors.transparent, width: 3),
        ),
        child: Material(
          color: green ? AppColors.siteGreenTint : AppColors.siteBlueTint,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
            side: BorderSide(color: green ? AppColors.siteGreenBorder : AppColors.border),
          ),
          child: InkWell(
            onTap: onTap,
            customBorder: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
            child: Container(
              constraints: const BoxConstraints(minHeight: 64),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
              child: Row(
                children: [
                  Container(
                    width: 44,
                    height: 44,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(color: ink, shape: BoxShape.circle),
                    child: Text(
                      badge,
                      style: _serif.copyWith(
                        color: Colors.white,
                        fontWeight: FontWeight.w700,
                        fontSize: 16,
                      ),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      name,
                      style: _serif.copyWith(
                        color: ink,
                        fontWeight: FontWeight.w700,
                        fontSize: 17.6,
                        height: 1.25,
                      ),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Container(
                    width: 32,
                    height: 32,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(color: ink, shape: BoxShape.circle),
                    child: const Text('→', style: TextStyle(color: Colors.white, fontSize: 16)),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _ResultPanel extends StatelessWidget {
  const _ResultPanel({
    required this.strings,
    required this.syllabus,
    required this.complete,
    required this.onOpen,
  });

  final Strings strings;
  final _Res<Syllabus?> syllabus;
  final bool complete;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    String t(String key) => strings['w.$key'];
    const body = TextStyle(fontSize: 16, height: 1.6, color: AppColors.text);
    final found = syllabus.data;
    return Container(
      margin: const EdgeInsets.only(top: 8, bottom: 32),
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 18),
      decoration: BoxDecoration(
        border: Border.all(color: AppColors.border),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            t('resultTitle'),
            style: _serif.copyWith(
              color: AppColors.navy,
              fontWeight: FontWeight.w700,
              fontSize: 20.8,
            ),
          ),
          const SizedBox(height: 6),
          if (syllabus.status == _Status.idle) Text(t('resultPrompt'), style: body),
          if (syllabus.status == _Status.loading) Text(t('loading'), style: body),
          if (syllabus.status == _Status.error) Text(t('loadError'), style: body),
          if (syllabus.status == _Status.ok && found == null) Text(t('noSyllabus'), style: body),
          if (syllabus.status == _Status.ok && found != null)
            Wrap(
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: 6,
              children: [
                Text('${t('version')}: ${found.versionLabel}', style: body),
                SiteBadge(text: found.verified ? t('verified') : t('unverified'), ok: found.verified),
              ],
            ),
          if (complete) ...[
            const SizedBox(height: 16),
            Material(
              color: AppColors.navy,
              borderRadius: BorderRadius.circular(10),
              child: InkWell(
                onTap: onOpen,
                borderRadius: BorderRadius.circular(10),
                child: Container(
                  constraints: const BoxConstraints(minHeight: 48),
                  alignment: Alignment.center,
                  padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 11),
                  child: Text(
                    '${t('viewSyllabus')} →',
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      color: Colors.white,
                      fontWeight: FontWeight.w600,
                      fontSize: 16,
                    ),
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
