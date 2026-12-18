import 'package:flutter/material.dart';

import '../l10n/strings.dart';
import '../services/app_settings.dart';

/// App-bar button that opens the two language settings (app language, study material language).
class LanguageMenuButton extends StatelessWidget {
  const LanguageMenuButton({super.key, required this.settings});

  final AppSettings settings;

  @override
  Widget build(BuildContext context) {
    final strings = Strings.of(settings.interfaceLanguage);
    return IconButton(
      icon: const Icon(Icons.translate),
      tooltip: strings['settings.title'],
      onPressed: () => showModalBottomSheet<void>(
        context: context,
        showDragHandle: true,
        builder: (_) => LanguageSheet(settings: settings),
      ),
    );
  }
}

class LanguageSheet extends StatelessWidget {
  const LanguageSheet({super.key, required this.settings});

  final AppSettings settings;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: settings,
      builder: (context, _) {
        final strings = Strings.of(settings.interfaceLanguage);
        return Padding(
          padding: const EdgeInsets.fromLTRB(24, 0, 24, 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(strings['settings.interface'], style: Theme.of(context).textTheme.titleMedium),
              const SizedBox(height: 8),
              _LanguagePicker(
                value: settings.interfaceLanguage,
                onChanged: settings.setInterfaceLanguage,
              ),
              const SizedBox(height: 20),
              Text(strings['settings.content'], style: Theme.of(context).textTheme.titleMedium),
              const SizedBox(height: 4),
              Text(strings['settings.contentHint'], style: Theme.of(context).textTheme.bodySmall),
              const SizedBox(height: 8),
              _LanguagePicker(
                value: settings.contentLanguage,
                onChanged: settings.setContentLanguage,
              ),
            ],
          ),
        );
      },
    );
  }
}

class _LanguagePicker extends StatelessWidget {
  const _LanguagePicker({required this.value, required this.onChanged});

  final String value;
  final Future<void> Function(String) onChanged;

  @override
  Widget build(BuildContext context) {
    return SegmentedButton<String>(
      segments: const [
        ButtonSegment(value: 'en', label: Text('English')),
        ButtonSegment(value: 'bn', label: Text('বাংলা')),
      ],
      selected: {value},
      onSelectionChanged: (selection) => onChanged(selection.first),
    );
  }
}
