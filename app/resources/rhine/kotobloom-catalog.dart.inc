part of 'siren_controller.dart';

extension KotobloomCatalog on BasicController {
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

  Future<void> _refreshKotobloomCatalog() async {
    final client = _kotobloomClient;
    if (client == null || _disposed || _kotobloomLoading) return;
    _kotobloomLoading = true;
    try {
      final request = await client.getUrl(_kotobloomResource('catalog'));
      final response = await request.close().timeout(const Duration(seconds: 4));
      final raw = await utf8.decoder.bind(response).join().timeout(
        const Duration(seconds: 4),
      );
      if (_disposed || response.statusCode != 200 || raw == _kotobloomRaw) {
        return;
      }
      final data = jsonDecode(raw) as Map<String, dynamic>;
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
      final bool catalogChanged = !_sameKotobloomSongs(external, _kotobloomSongs);
      _kotobloomRaw = raw;
      if (catalogChanged) {
        final existing = _directory;
        final previous = _selection;
        _kotobloomSongs = external;
        _applyKotobloomSongs();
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
      final int revision = data['revision'] as int;
      if (revision > _kotobloomRevision) {
        _kotobloomRevision = revision;
        final selected = _songById['kotobloom:' + (data['selected'] as String)];
        if (selected != null) await openSong(selected);
      }
    } on Object {
      // A restarting host can be temporarily unavailable. Keep the last catalog.
    } finally {
      _kotobloomLoading = false;
    }
  }

  void _applyKotobloomSongs() {
    _catalogSongs = <SirenSong>[..._sirenSongs, ..._kotobloomSongs];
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
