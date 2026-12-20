import 'dart:ui' show PathMetric;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/theme/palette.dart';
import '../../shared/l10n/strings.dart';
import '../../shared/services/account_controller.dart';
import '../../shared/services/app_services.dart';
import '../account/account_screen.dart';
import '../account/auth_screen.dart';

/// A request to scroll the home page to "about", "help" or "contact" (the website links to these
/// parts of its home page). The home page listens and clears the request once it has scrolled.
final ValueNotifier<String?> homeAnchor = ValueNotifier<String?>(null);

const TextStyle _serif = TextStyle(fontFamily: serifFamily);

/// The website's open-book logo mark (an original drawing, drawn the same way as on the website).
class BrandMark extends StatelessWidget {
  const BrandMark({super.key, this.size = 48});

  final double size;

  @override
  Widget build(BuildContext context) =>
      SizedBox(width: size, height: size, child: CustomPaint(painter: _BrandPainter()));
}

class _BrandPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 64, size.height / 64);
    final left = Path()
      ..moveTo(32, 20)
      ..cubicTo(26, 15, 17, 14, 8, 16)
      ..lineTo(8, 49)
      ..cubicTo(17, 47, 26, 48, 32, 53)
      ..close();
    final right = Path()
      ..moveTo(32, 20)
      ..cubicTo(38, 15, 47, 14, 56, 16)
      ..lineTo(56, 49)
      ..cubicTo(47, 47, 38, 48, 32, 53)
      ..close();
    canvas.drawPath(left, Paint()..color = const Color(0xFFF0A830));
    canvas.drawPath(right, Paint()..color = const Color(0xFFF7C566));
    final line = Paint()
      ..color = AppColors.navy
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2;
    canvas.drawLine(const Offset(32, 20), const Offset(32, 53), line);
    final curve = Path()
      ..moveTo(8, 52)
      ..cubicTo(16, 50, 25, 51, 32, 56)
      ..cubicTo(39, 51, 48, 50, 56, 52);
    canvas.drawPath(
      curve,
      Paint()
        ..color = const Color(0xFFDFE8F6)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// Name and tagline next to the logo, as in the website's header and footer.
class BrandLine extends StatelessWidget {
  const BrandLine({super.key, required this.strings, this.markSize = 48});

  final Strings strings;
  final double markSize;

  @override
  Widget build(BuildContext context) => Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          BrandMark(size: markSize),
          const SizedBox(width: 11),
          Flexible(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  strings['w.brand'],
                  style: _serif.copyWith(
                    color: Colors.white,
                    fontWeight: FontWeight.w700,
                    fontSize: 17.6,
                    letterSpacing: 0.35,
                    height: 1.1,
                  ),
                ),
                Text(
                  strings['w.tagline'],
                  style: const TextStyle(color: AppColors.onNavyMuted, fontSize: 12.5, height: 1.4),
                ),
              ],
            ),
          ),
        ],
      );
}

/// An outlined button of the website's header (white border, white text).
class SitePill extends StatelessWidget {
  const SitePill({super.key, required this.label, this.onTap});

  final String label;

  /// Null makes the pill look and act disabled.
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Opacity(
        opacity: onTap == null ? 0.7 : 1,
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(10),
          child: Container(
            constraints: const BoxConstraints(minHeight: 44),
            padding: const EdgeInsets.symmetric(horizontal: 14),
            alignment: Alignment.center,
            decoration: BoxDecoration(
              border: Border.all(color: Colors.white),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Text(label, style: const TextStyle(color: Colors.white, fontSize: 16)),
          ),
        ),
      );
}

void goHome(BuildContext context, {String? anchor}) {
  Navigator.of(context).popUntil((route) => route.isFirst);
  homeAnchor.value = anchor;
}

/// The website's navy header: logo, and on a phone a menu button that opens Home, About, Help,
/// Contact, the language button and the sign-in buttons.
class SiteHeader extends StatefulWidget {
  const SiteHeader({super.key, required this.services});

  final AppServices services;

  @override
  State<SiteHeader> createState() => _SiteHeaderState();
}

class _SiteHeaderState extends State<SiteHeader> {
  bool _open = false;

