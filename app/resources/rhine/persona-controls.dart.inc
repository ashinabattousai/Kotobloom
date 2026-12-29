  static bool get brass => tape == 'lotm';
  static bool get themed => tape == 'p5r' || tape == 'p3r' || brass;
  static bool get red => tape == 'p5r';
  static List<Object?> controlFill(bool primary) => rgb(brass
      ? (primary ? 0xe5c486 : 0x182125) : red
      ? (primary ? 0xd40020 : 0x0b0709)
      : (primary ? 0x65f8ff : 0x061e65));
  static List<Object?> controlInk(bool primary) =>
      rgb(brass ? (primary ? 0x23180f : 0xffe9bd) : !red && primary ? 0x001750 : 0xffffff);
  static List<Object?> controlEdge(bool primary) =>
      rgb(brass ? (primary ? 0xffe8b1 : 0xba9a64) : red ? 0xfffaf5 : (primary ? 0x0052cc : 0x60f4ff));

  // These shapes share the existing logical hit rectangles on both layouts.
  static String controlPath(double x, double y, double w, double h) {
    final end = x + w, bottom = y + h;
    final d = math.min(w * .13, h * .20);
    if (brass) {
      final notch = d * .76;
      return 'M ${x+notch} $y L $end $y L $end ${bottom-notch} '
          'L ${end-notch} $bottom L $x $bottom L $x ${y+notch} Z';
    }
    return red
        ? 'M $x ${y+d*.4} L $end $y L ${end-d*.55} ${bottom-d*.24} '
          'L ${x+w*.67} $bottom L ${x+w*.69} ${bottom-d*.44} L ${x+d*.36} $bottom Z'
        : 'M ${x+d} $y L $end $y L ${end-d} $bottom L $x $bottom Z';
  }

  void actionShape(Rect r, {required bool primary}) {
    if (_content && (r.bottom <= _clipTop || r.top >= contentBottom)) return;
    final shape = controlPath(r.left, r.top, r.width, r.height);
    commands.add(<Object?>['fill-path', shape, controlFill(primary)]);
    commands.add(<Object?>['path', shape, red ? 1.35 : .85, controlEdge(primary)]);
  }

  void actionLabel(Rect r, String title, String action, {required bool primary, double size = 13}) {
    actionShape(r, primary: primary);
    final label = interfaceText(title);
    final maxWidth = math.max(1.0, r.width - 17);
    final actualSize = math.min(size, size * maxWidth / math.max(1.0, measure(label, size, 'demibold')));
    final fit = math.max(size - 2, actualSize);
    final width = math.min(maxWidth, measure(label, fit, 'demibold'));
    text(label, r.center.dx - width / 2, r.center.dy - fit * .63,
        size: fit, weight: 'demibold', color: controlInk(primary), width: maxWidth);
    hit(r, action, title);
  }

  // Measure logarithmically many candidates. Keep combining marks and
  // supplementary characters together when very long metadata is elided.
  String fitText(String value, double limit, double size, String weight) {
    if (_metrics.width(value, size, weight) <= limit) return value;
    final offsets = <int>[0];
    for (final cluster in value.characters) {
      offsets.add(offsets.last + cluster.length);
    }
    int low = 0, high = offsets.length - 1;
    while (low < high) {
      final mid = (low + high + 1) ~/ 2;
      final prefix = value.substring(0, offsets[mid]);
      if (_metrics.width('$prefix…', size, weight) <= limit) {
        low = mid;
      } else {
        high = mid - 1;
      }
    }
    return '${value.substring(0, offsets[low])}…';
  }
