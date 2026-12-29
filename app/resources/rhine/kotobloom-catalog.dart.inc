part of 'siren_controller.dart';

extension KotobloomCatalog on BasicController {
  Future<void> openMusicSources({bool search=false}) async {
    final client = _kotobloomClient;
    if (client == null || _disposed) return;
    try {
      final request = await client.getUrl(_kotobloomResource(search?'search':'sources'));
      final reply = await request.close().timeout(const Duration(seconds: 2));
      await reply.drain<void>();
    } on Object {
      if (!_disposed) {
        _status = '暂时无法打开音源，请重新进入唱片室';
        _publish();
      }
    }
  }

  Future<void> refreshMusicSources() => _refreshKotobloomCatalog();

  Future<void> _startKotobloomCatalog() async {
    final values = await MethodChannelBasicSettingsPort().readAll();
    final address = Uri.tryParse(values['panel/kotobloomLibrary'] ?? '');
    if (_disposed || address == null || address.scheme != 'http' ||
        address.host != '127.0.0.1' || !address.hasPort ||
        address.pathSegments.length != 1) {
      return;
    }
    _kotobloomAddress = address;
    _kotobloomClient = HttpClient()
      ..connectionTimeout = const Duration(seconds: 2);
    _kotobloomTimer = Timer.periodic(
      const Duration(seconds: 2),
      (_) => unawaited(_refreshKotobloomCatalog()),
    );
    await _refreshKotobloomCatalog();
  }

  Uri _kotobloomResource(String kind, [String? id]) =>
      _kotobloomAddress!.replace(
        pathSegments: [
          ..._kotobloomAddress!.pathSegments,
          kind,
          if (id != null) id,
        ],
      );

  SirenSongDetail? _kotobloomDetail(String id) {
    if (_kotobloomAddress == null || !id.startsWith('kotobloom:')) return null;
    final key = id.substring('kotobloom:'.length);
    return SirenSongDetail(
      id: id,
      title: '',
      sourceUrl: _kotobloomResource('audio', key).toString(),
      lyricUrl: _kotobloomResource('lyrics', key).toString(),
    );
  }

  Future<void> _syncNowPlayingToHost(HttpClient client) async {
    final track = _playingTrackOf();
    final state = _player.state;
    final uri = _kotobloomResource('now-playing').replace(queryParameters: {
      'id': track?.id ?? '',
      'title': track?.title ?? '',
      'artist': track?.artist ?? '',
      'playing': state['playing'] == true ? '1' : '0',
    });
    if (uri.query == _lastNowPlayingQuery) return;
    final request = await client.getUrl(uri.replace(queryParameters: {
      ...uri.queryParameters,
      'pos': _number(state['position']).round().toString(),
      'dur': _number(state['duration']).round().toString(),
    }));
    final result = await request.close().timeout(const Duration(seconds: 2));
    await result.drain<void>();
    if (result.statusCode == 200) _lastNowPlayingQuery = uri.query;
  }

  Future<void> _refreshKotobloomCatalog() async {
    final client = _kotobloomClient;
    if (client == null || _disposed || _kotobloomLoading) return;
    _kotobloomLoading = true;
    try {
      final request = await client.getUrl(_kotobloomResource('catalog').replace(
        queryParameters: {
          'ack': _commandRevision.toString(),
          'seen': _libraryVersion.toString(),
          'selection': _kotobloomRevision.toString(),
        },
      ));
      final response = await request.close().timeout(const Duration(seconds: 4));
      if (response.statusCode == HttpStatus.noContent) {
        await response.drain<void>();
        if (!_disposed) await _syncNowPlayingToHost(client);
        return;
      }
      final raw = await utf8.decoder.bind(response).join().timeout(
        const Duration(seconds: 4),
      );
      if (_disposed || response.statusCode != 200) return;
      final data = jsonDecode(raw) as Map<String, dynamic>;
      if (data.containsKey('songs')) {
        _replaceHostLibrary(data);
        _libraryVersion = data['libraryVersion'] as int? ?? 0;
      }
      await _applyHostCommands(data);
      if (!_disposed) await _syncNowPlayingToHost(client);
    } on Object {
      // A restarting host can be temporarily unavailable. Keep the last catalog.
    } finally {
      _kotobloomLoading = false;
    }
  }