  void _push(Widget page) {
    setState(() => _open = false);
    Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => page));
  }

  @override
  Widget build(BuildContext context) {
    final settings = widget.services.settings;
    final account = widget.services.account;
    return ListenableBuilder(
      listenable: Listenable.merge([settings, account]),
      builder: (context, _) {
        final strings = Strings.of(settings.interfaceLanguage);
        void go(String? anchor) {
          setState(() => _open = false);
          goHome(context, anchor: anchor);
        }

        return Container(
          color: AppColors.navy,
          child: SafeArea(
            bottom: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 6, 8, 6),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Align(
                          alignment: Alignment.centerLeft,
                          child: InkWell(
                            onTap: () => go(null),
                            child: BrandLine(strings: strings),
                          ),
                        ),
                      ),
                      IconButton(
                        tooltip: strings['w.menu'],
                        iconSize: 32,
                        constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
                        color: Colors.white,
                        icon: const Icon(Icons.menu),
                        onPressed: () => setState(() => _open = !_open),
                      ),
                    ],
                  ),
                  if (_open) ...[
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: Column(
                        children: [
                          _NavLink(strings['w.navHome'], () => go(null)),
                          _NavLink(strings['w.navAbout'], () => go('why')),
                          _NavLink(strings['w.navHelp'], () => go('next')),
                          _NavLink(strings['w.navContact'], () => go('contact')),
                        ],
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(0, 12, 8, 10),
                      child: Align(
                        alignment: Alignment.centerLeft,
                        child: Wrap(
                          spacing: 10,
                          runSpacing: 10,
                          children: [
                            SitePill(
                              label: strings['w.languageSwitch'],
                              onTap: () => settings.setInterfaceLanguage(
                                settings.interfaceLanguage == 'en' ? 'bn' : 'en',
                              ),
                            ),
                            if (account.signedIn) ...[
                              SitePill(
                                label: strings['w.myProfile'],
                                onTap: () => _push(AccountScreen(services: widget.services)),
                              ),
                              SitePill(
                                label: strings['w.signOut'],
                                onTap: () {
                                  setState(() => _open = false);
                                  account.signOut();
                                },
                              ),
                            ] else if (account.auth.available)
                              SitePill(
                                label: strings['w.signIn'],
                                onTap: () => _push(AuthScreen(services: widget.services)),
                              )
                            else
                              SitePill(label: strings['w.signIn']),
                          ],
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}

class _NavLink extends StatelessWidget {
  const _NavLink(this.label, this.onTap);

  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => InkWell(
        onTap: onTap,
        child: Container(
          constraints: const BoxConstraints(minHeight: 44),
          alignment: Alignment.centerLeft,
          padding: const EdgeInsets.symmetric(vertical: 8),
          decoration: const BoxDecoration(
            border: Border(bottom: BorderSide(color: AppColors.menuLine)),
          ),
          child: Text(label, style: const TextStyle(color: Colors.white, fontSize: 16)),
        ),
      );
}

/// The website's navy footer.
class SiteFooter extends StatelessWidget {
  const SiteFooter({super.key, required this.services});

  final AppServices services;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: services.settings,
      builder: (context, _) {
        final strings = Strings.of(services.settings.interfaceLanguage);
        Widget link(String label, String? anchor) => InkWell(
              onTap: () => goHome(context, anchor: anchor),
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 5),
                child: Text(label, style: const TextStyle(color: Colors.white, fontSize: 16)),
              ),
            );
        return Container(
          color: AppColors.navy,
          width: double.infinity,
          child: SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 13, 16, 24),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  BrandLine(strings: strings, markSize: 40),
                  const SizedBox(height: 16),
                  Wrap(
                    spacing: 26,
                    children: [
                      link(strings['w.navHome'], null),
                      link(strings['w.navAbout'], 'why'),
                      link(strings['w.navHelp'], 'next'),
                    ],
                  ),
                  const SizedBox(height: 16),
                  Text(
                    strings['w.footerTagline'],
                    style: _serif.copyWith(
                      fontStyle: FontStyle.italic,
                      color: const Color(0xFFE6EEFC),
                      fontSize: 16,
                    ),
                  ),
                  const SizedBox(height: 16),
                  Text(
                    strings['w.footerVerification'],
                    style: const TextStyle(color: Color(0xFFC3D2EE), fontSize: 13.6, height: 1.5),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}

/// A page of the website's look: the navy header on top, the content, the navy footer at the bottom.
class SitePage extends StatelessWidget {
  const SitePage({
    super.key,
    required this.services,
    required this.children,
    this.controller,
    this.footerKey,
  });

  final AppServices services;
  final List<Widget> children;
  final ScrollController? controller;

  /// Lets the home page scroll to the footer ("Contact").
  final Key? footerKey;

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: Colors.white,
        body: AnnotatedRegion<SystemUiOverlayStyle>(
          value: SystemUiOverlayStyle.light,
          child: SingleChildScrollView(
            controller: controller,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                SiteHeader(services: services),
                ...children,
                SiteFooter(key: footerKey, services: services),
              ],
            ),
          ),
        ),
      );
}

/// Centres page content and limits its width on wide screens (the website uses 1160 / 1000 px).
class SiteContainer extends StatelessWidget {
  const SiteContainer({
    super.key,
    required this.child,
    this.maxWidth = 1160,
    this.padding = const EdgeInsets.symmetric(horizontal: 16),
  });

  final Widget child;
  final double maxWidth;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) => Center(
        child: ConstrainedBox(
          constraints: BoxConstraints(maxWidth: maxWidth),
          child: Padding(padding: padding, child: child),
        ),
      );
}

/// The website's "Verified / Not yet verified" label: a small outlined pill.
class SiteBadge extends StatelessWidget {
  const SiteBadge({super.key, required this.text, this.ok = false, this.onNavy = false});

  final String text;
  final bool ok;

  /// On the navy panel header the label gets a white background.
  final bool onNavy;

  @override
  Widget build(BuildContext context) {
    final color = ok ? AppColors.ok : AppColors.warn;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2),
      decoration: BoxDecoration(
        color: onNavy ? Colors.white : null,
        border: Border.all(color: color),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(text, style: TextStyle(color: color, fontSize: 13.6, height: 1.4)),
    );
  }
}

/// The website's `notice`: a dashed box with a short message.
class DashedNotice extends StatelessWidget {
  const DashedNotice(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 16),
        child: CustomPaint(
          painter: _DashedPainter(),
          child: Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 13),
            decoration: BoxDecoration(
              color: AppColors.noticeBg,
              borderRadius: BorderRadius.circular(8),
            ),
            child: Text(
              text,
              style: const TextStyle(color: AppColors.muted, fontSize: 16, height: 1.5),
            ),
          ),
        ),
      );
}

class _DashedPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = AppColors.border
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1;
    final outline = Path()
      ..addRRect(
        RRect.fromRectAndRadius(Offset.zero & size, const Radius.circular(8)),
      );
    for (final PathMetric metric in outline.computeMetrics()) {
      var distance = 0.0;
      while (distance < metric.length) {
        canvas.drawPath(metric.extractPath(distance, distance + 4), paint);
        distance += 7;
      }
    }
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
