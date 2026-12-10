import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rhine_music_database/basic/basic_models.dart';
import 'package:rhine_music_database/basic/qt_scene_view.dart';

void main() {
  testWidgets(
    'archive inertia sends case-window changes and commits artwork once',
    (tester) async {
      debugDefaultTargetPlatformOverride = TargetPlatform.android;
      final messenger =
          TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
      final snapshots = <Map<String, Object?>>[];
      const sceneChannel = MethodChannel(qtSceneChannelName);
      messenger.setMockMethodCallHandler(
        SystemChannels.platform_views,
        (_) async => null,
      );
      messenger.setMockMethodCallHandler(sceneChannel, (call) async {
        if (call.method == 'state') {
          snapshots.add(
            jsonDecode((call.arguments as Map)['json'] as String)
                as Map<String, Object?>,
          );
        }
        return true;
      });
      final songs = List.generate(
        18,
        (i) => SirenSong(
          id: '$i',
          title: 'Song $i',
          artist: 'Artist',
          album: 'Album $i',
          albumId: 'album-$i',
          cover: 'https://example.invalid/$i.jpg',
          sourceUrl: '',
          lyricUrl: '',
          durationMs: 1000,
        ),
      );
      final lanes = List.generate(
        qtSceneLaneCount,
        (lane) => lane == basicDefaultLane
            ? List.generate(
                songs.length,
                (i) => BasicListItem(
                  title: songs[i].title,
                  kind: 'song',
                  index: i,
                  id: songs[i].id,
                  cover: songs[i].cover,
                ),
              )
            : <BasicListItem>[],
      );
      final position = ValueNotifier(0.0);
      try {
        await tester.pumpWidget(
          MaterialApp(
            home: ValueListenableBuilder<double>(
              valueListenable: position,
              builder: (context, pos, _) => QtSceneView(
                state: BasicViewState(
                  phase: BasicPhase.library,
                  songs: songs,
                  song: songs[pos.round()],
                  listPosition: pos,
                  selectedLane: basicDefaultLane,
                  laneItems: lanes,
                  laneIndexReady: true,
                  selectedLaneIndex: pos.round(),
                ),
                onScroll: (event) {
                  position.value = event.committed
                      ? event.deltaRows.roundToDouble()
                      : event.deltaRows;
                },
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(snapshots, hasLength(1));
        final origin = snapshots.single;
        Future<void> action(String name) async {
          await QtSceneActions.handleNativeCall(
            MethodCall('action', {
              'viewId': origin['view'],
              'ctx': origin['ctx'],
              'action': 'archive-scroll:$name',
            }),
          );
          await tester.pumpAndSettle();
        }

        await action('start:0');
        await action('move:1.2');
        await action('move:2.8');
        expect(
          snapshots,
          hasLength(1),
          reason: 'The same visible case window should not echo position.',
        );
        await action('move:8.6');
        expect(snapshots, hasLength(2));
        expect(snapshots.last['pos'], 8.6);
        expect(snapshots.last['cells'], isNotEmpty);
        expect(snapshots.last['index'], -1);
        expect(snapshots.last, isNot(contains('current')));
        await action('commit:8.9');
        expect(snapshots, hasLength(3));
        expect(snapshots.last['index'], 9);
        expect(
          (snapshots.last['current'] as Map)['cover'],
          'https://example.invalid/9.jpg',
        );
        await tester.pumpWidget(const SizedBox());
      } finally {
        position.dispose();
        messenger.setMockMethodCallHandler(SystemChannels.platform_views, null);
        messenger.setMockMethodCallHandler(sceneChannel, null);
        debugDefaultTargetPlatformOverride = null;
      }
    },
  );
}