  void _replaceHostLibrary(Map<String, dynamic> data) {
    final rows = data['songs'] as List<dynamic>;
    final external = <SirenSong>[
      for (final row in rows)
        if (row is Map<String, dynamic> && row['id'] is String)
          SirenSong(
            id: 'kotobloom:' + (row['id'] as String),
            title: _text(row['title']),
            artist: _text(row['artist']),
            album: _text(row['album']),
            albumId: '',
            cover: _kotobloomResource('cover', row['id'] as String).toString(),
            sourceUrl: '',
            lyricUrl: '',
            durationMs: _number(row['duration']),
          ),
    ];
    final lists = data['playlists'] as List<dynamic>? ?? const [];
    final encodedLists = jsonEncode(lists);
    final bool catalogChanged = encodedLists != _savedListsJson ||
        !_sameKotobloomSongs(external, _kotobloomSongs);
    if (encodedLists != _savedListsJson) {
      _hostLists.clear();
      _hostPlaylists.clear();
      for (final row in lists.whereType<Map<String,dynamic>>()) {
        if (row['tracks'] is! List || row['id'] is! String) continue;
        final id = "import:" + (row['id'] as String);
        final ids = [for (final track in (row['tracks'] as List).whereType<String>()) 'kotobloom:$track'];
        _hostLists[id] = ids;
        _hostPlaylists.add(BasicLocalPlaylist(id: id, title: _text(row['name']), trackCount: ids.length));
      }
      _savedListsJson = encodedLists;
    }
    if (catalogChanged) {
      final existing = _directory;
      final previous = _selection;
      _kotobloomSongs = external;
      _applyKotobloomSongs();
      if (previous != null && previous.id.startsWith('kotobloom:') &&
          !_songById.containsKey(previous.id) && _phase == BasicPhase.library) {
        _selection = null;
        _listPosition = 0;
        _song = null;
      }
      if (existing != null && existing.id == 'siren-all' &&
          _catalogSongs.isNotEmpty) {
        final current = _songById[previous?.id];
        final index = current == null ? 0 : _catalogSongs.indexOf(current);
        _directory = existing.copyWith(
          songs: _catalogSongs,
          ids: [for (final song in _catalogSongs) song.id],
          cursor: _catalogSongs.length,
          trackCount: _catalogSongs.length,
          index: index,
        );
        if (current != null) {
          _listPosition = index.toDouble();
        } else if (_phase == BasicPhase.library) {
          _song = _catalogSongs.first;
          _selection = BasicSelection(kind: 'song', id: _song!.id);
          _listPosition = 0;
        }
      }
      _publish();
    }
  }

  Future<void> _applyHostCommands(Map<String, dynamic> data) async {
    final int revision = data['revision'] as int;
    if (revision > _kotobloomRevision) {
      _kotobloomRevision = revision;
      final selected = _songById['kotobloom:' + (data['selected'] as String)];
      if (selected != null) await openSong(selected);
    }
    final commands = data['commands'] as List<dynamic>? ?? const [];
    for (final entry in commands) {
      final seq = entry['commandRevision'] as int;
      if (_disposed || seq <= _commandRevision) continue;
      // A pause is idempotent. Acknowledge it only on success so a
      // transient failure can be retried on the next catalog refresh.
      if (entry['command'] == 'pause') await pause();
      _commandRevision = seq;
      if (entry['command'] == 'toggle') await togglePlay();
      if (entry['command'] == 'next') await next();
    }
  }

  void _applyKotobloomSongs() {
    _catalogSongs = _kotobloomAddress == null ? _sirenSongs : _kotobloomSongs;
    _songById = {for (final song in _catalogSongs) song.id: song};
    _refreshLocalCollections();
  }

  bool _sameKotobloomSongs(List<SirenSong> a, List<SirenSong> b) {
    if (a.length != b.length) return false;
    for (var i = 0; i < a.length; i++) {
      if (a[i] != b[i]) return false;
    }
    return true;
  }
}
