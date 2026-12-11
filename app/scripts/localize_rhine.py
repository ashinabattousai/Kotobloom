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
        "import 'basic_models.dart';":
            "import '../ui/layout/portrait_stage.dart';\n"
            "import 'basic_models.dart';",
        "  int contextGeneration = 0,\n}) {\n  final SirenSong? song = state.song;\n"
        "  final int index = qtSceneSelectedIndexOf(state);":
            "  int contextGeneration = 0,\n"
            "  bool nativeArchiveScrolling = false,\n"
            "}) {\n"
            "  final bool scrolling = nativeArchiveScrolling && state.phase == BasicPhase.library;\n"
            "  final SirenSong? song = scrolling ? null : state.song;\n"
            "  final int index = scrolling ? -1 : qtSceneSelectedIndexOf(state);",
        "  int? _viewId;\n\n  /// 稳定交互上下文代次":
            "  int? _viewId;\n"
            "  bool _nativeArchiveScrolling = false;\n\n"
            "  /// 稳定交互上下文代次",
        "    _identitySignature = signature;\n    _contextGeneration =":
            "    _identitySignature = signature;\n"
            "    _nativeArchiveScrolling = false;\n"
            "    _contextGeneration =",
        "      _syncContext();\n      _sender.push(\n        id,\n        qtSceneStateSnapshot(\n"
        "          widget.state,\n          settings: widget.settings,\n          viewId: id,\n"
        "          contextGeneration: _contextGeneration,\n        ),\n"
        "        contextGeneration: _contextGeneration,\n      );":
            "      final int previousContext = _contextGeneration;\n"
            "      _syncContext();\n"
            "      final BasicViewState oldState = oldWidget.state;\n"
            "      final BasicViewState state = widget.state;\n"
            "      // Qt owns both the touch motion and inertia. Feed it new case windows\n"
            "      // when needed, without echoing fractional positions or replacing artwork every row.\n"
            "      if (_nativeArchiveScrolling && previousContext == _contextGeneration &&\n"
            "          oldWidget.settings == widget.settings && oldState.dark == state.dark &&\n"
            "          oldState.phase == BasicPhase.library && state.phase == BasicPhase.library &&\n"
            "          identical(oldState.laneItems, state.laneItems) &&\n"
            "          qtSceneWindowBase(oldState, oldState.selectedLane) ==\n"
            "              qtSceneWindowBase(state, state.selectedLane)) return;\n"
            "      _pushSnapshot(id);",
        "  /// 原始指针由 [QtScenePointerBridge] 承担":
            "  void _pushSnapshot(int id) {\n"
            "    _sender.push(\n"
            "      id,\n"
            "      qtSceneStateSnapshot(\n"
            "        widget.state,\n"
            "        settings: widget.settings,\n"
            "        viewId: id,\n"
            "        contextGeneration: _contextGeneration,\n"
            "        nativeArchiveScrolling: _nativeArchiveScrolling,\n"
            "      ),\n"
            "      contextGeneration: _contextGeneration,\n"
            "    );\n"
            "  }\n\n"
            "  /// 原始指针由 [QtScenePointerBridge] 承担",
        "    if (scroll != null) {\n      final ValueChanged<QtSceneScrollEvent>? direct":
            "    if (scroll != null) {\n"
            "      _nativeArchiveScrolling = !scroll.committed;\n"
            "      final ValueChanged<QtSceneScrollEvent>? direct",
        "        QtSceneScrollRouter.instance.dispatch(scroll);\n      }\n      return;":
            "        QtSceneScrollRouter.instance.dispatch(scroll);\n"
            "      }\n"
            "      if (scroll.committed) {\n"
            "        WidgetsBinding.instance.addPostFrameCallback((Duration _) {\n"
            "          final int? id = _viewId;\n"
            "          if (mounted && id != null && !_nativeArchiveScrolling) _pushSnapshot(id);\n"
            "        });\n"
            "        WidgetsBinding.instance.ensureVisualUpdate();\n"
            "      }\n"
            "      return;",
        "    return _withRawPointer(\n      PlatformViewLink(":
            "    final Widget scene = _withRawPointer(\n      PlatformViewLink(",
        "    );\n  }\n}\n\n/// 非 Android 的显式占位":
            "    );\n"
            "    final double scale = PortraitStageScope.maybeOf(context)?.stageScale ?? 1;\n"
            "    if (scale == 1) return scene;\n"
            "    // Android allocates the platform surface from layout size before paint transforms.\n"
            "    // Lay it out in screen units and cancel the HUD transform for this view only.\n"
            "    return LayoutBuilder(\n"
            "      builder: (BuildContext context, BoxConstraints constraints) {\n"
            "        final Size logicalSize = constraints.biggest * scale;\n"
            "        return OverflowBox(\n"
            "          alignment: Alignment.topLeft,\n"
            "          minWidth: logicalSize.width,\n"
            "          maxWidth: logicalSize.width,\n"
            "          minHeight: logicalSize.height,\n"
            "          maxHeight: logicalSize.height,\n"
            "          child: Transform.scale(\n"
            "            scale: 1 / scale,\n"
            "            alignment: Alignment.topLeft,\n"
            "            child: scene,\n"
            "          ),\n"
            "        );\n"
            "      },\n"
            "    );\n"
            "  }\n"
            "}\n\n"
            "/// 非 Android 的显式占位",
    },
    "lib/basic/basic_app.dart": {
        "  /// 面板模型：每次按当前偏好快照重建":
            "  int _portraitRenderScale() {\n"
            "    final Size viewport = View.of(context).physicalSize;\n"
            "    final double pixels = viewport.width * viewport.height;\n"
            "    const int pixelBudget = 1800000;\n"
            "    // Qt applies a 0.9 × 0.8 Android portrait discount. 139% restores\n"
            "    // native density within the budget. The HUD keeps its own resolution.\n"
            "    const int nativeScale = 139;\n"
            "    if (pixels <= pixelBudget) return nativeScale;\n"
            "    return (nativeScale * math.sqrt(pixelBudget / pixels)).floor().clamp(50, nativeScale);\n"
            "  }\n\n"
            "  /// 面板模型：每次按当前偏好快照重建",
        "    renderScale: _settings.renderScalePercent,":
            "    renderScale: portrait ? _portraitRenderScale() : _settings.renderScalePercent,",
        "  void _onAction(String action) {":
            "  void _onAction(String action) {\n"
            "    if (action == 'discover' || action == 'mobile:nav:discover' ||\n"
            "        action.startsWith(basicDiscoverTabPrefix)) return;",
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
            "    }\n"
            "  }\n\n"
            "  Future<void> _syncHostTheme() async {\n"
            "    final values = await MethodChannelBasicSettingsPort().readAll();\n"
            "    final theme = values['panel/kotobloomTheme'];\n"
            "    if (!mounted || theme == null) return;\n"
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
            "const Color(0xFF0F1F1E)\n                : const Color(0xFFEAF5F3)",
        "Color(0xFF131C18)": "Color(0xFF0F1F1E)",
        "Color(0xFFEEECE4)": "Color(0xFFEAF5F3)",
    },
    "lib/hud/portrait/portrait_canvas.dart": {
        "    bool showSettings = true,": "    bool showSettings = false,",
        "paper = dark ? <Object?>[.075, .110, .094, 1] : <Object?>[.933, .925, .894, 1];":
            "paper = dark ? <Object?>[15 / 255, 31 / 255, 30 / 255, 1] : <Object?>[234 / 255, 245 / 255, 243 / 255, 1];",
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
    "lib/hud/portrait/portrait_saved_overview.dart": {
        "  // 播放历史 + 设置两行常驻。\n  unscrolled += stride * 2;":
            "  // 播放历史。\n  unscrolled += stride;",
        "  c.indexRow(y, '播放历史', 'RECENT TRACKS', portraitSavedHistoryAction, 'compass');\n"
        "  y += stride;\n"
        "  c.indexRow(y, '设置', 'TERMINAL PREFERENCES', 'settings', 'settings');\n"
        "  y += stride;":
            "  c.indexRow(y, '播放历史', 'RECENT TRACKS', portraitSavedHistoryAction, 'compass');\n"
            "  y += stride;",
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
    "lib/hud/portrait/portrait_pages_song.dart": {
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
            "  // The model fills the Qt viewport instead of a bitmap card.",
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
        "  List<SirenSong> _catalogSongs = const <SirenSong>[];": (
            "  List<SirenSong> _catalogSongs = const <SirenSong>[];\n"
            "  List<SirenSong> _sirenSongs = const <SirenSong>[];\n"
            "  List<SirenSong> _kotobloomSongs = const <SirenSong>[];\n"
            "  Uri? _kotobloomAddress;\n"
            "  HttpClient? _kotobloomClient;\n"
            "  Timer? _kotobloomTimer;\n"
            "  String _kotobloomRaw = '';\n"
            "  int _kotobloomRevision = 0;\n"
            "  bool _kotobloomLoading = false;"
        ),
        "    unawaited(_ensureLyrics());\n    await _loadCatalog();": (
            "    unawaited(_ensureLyrics());\n"
            "    await _loadCatalog();\n"
            "    unawaited(_startKotobloomCatalog());"
        ),
        "    _disposed = true;\n    _ticker?.cancel();": (
            "    _disposed = true;\n"
            "    _kotobloomTimer?.cancel();\n"
            "    _kotobloomClient?.close(force: true);\n"
            "    _ticker?.cancel();"
        ),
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
    edited[controller] = text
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
    replace("qt_scene_view", "  bool nativeArchiveScrolling = false,",
            "  bool nativeArchiveScrolling = false,\n"
            "  Map<String, String>? localTextures,")
    replace("qt_scene_view", "              'cover': qtSceneCoverOf(state, song),",
            "              'cover': localTextures == null\n"
            "                  ? qtSceneCoverOf(state, song)\n"
            "                  : localTextures[qtSceneCoverOf(state, song)] ?? '',")
    replace("qt_scene_view", "    'cells': qtSceneCellsOf(state),",
            "    'cells': qtSceneCellsOf(state, localTextures: localTextures),")
    replace("qt_scene_view", "List<Map<String, Object?>> qtSceneCellsOf(BasicViewState state) {",
            "List<Map<String, Object?>> qtSceneCellsOf(BasicViewState state, {\n"
            "  Map<String, String>? localTextures,\n}) {")
    replace("qt_scene_view", "      final String cover = qtSceneCellCoverOf(state, item);",
            "      final String url = qtSceneCellCoverOf(state, item);\n"
            "      final String cover = localTextures == null ? url : localTextures[url] ?? '';")
    replace("qt_scene_view", "    this.onScroll,\n    this.settings,",
            "    this.onScroll,\n    this.settings,\n    this.resolveCover,")
    replace("qt_scene_view", "  final BasicSceneSettings? settings;\n",
            "  final BasicSceneSettings? settings;\n"
            "  final Future<String?> Function(String)? resolveCover;\n")
    replace("qt_scene_view", "  void _pushSnapshot(int id) {",
            "  final Map<String, String> _localTextures = {};\n"
            "  String _coverRequest = '';\n\n"
            "  void _resolveSelectedTexture(int id) {\n"
            "    final resolve = widget.resolveCover;\n"
            "    final song = widget.state.song;\n"
            "    if (resolve == null || song == null || _nativeArchiveScrolling) return;\n"
            "    final url = qtSceneCoverOf(widget.state, song);\n"
            "    if (url.isEmpty || url == _coverRequest || _localTextures.containsKey(url)) return;\n"
            "    _coverRequest = url;\n"
            "    resolve(url).then((path) {\n"
            "      if (!mounted || _viewId != id || _coverRequest != url || path == null) return;\n"
            "      if (_localTextures.length >= 8) _localTextures.remove(_localTextures.keys.first);\n"
            "      _localTextures[url] = Uri.file(path).toString();\n"
            "      if (!_nativeArchiveScrolling) _pushSnapshot(id);\n"
            "    });\n"
            "  }\n\n"
            "  void _pushSnapshot(int id) {\n"
            "    _resolveSelectedTexture(id);")
    replace("qt_scene_view", "        nativeArchiveScrolling: _nativeArchiveScrolling,",
            "        nativeArchiveScrolling: _nativeArchiveScrolling,\n"
            "        localTextures: widget.resolveCover == null ? null : _localTextures,")
    replace("qt_scene_view", """    _sender.push(
      id,
      qtSceneStateSnapshot(
        widget.state,
        settings: widget.settings,
        viewId: id,
        contextGeneration: _contextGeneration,
      ),
      contextGeneration: _contextGeneration,
    );
    widget.onCreated?.call(id);""",
            "    _pushSnapshot(id);\n    widget.onCreated?.call(id);")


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
    apply_kotobloom_catalog(checkout, edited)
    apply_kotobloom_covers(checkout, edited)
    archive = checkout / "lib/hud/pages/archive_page.dart"
    edited[archive] = desktop_archive(edited[archive])
    portrait = checkout / "lib/hud/portrait/portrait_layout.dart"
    portrait_text = edited[portrait].partition(PORTRAIT_ARCHIVE_MARKER)[0]
    edited[portrait] = portrait_text.rstrip() + "\n\n" + PORTRAIT_ARCHIVE.read_text(encoding="utf-8")
    edited[checkout / "test/basic/kotobloom_archive_sync_test.dart"] = ARCHIVE_SYNC_TEST.read_text(encoding="utf-8")
    for file, text in edited.items():
        file.write_text(text, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
