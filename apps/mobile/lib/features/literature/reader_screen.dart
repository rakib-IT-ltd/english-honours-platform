import 'package:flutter/material.dart';

import '../../core/network/api_client.dart';
import '../../shared/l10n/strings.dart';
import '../../shared/models/study.dart';
import '../../shared/services/app_services.dart';
import '../../shared/widgets/home_button.dart';
import '../../shared/widgets/language_menu.dart';
import '../../shared/widgets/page_header.dart';
import '../../shared/widgets/status_views.dart';
import 'study_items_view.dart';

/// Reads one published section. A copy saved on the device (if any) shows at once; the server is
/// always asked as well and its answer replaces the copy. Without a connection the saved copy stays
/// with a notice; if the section is no longer published it is deleted and an error is shown.
class ReaderScreen extends StatefulWidget {
  const ReaderScreen({super.key, required this.services, required this.sectionId});

  final AppServices services;
  final String sectionId;

  @override
  State<ReaderScreen> createState() => _ReaderScreenState();
}

class _ReaderScreenState extends State<ReaderScreen> {
  SectionDetail? _section;
  bool _offline = false;
  bool _gone = false;
  bool _failed = false;
  final Map<String, String> _unitLanguage = {};

  @override
  void initState() {
    super.initState();
    _section = widget.services.repository.savedSection(widget.sectionId);
    _refresh();
  }

  Future<void> _refresh() async {
    setState(() {
      _failed = false;
      _gone = false;
    });
    try {
      final result = await widget.services.repository.loadSection(widget.sectionId);
      if (!mounted) return;
      setState(() {
        _section = result.section;
        _offline = result.offline;
      });
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() {
        if (error.failure == ApiFailure.notFound) {
          _section = null;
          _gone = true;
        } else {
          _failed = _section == null;
        }
      });
    } catch (_) {
      if (mounted) setState(() => _failed = _section == null);
    }
  }

  void _openSibling(String id) {
    Navigator.of(context).pushReplacement(
      MaterialPageRoute<void>(
        builder: (_) => ReaderScreen(services: widget.services, sectionId: id),
      ),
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
        final section = _section;
        return Scaffold(
          appBar: AppBar(
            title: Text(strings['app.title']),
            actions: [
              HomeButton(tooltip: strings['nav.home']),
              LanguageMenuButton(settings: settings),
            ],
          ),
          body: _gone
              ? ErrorView(
                  strings: strings,
                  onRetry: _refresh,
                  message: strings['reader.gone'],
                )
              : section == null
                  ? (_failed
                      ? ErrorView(strings: strings, onRetry: _refresh)
                      : LoadingView(strings: strings))
                  : ListView(
                      padding: const EdgeInsets.only(bottom: 32),
                      children: [
                        PageHeader(
                          title: section.summary.title(language),
                          subtitle: section.summary.subtitle(language),
                        ),
                        const SizedBox(height: 4),
                        if (_offline) NoticeBanner(strings['common.notConnected']),
                        if (section.summary.isSample) NoticeBanner(strings['sample.banner']),
                        StudyItemsView(
                          section: section,
                          strings: strings,
                          contentLanguage: settings.contentLanguage,
                          unitLanguage: _unitLanguage,
                          onUnitLanguage: (key, value) =>
                              setState(() => _unitLanguage[key] = value),
                        ),
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              OutlinedButton(
                                onPressed: section.previousSectionId == null
                                    ? null
                                    : () => _openSibling(section.previousSectionId!),
                                child: Text(strings['reader.previous']),
                              ),
                              FilledButton(
                                onPressed: section.nextSectionId == null
                                    ? null
                                    : () => _openSibling(section.nextSectionId!),
                                child: Text(strings['reader.next']),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
        );
      },
    );
  }
}
