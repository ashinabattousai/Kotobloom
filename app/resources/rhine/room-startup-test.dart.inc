import 'dart:async';
import 'dart:io';
import 'package:flutter_test/flutter_test.dart';
import 'package:rhine_music_database/basic/room_startup.dart';

void main() {
  test('normal entry does not wait for a standby host', () async {
    expect(await waitForRoomOpen(() async => {}), isFalse);
  });
  for (final warm in [false, true]) {
    test('no catalog boot before user selection, prepared=$warm', () async {
      final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
      addTearDown(() => server.close(force: true));
      final request = Completer<HttpRequest>();
      server.listen(request.complete);
      var booted = false;
      final opened = waitForRoomOpen(() async => {
        'panel/kotobloomStandby': '1',
        'panel/kotobloomLibrary': 'http://127.0.0.1:${server.port}/test',
      }).then((value) { booted = true; return value; });
      final pending = await request.future.timeout(const Duration(seconds: 3));
      expect(pending.uri.path, '/test/room-open');
      expect(booted, isFalse);
      pending.response.add([warm ? 1 : 0]);
      await pending.response.close();
      expect(await opened, warm);
      expect(booted, isTrue);
    });
  }
}
