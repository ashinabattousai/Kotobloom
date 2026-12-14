import 'dart:io';
import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:rhine_music_database/basic/siren_repository.dart';

void main() {
  test('public index is bounded, boot-only and resilient to eviction', () async {
    final dir = await Directory.systemTemp.createTemp('rhine-test-');
    addTearDown(() => dir.delete(recursive: true));
    final cache = File('${dir.path}/index.json');
    var requests = 0;
    SirenRepository make() => SirenRepository(catalogCache: cache, get: (uri) async {
      requests++;
      final data = uri.path == '/api/songs'
          ? [{'cid':'1','albumCid':'2','name':'Track'}]
          : [{'cid':'2','name':'Album'}];
      return SirenHttpResult(statusCode: 200, bytes: utf8.encode(jsonEncode({'code':0,'data':data})));
    });
    await make().loadCatalog();
    expect(await cache.exists(), isTrue);
    final next = make();
    expect((await next.loadCatalog()).songs.single.id, '1');
    expect(requests, 2);
    // Even with a fresh cache a manual retry must go online.
    await next.loadCatalog();
    expect(await cache.exists(), isTrue);
    expect(requests, 4);
    await cache.setLastModified(DateTime.now().subtract(const Duration(hours:7)));
    await make().loadCatalog();
    expect(requests, 6);
    await cache.writeAsString('{');
    await make().loadCatalog();
    expect(requests, 8);
  });
}
