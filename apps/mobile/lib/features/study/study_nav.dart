import 'package:flutter/material.dart';

import '../../shared/models/academic.dart';
import '../../shared/services/app_services.dart';
import 'reader_page.dart';
import 'resource_page.dart';
import 'study_resources.dart';

/// Opens one section in the reader, on the given tab (a StudyResource id) when there is one.
Future<void> openReader(
  BuildContext context,
  AppServices services,
  Book book,
  BookDetail? detail,
  String sectionId, {
  bool replace = false,
  String? tab,
}) {
  final route = MaterialPageRoute<void>(
    builder: (_) => ReaderPage(
      services: services,
      book: book,
      detail: detail,
      sectionId: sectionId,
      initialTab: tab,
    ),
  );
  final navigator = Navigator.of(context);
  return replace ? navigator.pushReplacement(route) : navigator.push(route);
}

/// Opens a resource page (one kind of material across the book, or the student's notes).
Future<void> openResource(
  BuildContext context,
  AppServices services,
  Book book,
  BookDetail? detail,
  StudyResource resource, {
  bool replace = false,
}) {
  final route = MaterialPageRoute<void>(
    builder: (_) => ResourcePage(services: services, book: book, detail: detail, resource: resource),
  );
  final navigator = Navigator.of(context);
  return replace ? navigator.pushReplacement(route) : navigator.push(route);
}
