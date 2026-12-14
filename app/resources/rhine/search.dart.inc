  // Song results from the host use the original Rhine HUD. Other tabs and
  // artist/album group navigation keep using the existing catalog index.
  int _findSeq = 0;
  Timer? _findDelay;
  List<Map<String, Object?>>? _foundSongs;
  List<Map<String, Object?>> _foundRows = [];
  final _openVersions = <String>{};
  String _findQuery = '';

  bool get _showFound => _foundSongs != null && _query.trim() == _findQuery &&
      _searchKind == 'song' && _searchGroup == 'none';

  void _scheduleFind(String text) {
    _findDelay?.cancel();
    _findSeq = math.max(_findSeq + 1, DateTime.now().microsecondsSinceEpoch);
    _foundSongs = null;
    _foundRows = [];
    _openVersions.clear();
    _findQuery = text.trim();
    if (_kotobloomClient == null || _findQuery.isEmpty || _findQuery.length > 150 ||
        _searchKind != 'song') return;
    final seq = _findSeq;
    _findDelay = Timer(const Duration(milliseconds: 300), () => unawaited(_find(seq)));
  }

  Future<Map<String,dynamic>> _findCall(int seq, Map<String,String> args) async {
    final uri = _kotobloomResource('find').replace(queryParameters:{'seq':'$seq',...args});
    final request = await _kotobloomClient!.getUrl(uri);
    final response = await request.close().timeout(const Duration(seconds: 3));
    return jsonDecode(await utf8.decoder.bind(response).join()) as Map<String,dynamic>;
  }

  Future<void> _find(int seq) async {
    try {
      var count = -1;
      for (int i = 0; i < 40 && !_disposed && seq == _findSeq && _query.trim() == _findQuery; i++) {
        final data = await _findCall(seq, i == 0 ? {'q':_findQuery} : {});
        if (_disposed || seq != _findSeq) return;
        final items = data['items'];
        if (items is List && items.length != count && (items.isNotEmpty || data['remaining'] == 0)) {
          count = items.length;
          _foundSongs = items.whereType<Map<String,dynamic>>().toList();
          _rebuildMatches();
        }
        if (data['remaining'] == 0) return;
        await Future<void>.delayed(Duration(milliseconds: i < 3 ? 80 : 400));
      }
    } on Object {
      // A disconnected host leaves the normal catalog results available.
    }
  }

  void _rebuildMatches() {
    final groups = <String,List<Map<String,Object?>>>{};
    String key(Object? value) => (value ?? '').toString().toLowerCase().replaceAll(RegExp(r'\s+'),' ').trim();
    for (final song in _foundSongs ?? const <Map<String,Object?>>[]) {
      final id = key(song['title']) + '\u0000' + key(song['artist']);
      (groups[id] ??= []).add(song);
    }
    final rows = <Map<String,Object?>>[];
    for (final group in groups.values) {
      final first = group.first['id'];
      final open = _openVersions.contains(first);
      for (final song in group.take(open ? group.length : 1)) {
        rows.add({...song,'kind':'song','durationMs':song['duration'],
          'kotobloomAction':'kb-play:${song['id']}'});
      }
      if (group.length > 1) {
        rows.add({'kind':'versions','title':open ? '收起版本' : '其他版本',
          'artist':'${group.length-1}', 'kotobloomAction':'kb-more:$first'});
      }
    }
    _foundRows = rows;
    _publish();
  }

  void toggleVersions(String id) {
    if (!_openVersions.remove(id)) _openVersions.add(id);
    _rebuildMatches();
  }

  Future<void> playFound(String id) async {
    if (!_showFound) return;
    try {
      await _findCall(_findSeq, {'play': id});
      if (!_disposed) await _refreshKotobloomCatalog();
    } on Object {
      if (!_disposed) { _status = '暂时无法播放'; _publish(); }
    }
  }
