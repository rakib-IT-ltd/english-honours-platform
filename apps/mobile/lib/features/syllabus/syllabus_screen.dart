import 'package:flutter/material.dart';

import '../../core/theme/palette.dart';
import '../../shared/l10n/strings.dart';
import '../../shared/models/academic.dart';
import '../../shared/services/app_services.dart';
import '../study/study_centre_screen.dart';
import '../study/study_frame.dart';
import '../site/site_widgets.dart';

const TextStyle _serif = TextStyle(fontFamily: serifFamily);

class _SyllabusData {
  const _SyllabusData({
    this.syllabus,
    this.courses = const [],
    this.books = const [],
    this.sessionLabel,
    this.departmentName,
  });

  final Syllabus? syllabus;
  final List<Course> courses;
  final List<Book> books;
  final String? sessionLabel;
  final Named? departmentName;
}

enum _Tab { syllabus, courses, resources }

/// The website's syllabus page: banner, three tabs (syllabus and book list, course details, study
/// resources) for the chosen university, program and level.
class SyllabusScreen extends StatefulWidget {
  const SyllabusScreen({
    super.key,
    required this.services,
    required this.university,
    required this.program,
    required this.level,
  });

  final AppServices services;
  final Named university;
  final Named program;
  final Named level;

  @override
  State<SyllabusScreen> createState() => _SyllabusScreenState();
}

class _SyllabusScreenState extends State<SyllabusScreen> {
  late Future<_SyllabusData> _future = _load();
  _Tab _tab = _Tab.syllabus;
  String _courseFilter = '';

  Future<_SyllabusData> _load() async {
    final repository = widget.services.repository;
    final syllabus = await repository.currentSyllabus(
      universityId: widget.university.id,
      programId: widget.program.id,
      levelId: widget.level.id,
    );
    if (syllabus == null) return const _SyllabusData();
    final sessionId = syllabus.academicSessionId;
    final (courses, books, session, departments, programs) = await (
      repository.courses(syllabus.id),
      repository.books(syllabus.id),
      sessionId == null ? Future<String?>.value(null) : repository.sessionLabel(sessionId),
      repository.departments(widget.university.id),
      repository.programs(widget.university.id),
    ).wait;
    final departmentId = programs.items
            .where((program) => program.id == widget.program.id)
            .firstOrNull
            ?.departmentId ??
        widget.program.departmentId;
    final sortedCourses = [...courses.items]..sort((a, b) => a.sequence.compareTo(b.sequence));
    final sortedBooks = [...books.items]..sort((a, b) => a.sequence.compareTo(b.sequence));
    return _SyllabusData(
      syllabus: syllabus,
      courses: sortedCourses,
      books: sortedBooks,
      sessionLabel: session,
      departmentName: departments.where((d) => d.id == departmentId).firstOrNull,
    );
  }

