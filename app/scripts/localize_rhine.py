"""Apply Kotobloom's palette and the Rhine PC archive presentation."""
import argparse
from pathlib import Path
import subprocess

REVISION = "45cd22a14000e791533b07f04ee3ddcf6a9f6ce2"
PORTRAIT_ARCHIVE = Path(__file__).resolve().parents[1] / "resources/rhine/portrait-pc-archive.dart.inc"
PORTRAIT_ARCHIVE_MARKER = "/// The desktop archive composition fitted to the phone's portrait canvas."
ARCHIVE_SYNC_TEST = PORTRAIT_ARCHIVE.with_name("archive-sync-test.dart.inc")
EDITS = {
    "lib/basic/qt_scene_view.dart": {
        "              'playing': state.playing,":
            "              'playing': state.playing && state.playingTrack?.id == song.id,",
        "  int contextGeneration = 0,\n}) {\n  final SirenSong? song = state.song;\n"
        "  final int index = qtSceneSelectedIndexOf(state);":
            "  int contextGeneration = 0,\n"
            "  bool nativeArchiveScrolling = false,\n"
            "}) {\n"
            "  final bool scrolling = nativeArchiveScrolling && state.phase == BasicPhase.library;\n"
            "  final SirenSong? song = scrolling ? null : state.song;\n"
            "  final int index = scrolling ? -1 : qtSceneSelectedIndexOf(state);",
    },
    "lib/basic/basic_hud_resources.dart": {
        "    GlyphFontSet glyphs = GlyphFontSet.empty;":
            "    final fonts = _registerFontFamilies(source, failures);\n"
            "    GlyphFontSet glyphs = GlyphFontSet.empty;",
        "families = await _registerFontFamilies(source, failures);": "families = await fonts;",
        "    final List<String> families = <String>[];":
            """    final symbols = _loadFamily(bundle, basicSymbolFamily, <String>[basicSymbolFontAsset], failures);
    final List<String> families = <String>[];""",
        "    if (await _loadFamily(bundle, basicSymbolFamily, <String>[basicSymbolFontAsset], failures)) {":
            "    if (await symbols) {",
    },
    "lib/basic/basic_app.dart": {
        "    _controller.applyNativeArchiveScroll(\n      event.deltaRows,":
            """    final display = View.of(context).display;
    _controller.applyNativeArchiveScroll(
      event.deltaRows,
      discreteArchive: display.size.height > display.size.width && display.size.width / display.devicePixelRatio < 600,""",
        "              final bool portrait =\n                  classifyOrientation(":
            """              // A keyboard resize must not tear down a portrait Qt view on a phone.
              final display = View.of(context).display;
              final phonePortrait = display.size.width < display.size.height &&
                  display.size.width / display.devicePixelRatio < 600;
              final bool portrait = phonePortrait ||
                  classifyOrientation(""",
        "import 'basic_hud.dart';": "import 'basic_hud.dart';\n"
            "import '../hud/portrait/portrait_canvas.dart' show PortraitCanvas;",
        "  /// 面板模型：每次按当前偏好快照重建":
            "  int _portraitRenderScale() {\n"
            "    final Size viewport = View.of(context).physicalSize;\n"
            "    final double pixels = viewport.width * viewport.height;\n"
            "    const int pixelBudget = 1090000;\n"
            "    // Qt applies a 0.9 × 0.8 Android portrait discount. 125% limits\n"
            "    // 3D fill within the budget. The HUD keeps its own resolution.\n"
            "    const int nativeScale = 125;\n"
            "    if (pixels <= pixelBudget) return nativeScale;\n"
            "    return (nativeScale * math.sqrt(pixelBudget / pixels)).floor().clamp(50, nativeScale);\n"
            "  }\n\n"
            "  /// 面板模型：每次按当前偏好快照重建",
        "    renderScale: _settings.renderScalePercent,":
            "    renderScale: portrait ? _portraitRenderScale() : _settings.renderScalePercent,",
        "  void _onAction(String action) {":
            "  void _onAction(String action) {\n"
            "    if (action == 'kotobloom:rotation') {\n"
            "      unawaited(_onSettingsAction('disc-rotation'));\n"
            "      return;\n"
            "    }\n"
            "    if (action == 'discover' || action == 'mobile:nav:discover' ||\n"
            "        action.startsWith(basicDiscoverTabPrefix)) return;",
        "      _setModal('settings');\n      return;\n    }\n    final BasicSettingsApplyResult":
            "      _setModal('');\n      return;\n    }\n    final BasicSettingsApplyResult",
        "    if (_modal == DiscWarningModal.kind) {\n      _setModal('settings');":
            "    if (_modal == DiscWarningModal.kind) {\n      _setModal('');",
        "    _applySettingsEffects();\n    setState(() {});\n    if (result.notice.isNotEmpty)":
            "    _applySettingsEffects();\n    setState(() {});\n"
            "    if (action.startsWith('disc-rotation') && result.notice.isEmpty) {\n"
            "      _notice(_settings.discRotation ? '唱片旋转已开启' : '唱片旋转已关闭');\n"
            "    }\n    if (result.notice.isNotEmpty)",
        "    if (_modal == modal || !mounted) {":
            "    if (_modal == modal || !mounted || modal == 'settings' ||\n"
            "        (modal == 'discover' && _discoverTab != basicDiscoverHistoryTab &&\n"
            "            _discoverTab != 'artists')) {",
        "  bool _startupPageOpen = false;":
            "  bool _startupPageOpen = false;\n"
            "  bool? _hostDark;",
        "        TickerProviderStateMixin\n    implements TextInputPorts":
            "        TickerProviderStateMixin, WidgetsBindingObserver\n    implements TextInputPorts",
        "    _settings = BasicSettingsRuntime(store: widget.settingsStore);":
            "    _settings = BasicSettingsRuntime(store: widget.settingsStore);\n"
            "    WidgetsBinding.instance.addObserver(this);",
        "  Future<void> _loadSettings() async {":
            "  @override\n"
            "  void didChangeAppLifecycleState(AppLifecycleState state) {\n"
            "    if (state == AppLifecycleState.resumed && _hostDark != null) {\n"
            "      unawaited(_syncHostTheme());\n"
            "      unawaited(controller.refreshMusicSources());\n"
            "    }\n"
            "  }\n\n"
            "  Future<void> _syncHostTheme() async {\n"
            "    final values = await MethodChannelBasicSettingsPort().readAll();\n"
            "    final theme = values['panel/kotobloomTheme'];\n"
            "    if (!mounted || theme == null) return;\n"
            "    final tape = values['panel/kotobloomTape'] ?? 'studio';\n"
            """    final language = values['panel/kotoLang'] ?? 'zh';
    final size = double.tryParse(values['panel/kotoSize'] ?? '') ?? 18.0;
    final gap = double.tryParse(values['panel/kotoGap'] ?? '') ?? 20.0;
    final translation = values['panel/kotoTranslation'] != 'false';
    if (_hostDark == (theme == 'dark') && PortraitCanvas.tape == tape &&
        PortraitCanvas.language == language && PortraitCanvas.lyricSize == size &&
        PortraitCanvas.lyricGap == gap && PortraitCanvas.showTranslation == translation) return;
    setState(() {
      PortraitCanvas.tape = tape;
      PortraitCanvas.language = language;
      PortraitCanvas.lyricSize = size;
      PortraitCanvas.lyricGap = gap;
      PortraitCanvas.showTranslation = translation;
    });
"""
            "    final dark = theme == 'dark';\n"
            "    _hostDark = dark;\n"
            "    controller.setDark(dark);\n"
            "  }\n\n"
            "  Future<void> _loadSettings() async {",
        "    _applySettingsEffects(replayStartup: true);":
            "    await _syncHostTheme();\n"
            "    if (!mounted) return;\n"
            "    _applySettingsEffects(replayStartup: _hostDark == null);",
        "    controller.setDark(_settings.dark);":
            "    controller.setDark(_hostDark ?? _settings.dark);",
        "    _noticeTimer?.cancel();\n    _viewerTicker?.dispose();":
            "    WidgetsBinding.instance.removeObserver(this);\n"
            "    _noticeTimer?.cancel();\n    _viewerTicker?.dispose();",
        "      backgroundColor: Colors.black,\n      body: Center(":
            "      backgroundColor: Theme.of(context).scaffoldBackgroundColor,\n      body: Center(",
        "style: const TextStyle(color: Color(0xFFE6E1DA), fontSize: 16),":
            "style: TextStyle(color: Theme.of(context).colorScheme.onSurface, fontSize: 16),",
        "Colors.black\n                : const Color(0xFFEFEDE4)":
            "const Color(0xFF101C32)\n                : const Color(0xFFEEF3FF)",
        "Color(0xFF131C18)": "Color(0xFF101C32)",
        "Color(0xFFEEECE4)": "Color(0xFFEEF3FF)",
    },
    "lib/hud/portrait/portrait_canvas.dart": {
        "class PortraitCanvas {": """class PortraitCanvas {
  // One embedded player per isolate. The host updates this before the first paint and on resume.
  static String tape = 'studio';
  static String language = 'zh';
  static double lyricSize = 18, lyricGap = 20;
  static bool showTranslation = true;
  static String label(String zh, String en, String ja) =>
      language == 'zh' ? zh : language == 'ja' ? ja : en;
  static int paperRgb(bool dark) => switch (tape) {
    'lotm' => dark ? 0xff111b1e : 0xfff2e8d4,
    'p5r' => dark ? 0xff0b0709 : 0xfffff7f1,
    'p3r' => dark ? 0xff06123c : 0xffe4f8ff,
    'clubroom' => dark ? 0xff321d16 : 0xfffff2d9,
    'after-school' => dark ? 0xff251e40 : 0xfffff0ff,
    'original' => dark ? 0xff112741 : 0xffedf8ff,
    _ => dark ? 0xff101c32 : 0xffeef3ff,
  };
  static List<Object?> rgb(int value) => <Object?>[
    ((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, 1,
  ];
  List<Object?> get highlight => rgb(switch (tape) {
    'lotm' => dark ? 0xefd096 : 0x764525,
    'p5r' => dark ? 0xff5362 : 0xc5001a,
    'p3r' => dark ? 0x85faff : 0x0047c5,
    'clubroom' => dark ? 0xffdb9e : 0xa04d21,
    'after-school' => dark ? 0xffcdf6 : 0x8742ab,
    'original' => dark ? 0xb6ddff : 0x1767b3,
    _ => dark ? 0xa7dfff : 0x2857ad,
  });
""",
        "muted = dark ? <Object?>[.63, .68, .60, 1] : <Object?>[.404, .431, .388, 1];":
            "muted = rgb(dark ? 0xc9d6de : 0x425569);",
        "ink = dark ? <Object?>[.925, .933, .886, 1] : <Object?>[.082, .110, .090, 1];":
            "ink = rgb(dark ? 0xf7faff : 0x112334);",
        "    bool showSettings = true,": "    bool showSettings = false,",
        "paper = dark ? <Object?>[.075, .110, .094, 1] : <Object?>[.933, .925, .894, 1];":
            "paper = rgb(paperRgb(dark));",
    },
    "lib/basic/basic_settings_portrait.dart": {
        "paper: rgb(.075, .110, .094)": "paper: rgb(15 / 255, 31 / 255, 30 / 255)",
        "paper: rgb(.933, .925, .894)": "paper: rgb(234 / 255, 245 / 255, 243 / 255)",
    },
    "lib/hud/pages/chrome.dart": {
        "session = 'SIREN RECORDS';": "session = 'MONSTER SIREN';",
        "    if (isLocal) {\n"
        "      hudControl(sink, text, '文件夹管理 ＋', x - 210, 118, 184, 'discover', dark: dark);              // :347-348\n"
        "    } else if (!isSiren) {\n"
        "      hudControl(sink, text, '发现音乐 ↗', x - 210, 118, 184, 'discover', dark: dark);            // :349-350\n"
        "    }\n"
        "    hudControl(sink, text, '音乐检索  /',":
            "    hudControl(sink, text, '音乐检索  /',",
        "    hudControl(sink, text, savedLabel, x + 200, 118, 184, 'saved', dark: dark);                            // :353-354\n"
        "    hudControl(sink, text, updaterAvailable ? '设置 · 更新' : '设置', x + 400, 118, 120, 'settings', dark: dark); // :355\n  }":
            "    hudControl(sink, text, savedLabel, x + 200, 118, 184, 'saved', dark: dark);                            // :353-354\n  }",
    },
    "lib/hud/portrait/portrait_layout.dart": {
        "  final double cell = w / PortraitNav.values.length;\n"
        "  for (int index = 0; index < PortraitNav.values.length; index++) {\n"
        "    final PortraitNav item = PortraitNav.values[index];":
            "  const tabs = [PortraitNav.archive, PortraitNav.search];\n"
            "  final double cell = w / tabs.length;\n"
            "  for (int index = 0; index < tabs.length; index++) {\n"
            "    final PortraitNav item = tabs[index];",
    },
    "lib/basic/basic_settings_runtime.dart": {
        "bool _discRotation = false;": "bool _discRotation = true;",
        "_discRotation = rawValue('disc-rotation') == 'on';": "_discRotation = _snapshot.discRotation;",
    },
    "lib/basic/basic_settings_store.dart": {
        "discRotation: flag('disc-rotation', fallback: false)":
            "discRotation: flag('disc-rotation', fallback: true)",
    },
    "lib/hud/portrait/portrait_saved_overview.dart": {
        "c.indexRow(y, '设置', 'TERMINAL PREFERENCES', 'settings', 'settings');":
            "c.indexRow(y, '切换唱片旋转', 'DISC ROTATION', 'kotobloom:rotation', 'settings');",
    },
    "lib/hud/portrait/portrait_discover_page.dart": {
        "  paintPortraitTerminalHeader(\n"
        "    c,\n"
        "    title: '发现音乐',\n"
        "    code: '01',\n"
        "    identifier: 'DISCOVER / 音乐观察',\n"
        "  );":
            "  c.header(tab == 'artists' ? '收藏歌手' : '播放历史', back: true, backAction: 'close-modal');",
    },
    "lib/hud/pages/archive_page.dart": {
        "        _aligned('点击打开 · ENTER 键也可打开', x, 771, 14);":
            "        // The PC archive ends this column with its detail action.",
    },
    "lib/basic/basic_hud.dart": {
        "        nav: PortraitNav.discover,\n"
        "        content: (PortraitCanvas c, double bottom) => paintPortraitDiscoverPage(\n"
        "          c,\n"
        "          tabs: page.tabs,":
            "        nav: null,\n"
            "        content: (PortraitCanvas c, double bottom) => paintPortraitDiscoverPage(\n"
            "          c,\n"
            "          tabs: const <PortraitDiscoverChip>[],",
        "      paintPortraitHome(\n        canvas,\n        archive: PortraitArchive(":
            "      paintPortraitPcArchive(\n        canvas,\n        archive: PortraitArchive(",
        "        nav: PortraitNav.archive,\n        listPosition: listPosition,":
            "        listPosition: listPosition,",
        "  final Rect rect = portrait\n      ? Rect.fromLTWH(0, 0, width, height * .5)\n      : Rect.fromLTWH(0, 0, width, height);":
            "  final Rect rect = Rect.fromLTWH(0, 0, width, height);",
    },
    "lib/hud/pages/song_detail.dart": {
        "  p.button('查看封面 ↗', 60, 944, 260, 35, 'viewer', 14);": "",
    },
    "lib/hud/portrait/portrait_pages_song.dart": {
        "  int titleLines = math.min(":
            "  final lines = c.titleLines(title, c.gridWidth - 40, 25);\n"
            "  int titleLines = math.min(",
        "c.wrap(title, c.gridWidth - 40, 25, 'demibold').length": "lines.length",
        """  c.paragraph(
    title,
    _gutter,
    titleTop,
    size: 25,
    width: (c.gridWidth - 40),
    weight: 'demibold',
    maximumLines: 2,
    lineSpacing: 1.2,
  );""":
            "  c.paintTitle(lines, _gutter, titleTop, c.gridWidth - 40, 25, titleLines, _titleLine);",
        "  // 整页铺纸色：竖屏详情是沉浸页，不透出身后的 3D 唱片。\n"
        "  c.fill(Rect.fromLTWH(0, 0, c.gridWidth, math.max(0, h)), c.paper);":
            "  // The native case remains visible behind the upper half of the detail page.",
        "  c.fill(card, c.surface);\n"
        "  if (cover.isNotEmpty) {\n"
        "    c.image(cover, card);\n"
        "  }\n"
        "  c.border(card, c.line);":
            "  final double panelTop = math.max(0, layout.labelTop - 14);\n"
            "  c.fill(Rect.fromLTWH(0, panelTop, c.gridWidth, h - panelTop), c.paper);",
        "  final double side = layout.cardSide;\n"
        "  final Rect card = Rect.fromLTWH(\n"
        "    (c.gridWidth - side) / 2,\n"
        "    _cardTop,\n"
        "    side,\n"
        "    side,\n"
        "  );":
            "",
    },
}


