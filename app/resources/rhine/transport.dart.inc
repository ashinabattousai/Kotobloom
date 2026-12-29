void _songTransportRow(PortraitCanvas c, {
  required double center,
  required bool current,
  required bool playing,
  required String mode,
}) {
  final cx = c.gridWidth / 2;
  final spacing = (c.gridWidth - 84) / 4;
  void button(int slot, String icon, String action, String label, {bool active = false}) {
    final x = cx + slot * spacing;
    final size = slot.abs() == 2 ? 21.0 : 24.0;
    c.icon(icon, x - size/2, center - size/2, size: size, color:
        slot == 0 && PortraitCanvas.themed ? PortraitCanvas.controlInk(true) : active ? c.amber : c.ink);
    final side = slot == 0 ? 60.0 : 48.0;
    c.hit(Rect.fromLTWH(x-side/2,center-side/2,side,side), action, label);
  }
  if (PortraitCanvas.themed) {
    c.actionShape(Rect.fromLTWH(cx-26, center-23, 52, 46), primary: true);
  } else {
    c.commands.add(<Object?>['arc',cx,center,26,0,math.pi*2-.02,1.2,c.ink]);
  }
  button(-2, mode == 'shuffle' ? 'shuffle' : mode == 'off' ? 'right' : 'repeat',
      'player:mode', '切换播放模式', active: mode == 'shuffle' || mode == 'one');
  if (mode == 'one') c.centered('1', cx-2*spacing, center-4, 8, 'bold', c.amber);
  button(-1,'prev',current ? 'player:prev' : 'music:detail-prev','上一首');
  button(0,playing ? 'pause' : 'play',current ? 'player:toggle' : 'music:play',playing ? '暂停' : '播放');
  button(1,'next',current ? 'player:next' : 'music:detail-next','下一首');
  button(2,'queue','player:open','播放队列');
}