  @override
  Widget build(BuildContext context) {
    final services = widget.services;
    return ListenableBuilder(
      listenable: services.settings,
      builder: (context, _) {
        final language = services.settings.interfaceLanguage;
        final strings = Strings.of(language);
        String t(String key) => strings['w.$key'];
        final universityName = widget.university.name(language);
        final levelName = widget.level.name(language);

        return SitePage(
          services: services,
          children: [
            SiteContainer(
              maxWidth: 1000,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  _Breadcrumb(strings: strings, universityName: universityName, levelName: levelName),
                  _Banner(
                    strings: strings,
                    code: (widget.university.code ?? '').toUpperCase(),
                    universityName: universityName,
                    levelName: levelName,
                  ),
                  _Tabs(
                    strings: strings,
                    selected: _tab,
                    onSelect: (tab) => setState(() => _tab = tab),
                  ),
                  FutureBuilder<_SyllabusData>(
                    future: _future,
                    builder: (context, snapshot) {
                      if (snapshot.connectionState != ConnectionState.done) {
                        return Text(t('loading'), style: const TextStyle(color: AppColors.muted));
                      }
                      if (snapshot.hasError) {
                        return Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            DashedNotice(t('loadError')),
                            const SizedBox(height: 8),
                            InkWell(
                              onTap: () => setState(() => _future = _load()),
                              child: Text(
                                strings['common.retry'],
                                style: const TextStyle(
                                  color: AppColors.navy2,
                                  fontWeight: FontWeight.w600,
                                  fontSize: 16,
                                ),
                              ),
                            ),
                          ],
                        );
                      }
                      final data = snapshot.requireData;
                      return _content(context, strings, language, data);
                    },
                  ),
                  const SizedBox(height: 32),
                ],
              ),
            ),
          ],
        );
      },
    );
  }

  Widget _content(BuildContext context, Strings strings, String language, _SyllabusData data) {
    String t(String key) => strings['w.$key'];
    final syllabus = data.syllabus;
    if (_tab == _Tab.resources) return _TipNote(t('materialsSoon'));
    if (syllabus == null) return DashedNotice(t('noSyllabus'));

    if (_tab == _Tab.courses) {
      return _Panel(
        title: t('courseListTitle'),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (data.courses.isEmpty) Text(t('noCourses'), style: const TextStyle(fontSize: 16)),
              for (final course in data.courses)
                Container(
                  margin: const EdgeInsets.only(bottom: 13),
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                  decoration: BoxDecoration(
                    color: AppColors.siteBlueTint,
                    border: Border.all(color: AppColors.border),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        course.code,
                        style: const TextStyle(
                          fontSize: 13.6,
                          fontWeight: FontWeight.w700,
                          color: AppColors.navy2,
                        ),
                      ),
                      Text(
                        course.title(language),
                        style: _serif.copyWith(
                          fontWeight: FontWeight.w700,
                          fontSize: 18.4,
                          color: AppColors.navy,
                          height: 1.3,
                        ),
                      ),
                      Text(
                        [
                          if (course.credits != null) '${t('credits')}: ${course.credits}',
                          if (course.marks != null) '${t('marks')}: ${course.marks}',
                          if (course.classHours != null)
                            '${t('classHoursLabel')}: ${course.classHours}',
                        ].join(' · '),
                        style: const TextStyle(color: AppColors.muted, fontSize: 14.7),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),
      );
    }

    final visibleBooks = data.books
        .where((book) => _courseFilter.isEmpty || book.courseId == _courseFilter)
        .toList();
    final verifiedText = syllabus.verified ? t('verified') : t('unverified');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _Panel(
          title: t('overviewTitle'),
          trailing: SiteBadge(text: verifiedText, ok: syllabus.verified, onNavy: true),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(child: _Stat(t('statProgram'), widget.program.name(language))),
                        const SizedBox(width: 11),
                        Expanded(child: _Stat(t('statVersion'), syllabus.versionLabel)),
                      ],
                    ),
                    const SizedBox(height: 11),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(child: _Stat(t('statCourses'), '${data.courses.length}', warm: true)),
                        const SizedBox(width: 11),
                        Expanded(child: _Stat(t('statBooks'), '${data.books.length}', warm: true)),
                      ],
                    ),
                  ],
                ),
              ),
              if (data.departmentName != null)
                _InfoNote('${t('departmentLabel')}: ${data.departmentName!.name(language)}'),
              if (data.sessionLabel != null)
                _InfoNote('${t('sessionLabel')}: ${data.sessionLabel}. ${t('sessionNote')}'),
              _InfoNote(syllabus.verified ? t('verifiedNote') : t('unverifiedNote')),
            ],
          ),
        ),
        _Panel(
          title: t('bookListTitle'),
          trailing: data.courses.length > 1
              ? _CourseFilter(
                  strings: strings,
                  language: language,
                  courses: data.courses,
                  value: _courseFilter,
                  onChanged: (id) => setState(() => _courseFilter = id),
                )
              : null,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (visibleBooks.isEmpty)
                Padding(
                  padding: const EdgeInsets.all(14),
                  child: Text(t('noBooks'), style: const TextStyle(fontSize: 16)),
                ),
              for (final book in visibleBooks)
                _BookRow(
                  strings: strings,
                  language: language,
                  book: book,
                  course: data.courses.where((c) => c.id == book.courseId).firstOrNull,
                  onOpen: () => Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      settings: RouteSettings(name: studyCentreRoute(book.id)),
                      builder: (_) => StudyCentreScreen(services: widget.services, book: book),
                    ),
                  ),
                ),
            ],
          ),
        ),
        _TipNote(t('materialsSoon')),
      ],
    );
  }
}

class _Breadcrumb extends StatelessWidget {
  const _Breadcrumb({required this.strings, required this.universityName, required this.levelName});

  final Strings strings;
  final String universityName;
  final String levelName;

  @override
  Widget build(BuildContext context) {
    String t(String key) => strings['w.$key'];
    const separator = Padding(
      padding: EdgeInsets.symmetric(horizontal: 4),
      child: Text('›', style: TextStyle(color: AppColors.muted, fontSize: 15.7)),
    );
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 14),
      child: Wrap(
        crossAxisAlignment: WrapCrossAlignment.center,
        runSpacing: 6,
        children: [
          InkWell(
            onTap: () => goHome(context),
            child: Text(
              t('navHome'),
              style: const TextStyle(
                color: AppColors.navy2,
                fontWeight: FontWeight.w600,
                fontSize: 15.7,
              ),
            ),
          ),
          separator,
          Text(
            '${t('universityLabel')}: $universityName',
            style: const TextStyle(fontSize: 15.7, color: AppColors.text),
          ),
          separator,
          Text(levelName, style: const TextStyle(fontSize: 15.7, color: AppColors.text)),
        ],
      ),
    );
  }
}

