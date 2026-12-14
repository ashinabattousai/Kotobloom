
/// Let the real library controls take input while Qt prepares its first surface.
/// Keep the transition below the HUD and out of the platform view's hit test.
class _RoomBackdrop extends StatefulWidget {
  const _RoomBackdrop(this.dark);
  final bool dark;
  @override
  State<_RoomBackdrop> createState() => _RoomBackdropState();
}

class _RoomBackdropState extends State<_RoomBackdrop> {
  static Future<void>? _firstFrame;
  static bool _shown = false;
  String? _art;
  bool _dissolved = false;

  @override
  void initState() {
    super.initState();
    _dissolved = _shown || defaultTargetPlatform != TargetPlatform.android;
    if (!_dissolved) {
      _dissolved = roomPrepared;
      WidgetsBinding.instance.addPostFrameCallback((_) async {
        if (!mounted) return;
        await (_firstFrame ??= _waitForScene());
        if (mounted) setState(() => _shown = true);
      });
    }
  }

  Future<void> _waitForScene() async {
    final values = await MethodChannelBasicSettingsPort().readAll();
    final uri = Uri.tryParse(values['panel/kotobloomLibrary'] ?? '');
    if (uri == null || uri.scheme != 'http' || uri.host != '127.0.0.1' ||
        !uri.hasPort || uri.pathSegments.length != 1) return;
    if (!roomPrepared && mounted && !MediaQuery.disableAnimationsOf(context)) {
      setState(() => _art = uri.replace(pathSegments: [...uri.pathSegments, 'room-art']).toString());
    }
    final client = HttpClient()..connectionTimeout = const Duration(seconds: 1);
    try {
      final request = await client.getUrl(uri.replace(pathSegments: [...uri.pathSegments, 'room-controls']));
      final response = await request.close().timeout(const Duration(seconds: 5));
      await response.drain<void>().timeout(const Duration(seconds: 1));
    } on Object {
      // The host still releases its cover on the first Qt frame if the bridge is unavailable.
    } finally {
      client.close(force: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final color = Color(PortraitCanvas.paperRgb(widget.dark));
    return Stack(fit: StackFit.expand, children: [
      if (!_dissolved)
        AnimatedOpacity(
          opacity: _shown ? 0 : 1,
          duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : const Duration(milliseconds: 320),
          curve: Curves.easeInOutCubic,
          onEnd: () {
            if (_shown && mounted) setState(() => _dissolved = true);
          },
          child: ColoredBox(
            color: color,
            child: _art == null ? null : Image.network(
              _art!, fit: BoxFit.cover, alignment: const Alignment(.55, 0),
              cacheHeight: 720, excludeFromSemantics: true,
              frameBuilder: (context, child, frame, synchronous) => AnimatedOpacity(
                opacity: frame == null ? 0 : (widget.dark ? .44 : .60),
                duration: const Duration(milliseconds: 240),
                curve: Curves.easeOut,
                child: child,
              ),
              errorBuilder: (_, _, _) => const SizedBox.shrink(),
            ),
          ),
        ),
      DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(
        begin: Alignment.topCenter, end: Alignment.bottomCenter,
        stops: const [0, .075, .24, .59, .77, .90, 1],
        colors: [
          for (final opacity in <double>[1, .92, .04, 0, .18, .99, 1])
            color.withValues(alpha: opacity),
        ],
      ))),
    ]);
  }
}
