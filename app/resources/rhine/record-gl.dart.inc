// The renderer sits directly in the Android host. No AndroidView, JSON scene
// snapshots, network gate, or per-frame platform-channel traffic.
@visibleForTesting
void Function(double, double, int, int, int)? recordTestFrame;

int? recordInitialTheme() => Platform.isAndroid
    ? _RecordGl._lib.lookupFunction<ffi.Int32 Function(),int Function()>('record_theme')()
    : null;

@visibleForTesting
int Function(double, double)? recordTestPick;

class _RecordGl {
  static final _lib = ffi.DynamicLibrary.open('librecord.so');
  static final sync = _lib.lookupFunction<
      ffi.Void Function(ffi.Double, ffi.Double, ffi.Int32, ffi.Int32, ffi.Int32),
      void Function(double, double, int, int, int)>('record_sync');
  static final pick = _lib.lookupFunction<
      ffi.Int32 Function(ffi.Double, ffi.Double),
      int Function(double, double)>('record_pick');
  static final cover = _lib.lookupFunction<
      ffi.Void Function(ffi.Pointer<ffi.Uint8>, ffi.Int32, ffi.Int32, ffi.Int32),
      void Function(ffi.Pointer<ffi.Uint8>, int, int, int)>('record_cover');
  static void Function(String,double,double)? input;
}

class _QtSceneViewState extends State<QtSceneView> with SingleTickerProviderStateMixin {
  static int _serial = 0;
  late final int _id = ++_serial;
  late final AnimationController _motion = AnimationController.unbounded(vsync: this);
  final _clock = Stopwatch()..start();
  double _origin = 0, _delta = 0, _velocity = 0, _yaw = 0;
  int _lastTime = 0, _request = 0;
  Offset? _start;
  bool _drag = false, _moved = false;
  String? _art;
  int _song = 0;
  bool get detail => qtSceneModeOf(widget.state) == 'detail';
  double get position => (widget.state.listPosition ?? qtSceneSelectedIndexOf(widget.state)).toDouble().clamp(0.0, double.infinity);
  int get length {
    final s = widget.state;
    return s.selectedLane >= 0 && s.selectedLane < s.laneItems.length
        ? s.laneItems[s.selectedLane].length : s.songs.length;
  }