def desktop_archive(text):
    """Use the PC's full archive stage and retain its contextual track-list switch."""
    start = "    // :464-496 底部导航行（无论当前项是否存在都发射）"
    end = "  void archiveTabButton("
    replace = (
        "    // Rhine PC uses the 3D scene for archive navigation.\n"
        "    if (supportsTrackList(s)) {\n"
        "      archiveTabButton(width: width, trackListMode: s.trackListMode);\n"
        "    }\n"
        "  }\n\n"
    )
    if replace not in text:
        first = text.index(start)
        # Preserve the doc comment immediately preceding archiveTabButton.
        method = text.index(end, first)
        close = text.rindex("\n  }", first, method) + len("\n  }\n\n")
        text = text[:first] + replace + text[close:]
    return text


def pinned_text(checkout, file):
    relative = file.relative_to(checkout).as_posix()
    return subprocess.check_output(["git", "-C", checkout, "show", f"HEAD:{relative}"],
                                   encoding="utf-8")


def apply_kotobloom_catalog(checkout, edited):
    controller = checkout / "lib/basic/siren_controller.dart"
    text = pinned_text(checkout, controller)
    replacements = {
        "import 'dart:async';": "import 'dart:async';\nimport 'dart:convert';\nimport 'dart:io';",
        "import 'siren_repository.dart';": (
            "import 'siren_repository.dart';\n"
            "import 'basic_settings_store.dart' show MethodChannelBasicSettingsPort;\n\n"
            "part 'kotobloom_catalog.dart';"
        ),
        "  void applyNativeArchiveScroll(\n    double deltaRows, {":
            "  void applyNativeArchiveScroll(\n    double deltaRows, {\n    bool discreteArchive = false,",
        "    _observeWindow(next);":
            "    _observeWindow(next, discreteArchive: discreteArchive);",
        "  void _observeWindow(double position) {":
            "  void _observeWindow(double position, {bool discreteArchive = false}) {",
        "    _maybeLoadMoreServerLiked(clamped.round());\n    _publish();":
            """    // Qt moves the cases at full precision. The portrait overlay shows only
    // the selected row. Keep the exact origin for interruption and commit.
    if (discreteArchive && _phase == BasicPhase.library && _directory == null &&
        _state.selection == _selection && _state.listPosition?.round() == clamped.round()) {
      return;
    }
    _maybeLoadMoreServerLiked(clamped.round());
    _publish();""",
        "    if (leaving != null) {\n      _selectedLane = leaving.parentLane;":
            """    // An imported playlist is a navigation page, not a rack of one
    // playlist. Keep the song on returning to the full collection.
    if (parent == null && leaving != null && _hostLists.containsKey(leaving.id)) {
      _selectedLane = basicDefaultLane;
      final rows = _currentLaneItems();
      final chosen = rows.indexWhere((item) => item.id == _song?.id);
      if (rows.isNotEmpty) {
        _selectRow(rows, chosen < 0 ? 0 : chosen, announce: false);
        return null;
      }
    }
    if (leaving != null) {
      _selectedLane = leaving.parentLane;""",
        "for (final String id in store.playlistTrackIds(playlist.id))":
            "for (final String id in (_hostLists[playlist.id] ?? store.playlistTrackIds(playlist.id)))",
        "_localPlaylists = List<BasicLocalPlaylist>.unmodifiable(playlists);":
            "_localPlaylists = List<BasicLocalPlaylist>.unmodifiable([..._hostPlaylists, ...playlists]);",
        "  List<SirenSong> _catalogSongs = const <SirenSong>[];": (
            "  List<SirenSong> _catalogSongs = const <SirenSong>[];\n"
            "  List<SirenSong> _sirenSongs = const <SirenSong>[];\n"
            "  List<SirenSong> _kotobloomSongs = const <SirenSong>[];\n"
            "  Uri? _kotobloomAddress;\n"
            "  HttpClient? _kotobloomClient;\n"
            "  Timer? _kotobloomTimer;\n"
            "  int _libraryVersion = 0;\n"
            "  String _savedListsJson = '';\n"
            "  final _hostLists = <String, List<String>>{};\n"
            "  final _hostPlaylists = <BasicLocalPlaylist>[];\n"
            "  int _kotobloomRevision = 0;\n"
            "  int _commandRevision = 0;\n"
            "  String _lastNowPlayingQuery = '';\n"
            "  bool _kotobloomLoading = false;"
        ),
        "    unawaited(_ensureLyrics());\n    await _loadCatalog();": (
            "    unawaited(_ensureLyrics());\n"
            "    await _loadCatalog();\n"
            "    if (Platform.isAndroid) unawaited(_startKotobloomCatalog());"
        ),
        "    _disposed = true;\n    _ticker?.cancel();": (
            "    _disposed = true;\n"
            "    _kotobloomTimer?.cancel();\n"
            "    _kotobloomClient?.close(force: true);\n"
            "    _ticker?.cancel();"
        ),
        "      final SirenCatalog catalog = await _repository.loadCatalog();":
            "      final SirenCatalog catalog = Platform.isAndroid\n"
            "          ? const SirenCatalog(songs: [], albums: [])\n"
            "          : await _repository.loadCatalog();",
        "      _catalogSongs = catalog.songs;\n      _catalogAlbums = catalog.albums;\n"
        "      _songById = <String, SirenSong>{\n"
        "        for (final SirenSong song in catalog.songs) song.id: song,\n      };": (
            "      _sirenSongs = catalog.songs;\n"
            "      _catalogAlbums = catalog.albums;\n"
            "      _applyKotobloomSongs();"
        ),
        "        final SirenSongDetail detail = await _repository.songDetail(song.id);": (
            "        final SirenSongDetail detail = _kotobloomDetail(song.id) ??\n"
            "            await _repository.songDetail(song.id);"
        ),
        "      if (sourceUrl.isEmpty) {\n        final ProviderGateway? gateway = _remoteSearch;": (
            "      final SirenSongDetail? local = _kotobloomDetail(id);\n"
            "      if (local != null) {\n"
            "        sourceUrl = local.sourceUrl;\n"
            "        lyricUrl = local.lyricUrl;\n"
            "      } else if (sourceUrl.isEmpty) {\n"
            "        final ProviderGateway? gateway = _remoteSearch;"
        ),
    }
    for anchor, replacement in replacements.items():
        if replacement in text:
            continue
        if text.count(anchor) != 1:
            raise ValueError(f"Missing Kotobloom catalog edit anchor: {anchor}")
        text = text.replace(anchor, replacement)
    # Queue buttons, headset transport and automatic advance all enter here.
    # Leave free browsing intact when the archive is visible.
    anchor = "    _activeGeneration = generation;\n    final LyricsController lyrics = await _ensureLyrics();"
    assert text.count(anchor) == 1
    edited[controller] = text.replace(anchor, """    _activeGeneration = generation;
    if ((_phase == BasicPhase.detail || _phase == BasicPhase.lyrics) && _song != null) {
      final next = _songById[_text(track['id'])] ?? _songFromTrack(track);
      if (next.id.isNotEmpty && next.id != _song?.id) {
        ++_songGeneration;
        _song = next;
        _songWiki = '';
        _songWikiLoading = false;
        _selection = BasicSelection(kind: 'song', id: next.id);
        _syncDirectoryIndex(next);
        _listPosition = _rowOfSelection(_selection).toDouble();
        _publish();
      }
    }
    final LyricsController lyrics = await _ensureLyrics();""")
    edited[controller.with_name("kotobloom_catalog.dart")] = (
        PORTRAIT_ARCHIVE.with_name("kotobloom-catalog.dart.inc").read_text(encoding="utf-8")
    )


