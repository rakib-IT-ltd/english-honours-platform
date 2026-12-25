import 'package:flutter/material.dart';

import '../../core/config/app_config.dart';
import '../../core/theme/palette.dart';

/// A small reader for the formatted study text the server sends (`html`). The server only lets a short
/// list of tags through (see backend `rich-text.ts`), so this is a purpose-built reader, not a general
/// browser: paragraphs, headings, bold/italic/underline/strike, colours, highlight, alignment, indent,
/// lists, quotes, dividers, links (shown, not opened) and tables. Anything else is shown as its text.

class HtmlNode {
  HtmlNode.element(this.tag, this.attrs)
      : text = null,
        children = <HtmlNode>[];
  HtmlNode.text(this.text)
      : tag = '',
        attrs = const <String, String>{},
        children = <HtmlNode>[];

  final String tag;
  final Map<String, String> attrs;
  final String? text;
  final List<HtmlNode> children;

  bool get isText => text != null;
  Map<String, String> get css => parseStyle(attrs['style']);
}

const Set<String> _voidTags = {'br', 'hr', 'img'};

final RegExp _tagPattern = RegExp(r'<(/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[^<>]*?)?)\s*(/?)>');
final RegExp _attrPattern = RegExp(r'([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*"([^"]*)"');
final RegExp _entityPattern = RegExp(r'&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);');

String decodeEntities(String input) {
  return input.replaceAllMapped(_entityPattern, (match) {
    final entity = match.group(1)!;
    final whole = match.group(0)!;
    if (entity.startsWith('#')) {
      final hex = entity.startsWith('#x');
      final code = int.tryParse(entity.substring(hex ? 2 : 1), radix: hex ? 16 : 10);
      if (code == null || code <= 0 || code > 0x10FFFF) return whole;
      return String.fromCharCode(code);
    }
    switch (entity) {
      case 'amp':
        return '&';
      case 'lt':
        return '<';
      case 'gt':
        return '>';
      case 'quot':
        return '"';
      case 'apos':
        return "'";
      case 'nbsp':
        return '\u00A0';
      default:
        return whole;
    }
  });
}

Map<String, String> _parseAttrs(String raw) {
  final out = <String, String>{};
  for (final match in _attrPattern.allMatches(raw)) {
    out[match.group(1)!.toLowerCase()] = decodeEntities(match.group(2)!);
  }
  return out;
}

Map<String, String> parseStyle(String? css) {
  final out = <String, String>{};
  if (css == null) return out;
  for (final part in css.split(';')) {
    final colon = part.indexOf(':');
    if (colon <= 0) continue;
    out[part.substring(0, colon).trim().toLowerCase()] = part.substring(colon + 1).trim();
  }
  return out;
}

/// Reads the HTML into a tree. Unknown or unbalanced markup never throws: it is simply tolerated.
List<HtmlNode> parseHtml(String html) {
  final root = HtmlNode.element('#root', const <String, String>{});
  final stack = <HtmlNode>[root];
  var last = 0;

  void addText(String raw) {
    if (raw.isEmpty) return;
    stack.last.children.add(HtmlNode.text(decodeEntities(raw)));
  }

  for (final match in _tagPattern.allMatches(html)) {
    addText(html.substring(last, match.start));
    last = match.end;
    final closing = match.group(1) == '/';
    final tag = match.group(2)!.toLowerCase();
    final selfClosing = match.group(4) == '/';
    if (closing) {
      final at = stack.lastIndexWhere((node) => node.tag == tag);
      if (at > 0) stack.removeRange(at, stack.length);
      continue;
    }
    final node = HtmlNode.element(tag, _parseAttrs(match.group(3) ?? ''));
    stack.last.children.add(node);
    if (!selfClosing && !_voidTags.contains(tag)) stack.add(node);
  }
  addText(html.substring(last));
  return root.children;
}

final RegExp _hexColour = RegExp(r'^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$');
final RegExp _rgbColour = RegExp(r'^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})');
final RegExp _length = RegExp(r'^(-?[0-9]*\.?[0-9]+)(px|em|rem)?$');

Color? parseCssColour(String? value) {
  if (value == null) return null;
  final text = value.trim();
  final hex = _hexColour.firstMatch(text);
  if (hex != null) {
    var digits = hex.group(1)!;
    if (digits.length == 3) digits = digits.split('').map((c) => '$c$c').join();
    return Color(0xFF000000 | int.parse(digits, radix: 16));
  }
  final rgb = _rgbColour.firstMatch(text);
  if (rgb != null) {
    int channel(int group) => int.parse(rgb.group(group)!).clamp(0, 255).toInt();
    return Color.fromARGB(255, channel(1), channel(2), channel(3));
  }
  return null;
}

