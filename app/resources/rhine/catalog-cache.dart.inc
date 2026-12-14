  // Only the first request may reuse the public index. A retry always goes online.
  bool _initialRequest = true;
  static const int _maxCacheBytes = 4 * 1024 * 1024;

  Future<SirenCatalog> loadCatalog() async {
    final bool first = _initialRequest;
    _initialRequest = false;
    final File? file = catalogCache ?? (_client == null && _get == null && baseUri.toString() == sirenOrigin
        ? File('${Directory.systemTemp.path}/rhine-index-v1.json') : null);
    if (first && file != null) {
      try {
        final stat = await file.stat();
        final age = DateTime.now().difference(stat.modified);
        if (stat.type == FileSystemEntityType.file && stat.size <= _maxCacheBytes &&
            !age.isNegative && age < const Duration(hours: 6)) {
          final result = _decodeCatalog(jsonDecode(await file.readAsString()) as List<Object?>);
          if (result.songs.isNotEmpty && result.albums.isNotEmpty) return result;
        }
      } on Object {
        // A partial, damaged or evicted cache must never block the normal request.
      }
    }
    final List<Object?> responses = await Future.wait(<Future<Object?>>[
      _requestJson(_uri('/api/songs')),
      _requestJson(_uri('/api/albums')),
    ]);
    final result = _decodeCatalog(responses);
    if (file != null && result.songs.isNotEmpty && result.albums.isNotEmpty) {
      await _storeIndex(file, responses);
    }
    return result;
  }

  Future<void> _storeIndex(File file, List<Object?> responses) async {
    try {
      final bytes = utf8.encode(jsonEncode(responses));
      if (bytes.length > _maxCacheBytes) return;
      final temp = File('${file.path}.tmp');
      await temp.writeAsBytes(bytes);
      await temp.rename(file.path);
    } on FileSystemException {
      // A full cache partition does not invalidate a successful network response.
    }
  }

  SirenCatalog _decodeCatalog(List<Object?> responses) {
