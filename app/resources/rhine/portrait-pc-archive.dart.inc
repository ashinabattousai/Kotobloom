/// The desktop archive composition fitted to the phone's portrait canvas.
/// The Android GLES surface draws the cases behind the transparent overlay.
void paintPortraitPcArchive(
  PortraitCanvas c, {
  required PortraitArchive archive,
  required PortraitPlayer player,
  double? listPosition,
}) {
  final double width = c.gridWidth;
  final double playerTop = c.height - c.gestureInset - 67;
  final double right = width - 20;
  final int index = archive.total == 0 ? 0 :
      (listPosition ?? archive.index.toDouble()).round().clamp(0, archive.total - 1);
  final PortraitRow? row = archive.total == 0 ? null : archive.rows[index];

  // Keep controls outside the centre of the pickable cases.
  for (final (int i, String name, String action) in [
    (0, PortraitCanvas.label('音乐检索','Search','音楽検索'), 'search'),
    (1, PortraitCanvas.label('导入','Import','追加'), 'kotobloom:sources'),
    (2, PortraitCanvas.label('我的音乐','Library','ライブラリ'), 'saved'),
  ]) {
    final double x = i == 0 ? 15 : right - (i == 1 ? 146 : 78);
    final double w = i == 0 ? 88 : (i == 1 ? 60 : 82);
    final color = c.surface;
    c.commands.add(<Object?>['ellipse',color,x,7,36,36]);
    c.commands.add(<Object?>['ellipse',color,x+w-36,7,36,36]);
    c.fill(Rect.fromLTWH(x+18,7,w-36,36),color);
    c.text(name,x+12,16,size:14,width:w-16,weight:'demibold',color:i==0?c.highlight:c.ink);
    c.hit(Rect.fromLTWH(x,1,w,48),action,name);
  }
  final double top = math.max(54, playerTop - 121);
  final double room = width - 40;
  if (row == null) {
    c.text(PortraitCanvas.label('添加音乐','Add music','曲を追加'), 20, top + 12, size: 21, width: room, weight: 'bold');
    c.text(PortraitCanvas.label('导入本地歌曲、歌单，或搜索已连接的音源','Connect a source or import a playlist','音源を接続するかプレイリストを追加'), 20, top + 52,
        size: 13, width: room, color: c.highlight);
    c.hit(Rect.fromLTWH(16, top, width - 32, 98), 'kotobloom:sources', PortraitCanvas.label('添加音乐','Add music','曲を追加'));
  } else {
    final String counter = '${_pad(index + 1)} / ${archive.total}';
    c.text(row.artist.isEmpty ? PortraitCanvas.label('我的音乐','Library','ライブラリ') : row.artist, 20, top,
        size: 13, width: room - 92, color: c.muted);
    c.rightText(counter, right, top, 12, 'demibold', c.muted);
    final lines = c.titleLines(row.title, room, 20);
    c.paintTitle(lines, 20, top + 23, room, 20, 2, 24);
    final label = row.isSong ? PortraitCanvas.label('歌曲详情','Track details','曲の詳細') : PortraitCanvas.label('打开歌单','Open list','リストを開く');
    c.text('$label  ›', 20, top + 82, size: 14, weight: 'demibold',
        width: room, color: c.highlight);
    c.hit(Rect.fromLTWH(16, top, width - 32, 114), 'open', label);
  }
  _playerAndNav(c, player: player, top: playerTop);

  c.finish();
}