def apply_kotobloom_covers(checkout, edited):
    def replace(name, original, replacement, count=1):
        file = checkout / f"lib/basic/{name}.dart"
        if file not in edited:
            edited[file] = pinned_text(checkout, file)
        text = edited[file]
        if text.count(replacement) == count:
            return
        if text.count(original) != count:
            raise ValueError(f"Missing Kotobloom texture edit anchor in {file}: {original}")
        edited[file] = text.replace(original, replacement)
    replace("basic_app", "      sceneKey: _sceneKey,",
            "      sceneKey: _sceneKey,\n      sceneCover: controller.artCache?.localPath,")
    for indent in (12, 18):
        txt = " " * indent
        replace("basic_app", f"\n{txt}key: _sceneKey,\n{txt}state: state,",
                f"\n{txt}key: _sceneKey,\n{txt}state: state,\n"
                f"{txt}resolveCover: controller.artCache?.localPath,")
    replace("basic_hud", "    this.sceneSettings,\n    this.onSceneCreated,",
            "    this.sceneSettings,\n    this.sceneCover,\n    this.onSceneCreated,")
    replace("basic_hud", "  final BasicSceneSettings? sceneSettings;",
            "  final BasicSceneSettings? sceneSettings;\n  final Future<String?> Function(String)? sceneCover;")
    replace("basic_hud", "        settings: widget.sceneSettings,",
            "        settings: widget.sceneSettings,\n        resolveCover: widget.sceneCover,")
    replace("qt_scene_view", "    this.onScroll,\n    this.settings,",
            "    this.onScroll,\n    this.settings,\n    this.resolveCover,")
    replace("qt_scene_view", "  final BasicSceneSettings? settings;\n",
            "  final BasicSceneSettings? settings;\n"
            "  final Future<String?> Function(String)? resolveCover;\n")


