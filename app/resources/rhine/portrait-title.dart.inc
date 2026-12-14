
// Measure with the same glyphs used to paint the HUD. Never feed these
// lines back through paragraph(), whose character wrap splits Latin words.
extension KotobloomTitle on PortraitCanvas {
  List<String> titleLines(String text, double width, double size) {
    if (!RegExp(r'[a-zA-Z]').hasMatch(text)) {
      return wrap(text, width, size, 'demibold');
    }
    final lines = <String>[];
    String line = '';
    for (final word in text.trim().split(RegExp(r'\s+'))) {
      final candidate = line.isEmpty ? word : '$line $word';
      if (line.isNotEmpty && measure(candidate, size, 'demibold') > width) {
        lines.add(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    return [...lines, line];
  }

  void paintTitle(List<String> lines, double x, double y, double width,
      double size, int limit, double stride) {
    for (var i = 0; i < math.min(lines.length, limit); i++) {
      var line = lines[i];
      if (i == limit - 1 && lines.length > limit) {
        while (line.contains(' ') && measure('$line…', size, 'demibold') > width) {
          line = line.substring(0, line.lastIndexOf(' '));
        }
        line += '…';
      }
      text(line, x, y + i * stride, size: size, width: width, weight: 'demibold');
    }
  }
}
