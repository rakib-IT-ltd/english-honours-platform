import 'dart:typed_data';

import 'package:image_picker/image_picker.dart';

/// Opens the phone's picture chooser and returns the chosen picture, already made small (at most
/// 512 pixels on a side, saved as JPEG), or null when nothing was chosen. The screen takes this as
/// a function so tests can replace it.
typedef PhotoChooser = Future<Uint8List?> Function();

/// The most the server accepts for a profile photo.
const int maxPhotoBytes = 400 * 1024;

Future<Uint8List?> chooseFromGallery() async {
  final picked = await ImagePicker().pickImage(
    source: ImageSource.gallery,
    maxWidth: 512,
    maxHeight: 512,
    imageQuality: 80,
  );
  return picked?.readAsBytes();
}

/// The picture type read from the first bytes of the file (the phone's own label is not trusted),
/// or null when it is not a JPEG, PNG or WebP picture.
String? sniffImageType(Uint8List bytes) {
  bool starts(List<int> signature, [int offset = 0]) {
    if (bytes.length < offset + signature.length) return false;
    for (var i = 0; i < signature.length; i++) {
      if (bytes[offset + i] != signature[i]) return false;
    }
    return true;
  }

  if (starts(const [0xFF, 0xD8, 0xFF])) return 'image/jpeg';
  if (starts(const [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])) return 'image/png';
  if (starts(const [0x52, 0x49, 0x46, 0x46]) && starts(const [0x57, 0x45, 0x42, 0x50], 8)) {
    return 'image/webp';
  }
  return null;
}