def install_record_renderer(checkout, edited):
    """Keep upstream catalog, audio, HUD and pointer ownership, replace platform scene."""
    app = checkout / "lib/basic/basic_app.dart"
    text = edited[app].replace("backgroundColor: const Color(0xFF101C32),",
                               "backgroundColor: Colors.transparent,")
    start = text.index("          ListenableBuilder(", text.index("return Scaffold("))
    end = text.index("          LayoutBuilder(", start)
    assert "0xFF101C32" in text[start:end]
    text = text[:start] + text[end:]
    anchor = "    final BasicArtCache? artCache = _controller.artCache;"
    assert text.count(anchor)==1
    edited[app] = text.replace(anchor, """    if (_ownsController && _ownsAudio) {
      final theme = recordInitialTheme();
      if (theme != null) {
        PortraitCanvas.tape = const ['studio','clubroom','after-school','original','p5r','p3r'][theme >> 1];
        _controller.setDark(theme.isOdd);
      }
    }
""" + anchor)
    hud = checkout / "lib/basic/basic_hud.dart"
    anchor = "        ?scene,"
    assert edited[hud].count(anchor)==1
    edited[hud] = edited[hud].replace(anchor, anchor + """
        if (portrait && scene != null && widget.state.phase == BasicPhase.library)
          Positioned.fill(child: IgnorePointer(child: DecoratedBox(
            decoration: BoxDecoration(gradient: LinearGradient(
              begin: Alignment.topCenter, end: Alignment.bottomCenter,
              stops: const [0, .07, .24, .51, .68, .84, 1],
              colors: [for (final opacity in <double>[1, .93, .04, 0, .72, 1, 1])
                Color(PortraitCanvas.paperRgb(widget.state.dark)).withValues(alpha: opacity)],
            )),
          ))),""")
    # The stock mobile song list claims the whole scene for its scroll recognizer.
    # The portrait archive only overlays the buttons and transport on the GL view.
    anchor = "    final List<Rect> regions = portrait"
    assert edited[hud].count(anchor) == 1
    edited[hud] = edited[hud].replace(anchor, """    final bool directArchive = portrait && scene != null && !wholeStagePage &&
        widget.modal.isEmpty && state.phase == BasicPhase.library && state.directory == null;
    final List<Rect> regions = directArchive
        ? <Rect>[...controlStageRects, playerBarStageRect]
        : portrait""")
    view = checkout / "lib/basic/qt_scene_view.dart"
    text = """import 'dart:ffi' as ffi;
import 'dart:typed_data' as typed;
import 'dart:io' show File, Platform;
import 'dart:ui' as ui;
import 'package:ffi/ffi.dart' show calloc;
""" + edited[view]
    # Keep the original sender for injectable test channels on other platforms.
    start = text.index("    try {", text.index("  Future<void> pointer("))
    text = text[:start] + """    if (_RecordGl.input != null) {
      _RecordGl.input!(type,x,y);
      return;
    }
""" + text[start:]
    start = text.index("class _QtSceneViewState extends")
    end = text.index("class QtSceneUnsupported", start)
    edited[view] = (text[:start] + PORTRAIT_ARCHIVE.with_name(
        "record-gl.dart.inc").read_text(encoding="utf-8") + text[end:])