class _Banner extends StatelessWidget {
  const _Banner({
    required this.strings,
    required this.code,
    required this.universityName,
    required this.levelName,
  });

  final Strings strings;
  final String code;
  final String universityName;
  final String levelName;

  @override
  Widget build(BuildContext context) {
    String t(String key) => strings['w.$key'];
    return Container(
      padding: const EdgeInsets.all(14.4),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          begin: Alignment(-1, -0.4),
          end: Alignment(1, 0.4),
          colors: [Color(0xFFF4F8FF), Color(0xFFDCEBFB)],
        ),
        border: Border.all(color: AppColors.border),
        borderRadius: BorderRadius.circular(16),
      ),
      child: Row(
        children: [
          Container(
            width: 56,
            height: 56,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: AppColors.navy,
              shape: BoxShape.circle,
              border: Border.all(color: Colors.white, width: 4),
              boxShadow: const [BoxShadow(color: AppColors.gold, spreadRadius: 2)],
            ),
            child: Text(
              code,
              style: _serif.copyWith(
                color: Colors.white,
                fontWeight: FontWeight.w700,
                fontSize: 18.4,
              ),
            ),
          ),
          const SizedBox(width: 11),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 4),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    border: Border.all(color: AppColors.border),
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    '${t('selectedUniversity')}: $universityName',
                    style: const TextStyle(
                      color: AppColors.navy,
                      fontWeight: FontWeight.w600,
                      fontSize: 14.7,
                    ),
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  levelName,
                  style: _serif.copyWith(
                    color: AppColors.navy,
                    fontWeight: FontWeight.w700,
                    fontSize: 24,
                    height: 1.15,
                  ),
                ),
                Text(
                  t('exploreLine'),
                  style: _serif.copyWith(
                    fontStyle: FontStyle.italic,
                    color: AppColors.navy2,
                    fontSize: 17.6,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _Tabs extends StatelessWidget {
  const _Tabs({required this.strings, required this.selected, required this.onSelect});

  final Strings strings;
  final _Tab selected;
  final void Function(_Tab) onSelect;

  @override
  Widget build(BuildContext context) {
    final labels = {
      _Tab.syllabus: strings['w.tabSyllabus'],
      _Tab.courses: strings['w.tabCourses'],
      _Tab.resources: strings['w.tabResources'],
    };
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 16),
      child: Row(
        children: [
          for (final tab in _Tab.values) ...[
            if (tab != _Tab.syllabus) const SizedBox(width: 4),
            Expanded(child: _tabButton(tab, labels[tab]!)),
          ],
        ],
      ),
    );
  }

  Widget _tabButton(_Tab tab, String label) {
    final on = tab == selected;
    final edge = on ? AppColors.navy : AppColors.border;
    return Semantics(
      button: true,
      selected: on,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () => onSelect(tab),
        child: ClipRRect(
          borderRadius: const BorderRadius.vertical(top: Radius.circular(12)),
          child: Container(
            constraints: const BoxConstraints(minHeight: 52),
            padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 6),
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: on ? AppColors.navy : AppColors.band,
              border: Border(
                top: BorderSide(color: edge),
                left: BorderSide(color: edge),
                right: BorderSide(color: edge),
                bottom: BorderSide(
                  color: on ? AppColors.gold : AppColors.border,
                  width: on ? 4 : 1,
                ),
              ),
            ),
            child: Text(
              label,
              textAlign: TextAlign.center,
              style: TextStyle(
                color: on ? Colors.white : AppColors.navy,
                fontWeight: FontWeight.w600,
                fontSize: 13.6,
                height: 1.25,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _Panel extends StatelessWidget {
  const _Panel({required this.title, required this.child, this.trailing});

  final String title;
  final Widget child;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(bottom: 19),
        decoration: BoxDecoration(
          color: Colors.white,
          border: Border.all(color: AppColors.border),
          borderRadius: BorderRadius.circular(14),
        ),
        clipBehavior: Clip.antiAlias,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              color: AppColors.navy,
              padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 13),
              child: Wrap(
                alignment: WrapAlignment.spaceBetween,
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: 13,
                runSpacing: 8,
                children: [
                  Text(
                    title,
                    style: _serif.copyWith(
                      color: Colors.white,
                      fontWeight: FontWeight.w700,
                      fontSize: 21.6,
                    ),
                  ),
                  if (trailing != null) trailing!,
                ],
              ),
            ),
            child,
          ],
        ),
      );
}

class _Stat extends StatelessWidget {
  const _Stat(this.label, this.value, {this.warm = false});

