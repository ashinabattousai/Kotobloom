"""Adapt the pinned upstream HUD command builders before the Flutter AOT build."""
from pathlib import Path

PARTS = Path(__file__).resolve().parents[1] / "resources/rhine"


def apply_room_ui(root, edited, pinned):
    def edit(name, *changes):
        path = root / "lib" / (name + ".dart")
        source = edited[path] if path in edited else pinned(root, path)
        for old, new in changes:
            if isinstance(old, tuple):
                start = source.index(old[0])
                stop = source.index(old[1], start)
                source = source[:start] + new + source[stop:]
            else:
                if old not in source:
                    raise ValueError(f"Missing room UI anchor {old} in {path}")
                source = source.replace(old, new)
        edited[path] = source

    # Preserve metrics and the upstream path parser. Most of the 4,028
    # outlines never appear in a session. Creating every ui.Path during
    # bootstrap monopolizes the merged Android platform / Flutter UI thread.
    edit("hud/text/glyph_font",
         ("/// The glyphs of one weight,", """// Keep advances available for layout without constructing a native path.
final class _RoomGlyph implements Glyph {
  _RoomGlyph(this.advance, this._commands);
  @override
  final double advance;
  String? _commands;
  late final SvgOutline _outline = _decode();

  SvgOutline _decode() {
    final result = parseSvgOutline(_commands!);
    _commands = null;
    return result;
  }

  @override
  ui.Path get path => _outline.path;
  @override
  ui.Rect? get bounds => _outline.bounds;
  @override
  bool get hasOutline => bounds != null;
}

/// The glyphs of one weight,"""),
         ("""          final outline = parseSvgOutline(raw['path']?.toString() ?? '');
          glyphs[glyphEntry.key.toString()] = Glyph(
            advance: _toDouble(raw['advance']),
            path: outline.path,
            bounds: outline.bounds,
          );""", """          glyphs[glyphEntry.key.toString()] = _RoomGlyph(
            _toDouble(raw['advance']), raw['path']?.toString() ?? '',
          );"""))
    edited[root / 'test/hud/kotobloom_glyph_test.dart'] = (
        PARTS / 'glyph-test.dart.inc').read_text(encoding='utf-8')
    # The paint stack only draws these paths. Cache common icon and control
    # paths per player, excluding large artwork and bounding live path count.
    edit("basic/basic_hud_resources",
         ("  ui.Path? pathFor(String key) => key.isEmpty ? null : parseSvgPath(key);",
          """  final _controlPaths = <String, ui.Path>{};
  ui.Path? pathFor(String key) {
    if (key.isEmpty) return null;
    if (key.length > 768) return parseSvgPath(key);
    final cached = _controlPaths[key];
    if (cached != null) return cached;
    if (_controlPaths.length >= 96) _controlPaths.remove(_controlPaths.keys.first);
    return _controlPaths[key] = parseSvgPath(key);
  }"""))

    palette = "import '../portrait/portrait_canvas.dart' show PortraitCanvas;\n"
    edit("hud/pages/chrome",
         ("import 'package:rhine_music_database/hud/protocol/hud_hit.dart';",
          palette + "import 'package:rhine_music_database/hud/protocol/hud_hit.dart';"),
         (("  /// Qt NativeHud::brand()", "  /// Qt NativeHud::archiveMask()"),
          (PARTS / "tablet-controls.dart.inc").read_text(encoding="utf-8")),
         (("    brand(libraryName:", "    navigation("), ""),
         (("    footer(width:", "\n  }"), ""))
    edit("hud/pages/archive_page",
         (("      // :429-431", "      if (showTrackList)"), ""),
         ("'${kind.toUpperCase()} ID: ${item.id} / ${item.artist}'", "item.artist"),
         (("        _text(kind.toUpperCase()", "        String label ="), ""),
         (("      _text('TRACK / SELECT'", "      trackNumber("), ""),
         ("if (supportsTrackList(s))", "if (item != null && item.id.isNotEmpty && supportsTrackList(s))"),
         (("    _hit(x - 8, 854", "  }\n\n  /// Qt archive()"), """    final label = trackListMode ? '单曲视图' : '列表视图';
    _hit(x - 8, 846, 186, 68, 'archive:tab-mode', label);
    _text(label, x, 866, 21, 'demibold');
"""))
    edit("basic/basic_hud",
         ("const String basicLibraryName = '塞壬唱片';", "const String basicLibraryName = '我的音乐';"),
         ("return name.contains('塞壬');", "return name == basicLibraryName || name.contains('塞壬');"),
         ("    if (items.isEmpty) {\n      hudText(", """    if (items.isEmpty) {
      final left = basicNavigationLeft(width);
      final invite = state.error.isEmpty && !state.loading && state.directory == null &&
          state.selectedLane == 3;
      if (invite) {
        final paper = PortraitCanvas.rgb(PortraitCanvas.paperRgb(state.dark));
        final card = PortraitCanvas.roundedPanel(left - 28, 441, 490, 155, 36);
        sink.op(<Object?>['fill-path', card, <Object?>[...paper.take(3), state.dark ? .91 : .89]]);
        sink.op(<Object?>['path', card, 2, <Object?>[1, 1, 1, state.dark ? .23 : .62]]);
        hudText(sink, '还没有歌曲', left, 468, 34, weight: 'bold', dark: state.dark);
        hudText(sink, '从设备导入音乐，或搜索已连接的音源', left, 531, 24, dark: state.dark);
        hudHitRegion(sink, left - 28, 441, 490, 155, 'kotobloom:sources', '导入音乐');
        return;
      }
      hudText("""),
         ("        59,\n        500,\n        20,", "        left,\n        500,\n        20,"),
         ("hudControl(sink, ports, '重试', 59, 540", "hudControl(sink, ports, '重试', left, 555"))
    # Keep identifiers and stored media references intact. Android only uses host songs.
    edit("basic/basic_models", ("塞壬唱片-MSR", "未知歌手"), ("塞壬唱片曲库", "曲库"), ("塞壬唱片还没有专辑", "还没有专辑"))
    edit("basic/siren_controller", ("塞壬唱片", "我的音乐"))
    # Keep the upstream cold-boot assertion in sync with the displayed library name.
    scroll_test = root / "test/basic/library_scroll_sync_141_test.dart"
    edited[scroll_test] = pinned(root, scroll_test).replace(
        "startsWith('已加载塞壬唱片曲库：')", "startsWith('已加载我的音乐曲库：')")
    edit("basic/basic_app", ("塞壬唱片", "我的音乐"))
    edit("hud/player/player_bar",
         ("/// 行高（Qt PlayerBar::RowHeight）。", palette + "/// 行高（Qt PlayerBar::RowHeight）。"),
         ("paper = dark ? _paperDark : _paperLight,",
          "paper = PortraitCanvas.rgb(PortraitCanvas.paperRgb(dark)).map((v) => (v as num).toDouble()).toList(),"),
         (("  static const List<double> _paperLight =", "  static const List<double> _inkLight ="), ""),
         (("  static const List<double> _paperDark =", "  static const List<double> _inkDark ="), ""),
         ("'RHINE LAB / MUSIC DATABASE'", "''"), ("'RHINE LAB'", "'我的音乐'"),
         ("'莱茵生命 / 音频终端'", "''"), ("'AUDIO ARCHIVE / RL–004'", "''"),
         ("NOW PLAYING / 当前音轨", "当前音轨"), ("BUFFERING / 正在缓冲", "正在缓冲"),
         ("  _timeline(paint, state, row);", "  if (state.hasTrack) _timeline(paint, state, row);"))
    edit("hud/modals/modal_shell",
         (("    hudFill(\n      sink,\n      policy.panelColor", "    if (policy.dismissesOnStageTap)"), """
    final panel = PortraitCanvas.roundedPanel(bounds.left, bounds.top, bounds.width, bounds.height, 45);
    final paper = policy.panelColor(dark: spec.dark);
    hudOp(sink, <Object?>['fill-path', panel, <Object?>[...paper.take(3), spec.dark ? .94 : .92]]);
    hudOp(sink, <Object?>['path', panel, 2, <Object?>[1,1,1,spec.dark ? .26 : .70]]);
"""),
         ("    hudFill(sink, modalShellControlTint(dark: spec.dark), x, y, width, height);",
          """    hudOp(sink, <Object?>['fill-path', PortraitCanvas.roundedPanel(x,y,width,height,height/2),
      modalShellControlTint(dark: spec.dark)]);"""),
         (("List<Object?> modalShellScrimColor", "/// 弹层控件底色"), """List<Object?> modalShellScrimColor({required bool dark, required bool search}) =>
    <Object?>[.043, .063, .11, dark ? .42 : .23];

List<Object?> modalShellPanelColor({required bool dark, required bool tagged}) =>
    PortraitCanvas.rgb(PortraitCanvas.paperRgb(dark));

"""), ("kModalShellCategoryPrefix + policy.category", "''"))
    shell = root / "lib/hud/modals/modal_shell.dart"
    edited[shell] = edited[shell].replace("library;", "library;\n" + palette)
    edit("hud/modals/queue_modal",
         ("/// 可视行数（Qt PlaybackQueueCard::VisibleRows，PlaybackQueueCard.h:9）。",
          palette + "/// 可视行数（Qt PlaybackQueueCard::VisibleRows，PlaybackQueueCard.h:9）。"),
         (("    if (active) {\n      fill(rect.x", "    hit(rect, id, title);"), """
    final close = id == 'close-modal';
    final mode = id.startsWith('player:mode:');
    final size = close ? 25.0 : mode ? 22.0 : 20.0;
    final weight = active || close ? 'demibold' : 'regular';
    final value = fit(title,size,rect.width - 12,weight);
    final tint = <double>[...ink.take(3),close ? .12 : .07];
    if(rect.width > 40) {
      commands.add(<Object?>['fill-path', PortraitCanvas.roundedPanel(
        rect.x,rect.y,rect.width,rect.height,rect.height/2), active ? ink : tint]);
    }
    text(value, rect.x + (rect.width-glyphs.width(value,size,weight))/2,
        rect.y + (rect.height-size)/2 - 2, size, weight, active ? selected : ink);
"""),
         ("y + 18, 167, 54", "y + 19, 167, 64"),
         ("y + 98, 10", "y + 90, 16"), ("y + 116, 18", "y + 113, 24"),
         ("y + 143, 11", "y + 147, 17"),
         ("y + 233, width, 2, ink", "y + 228, width, 1.5, line"),
         ("y + 247, 10", "y + 234, 17"), ("y + 269, modeWidth, 40", "y + 259, modeWidth, 54"),
         ("y + 334, 10", "y + 329, 17"), ("top + 7, 17", "top + 2, 22"),
         ("top + 32, 11", "top + 31, 16"), ("top + 18, 12, 55", "top + 17, 16, 55"),
         ("y + 476, 24", "y + 469, 30"), ("y + 523, 15", "y + 519, 21"),
         ("    label('清空仅移除待播歌曲，当前歌曲继续播放。', x, y + 768, 11",
          "    if (count > 0) label('清空仅移除待播歌曲，当前歌曲继续播放。', x, y + 768, 17"),
         ("y + 800, 11", "y + 800, 16"),
         ("'$rangeStart–$rangeEnd / $count  · 滚轮浏览'", "count == 0 ? '' : '第 $rangeStart 至 $rangeEnd 首'"),
         ("RHINE LAB / MUSIC DATABASE / AUDIO TERMINAL", ""), ("Now Playing", "播放队列"),
         ("播放队列 / SESSION TRACKS", ""), ("等待音轨 / STANDBY", ""),
         ("正在播放 / ON AIR", "正在播放"), ("已暂停 / PAUSED", "已暂停"),
         ("播放队列  $count", "共 $count 首"), ("PLAYBACK MODE / 播放模式", "播放模式"),
         ("曲目 / TRACK", "曲目"), ("0.90, 0.90, 0.83", "0.91, 0.94, 0.98"),
         ("0.24, 0.28, 0.22", "0.18, 0.22, 0.30"),
         ("0.41, 0.44, 0.39", "0.29, 0.33, 0.40"), ("0.68, 0.71, 0.64", "0.76, 0.82, 0.89"))
    edit("hud/modals/search_panel",
         ("title: 'MUSIC INDEX'", "title: '音乐检索'"),
         ("'本地音乐检索 / 仅搜索已导入的索引' : '音乐检索'", "'搜索已导入的音乐' : '搜索曲库和已连接的音源'"),
         ("ID / 编号", "编号"), ("QUERY / 检索词", "搜索"), ("TITLE / 音乐", "音乐"), ("'OPEN'", "'打开'"),
         ("READY / 等待检索词", "输入关键词"), ("SCROLL / 滚动加载", "滚动加载"),
         ("输入歌曲、歌手、专辑或歌单名称后按 ENTER。", "搜索歌曲、歌手、专辑或歌单"),
         ("0.169, 0.200, 0.173, 1", "1, 1, 1, .10"), ("0.898, 0.906, 0.855, 1", "1, 1, 1, .75"),
         ("    hudFill(sink, _accent, left, geometry.barTop, 3, kSearchPanelBarHeight);", ""))
    edit("hud/portrait/portrait_layout",
         ("  c.commands.add(<Object?>['arc', cx, cy, 20, 0, math.pi * 2 - .02, 1.2, c.ink]);",
          """  if (PortraitCanvas.themed) {
    c.actionShape(Rect.fromLTWH(cx-20, cy-18, 40, 36), primary: true);
  } else {
    c.commands.add(<Object?>['arc', cx, cy, 20, 0, math.pi * 2 - .02, 1.2, c.ink]);
  }"""),
         ("cy - 7.5, size: 15, color: c.ink);",
          "cy - 7.5, size: 15, color: PortraitCanvas.themed ? PortraitCanvas.controlInk(true) : c.ink);"),
         ("  c.fill(cover, c.surface);", """  c.fill(cover, c.surface);
  if (PortraitCanvas.themed && player.cover.isEmpty) {
    c.fill(cover, PortraitCanvas.controlFill(false));
    c.icon('queue', 28, top + 23, size: 18, color: PortraitCanvas.controlInk(false));
  }"""),
         ("  c.fill(Rect.fromLTWH(0, top, w * player.fraction, 2), c.amber);",
          "  if (player.hasTrack) c.fill(Rect.fromLTWH(0, top, w * player.fraction, 2), c.amber);"))
    edit("hud/modals/playlist_picker", ("RHINE LAB / MUSIC DATABASE / $_category", ""))
    edit("hud/modals/playlist_form", ("RHINE LAB / MUSIC DATABASE / MUSIC DIRECTORY", ""))
    edit("hud/modals/confirm_modal",
         ("RHINE LAB / MUSIC DATABASE / $category", ""),
         ("只删除本机歌单，不会同步到塞壬唱片。", "只删除本机歌单。"))
    edit("hud/pages/collection_detail",
         (("    final String kicker =", "    // Qt 这一行"), ""),
         ("TRACKS / 曲目", "曲目"),
         ("滚轮浏览曲目 · 点击查看歌曲", "滑动浏览曲目，点按查看歌曲"))
    edit("hud/portrait/portrait_pages_queue", ("ON AIR / 当前歌曲", "当前歌曲"),
         ("PLAYBACK MODE / 播放模式", "播放模式"), ("OUTPUT / 音量", "音量"))
    edit("hud/portrait/portrait_canvas",
         ("import 'dart:math' as math;", "import 'dart:math' as math;\nimport 'package:flutter/widgets.dart' show StringCharacters;"),
         (("    String value = interfaceText(v);", "    commands.add(<Object?>['text', value, x, y, size, weight, 0, color ?? ink]);"),
          "    final value = fitText(interfaceText(v), limit, size, weight);\n"),
         ("    ink = rgb(dark ? 0xf7faff : 0x112334);", """    ink = rgb(switch(tape) {
      'lotm' => dark ? 0xffefd7 : 0x261b14,
      'p3r' => dark ? 0xeefeff : 0x001750,
      'p5r' => dark ? 0xfff9f6 : 0x10080a,
      _ => dark ? 0xf7faff : 0x112334,
    });"""),
         ("    muted = rgb(dark ? 0xc9d6de : 0x425569);", """    muted = rgb(switch(tape) {
      'lotm' => dark ? 0xd1c6b3 : 0x65503b,
      'p3r' => dark ? 0xc2e4ff : 0x244678,
      'p5r' => dark ? 0xf5caca : 0x572c39,
      _ => dark ? 0xc9d6de : 0x425569,
    });"""),
         ("    fill(r, primary ? amber : (selected ? raised : surface));",
          """    if (themed) {
      actionLabel(r, title, action, primary: primary || selected);
      return;
    }
    fill(r, primary ? amber : (selected ? raised : surface));"""),
         ("  void chip(Rect r, String title, String action, {bool selected = false}) {", """  void chip(Rect r, String title, String action, {bool selected = false}) {
    if (themed) {
      actionLabel(r, title, action, primary: selected, size: 11);
      return;
    }"""),
         ("    icon(iconName, 20, y + 24);",
          "    icon(iconName, 20, y + 24, color: themed ? highlight : ink);"),
         ("  static int paperRgb", (PARTS / 'persona-controls.dart.inc').read_text(encoding='utf-8') + """
  static String roundedPanel(double x, double y, double w, double h, double r) {
    final right=x+w,bottom=y+h;
    if (themed) {
      if (r >= h * .4) return controlPath(x, y, w, h);
      r = red ? 0.0 : math.min(r, 7.0);
    }
    return 'M ${x+r} $y L ${right-r} $y Q $right $y $right ${y+r} '
        'L $right ${bottom-r} Q $right $bottom ${right-r} $bottom '
        'L ${x+r} $bottom Q $x $bottom $x ${bottom-r} '
        'L $x ${y+r} Q $x $y ${x+r} $y Z';
  }
  static int paperRgb"""),
         ("    surface = dark ? <Object?>[.125, .165, .137, 1] : <Object?>[.910, .902, .863, 1];",
          "    surface = <Object?>[1, 1, 1, dark ? .09 : .72];"),
         ("    raised = dark ? <Object?>[.165, .208, .173, 1] : <Object?>[.871, .875, .820, 1];",
          "    raised = <Object?>[...highlight.take(3), dark ? .21 : .11];"),
         ("    amber = <Object?>[.780, .608, .224, 1];", "    amber = highlight;"),
         ("color: primary ? <Object?>[.09, .125, .08, 1] : ink", "color: primary ? paper : ink"))
    # In landscape use a native grid for the overview and a single shared
    # scale for drawing, hit targets, prefetch and inertial list scrolling.
    edit("basic/basic_hud",
         ("class BasicHudFrame {", "const double _libraryGridHeight = 535;\n\nclass BasicHudFrame {"),
         (("    // 横屏：这些竖屏稿一律放进", "    final double unit = panel.height / referenceHeight;"),
          (PARTS / "tablet-library.dart.inc").read_text(encoding="utf-8")),
         ("    canvas.contentBottom = referenceHeight - 40;",
          "    canvas.floatingPanel = true;\n    canvas.contentBottom = referenceHeight - 20;"),
         (("      // 横屏选择器是通用模态", "      paintPortraitPlaylistPicker("), ""),
         (("        // 横屏选择器仍是短列表", "    } else if (savedLane >= 3)"), """        scroll: pickerScroll,
        onLayout: (v) => _portraitPickerMaxScroll = v,
      );
"""),
         ("        scroll: galleryScroll,\n        scrollDirection: direction,",
          "        scroll: galleryScroll,\n        onLayout: (v) => _portraitSavedMaxScroll = v,\n        scrollDirection: direction,"),
         ("        scroll: savedScroll,\n      );",
          "        scroll: savedScroll,\n        onLayout: (v) => _portraitSavedMaxScroll = v,\n      );"),
         ("final double unit = panel.height / 852;", "final double unit = panel.height / _libraryGridHeight;"),
         ("      case 'mv':\n      case 'playlist-picker':\n        return portrait;",
          "      case 'mv':\n        return portrait;\n      case 'playlist-picker':\n        return true;"),
         ("(widget.modal == 'playlist-picker' && portrait) ||", "widget.modal == 'playlist-picker' ||"),
         ("if (portrait && widget.modal == 'playlist-picker')", "if (widget.modal == 'playlist-picker')"),
         ("      if (portrait && widget.modal == 'saved') {", "      if (widget.modal == 'saved') {"),
         (("        // 横屏「我的音乐」仍沿用旧估法", "        _ => (widget.aux?.artist?."), ""),
         ("      return geometry.stageScale <= 0 ? 1 : geometry.stageScale;", """      final scale = geometry.stageScale <= 0 ? 1.0 : geometry.stageScale;
      if (widget.modal == 'saved' || widget.modal == 'playlist-picker') {
        return scale * discoverModalBounds(_stageSize.width).height / _libraryGridHeight;
      }
      return scale;"""),
         ("            0, stage.height * 0.42, stage.width, stage.height * 0.58);\n      }\n    } else if (widget.modal == 'comments')",
          "            0, stage.height * 0.20, stage.width, stage.height * 0.70);\n      }\n    } else if (widget.modal == 'comments')"))
    edit("hud/portrait/portrait_canvas",
         ("  void fill(Rect r, List<Object?> c) {", """  bool floatingPanel = false;

  void fill(Rect r, List<Object?> c) {
    if (floatingPanel && identical(c, paper) && r.left == 0 && r.top == 0 &&
        r.width >= gridWidth && r.height >= height - 1) return;"""),
         (".23, .28, .24, 1", ".26, .33, .45, 1"), (".741, .753, .702, 1", ".77, .82, .90, 1"))
    edit("hud/portrait/portrait_pages_collection_likes",
         ("'PERSONAL ARCHIVE / ${rows.length} TRACKS'", "'共 ${rows.length} 首'"),
         ("'COLLECTION / 收藏资料库'", "'收藏资料库'"))
    edit("hud/pages/chrome", ("0.08, 0.085, 0.075", "0.07, 0.14, 0.23"),
         ("0.055, 0.075, 0.08, opacity", "0.063, 0.11, 0.20, opacity"),
         ("0.9, 0.89, 0.86, opacity", "0.93, 0.95, 1, opacity"))
    edit("hud/player/player_bar",
         ("0.863, 0.651, 0.227", "0.27, 0.52, 0.94"),
         ("0.141, 0.161, 0.145", "0.09, 0.16, 0.28"),
         ("0.4, 0.439, 0.392", "0.28, 0.35, 0.45"),
         ("0.8, 0.816, 0.761", "0.76, 0.82, 0.90"),
         ("0.929, 0.941, 0.875", "0.94, 0.96, 1.0"),
         ("0.647, 0.678, 0.616", "0.74, 0.81, 0.91"),
         ("0.298, 0.329, 0.282", "0.27, 0.34, 0.45"),
         ("  paint.fill(bounds, paint.paper);",
          "  paint.fill(bounds, <double>[...paint.paper.take(3), .86]);"))
    edit("hud/modals/queue_modal",
         ("0.83, 0.64, 0.27", "0.27, 0.52, 0.94"),
         ("0.145, 0.176, 0.153", "0.09, 0.16, 0.28"),
         ("0.93, 0.94, 0.88", "0.94, 0.96, 1.0"),
         ("0.79, 0.80, 0.74", "0.76, 0.82, 0.90"),
         ("0.31, 0.35, 0.29", "0.27, 0.34, 0.45"))
    edit("hud/modals/search_panel", ("0.835, 0.639, 0.282", "0.27, 0.52, 0.94"))
    edit("hud/modals/modal_shell",
         ("0.55, 0.59, 0.46, 0.13", "0.68, 0.79, 1, 0.18"),
         ("0.44, 0.49, 0.36, 0.1", "0.17, 0.34, 0.72, 0.1"))
    edited[root / 'test/basic/kotobloom_room_polish_test.dart'] = (
        PARTS / 'room-polish-test.dart.inc').read_text(encoding='utf-8')

    # Scroll tests must open the actual 60-song favourites list. The library
    # overview no longer estimates its scroll extent from the entire catalog.
    inertia = root / 'test/basic/modal_scroll_inertia_test.dart'
    edited[inertia] = pinned(root, inertia).replace(
        "          modal: 'saved',", """          modal: 'saved',
          savedOverview: false,
          savedLane: 1,
          likedRows: [for (final song in _state().songs) (song.title, song.artist, '')],""")
