/// The desktop archive composition fitted to the phone's portrait canvas.
/// Qt supplies the moving scene behind this overlay, including the cases.
void paintPortraitPcArchive(
  PortraitCanvas c, {
  required PortraitArchive archive,
  required PortraitPlayer player,
  double? listPosition,
}) {
  final double width = c.gridWidth;
  final double right = width - 20;
  final double playerTop = c.height - c.gestureInset - 67;
  final double panelLeft = width * .42;
  final double panelWidth = right - panelLeft;
  final double panelTop = math.max(132, playerTop * .61);
  final int index = archive.total == 0
      ? 0
      : (listPosition ?? archive.index.toDouble())
          .round().clamp(0, archive.total - 1);
  final PortraitRow? row = archive.total == 0 ? null : archive.rows[index];

  c.text(archive.title, 20, 24, size: 26, width: width - 40, weight: 'bold');
  c.text('RHINE LAB / MUSIC DATABASE', 20, 56, size: 9, width: width - 40, color: c.muted);
  for (final (int slot, String label, String action) in [
    (0, '音乐检索', 'search'),
    (1, '塞壬曲库', 'saved'),
  ]) {
    final double x = right - 118 + slot * 60;
    c.text(label, x, 82, size: 10, width: 58, color: c.ink);
    c.hit(Rect.fromLTWH(x, 71, 58, 42), action, label);
  }

  c.text('MUSIC DATABASE / ${archive.title}', panelLeft, panelTop,
      size: 8, width: panelWidth, color: c.muted);
  c.paragraph(row?.title ?? archive.title, panelLeft, panelTop + 19,
      size: 18, width: panelWidth, weight: 'demibold',
      maximumLines: 2, lineSpacing: 1.16);
  c.fill(Rect.fromLTWH(panelLeft, panelTop + 73, panelWidth, .7), c.ink);
  if (row != null) {
    final String label = row.isSong ? '查看歌曲详情 →' : '打开资料库 →';
    c.text(label, panelLeft, panelTop + 89, size: 12, width: panelWidth);
    c.hit(Rect.fromLTWH(panelLeft, panelTop + 17, panelWidth, 112), 'open', label);
  } else {
    c.paragraph(archive.emptyNotice, panelLeft, panelTop + 83,
        size: 11, width: panelWidth, maximumLines: 2, lineSpacing: 1.2);
    c.text('查看曲库 →', panelLeft, panelTop + 123, size: 11, width: panelWidth);
    c.hit(Rect.fromLTWH(panelLeft, panelTop + 112, panelWidth, 44), 'saved', '查看曲库');
  }
  c.text('TRACK / SELECT', 20, playerTop - 49, size: 8, width: 132, color: c.muted);
  final String counter = archive.total == 0 ? '00 / 00' : '${_pad(index + 1)} / ${archive.total}';
  c.text(counter, 20, playerTop - 34, size: 20, width: 132);
  _playerAndNav(c, player: player, top: playerTop);
  c.finish();
}
