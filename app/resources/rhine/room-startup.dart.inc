import 'dart:io';

import 'basic_settings_store.dart' show MethodChannelBasicSettingsPort;

// The Android host only asks for standby on an embedded, not-yet-opened player.
bool roomPrepared = false;

Future<bool> waitForRoomOpen(Future<Map<String, String>> Function() settings) async {
  while (true) {
    final values = await settings();
    if (values['panel/kotobloomStandby'] != '1') return false;
    final uri = Uri.tryParse(values['panel/kotobloomLibrary'] ?? '');
    if (uri == null || uri.scheme != 'http' || uri.host != '127.0.0.1' ||
        !uri.hasPort || uri.pathSegments.length != 1 || uri.userInfo.isNotEmpty) {
      return false;
    }
    final client = HttpClient()..connectionTimeout = const Duration(seconds: 1);
    try {
      final request = await client.getUrl(uri.replace(pathSegments: [...uri.pathSegments, 'room-open']));
      request.followRedirects = false;
      final response = await request.close();
      if (response.statusCode == 200) return (await response.first).first == 1;
    } on IOException {
      // A dropped loopback connection is not a request to open the player.
    } on StateError {
      // Host exited before the response body arrived.
    } finally {
      client.close(force: true);
    }
    await Future<void>.delayed(const Duration(milliseconds: 250));
  }
}

Future<void> activateRoom() async {
  roomPrepared = await waitForRoomOpen(MethodChannelBasicSettingsPort().readAll);
}
