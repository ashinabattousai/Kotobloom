// One document only. Frames copy the records, so compare their contents.
typedef _LyricSource = (int, String, String);

class _LyricLayout {
  final double width;
  final size = PortraitCanvas.lyricSize, gap = PortraitCanvas.lyricGap;
  final translate = PortraitCanvas.showTranslation;
  final List<_LyricSource> source;
  final bodies = <List<String>>[];
  final translations = <List<String>>[];
  final tops = <double>[];
  final heights = <double>[];
  int active = -2;
  List<String> highlighted = const [];
  double height = 0;

  _LyricLayout(PortraitCanvas c, List<_LyricSource> lines)
      : width = c.gridWidth - 40, source = List.of(lines) {
    for (final line in lines) {
      bodies.add(c.wrap(line.$2.isEmpty ? '•••' : line.$2, width, size));
      translations.add(!translate || line.$3.isEmpty ? const [] : c.wrap(line.$3, width, 12));
    }
  }

  bool matches(double w, List<_LyricSource> lines) {
    if (size != PortraitCanvas.lyricSize || gap != PortraitCanvas.lyricGap || translate != PortraitCanvas.showTranslation) return false;
    if (w != width || source.length != lines.length) return false;
    for (int i = 0; i < source.length; i++) {
      if (source[i] != lines[i]) return false;
    }
    return true;
  }

  void select(PortraitCanvas c, int index) {
    if (active == index) return;
    active = index;
    if (index >= 0) {
      final text = source[index].$2;
      highlighted = c.wrap(text.isEmpty ? '•••' : text, width, size + 4, 'demibold');
    }
    tops.clear();
    heights.clear();
    double y = 0;
    for (int i = 0; i < source.length; i++) {
      tops.add(y);
      final h = (i == index ? highlighted.length * (size + 12) : bodies[i].length * (size + 8))
          + translations[i].length * 18.0;
      heights.add(h);
      y += h + gap;
    }
    height = math.max(0, y - gap);
  }

  int firstVisible(double offset) {
    int low = 0, high = tops.length;
    while (low < high) {
      final mid = (low + high) >> 1;
      if (tops[mid] + heights[mid] < offset) {
        low = mid + 1;
      } else {
        high = mid;
      }
    }
    return low;
  }
}

_LyricLayout? _lastLyrics;
