import 'package:flutter/material.dart';

/// App-bar button on inner screens: back to the first screen of the current tab (with the bottom bar).
class HomeButton extends StatelessWidget {
  const HomeButton({super.key, required this.tooltip});

  final String tooltip;

  @override
  Widget build(BuildContext context) {
    return IconButton(
      icon: const Icon(Icons.home_outlined),
      tooltip: tooltip,
      onPressed: () => Navigator.of(context).popUntil((route) => route.isFirst),
    );
  }
}