  final String label;
  final String value;
  final bool warm;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
        decoration: BoxDecoration(
          color: warm ? AppColors.statWarm : AppColors.siteBlueTint,
          borderRadius: BorderRadius.circular(10),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label, style: const TextStyle(color: AppColors.navy2, fontSize: 14.7)),
            Text(
              value,
              style: _serif.copyWith(
                color: AppColors.navy,
                fontWeight: FontWeight.w700,
                fontSize: 16.8,
              ),
            ),
          ],
        ),
      );
}

class _InfoNote extends StatelessWidget {
  const _InfoNote(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.fromLTRB(14, 0, 14, 14),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
        decoration: BoxDecoration(
          color: AppColors.siteBlueTint,
          borderRadius: BorderRadius.circular(10),
        ),
        child: Text(text, style: const TextStyle(color: AppColors.navy, fontSize: 16, height: 1.6)),
      );
}

class _TipNote extends StatelessWidget {
  const _TipNote(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 13),
        decoration: BoxDecoration(
          color: AppColors.siteBlueTint,
          border: Border.all(color: AppColors.border),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Text(text, style: const TextStyle(color: AppColors.navy, fontSize: 16, height: 1.6)),
      );
}

class _CourseFilter extends StatelessWidget {
  const _CourseFilter({
    required this.strings,
    required this.language,
    required this.courses,
    required this.value,
    required this.onChanged,
  });

  final Strings strings;
  final String language;
  final List<Course> courses;
  final String value;
  final void Function(String) onChanged;

  @override
  Widget build(BuildContext context) {
    final current = courses.where((c) => c.id == value).firstOrNull;
    final label = current == null
        ? strings['w.allCourses']
        : '${current.code} · ${current.title(language)}';
    return PopupMenuButton<String>(
      tooltip: strings['w.filterByCourse'],
      onSelected: onChanged,
      itemBuilder: (context) => [
        PopupMenuItem(value: '', child: Text(strings['w.allCourses'])),
        for (final course in courses)
          PopupMenuItem(value: course.id, child: Text('${course.code} · ${course.title(language)}')),
      ],
      child: Container(
        constraints: const BoxConstraints(minHeight: 40, maxWidth: 260),
        padding: const EdgeInsets.symmetric(horizontal: 14),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(999)),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Flexible(
              child: Text(
                label,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  color: AppColors.navy,
                  fontWeight: FontWeight.w600,
                  fontSize: 16,
                ),
              ),
            ),
            const Icon(Icons.arrow_drop_down, color: AppColors.navy),
          ],
        ),
      ),
    );
  }
}

class _BookRow extends StatelessWidget {
  const _BookRow({
    required this.strings,
    required this.language,
    required this.book,
    required this.course,
    required this.onOpen,
  });

  final Strings strings;
  final String language;
  final Book book;
  final Course? course;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    String t(String key) => strings['w.$key'];
    final title = book.title(language);
    const line = TextStyle(fontSize: 15.2, color: AppColors.text, height: 1.5);
    return Container(
      margin: const EdgeInsets.all(11),
      padding: const EdgeInsets.all(11),
      decoration: BoxDecoration(
        border: Border.all(color: AppColors.border),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              Container(
                width: 64,
                height: 84,
                alignment: Alignment.center,
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [AppColors.navy2, AppColors.navy],
                  ),
                  borderRadius: BorderRadius.all(Radius.circular(6)),
                  border: Border(bottom: BorderSide(color: AppColors.gold, width: 4)),
                ),
                child: Text(
                  title.isEmpty ? '' : title.substring(0, 1).toUpperCase(),
                  style: _serif.copyWith(
                    color: const Color(0xFFF7E4B3),
                    fontSize: 28.8,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: _serif.copyWith(
                        color: AppColors.navy,
                        fontWeight: FontWeight.w700,
                        fontSize: 19.2,
                        height: 1.25,
                      ),
                    ),
                    const SizedBox(height: 3),
                    if (book.author != null) Text('${t('byAuthor')} ${book.author}', style: line),
                    if (book.publisher != null)
                      Text('${t('publisher')}: ${book.publisher}', style: line),
                    if (course != null)
                      Text(
                        '${course!.code} · ${course!.title(language)}',
                        style: line.copyWith(color: AppColors.muted),
                      ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          Material(
            color: AppColors.navy,
            borderRadius: BorderRadius.circular(10),
            child: InkWell(
              onTap: onOpen,
              borderRadius: BorderRadius.circular(10),
              child: Container(
                constraints: const BoxConstraints(minHeight: 44),
                alignment: Alignment.center,
                child: Text(
                  '${strings['s.studyCentre']} →',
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
      ),
    );
  }
}