def remove_assembly_viewer(checkout, edited):
    """Strip the optional assembly inspector, retaining the case and player."""
    app = checkout / "lib/basic/basic_app.dart"
    text = edited[app]
    for start, stop in (
        ("        // 两条 ticker：", "        with\n"),
        ("  /// 封面查看器（Qt", "  /// 设置项“右侧画面遮罩”"),
        ("  // ── 封面查看器", "  @override\n  void dispose()"),
        ("    // 封面查看器开着：", "    // 「我的音乐」只投影"),
        ("  /// 查看器那一支的舞台", "  /// 初始化动画："),
        ("    // 封面查看器命令（", "    // 初始化页面在场"),
        ("    // 详情页的「查看封面", "    // Tab Mode："),
        ("    // 查看器开着时 HUD", "    if (event is KeyUpEvent)"),
        ("    // 查看器也是一层", "    return PopScope("),
        ("        if (viewerOpen) {", "        if (_startupPageOpen)"),
    ):
        begin = text.index(start)
        text = text[:begin] + text[text.index(stop, begin):]
    for line in ("import '../hud/pages/viewer_hud.dart';", "import '../scene/viewer_state.dart';",
                 "import 'basic_cover_viewer.dart';", "import 'package:flutter/scheduler.dart' show Ticker;",
                 "    _viewerTicker?.dispose();"):
        text = text.replace(line + "\n", "")
    edited[app] = text.replace(" && !viewerOpen,", ",").replace(
        "void viewerKey(String value) => _app._onAction('viewer:$value');",
        "void viewerKey(String value) {}")


