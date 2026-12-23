    // The landscape library fits its own content. Details keep their original
    // row painters and share the same grid scale with pointer and scroll input.
    final overview = modal == 'saved' && savedOverview;
    final bounds = discoverModalBounds(width);
    final entries = <PortraitSavedOverviewRow>[
      ...savedOverviewRows,
      if (savedShowArtists)
        const PortraitSavedOverviewRow(title: '收藏歌手', subtitle: '关注的歌手',
            action: 'mobile:artists', icon: 'user'),
      const PortraitSavedOverviewRow(title: '播放历史', subtitle: '最近听过的歌曲',
          action: 'mobile:history', icon: 'compass'),
    ];
    final rows = (entries.length + 1) ~/ 2;
    final referenceHeight = overview ? 139.0 + 89 * rows : _libraryGridHeight;
    final overviewWidth = math.min(1090.0, bounds.width);
    final overviewScale = math.min(overviewWidth / 548, bounds.height / referenceHeight);
    final panel = overview ? Rect.fromCenter(
      center: bounds.center, width: overviewWidth, height: referenceHeight * overviewScale,
    ) : bounds;
    final paper = PortraitCanvas.rgb(PortraitCanvas.paperRgb(dark));
    final shape = PortraitCanvas.roundedPanel(panel.left, panel.top, panel.width, panel.height, 48);
    hudFill(sink, <Object?>[.043, .063, .11, dark ? .35 : .17], 0, 0, width, height);
    sink.op(<Object?>['fill-path', shape, <Object?>[...paper.take(3), dark ? .91 : .86]]);
    sink.op(<Object?>['path', shape, 2, <Object?>[1, 1, 1, dark ? .30 : .87]]);
    // Block touches to the record stack while the library is open. Leave the
    // panel background inert so tapping between cards never closes the view.
    sink.hits.clear();
    void outside(double x, double y, double w, double h) {
      if (w > 0 && h > 0) hudHitRegion(sink, x, y, w, h, 'close-modal', '返回唱片室');
    }
    outside(0, 0, width, panel.top);
    outside(0, panel.bottom, width, height - panel.bottom);
    outside(0, panel.top, panel.left, panel.height);
    outside(panel.right, panel.top, width - panel.right, panel.height);
    if (overview) {
      _portraitSavedMaxScroll = 0;
      final c = PortraitCanvas(metrics: _portraitMetrics(ports), unit: overviewScale,
          gridWidth: overviewWidth / overviewScale, height: referenceHeight, dark: dark);
      final w = c.gridWidth;
      void glass(Rect box, double radius, List<Object?> fill) {
        final path = PortraitCanvas.roundedPanel(box.left, box.top, box.width, box.height, radius);
        c.commands.add(<Object?>['fill-path', path, fill]);
        c.commands.add(<Object?>['path', path, .85, <Object?>[1, 1, 1, dark ? .14 : .88]]);
      }
      c.text('我的音乐', 25, 19, size: 23, width: w - 98, weight: 'bold');
      glass(Rect.fromLTWH(w - 55, 17, 33, 33), 16.5, c.surface);
      c.icon('close', w - 49, 23, size: 21);
      c.hit(Rect.fromLTWH(w - 63, 9, 49, 49), 'close-modal', '返回唱片室');

      final cardWidth = (w - 56) / 2;
      for (int i = 0; i < entries.length; i++) {
        final item = entries[i];
        final left = 22.0 + (i % 2) * (cardWidth + 12);
        final top = 65.0 + (i ~/ 2) * 89;
        final span = entries.length.isOdd && i == entries.length - 1 ? w - 44 : cardWidth;
        final rect = Rect.fromLTWH(left, top, span, 77);
        glass(rect, 18, c.surface);
        c.commands.add(<Object?>['ellipse', c.raised, left + 13, top + 18, 41, 41]);
        final icon = switch (item.action) {
          'music:collection:1' => 'song-heart',
          'music:collection:3' => 'queue-note',
          _ => item.icon,
        };
        c.icon(icon, left + 23, top + 28, size: 21, color: c.highlight);
        c.text(item.title, left + 66, top + 16, size: 17,
            width: span - 100, weight: 'demibold');
        c.text(item.subtitle, left + 66, top + 43, size: 13,
            width: span - 100, color: c.muted);
        c.icon('right', rect.right - 32, top + 30, size: 17, color: c.highlight);
        c.hit(rect, item.action, item.title);
      }

      void tool(double left, String icon, String title, String action) {
        final top = referenceHeight - 61;
        final rect = Rect.fromLTWH(left, top, cardWidth, 42);
        glass(rect, 21, c.raised);
        final x = rect.center.dx - (title.length * 14 + 26) / 2;
        c.icon(icon, x, top + 12, size: 18, color: c.highlight);
        c.text(title, x + 26, top + 12, size: 14, weight: 'demibold', color: c.highlight);
        c.hit(rect, action, title);
      }
      tool(22, 'down', '导入音乐', 'kotobloom:sources');
      tool(34 + cardWidth, 'settings', '切换唱片旋转', 'kotobloom:rotation');
      c.finish();
      sink.shifted(panel.left, panel.top, (_HudSink target) {
        target.commands.addAll(c.commands);
        target.hits.addAll(c.hits);
      });
      return;
    }
