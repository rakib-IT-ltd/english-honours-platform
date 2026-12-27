import 'dart:typed_data';

import 'package:flutter/material.dart';

import '../../core/theme/palette.dart';
import '../../shared/models/me.dart';
import '../../shared/services/account_controller.dart';

/// The student's round profile picture, or their first letter when there is none.
class ProfileAvatar extends StatefulWidget {
  const ProfileAvatar({super.key, required this.account, required this.me, this.size = 64});

  final AccountController account;
  final Me me;
  final double size;

  @override
  State<ProfileAvatar> createState() => _ProfileAvatarState();
}

class _ProfileAvatarState extends State<ProfileAvatar> {
  Uint8List? _bytes;
  String? _loadedFor;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(ProfileAvatar old) {
    super.didUpdateWidget(old);
    if (old.me.photoUpdatedAt != widget.me.photoUpdatedAt || old.me.hasPhoto != widget.me.hasPhoto) {
      _load();
    }
  }

  Future<void> _load() async {
    final me = widget.me;
    if (!me.hasPhoto) {
      if (_bytes != null) setState(() => _bytes = null);
      return;
    }
    final version = me.photoUpdatedAt;
    final bytes = await widget.account.loadPhoto();
    if (!mounted || widget.me.photoUpdatedAt != version) return;
    setState(() {
      _bytes = bytes;
      _loadedFor = version;
    });
  }

  @override
  Widget build(BuildContext context) {
    final me = widget.me;
    final name = (me.displayName ?? '').trim();
    final letter = (name.isNotEmpty ? name : me.email).characters.first.toUpperCase();
    final bytes = me.hasPhoto && _loadedFor == me.photoUpdatedAt ? _bytes : null;
    return ClipOval(
      child: SizedBox(
        width: widget.size,
        height: widget.size,
        child: bytes == null
            ? ColoredBox(
                color: AppColors.navy,
                child: Center(
                  child: Text(
                    letter,
                    style: TextStyle(
                      color: Colors.white,
                      fontSize: widget.size * 0.42,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              )
            : Image.memory(
                bytes,
                fit: BoxFit.cover,
                gaplessPlayback: true,
                errorBuilder: (_, __, ___) => ColoredBox(
                  color: AppColors.navy,
                  child: Center(
                    child: Text(letter, style: const TextStyle(color: Colors.white)),
                  ),
                ),
              ),
      ),
    );
  }
}