  @override
  void initState() {
    super.initState();
    if (!qtScenePlatformSupported) return;
    _RecordGl.input = _pointer;
    QtScenePointerBridge.instance.attach(_id, contextGeneration: 1);
    _motion.addListener(_step);
    _sync();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) widget.onCreated?.call(_id);
    });
  }

  @override
  void didUpdateWidget(QtSceneView oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (!qtScenePlatformSupported) return;
    if (oldWidget.state.selectedLane != widget.state.selectedLane ||
        qtSceneModeOf(oldWidget.state) != qtSceneModeOf(widget.state)) {
      _motion.stop();
      _drag = false;
      _start = null;
      _yaw = 0;
    }
    _sync();
  }

  void _sync() {
    final s = widget.state;
    final song = s.song;
    final identity = song?.id.hashCode ?? 0;
    if (_song != identity) {
      _song = identity;
      _request++;
      _art = null;
    }
    final spin = (widget.settings?.discRotation ?? true) && s.playing &&
        song != null && s.playingTrack?.id == song.id;
    final send = recordTestFrame ?? (Platform.isAndroid ? _RecordGl.sync : null);
    if (send == null) return;
    send(_drag ? _origin + _delta : position, _yaw, detail ? 1 : 0, spin ? 1 : 0, _song);
    if (song == null || _drag || !Platform.isAndroid) return;
    final url = qtSceneCoverOf(s, song);
    final key = '${song.id}/$url';
    if (url.isNotEmpty && _art != key) {
      _art = key;
      final request = ++_request;
      // Wait until a flick has settled. Do not fetch artwork for every crossed row.
      Future<void>.delayed(Duration(milliseconds: detail ? 0 : 150), () {
        if (!mounted || request != _request) return;
        if (_drag) { _art = null; return; }
        _loadCover(url, request, _song, song.title, song.artist);
      });
    }
  }

  // Artwork and the stationary printed label share a single upload. Draw
  // directly from the selected song, never from an old in-flight request.
  Future<ui.Image> _print(ui.Image art, String title, String artist) async {
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder);
    final src = Rect.fromLTWH(0,0,art.width.toDouble(),art.height.toDouble());
    canvas.drawImageRect(art, src, const Rect.fromLTWH(0,0,640,640), Paint());
    canvas.drawRect(const Rect.fromLTWH(0,640,640,160),Paint()..color=const Color(0xff192125));
    void line(String text, double y, double size) {
      final paragraph = (ui.ParagraphBuilder(ui.ParagraphStyle(maxLines:1,ellipsis:'…'))
        ..pushStyle(ui.TextStyle(fontSize:size,color:const Color(0xffeee9dc),fontWeight:FontWeight.w600))
        ..addText(text)).build();
      paragraph.layout(const ui.ParagraphConstraints(width:592));
      canvas.drawParagraph(paragraph,Offset(24,y));
      paragraph.dispose();
    }
    line(title,646,61);
    line(artist,730,42);
    final picture = recorder.endRecording();
    try { return await picture.toImage(640,800); } finally { picture.dispose(); }
  }

  Future<void> _loadCover(String url, int request, int song, String title, String artist) async {
    try {
      final path = await widget.resolveCover?.call(url);
      if (!mounted || request != _request || _song != song || path == null) {
        if (request == _request) _art = null;
        return;
      }
      final bytes = await File(path).readAsBytes();
      if (!mounted || request != _request) return;
      final codec = await ui.instantiateImageCodec(bytes, targetWidth: 640, targetHeight: 640);
      try {
        final image = (await codec.getNextFrame()).image;
        try {
          if (!mounted || request != _request || _song != song) return;
          final printed = await _print(image,title,artist);
          final typed.ByteData? raw;
          try { raw = await printed.toByteData(format: ui.ImageByteFormat.rawRgba); }
          finally { printed.dispose(); }
          if (!mounted || request != _request || _song != song || raw == null) return;
          final ptr = calloc<ffi.Uint8>(raw.lengthInBytes);
          try {
            ptr.asTypedList(raw.lengthInBytes).setAll(0, raw.buffer.asUint8List(raw.offsetInBytes,raw.lengthInBytes));
            _RecordGl.cover(ptr,640,800,song);
          } finally { calloc.free(ptr); }
        } finally { image.dispose(); }
      } finally { codec.dispose(); }
    } catch (_) {
      if (mounted && request == _request) _art = null;
    }
  }

  void _scroll({bool start = false, bool end = false}) {
    final event = QtSceneScrollEvent(deltaRows:_delta, started:start, committed:end);
    final direct = widget.onScroll;
    if (direct == null) { QtSceneScrollRouter.instance.dispatch(event); }
    else { direct(event); }
  }

  void _step() {
    if (!_drag) return;
    _delta = _motion.value;
    _sync();
    _scroll();
  }

  void _finish() {
    if (!_drag) return;
    _motion.stop();
    _delta = (_origin + _delta).roundToDouble() - _origin;
    _sync();
    _scroll(end:true);
    _drag = false;
  }

  void _pointer(String type, double x, double y) {
    final point = Offset(x,y);
    final now = _clock.elapsedMicroseconds;
    if (type == 'pointerdown') {
      _finish();
      _start = point;
      _moved = false;
      _origin = position;
      _lastTime = now;
      _delta = _velocity = 0;
      return;
    }
    if (_start == null) return;
    final d = point - _start!;
    if (type == 'pointercancel') {
      _start = null;
      _yaw = 0;
      _finish();
      _sync();
      return;
    }
    if (d.distance > 14) _moved = true;
    if (detail) {
      if (type == 'pointermove') {
        _yaw = (d.dx / 200).clamp(-1.25,1.25);
      } else if (type == 'pointerup') {
        _start = null;
        _yaw = 0;
        if (!_moved && widget.state.phase == BasicPhase.detail &&
            (recordTestPick ?? _RecordGl.pick)(x,y) == _origin.round()) {
          widget.onAction?.call('player:lyrics');
        }
      }
      _sync();
      return;
    }
    final limit = math.max(0,length-1).toDouble();
    if (type == 'pointermove' && d.distance > 5) {
      if (!_drag) {
        _drag = true;
        _scroll(start:true);
      }
      final next = (_origin - (d.dx*.84 + d.dy*.54)/46).clamp(0.0,limit) - _origin;
      final dt = (now - _lastTime)/1e6;
      if (dt > 0.001) _velocity = _velocity*.62 + .38*(next-_delta)/dt;
      _lastTime = now;
      _delta = next;
      _sync();
      _scroll();
    } else if (type == 'pointerup') {
      _start = null;
      if (!_drag) {
        if (!_moved && length > 0) {
          final hit = (recordTestPick ?? _RecordGl.pick)(x,y);
          if (hit >= 0 && hit < length && hit == _origin.round()) {
            final s = widget.state;
            if (s.song != null && hit == position.round()) {
              widget.onAction?.call(s.playing && s.song!.id == s.playingTrack?.id
                  ? 'player:detail' : 'music:play');
            }
          } else if (hit >= 0 && hit < length) {
            // The picker returns a library row, not a Qt cell or lane offset.
            // Use the same trusted-list token and single commit as a drag.
            _drag = true;
            _delta = 0;
            _scroll(start:true);
            _motion.value = 0;
            _motion.animateTo(hit - _origin,
                duration: Duration(milliseconds: 125 + (hit-_origin).abs().clamp(0,10).round()*15),
                curve: Curves.easeOutCubic).then((_) { if (mounted) _finish(); });
          }
        }
        return;
      }
      final v = now-_lastTime > 90000 ? 0.0 : _velocity.clamp(-45.0,45.0);
      final to = (_origin+_delta+v*.11).roundToDouble().clamp(0.0,limit)-_origin;
      _motion.value = _delta;
      _motion.animateTo(to, duration:Duration(milliseconds:150+(v.abs()*5).round()),
          curve:Curves.easeOutCubic).then((_) { if (mounted) _finish(); });
    }
  }

  @override
  void dispose() {
    if (_RecordGl.input == _pointer) {
      _RecordGl.input = null;
      QtScenePointerBridge.instance.detach(_id);
    }
    _motion.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => const SizedBox.expand();
}