/// A length in logical pixels: `px` as is, `em` and `rem` relative to [fontSize]; null if not a length.
double? parseCssLength(String? value, double fontSize) {
  if (value == null) return null;
  final match = _length.firstMatch(value.trim());
  if (match == null) return null;
  final number = double.tryParse(match.group(1)!);
  if (number == null) return null;
  final unit = match.group(2);
  if (unit == 'em' || unit == 'rem') return number * fontSize;
  return number;
}

TextAlign _align(String? value) {
  switch (value) {
    case 'left':
      return TextAlign.left;
    case 'right':
      return TextAlign.right;
    case 'center':
      return TextAlign.center;
    case 'justify':
      return TextAlign.justify;
    default:
      return TextAlign.start;
  }
}

const Set<String> _blockTags = {
  'p', 'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'blockquote', 'hr', 'table', 'div', 'img',
};

/// The full address of one of our stored pictures (`/study-images/<id>`), or null for anything else:
/// the app never loads a picture from another address.
String? pictureUrl(String? src, {String base = AppConfig.apiBaseUrl}) {
  if (src == null || !src.startsWith('/study-images/') || src.length <= 14) return null;
  final root = base.endsWith('/') ? base.substring(0, base.length - 1) : base;
  return '$root$src';
}

Widget _picture(HtmlNode node, TextStyle base, double bottom) {
  final url = pictureUrl(node.attrs['src']);
  if (url == null) return const SizedBox.shrink();
  final alt = node.attrs['alt'] ?? '';
  return Padding(
    padding: EdgeInsets.only(bottom: bottom),
    child: Center(
      child: ClipRRect(
        borderRadius: BorderRadius.circular(6),
        child: Image.network(
          url,
          fit: BoxFit.contain,
          semanticLabel: alt,
          errorBuilder: (context, error, stackTrace) => Padding(
            padding: const EdgeInsets.all(8),
            child: Text(
              alt.isEmpty ? 'Picture' : alt,
              style: base.copyWith(color: AppColors.muted, fontStyle: FontStyle.italic),
            ),
          ),
        ),
      ),
    ),
  );
}

/// Formatted study text, drawn with the same text style the plain paragraphs use.
class RichHtml extends StatelessWidget {
  const RichHtml({super.key, required this.html, this.style});

  final String html;
  final TextStyle? style;

  @override
  Widget build(BuildContext context) {
    final base = style ?? DefaultTextStyle.of(context).style;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: _blocks(parseHtml(html), base, 12),
    );
  }
}

List<Widget> _blocks(List<HtmlNode> nodes, TextStyle base, double bottom) {
  final out = <Widget>[];
  final run = <HtmlNode>[];

  void flush() {
    if (run.isEmpty) return;
    final onlySpace = run.every((node) => node.isText && node.text!.trim().isEmpty);
    if (!onlySpace) {
      out.add(_paragraph(_inline(run, base), base, const <String, String>{}, bottom));
    }
    run.clear();
  }

  for (final node in nodes) {
    if (node.isText || !_blockTags.contains(node.tag)) {
      run.add(node);
      continue;
    }
    flush();
    out.add(_block(node, base, bottom));
  }
  flush();
  return out;
}

Widget _block(HtmlNode node, TextStyle base, double bottom) {
  final size = base.fontSize ?? 16;
  switch (node.tag) {
    case 'p':
      return _paragraph(_inline(node.children, base), base, node.css, bottom);
    case 'h1':
    case 'h2':
    case 'h3':
      final scale = node.tag == 'h1' ? 1.5 : (node.tag == 'h2' ? 1.3 : 1.15);
      final heading = base.copyWith(fontSize: size * scale, fontWeight: FontWeight.w700);
      return _paragraph(_inline(node.children, heading), heading, node.css, bottom);
    case 'ul':
      return _list(node, base, false, bottom);
    case 'ol':
      return _list(node, base, true, bottom);
    case 'blockquote':
      return Container(
        width: double.infinity,
        margin: EdgeInsets.only(bottom: bottom),
        padding: const EdgeInsets.only(left: 12),
        decoration: const BoxDecoration(
          border: Border(left: BorderSide(color: AppColors.gold, width: 3)),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: _blocks(node.children, base.copyWith(color: AppColors.muted), 6),
        ),
      );
    case 'hr':
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 8),
        child: Divider(height: 1, color: AppColors.border),
      );
    case 'table':
      return _table(node, base, bottom);
    case 'img':
      return _picture(node, base, bottom);
    default: // div, and a list item found outside a list
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: _blocks(node.children, base, bottom),
      );
  }
}

Widget _paragraph(List<InlineSpan> spans, TextStyle base, Map<String, String> css, double bottom) {
  final size = base.fontSize ?? 16;
  final indent = parseCssLength(css['margin-left'], size) ?? 0;
  final after = parseCssLength(css['margin-bottom'], size) ?? bottom;
  return Padding(
    padding: EdgeInsets.only(left: indent < 0 ? 0 : indent, bottom: after < 0 ? 0 : after),
    child: SizedBox(
      width: double.infinity,
      child: Text.rich(
        TextSpan(style: base, children: spans),
        textAlign: _align(css['text-align']),
      ),
    ),
  );
}

