import 'package:flutter/material.dart';

import '../../core/network/api_client.dart';
import '../l10n/strings.dart';
import 'status_views.dart';

/// Loads something once, shows a spinner, an error with "Try again", or the result.
class AsyncBody<T> extends StatefulWidget {
  const AsyncBody({
    super.key,
    required this.load,
    required this.builder,
    required this.strings,
  });

  final Future<T> Function() load;
  final Widget Function(BuildContext context, T data) builder;
  final Strings strings;

  @override
  State<AsyncBody<T>> createState() => _AsyncBodyState<T>();
}

class _AsyncBodyState<T> extends State<AsyncBody<T>> {
  late Future<T> _future = widget.load();

  void _retry() => setState(() => _future = widget.load());

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<T>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return LoadingView(strings: widget.strings);
        }
        if (snapshot.hasError) {
          final error = snapshot.error;
          final gone = error is ApiException && error.failure == ApiFailure.notFound;
          return ErrorView(
            strings: widget.strings,
            onRetry: _retry,
            message: gone ? widget.strings['reader.gone'] : null,
          );
        }
        return widget.builder(context, snapshot.requireData);
      },
    );
  }
}
