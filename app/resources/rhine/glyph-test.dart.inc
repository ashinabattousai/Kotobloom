import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:rhine_music_database/hud/text/glyph_font.dart';

void main() {
  test('all on-demand glyphs retain exact bounds, geometry and advance', () {
    final json = File('Assets/fonts/misans-glyphs.json').readAsStringSync();
    final fonts = parseGlyphResources(glyphJson: json, letteringJson: '{}');
    final records = jsonDecode(json) as Map;
    int checked = 0;
    for (final name in fonts.weights) {
      final weight = fonts.weight(name)!;
      final source = records[name]['glyphs'] as Map;
      expect(weight.glyphCount, source.length);
      for (final key in weight.characters) {
        final glyph = weight.glyphFor(key)!;
        final raw = source[key];
        final reference = parseSvgOutline(raw['path']?.toString() ?? '');
        expect(glyph.advance, raw['advance']);
        expect(glyph.bounds, reference.bounds);
        expect(glyph.hasOutline, reference.bounds != null);
        expect(glyph.path.getBounds(), reference.path.getBounds());
        expect(identical(glyph.path, weight.glyphFor(key)!.path), isTrue);
        checked++;
      }
    }
    expect(checked, 4028);
  });
}