def install_player_controls(checkout, edited, hud, song):
    app = checkout / "lib/basic/basic_app.dart"
    edited[app] = edited[app].replace(
        "        unawaited(controller.openSong(detailSong));",
        """        if (state.playingTrack?.id == detailSong.id && state.durationMs > 0) {
          unawaited(controller.openSong(detailSong, play: false));
          if (!state.playing && !state.buffering) unawaited(controller.play());
        } else {
          unawaited(controller.openSong(detailSong));
        }""", 1)
    page = edited[song]
    start = page.index("  final double footerTop = layout.footerTop;")
    end = page.index("  _songTransportRow(",start)
    page = page[:start] + page[end:].replace("    playing: trackPlaying,", "    playing: trackPlaying,\n    mode: mode,", 1)
    start = page.index("void _songTransportRow(")
    end = page.index("void paintPortraitLyricsPage(", start)
    page = page[:start] + PORTRAIT_ARCHIVE.with_name("transport.dart.inc").read_text(encoding="utf-8") + page[end:]
    edited[song] = (page.replace("const double _footerBlock = 48;", "const double _footerBlock = 12;")
        .replace("/// 底部五入口的命中行。", "/// 控制区底部留白。")
        .replace("if (current) {\n    c.field('seek', Rect.fromLTWH(15, barY - 12, c.gridWidth - 30, 26));",
                 "if (current && durationMs > 0) {\n    c.field('seek', Rect.fromLTWH(_gutter, barY - 21, c.gridWidth - 40, 44));")
        .replace("trackLeft, top + 9, trackWidth, 24", "trackLeft, barY - 19, trackWidth, 42")
        .replace("tick * 17.6", "tick * (c.gridWidth - 40) / 20"))
    # The stage is already scaled. Use its field rect directly, above both the
    # scene pointer bridge and list recognizer, with one native seek on release.
    view = edited[hud]
    start = view.index("  @override\n  Widget build(BuildContext context)", view.index("class _BasicHudSurfaceState"))
    view = view[:start] + """  double? _scrub;
  int? _scrubPointer;
  String? _scrubSong;
  void _endScrub(PointerEvent event, Rect rect, bool commit) {
    if (event.pointer != _scrubPointer) return;
    final song = _scrubSong;
    setState(() {
      _scrub = null;
      _scrubPointer = null;
      _scrubSong = null;
    });
    if (commit && song != null && song == widget.state.playingTrack?.id &&
        song == widget.state.song?.id && widget.modal.isEmpty) {
      final fraction = (event.localPosition.dx / rect.width).clamp(0.0, 1.0);
      widget.onAction('player:seek-fraction:$fraction');
    }
  }

""" + view[start:]
    view = view.replace("""    final BasicViewState state = widget.state;
    final BasicHudFrame frame = BasicHudFrame.build(""","""    final current = widget.state;
    final BasicViewState state = _scrub != null && _scrubSong == current.playingTrack?.id
        ? current.copyWith(positionMs: current.durationMs * _scrub!) : current;
    final BasicHudFrame frame = BasicHudFrame.build(""",1)
    start = view.index("    return Stack(",view.index("final bool directArchive"))
    view = view[:start] + """    final seek = portrait && widget.modal.isEmpty && state.durationMs > 0 &&
        state.song != null && state.playingTrack?.id == state.song?.id &&
        (state.phase == BasicPhase.detail || state.phase == BasicPhase.lyrics)
        ? frame.fields['seek'] : null;
""" + view[start:]
    start = view.index("          child: CustomPaint(",start)
    end = view.index("        ),\n        Positioned.fill(",start)
    paint = view[start:end].replace("          child: CustomPaint(","""            child: CustomPaint(
              key: ValueKey(portrait && state.phase == BasicPhase.lyrics),""")
    view = view[:start] + """          child: AnimatedSwitcher(
            duration: const Duration(milliseconds: 260),
            switchInCurve: Curves.easeOutCubic,
            switchOutCurve: Curves.easeInCubic,
            layoutBuilder: (child, outgoing) => Stack(fit: StackFit.expand,
              children: [...outgoing, ?child]),
            transitionBuilder: _lyricsTransition,
""" + paint + "          ),\n" + view[end:]
    end = view.index("      ],\n    );",view.index("child: rawSceneRect == null", start))
    view = view[:end]+"""        if (seek != null && !seek.isEmpty)
          Positioned.fromRect(rect: seek, child: Listener(
            behavior: HitTestBehavior.opaque,
            onPointerDown: (e) {
              if (_scrubPointer != null) return;
              setState(() {
                _scrubSong = state.playingTrack?.id;
                _scrubPointer = e.pointer;
                _scrub = (e.localPosition.dx / seek.width).clamp(0.0, 1.0);
              });
            },
            onPointerMove: (e) {
              if (_scrubPointer == e.pointer) {
                setState(() => _scrub = (e.localPosition.dx / seek.width).clamp(0.0, 1.0));
              }
            },
            onPointerUp: (e) => _endScrub(e, seek, true),
            onPointerCancel: (e) => _endScrub(e, seek, false),
          )),
""" + view[end:]
    edited[hud] = view.replace("  double? _scrub;", """  static Widget _lyricsTransition(Widget child, Animation<double> animation) =>
      FadeTransition(opacity: animation, child: SlideTransition(
        position: Tween<Offset>(begin: Offset(0, child.key == const ValueKey(true) ? .035 : -.018),
            end: Offset.zero).animate(animation), child: child));

  double? _scrub;""")


    # Keep touch and fling updates local to the portrait HUD. The parent keeps
    # the latest offset for playback ticks and the follow/reset action.
    edited[app] = edited[app].replace("setState(() => _lyricsScroll = value);",
        "if (_lyricsScroll == null) { setState(() => _lyricsScroll = value); } else { _lyricsScroll = value; }")
    edited[hud] = (edited[hud].replace("  double? _scrub;", """  double? _dragLyrics;
  void _scrollLyrics(double value) {
    if (_dragLyrics == value) return;
    setState(() => _dragLyrics = value);
    widget.onLyricsScrollChanged?.call(value);
  }

  double? _scrub;""")
        .replace("super.didUpdateWidget(oldWidget);",
                 "super.didUpdateWidget(oldWidget);\n    _dragLyrics = widget.lyricsScroll;", 1)
        .replace("lyricsScroll: widget.lyricsScroll,", "lyricsScroll: _dragLyrics ?? widget.lyricsScroll,")
        .replace("widget.onLyricsScrollChanged?.call(next);", "_scrollLyrics(next);")
        .replace("      widget.onLyricsScrollChanged?.call(value);", "      _scrollLyrics(value);"))
    page = edited[song]
    begin = page.index("void _lyricsRows(")
    layout = page.index("  final List<double> tops =", begin)
    end = page.index("  // Qt", page.index("  final double contentHeight =", layout))
    bar = page.index("void _lyricsBar(", end)
    rows = page[end:bar].replace("int index = 0;", "int index = cache.firstVisible(resolved - 12);")
    rows = (rows.replace("if (y + rowHeight < top - 12 || y > bottom + 12) {\n      continue;\n    }",
                         "if (y > bottom + 12) break;")
        .replace("= bodies[index];", "= isActive ? cache.highlighted : cache.bodies[index];")
        .replace("= translations[index];", "= cache.translations[index];")
        .replace("1.0 : .32", "1.0 : .78").replace("edge * .7", "edge * .85")
        .replace("line * 17", "line * 18").replace("size: 11,", "size: 12,"))
    rows = (rows.replace("isActive ? 22 : 18", "cache.size + (isActive ? 4 : 0)")
        .replace("isActive ? 30 : 26", "size + 8")
        .replace("isActive ? c.ink : c.muted", "isActive ? c.highlight : c.ink")
        .replace("1.0 : .78", "1.0 : .65"))
    edited[song] = (page[:begin] + PORTRAIT_ARCHIVE.with_name("lyric-layout.dart.inc").read_text(encoding="utf-8")
        + page[begin:layout] + """  final previous = _lastLyrics;
  final cache = previous != null && previous.matches(c.gridWidth - 40, lines)
      ? previous : _LyricLayout(c, lines);
  _lastLyrics = cache;
  cache.select(c, active);
  final tops = cache.tops, heights = cache.heights;
  final contentHeight = cache.height;
""" + rows + page[bar:])

    # The transport already has a favourite button. Free the title area and
    # keep the close affordance within thumb reach at both densities.
    page = edited[song]
    a = page.index("  // 曲名/艺人右界")
    b = page.index("  // 阅读区从", a)
    page = page[:a] + """  final double lyricTitleWidth = c.gridWidth - 144;
  c.text(title, 76, 42, size: 15, width: lyricTitleWidth, weight: 'demibold');
  c.text(artist, 76, 64, size: 12, width: lyricTitleWidth, color: c.muted);
  c.icon('close', c.gridWidth - 44, 50, size: 20, color: c.ink);
  c.hit(Rect.fromLTWH(c.gridWidth - 58, 38, 46, 46), 'player:lyrics-close', '返回唱片');

""" + page[b:]
    edited[song] = (page.replace("labelTop, 8, 'regular'", "labelTop, 10, 'regular'")
        .replace("size: 8,", "size: 10,").replace("size: 11,", "size: 12,")
        .replace("size: 10,\n    width: 100,", "size: 12,\n    width: 100,")
        .replace("const double viewTop = 118;", "const double viewTop = 102;"))

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout", type=Path)
    checkout = parser.parse_args().checkout
    head = subprocess.check_output(["git", "-C", checkout, "rev-parse", "HEAD"], text=True).strip()
    if head != REVISION:
        raise ValueError(f"Use Rhine source revision {REVISION}")
    edited = {}
    for name, replacements in EDITS.items():
        file = checkout / name
        text = pinned_text(checkout, file)
        for upstream, localized in replacements.items():
            if upstream in text:
                text = text.replace(upstream, localized)
            elif localized not in text:
                raise ValueError(f"Missing upstream edit anchor in {file}")
        edited[file] = text
    # The embedded room does not use the standalone client's session reporting.
    entry = checkout / "lib/main.dart"
    main_source = pinned_text(checkout, entry)
    edited[entry] = (main_source[:main_source.index("import 'package:clarity_flutter/")]
                     + "Future<void> main() async {\n"
                     + main_source[main_source.index("  WidgetsFlutterBinding.ensureInitialized();"):
                                   main_source.index("  await SentryFlutter.init(")]
                     + "  runApp(const BasicApp());\n}\n")
    repository = checkout / "lib/basic/siren_repository.dart"
    # No legacy public index on disk. Android receives only the host catalogue.
    edited[repository] = pinned_text(checkout, repository)
    apply_kotobloom_catalog(checkout, edited)
    apply_kotobloom_covers(checkout, edited)
    install_record_renderer(checkout, edited)
    remove_assembly_viewer(checkout, edited)
    canvas = checkout / "lib/hud/portrait/portrait_canvas.dart"
    edited[canvas] += PORTRAIT_ARCHIVE.with_name("portrait-title.dart.inc").read_text(encoding="utf-8")
    archive = checkout / "lib/hud/pages/archive_page.dart"
    edited[archive] = desktop_archive(edited[archive])
    portrait = checkout / "lib/hud/portrait/portrait_layout.dart"
    portrait_text = edited[portrait].partition(PORTRAIT_ARCHIVE_MARKER)[0]
    hud = checkout / 'lib/basic/basic_hud.dart'
    edited[hud] = edited[hud].replace('PortraitRow(title: item.title, kind: item.kind)',
        'PortraitRow(title: item.title, kind: item.kind, artist: item.artist)')
    app = checkout / 'lib/basic/basic_app.dart'
    anchor = '  void _onAction(String action) {'
    edited[app] = edited[app].replace(anchor, anchor + """
    if (action.startsWith('kb-more:')) {
      controller.toggleVersions(action.substring(8));
      return;
    }
    if (action.startsWith('kb-play:')) {
      unawaited(controller.playFound(action.substring(8)));
      _setModal('');
      return;
    }
    if (action == 'kotobloom:sources') {
      if (_modal.isNotEmpty) _setModal('');
      unawaited(controller.openMusicSources());
      return;
    }""")
    portrait_text = portrait_text.replace(
        'const PortraitRow({required this.title, required this.kind});',
        "const PortraitRow({required this.title, required this.kind, this.artist = ''});\n  final String artist;")
    for old, new in [('RHINE LAB', '我的音乐'), ('AUDIO TERMINAL / RL–004', ''),
                     ('AUDIO TERMINAL', ''), ('RL–004', ''), ('MUSIC ARCHIVE / 音乐资料库', ''),
                     ('资料库', '唱片室')]:
        portrait_text = portrait_text.replace(old, new)
    edited[canvas] = edited[canvas].replace('RHINE LAB / AUDIO ARCHIVE', '我的音乐')
    song = checkout / 'lib/hud/portrait/portrait_pages_song.dart'
    edited[song] = (edited.get(song) or pinned_text(checkout, song)).replace(
        'TRACK RECORD / 唱片档案', '歌曲详情').replace('ALBUM ARCHIVE / 专辑档案', '专辑').replace(
        'PLAYLIST ARCHIVE / 播放列表', '播放列表').replace('PLAYBACK POSITION', '播放进度')
    edited[hud] = edited[hud].replace(
        "      durationMs: current ? state.durationMs : song.durationMs,",
        "      durationMs: current ? state.durationMs : song.durationMs,\n"
        "      originalMs: song.durationMs,")
    edited[song] = edited[song].replace(
        "void paintPortraitSongPage(", """bool isShortMusicPreview(double durationMs, double originalMs) =>
    durationMs > 0 && durationMs <= 61000 && originalMs >= durationMs + 15000;

void paintPortraitSongPage(""").replace(
        "  required String lyricPreview,",
        "  double originalMs = 0,\n  required String lyricPreview,", 1).replace(
        "    playbackState,\n    _gutter + 12,",
        """    current && !buffering && isShortMusicPreview(durationMs, originalMs)
        ? '$playbackState · 试听 ${(durationMs / 1000).round()} 秒'
        : playbackState,
    _gutter + 12,""")
    # Strip standalone terminal identifiers. Use the same title/return target in both views.
    head = portrait_text.index("  c.text('我的音乐', 23, 22")
    tail = portrait_text.index("  if (trailingIcon.isNotEmpty)", head)
    portrait_text = portrait_text[:head] + """  final double w = c.gridWidth;
  c.text(title, 20, 65, size: 22, width: w - 86, weight: 'demibold');
""" + portrait_text[tail:]
    head = portrait_text.index("  final List<Object?> calibration", head)
    portrait_text = portrait_text[:head] + portrait_text[portrait_text.index("\n}",head):]
    portrait_text = portrait_text.replace(
        "    c.centered(item.code, x + cell / 2, navTop + 31, 7, 'regular', c.muted);",""
    ).replace('navTop + 15, 13,','navTop + 22, 14,')
    saved = checkout / 'lib/hud/portrait/portrait_saved_overview.dart'
    overview = edited.get(saved) or pinned_text(checkout, saved)
    first = overview.index("  paintPortraitTerminalHeader(")
    overview = overview[:first] + """  c.icon('back', 20, 26, size: 20, color: c.ink);
  c.hit(Rect.fromLTWH(10, 14, 44, 44), 'mobile:nav:archive', '返回唱片室');
  c.text('我的音乐', 60, 23, size: 21, width: w - 82, weight: 'bold');
""" + overview[overview.index('  final double h = c.height;', first):]
    overview = overview.replace('PortraitRhythm.below(110, portraitSavedOverviewContentTop, h)', '78.0')
    overview = overview.replace('contentTop + PortraitRhythm.gap(126, h) + PortraitRhythm.gap(36, h)', 'contentTop')
    first = overview.index("  c.beginContent(contentTop);")
    overview = overview[:first] + """  c.beginContent(contentTop);
""" + overview[overview.index("  for (final PortraitSavedOverviewRow row",first):]
    edited[saved] = overview.replace('RECENT TRACKS','最近听过的歌曲').replace(
        'DISC ROTATION','播放时旋转盘面').replace('ARTIST RECORDS','关注的歌手')
    edited[app] = edited[app].replace(
        "subtitle: lane == 1 ? 'PERSONAL TRACKS' : 'COLLECTION ARCHIVE',",
        "subtitle: const ['', '收藏的音乐', '导入和创建的歌单', '唱片室中的曲目', '按专辑浏览'][lane],"
    ).replace("for (int lane = 1; lane < columns.length; lane += 1)",
              "for (int lane = 1; lane < columns.length && lane < 4; lane += 1)"
    ).replace("      unawaited(controller.selectLane(1));", "").replace(
        "if (action == 'mobile:nav:archive') {",
        "if (action == 'mobile:nav:archive') {\n      unawaited(controller.selectLane(basicDefaultLane));")
    # A dismissed search or collection should not replace the rack with
    # a single playlist, an empty favourites lane, or a previous search.
    edited[app] = edited[app].replace(
        "    if (modal != 'search') {\n      _textInputKey.currentState?.unfocusAll();",
        """    if (modal.isEmpty && (_modal == 'saved' || _modal == 'search') &&
        controller.state.phase == BasicPhase.library && controller.state.directory == null) {
      unawaited(controller.selectLane(basicDefaultLane));
    }
    if (modal != 'search') {
      _textInputKey.currentState?.unfocusAll();""")
    edited[portrait] = portrait_text.rstrip() + "\n\n" + PORTRAIT_ARCHIVE.read_text(encoding="utf-8")
    edited[checkout / "test/basic/kotobloom_archive_sync_test.dart"] = ARCHIVE_SYNC_TEST.read_text(encoding="utf-8")
    fixture = pinned_text(checkout, checkout / "test/hud/portrait_search_kinds_test.dart")
    edited[checkout / "test/hud/kotobloom_search_test.dart"] = fixture.split("void main() {")[0] + """
void main() {
  test('shorter results stay visible after searching from a scrolled page', () {
    final c = _canvas();
    double? limit;
    paintPortraitSearchKindsPage(c, query: 'Episode', searchKind: 'song',
      rows: [(title: 'Episode 33', artist: 'She Her Her Hers', stamp: '04:17', action: 'kb-play:one')],
      total: 1, status: '', scroll: 700, onLayout: (v) => limit = v);
    expect(limit, 0);
    expect(_texts(c), contains('Episode 33'));
    expect(_actions(c), contains('kb-play:one'));
  });
}
"""
    # Reuse the pinned test factories with the embedded app's own assertions.
    tests = checkout / "test/basic"
    for base, case in (("portrait_detail_control", "detail"), ("library_scroll_sync_141", "scroll")):
        fixture = pinned_text(checkout, tests / f"{base}_test.dart")
        if case == 'scroll':
            # Match the path used by SirenRepository.songDetail in this revision.
            fixture = fixture.replace("final BasicAudioState _state =", "BasicAudioState _state =")
            fixture = fixture.replace("case '/api/song':", "case '/api/song/s3': case '/api/song/s4':")
        edited[tests / f"kotobloom_{case}_test.dart"] = (
            fixture[:fixture.index("void main()")] +
            PORTRAIT_ARCHIVE.with_name(f"{case}-test.dart.inc").read_text(encoding="utf-8"))
    install_player_controls(checkout, edited, hud, song)
    # Translate UI literals only. Artist names, lyrics and titles are untouched.
    strings = {
        '正在播放': ('Playing','再生中'), '播放进度': ('Progress','再生位置'), '已暂停': ('Paused','一時停止'),
        '尚未播放': ('Not playing','未再生'), '正在载入': ('Loading','読込中'),
        '歌曲详情': ('Track','曲の詳細'), '我的音乐': ('Library','ライブラリ'),
        '暂无歌词 / NO LYRICS': ('No lyrics','歌詞なし'), '未在播放': ('Idle','停止中'),
        '选择一首曲目开始': ('Select a track','曲を選択'), '选择一首歌曲开始': ('Select a track','曲を選択'),
        '播放队列': ('Queue','キュー'), '我的歌单': ('Playlists','プレイリスト'),
        '我的收藏': ('Favourites','お気に入り'), '最近播放': ('Recent','再生履歴'),
    }
    # Preserve the upstream portrait search screen and both of its entry points.
    controller = checkout / "lib/basic/siren_controller.dart"
    search = PORTRAIT_ARCHIVE.with_name("search.dart.inc").read_text(encoding="utf-8")
    edited[controller] = (edited[controller]
        .replace("  Timer? _kotobloomTimer;", search + "\n  Timer? _kotobloomTimer;")
        .replace("    _kotobloomTimer?.cancel();", "    _findDelay?.cancel();\n    _kotobloomTimer?.cancel();")
        .replace("    _query = value;", "    _query = value;\n    _scheduleFind(value);")
        .replace("searchRows: _remoteSearch != null", "searchRows: _showFound ? _foundRows : _remoteSearch != null")
        .replace("searchTotal: _remoteSearch != null", "searchTotal: _showFound ? _foundSongs!.length : _remoteSearch != null"))
    edited[hud] = edited[hud].replace(
        "final String action = _searchRowAction(state, item, rows.length);",
        "final String action = item['kotobloomAction'] as String? ?? _searchRowAction(state, item, rows.length);")
    edited[app] = (edited[app]
        .replace("    _resetResultScroll();\n    unawaited(controller.setQuery(text));",
                 "    _resetResultScroll();\n    _textInputKey.currentState?.unfocusAll();\n    unawaited(controller.setQuery(text));")
        .replace("if (action == 'mobile:search-submit') {", "if (action == 'mobile:search-submit') {\n      _textInputKey.currentState?.unfocusAll();"))
    field = checkout / "lib/hud/input/text_input_overlay.dart"
    edited[field] = (edited.get(field) or pinned_text(checkout, field)).replace(
        "            const TextInputEffect.focusField(TextFieldKind.search),", ""
    ).replace("  void focusKind(TextFieldKind kind) {", """  final _searchKey = GlobalKey<EditableTextState>();
  void focusKind(TextFieldKind kind) {
    if (kind == TextFieldKind.search) {
      _searchKey.currentState?.requestKeyboard();
      return;
    }""").replace("_focusNodes[kind]!.requestFocus();", "focusKind(kind);").replace(
        "key: kind == TextFieldKind.account ? widget.accountFieldKey : null,",
        "key: kind == TextFieldKind.search ? _searchKey : kind == TextFieldKind.account ? widget.accountFieldKey : null,"
    ).replace("child: _editable(kind, layout),", """child: Listener(
                        onPointerDown: kind == TextFieldKind.search ? (_) => focusKind(kind) : null,
                        child: _editable(kind, layout),
                      ),""")
    edited[app] = edited[app].replace(
        "  void query(String text) {\n", "  void query(String text) {\n    if (controller.state.query != text) _resetResultScroll();\n"
    ).replace("void query(String text) => unawaited(_app.controller.setQuery(text));",
              "void query(String text) => _app.query(text);")
    edited[hud] = edited[hud].replace(
        "    _dragLyrics = widget.lyricsScroll;", """    _dragLyrics = widget.lyricsScroll;
    if (widget.modal == 'search' && oldWidget.state.query != widget.state.query) {
      _abortModalMomentum();
    }""")
    search_page = checkout / "lib/hud/portrait/portrait_pages_search_kinds.dart"
    edited[search_page] = (edited.get(search_page) or pinned_text(checkout, search_page)).replace(
        "c.gridWidth - 78, 47", "c.gridWidth - 122, 47").replace(
        "final double cursor = listTop - scroll;", """final double maxScroll = math.max(0.0, listTop + rows.length * _rowHeight - clipBottom);
  final double cursor = listTop - scroll.clamp(0.0, maxScroll);""").replace(
        """  final double contentHeight = listTop + rows.length * _rowHeight;
  onLayout?.call(math.max(0.0, contentHeight - clipBottom));""", "  onLayout?.call(maxScroll);")
    strings.update({
        '音乐检索': ('Music search','音楽検索'), '检索结果': ('Results','検索結果'),
        '原序': ('Default','標準'), '歌手分组': ('By artist','歌手別'), '专辑分组': ('By album','アルバム別'),
        '其他版本': ('Other versions','別のバージョン'), '收起版本': ('Collapse','折りたたむ'),
        '检索音乐档案': ('Search music','音楽を検索'), '暂无匹配档案': ('No matches','該当なし'),
        '输入歌曲、歌手、专辑或歌单名称': ('Enter a song, artist, album or playlist','曲名・アーティスト名・アルバム名を入力'),
        '歌曲': ('Songs','曲'), '歌手': ('Artists','歌手'), '专辑': ('Albums','アルバム'), '歌单': ('Playlists','リスト'),
        '搜索': ('Search','検索'), '唱片室': ('Records','レコード室'), '喜欢的歌曲': ('Liked songs','好きな曲'),
        '收藏的音乐': ('Saved music','お気に入りの曲'), '导入和创建的歌单': ('Your playlists','追加したプレイリスト'),
        '全部歌曲': ('All songs','すべての曲'), '唱片室中的曲目': ('In your library','ライブラリの曲'),
        '播放历史': ('History','再生履歴'), '最近听过的歌曲': ('Recently played','最近聴いた曲'),
        '切换唱片旋转': ('Disc rotation','レコードの回転'), '播放时旋转盘面': ('Rotate during playback','再生中に回転'),
        '关注的歌手': ('Artists','アーティスト'), '添加音乐': ('Add music','曲を追加'),
        '新建歌单': ('New playlist','リストを作成'), '收藏歌手': ('Artists','アーティスト'),
        '播放列表': ('Playlist','プレイリスト'), '随机播放': ('Shuffle','シャッフル'),
        '单曲循环': ('Repeat one','1曲リピート'), '列表循环': ('Repeat all','リピート'),
    })
    localized = "\n".join(f"    '{zh}' => label('{zh}', '{en}', '{ja}')," for zh,(en,ja) in strings.items())
    edited[canvas] = edited[canvas].replace("  static int paperRgb", """  static String interfaceText(String value) => switch (value) {
""" + localized + """
    _ => value,
  };
  static int paperRgb""").replace("    String value = v;", "    String value = interfaceText(v);")
    for file in [song]:
        for zh,(en,ja) in strings.items():
            edited[file] = edited[file].replace("'"+zh+"'",f"PortraitCanvas.label('{zh}','{en}','{ja}')")
    from polish_rhine import apply_room_ui
    apply_room_ui(checkout, edited, pinned_text)
    for file, text in edited.items():
        file.write_text(text, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