Widget _list(HtmlNode node, TextStyle base, bool ordered, double bottom) {
  final items = node.children.where((child) => !child.isText && child.tag == 'li').toList();
  return Padding(
    padding: EdgeInsets.only(bottom: bottom),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (var index = 0; index < items.length; index++)
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(
                width: 28,
                child: Text(ordered ? '${index + 1}.' : '\u2022', style: base, textAlign: TextAlign.end),
              ),
              const SizedBox(width: 6),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: _blocks(items[index].children, base, 4),
                ),
              ),
            ],
          ),
      ],
    ),
  );
}

bool _isCell(HtmlNode node) => !node.isText && (node.tag == 'td' || node.tag == 'th');

Widget _table(HtmlNode node, TextStyle base, double bottom) {
  final rows = <HtmlNode>[];
  void collect(HtmlNode parent) {
    for (final child in parent.children) {
      if (child.isText) continue;
      if (child.tag == 'tr') {
        rows.add(child);
      } else if (child.tag == 'thead' || child.tag == 'tbody' || child.tag == 'tfoot') {
        collect(child);
      }
    }
  }

  collect(node);
  if (rows.isEmpty) return const SizedBox.shrink();
  var columns = 0;
  for (final row in rows) {
    final count = row.children.where(_isCell).length;
    if (count > columns) columns = count;
  }
  if (columns == 0) return const SizedBox.shrink();

  final tableRows = <TableRow>[];
  for (final row in rows) {
    final cells = row.children.where(_isCell).toList();
    final header = cells.isNotEmpty && cells.first.tag == 'th';
    tableRows.add(
      TableRow(
        decoration: header ? const BoxDecoration(color: AppColors.band) : null,
        children: [
          for (var index = 0; index < columns; index++)
            if (index < cells.length)
              Padding(
                padding: const EdgeInsets.all(8),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: _blocks(
                    cells[index].children,
                    cells[index].tag == 'th' ? base.copyWith(fontWeight: FontWeight.w700) : base,
                    0,
                  ),
                ),
              )
            else
              const SizedBox.shrink(),
        ],
      ),
    );
  }
  return Padding(
    padding: EdgeInsets.only(bottom: bottom),
    child: SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Table(
        border: TableBorder.all(color: AppColors.border),
        defaultColumnWidth: const FixedColumnWidth(150),
        children: tableRows,
      ),
    ),
  );
}

TextStyle _merged(TextStyle current, TextStyle? delta) {
  if (delta == null) return current;
  final next = delta.decoration;
  final now = current.decoration;
  final combined = (next != null && now != null && now != TextDecoration.none)
      ? TextDecoration.combine([now, next])
      : next;
  return current.merge(delta.copyWith(decoration: combined));
}

TextStyle? _delta(HtmlNode node, TextStyle current) {
  final size = current.fontSize ?? 16;
  switch (node.tag) {
    case 'strong':
    case 'b':
      return const TextStyle(fontWeight: FontWeight.w700);
    case 'em':
    case 'i':
      return const TextStyle(fontStyle: FontStyle.italic);
    case 'u':
      return const TextStyle(decoration: TextDecoration.underline);
    case 's':
    case 'strike':
    case 'del':
      return const TextStyle(decoration: TextDecoration.lineThrough);
    case 'sub':
    case 'sup':
      return TextStyle(fontSize: size * 0.75);
    case 'mark':
      return TextStyle(backgroundColor: parseCssColour(node.css['background-color']) ?? const Color(0xFFFFF3A3));
    case 'a':
      return const TextStyle(color: AppColors.navy2, decoration: TextDecoration.underline);
    case 'span':
      final css = node.css;
      final family = (css['font-family'] ?? '').toLowerCase();
      String? fontFamily;
      if (family.contains('monospace')) {
        fontFamily = 'monospace';
      } else if (family.contains('serif') && !family.contains('sans')) {
        fontFamily = serifFamily;
      }
      final height = double.tryParse(css['line-height'] ?? '');
      return TextStyle(
        color: parseCssColour(css['color']),
        backgroundColor: parseCssColour(css['background-color']),
        fontSize: parseCssLength(css['font-size'], size),
        fontFamily: fontFamily,
        height: height,
      );
    default:
      return null;
  }
}

List<InlineSpan> _inline(List<HtmlNode> nodes, TextStyle current) {
  final out = <InlineSpan>[];
  for (final node in nodes) {
    if (node.isText) {
      out.add(TextSpan(text: node.text));
    } else if (node.tag == 'br') {
      out.add(const TextSpan(text: '\n'));
    } else {
      final style = _merged(current, _delta(node, current));
      out.add(TextSpan(style: style, children: _inline(node.children, style)));
    }
  }
  return out;
}
