
/// Keep Rhine's typography and actions. On phones the controls sit in the
/// margins above and below the model, aligned to the actual stage height.
void paintKotobloomViewer(
  _ViewerHudPainter p,
  ViewerHudItem item,
  double width,
  double height,
) {
  const gutter = 54.0;
  final available = width - 2 * gutter;
  p.button('← 返回音乐', const ViewerHudRect(gutter, 12, 302, 124),
      viewerHudCloseAction, 34, 'demibold');
  p.text(viewerHudDegree, width - 186, 50, 52, 'light');
  p.text(viewerHudHeading, gutter, 143, 23, 'regular', 1.5);
  p.limited(item.title, gutter, 184, 38, available, 'demibold');
  p.text(item.id, gutter, 240, 24, 'regular');

  final cell = available / 3;
  final firstRow = height - 342;
  void control(int row, int column, String label, String action) {
    p.button(label, ViewerHudRect(gutter + cell * column,
        firstRow + row * 118, cell, 118), action, 32);
  }

  control(0, 0, '展开', 'viewer:explode');
  control(0, 1, '组装', 'viewer:assemble');
  control(0, 2, '原始视角', viewerHudResetAction);
  control(1, 0, viewerHudClearLabel, viewerHudClearAction);
  control(1, 1, viewerHudFrostedLabel, viewerHudFrostedAction);
  control(1, 2, viewerHudCoverFrontLabel, viewerHudCoverFrontAction);
  p.text('拖动旋转　双指缩放', gutter, height - 86, 24, 'regular');
}
