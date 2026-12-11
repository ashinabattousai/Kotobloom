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

  final String title = archive.title == '全部歌曲' ? '塞壬唱片档案' : archive.title;
  c.text(title, 20, 14, size: 24, width: width - 176, weight: 'bold');
  c.text('RHINE LAB / MUSIC DATABASE', 20, 44, size: 9, width: width - 40, color: c.muted);
  for (final (int slot, String label, String action) in [
    (0, '音乐检索', 'search'),
    (1, '塞壬曲库', 'saved'),
  ]) {
    final double x = right - 126 + slot * 65;
    final Rect button = Rect.fromLTWH(x, 16, 61, 25);
    c.fill(button, <Object?>[...c.paper.take(3), .75]);
    c.border(button, c.line);
    c.centered(label, button.center.dx, 23, 10, 'regular', c.ink);
    c.hit(Rect.fromLTWH(x, 7, 61, 42), action, label);
  }

  // Let the left edge of the archive text blend into the cases.
  const double fade = 23;
  final double backdropHeight = row == null ? 165 : 129;
  final double opacity = c.dark ? .53 : .68;
  for (int i = 0; i < 16; i++) {
    c.fill(Rect.fromLTWH(panelLeft - fade + i * fade / 16, panelTop - 11,
      fade / 16 + .1, backdropHeight), <Object?>[...c.paper.take(3), opacity * i / 16]);
  }
  c.fill(Rect.fromLTWH(panelLeft, panelTop - 11, width - panelLeft, backdropHeight),
    <Object?>[...c.paper.take(3), opacity]);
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
  c.fill(Rect.fromLTWH(0, playerTop, width, .5), c.line);
  c.finish();
}
