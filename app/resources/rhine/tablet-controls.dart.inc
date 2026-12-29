  // Keep all actions clear of the record stack and the directory row.
  void navigation({required double width, required bool isLocal, required bool isSiren, required bool updaterAvailable}) {
    void button(double left, double w, String label, String action) {
      const double y = 61, h = 74;
      final paper = PortraitCanvas.rgb(PortraitCanvas.paperRgb(dark));
      final shape = PortraitCanvas.roundedPanel(left, y, w, h, h / 2);
      final special = PortraitCanvas.themed, primary = action == 'search';
      sink.op(<Object?>['fill-path', shape, special ? PortraitCanvas.controlFill(primary)
          : <Object?>[...paper.take(3), dark ? .81 : .76]]);
      sink.op(<Object?>['path', shape, 2, special ? PortraitCanvas.controlEdge(primary)
          : <Object?>[1, 1, 1, dark ? .30 : .87]]);
      const size = 25.0;
      final x = left + (w - text.glyphWidth(label, size, 'demibold'))/2;
      hudText(sink, label, x, y + 20, size, weight:'demibold', dark:dark,
          color: special ? PortraitCanvas.controlInk(primary) : null);
      hudHitRegion(sink,left,y-7,w,h+14,action,label);
    }
    button(59, 208, '音乐检索', 'search');
    button(width - 425, 168, '导入音乐', 'kotobloom:sources');
    button(width - 241, 182, '我的音乐', 'saved');
  }
