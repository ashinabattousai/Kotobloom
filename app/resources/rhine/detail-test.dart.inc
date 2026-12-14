void main() {
  test('identify a short stream only when the catalogue has a longer recording', () {
    expect(isShortMusicPreview(30000, 257000), isTrue);
    expect(isShortMusicPreview(60000, 240000), isTrue);
    expect(isShortMusicPreview(30000, 30000), isFalse);
    expect(isShortMusicPreview(0, 240000), isFalse);
    expect(isShortMusicPreview(258000, 260000), isFalse);
  });
  test('record keeps transport and close, without viewer actions', () {
    for (final current in [false, true]) {
      final c = _canvas();
      _paint(c, current: current);
      expect(_actions(c), isNot(contains('viewer')));
      expect(_texts(c).join(), isNot(contains('查看封面')));
      expect(_actions(c), contains('back'));
      for (final removed in ['mobile:song-options','music:comments','player:lyrics']) {
        expect(_actions(c), isNot(contains(removed)));
      }
      final controls = c.hits.where((h)=> ['player:mode','player:open',
        'player:prev','player:next','player:toggle','music:detail-prev',
        'music:detail-next','music:play'].contains(h.action));
      expect(controls,hasLength(5));
      expect(controls.map((h)=>h.y+h.height/2).toSet(),hasLength(1));
      if(current) expect(c.fields['seek']!.height, greaterThanOrEqualTo(40));
      if (!current) expect(_actions(c), contains('music:play'));
    }
  });
}
