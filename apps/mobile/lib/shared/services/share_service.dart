import 'package:flutter/services.dart';

/// Opens the phone's own share sheet (WhatsApp, Messenger, SMS...) with a plain-text message.
/// The screens take this as a function so tests can replace it.
typedef ShareText = Future<void> Function(String text, {String? subject});

const MethodChannel _channel = MethodChannel('bd.mdrakib.english_honours_app/share');

Future<void> shareViaPhone(String text, {String? subject}) async {
  try {
    await _channel.invokeMethod<void>('share', {'text': text, 'subject': subject});
  } on PlatformException {
    // the share sheet could not be opened: nothing to tell the student that they can act on
  } on MissingPluginException {
    // not on a phone (for example in a test): nothing to do
  }
}

/// The longest answer put into a shared message; the link on the website has the rest.
const int maxSharedAnswer = 600;

/// The message for one question: the question, the answer (cut when long), the app name and a link.
String questionShareMessage({
  required String question,
  String? answer,
  required String link,
  String appName = 'Master English',
}) {
  final parts = <String>[question.trim()];
  final flat = answer?.trim() ?? '';
  if (flat.isNotEmpty) {
    parts.add(
      flat.length > maxSharedAnswer
          ? '${flat.substring(0, maxSharedAnswer).trimRight()}…'
          : flat,
    );
  }
  parts.add('— $appName\n$link');
  return parts.join('\n\n');
}
