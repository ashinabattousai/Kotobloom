import 'package:flutter/gestures.dart';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import 'package:flutter_test/flutter_test.dart';
import 'package:rhine_music_database/basic/basic_models.dart';
import 'package:rhine_music_database/basic/qt_scene_view.dart';

import 'package:rhine_music_database/hud/portrait/portrait_canvas.dart';
import 'package:rhine_music_database/basic/basic_settings_store.dart';

void main() {
  test('disc rotation defaults on and honors explicit off', () {
    expect(basicSettingsSnapshotFrom({}).discRotation, isTrue);
    expect(basicSettingsSnapshotFrom({'panel/disc-rotation':'off'}).discRotation, isFalse);
  });

  test('portrait title wraps complete words at the measured width', () {
    final canvas = PortraitCanvas(
      metrics: PortraitMetrics(
        width: (text, size, weight) => text.length * 10.0,
        wrap: (text, width, size, weight) => [text],
        bounds: (text, size, weight) => const PortraitGlyphBounds(),
      ),
      unit: 1, height: 844, dark: false,
    );
    const title = 'Ding-Dong! The Witch Is Coming';
    expect(canvas.titleLines(title, 160, 18), ['Ding-Dong! The', 'Witch Is Coming']);
    expect(canvas.titleLines(title, 260, 25), ['Ding-Dong! The Witch Is', 'Coming']);
    expect(canvas.titleLines('夜に駆ける', 160, 18), ['夜に駆ける']);
  });

  testWidgets(
    'GLES drag tracks fractional rows, snaps once, and bounds the result',
    (tester) async {
      debugDefaultTargetPlatformOverride = TargetPlatform.android;
      final actions = <String>[];
      final frames = <double>[];
      final events = <QtSceneScrollEvent>[];
      recordTestFrame = (row, yaw, detail, spin, song) => frames.add(row);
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
      double origin = 0;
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
                onAction: actions.add,
                onScroll: (event) {
                  events.add(event);
                  if (event.started) origin = position.value;
                  final next = origin + event.deltaRows;
                  position.value = event.committed ? next.roundToDouble() : next;
                },
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(frames.first,0);
        const rect = Rect.fromLTWH(0,0,600,1080);
        final bridge = QtScenePointerBridge.instance;
        bridge.down(const PointerDownEvent(pointer: 2, position: Offset(400,500)),rect);
        bridge.move(const PointerMoveEvent(pointer: 2, position: Offset(180,360)),rect);
        expect(events.first.started,isTrue);
        expect(frames.last,closeTo((220*.84+140*.54)/46,.001));
        bridge.up(const PointerUpEvent(pointer: 2, position: Offset(180,360)),rect);
        await tester.pumpAndSettle();
        expect(events.where((e)=>e.committed),hasLength(1));
        expect(frames.last,position.value);
        expect(position.value, inInclusiveRange(5,17));
        bridge.down(const PointerDownEvent(pointer: 3, position: Offset(10,1)),rect);
        bridge.move(const PointerMoveEvent(pointer: 3, position: Offset(2000,1050)),rect);
        expect(frames.last,0);
        bridge.up(const PointerUpEvent(pointer: 3, position: Offset(2000,1050)),rect);
        await tester.pumpAndSettle();
        expect(position.value,0);
        // A single tap must use the same absolute row origin and commit path as a swipe.
        recordTestPick = (x,y) => 6;
        bridge.down(const PointerDownEvent(pointer: 4, position: Offset(450,411)),rect);
        bridge.up(const PointerUpEvent(pointer: 4, position: Offset(450,411)),rect);
        await tester.pumpAndSettle();
        expect(position.value,6);
        expect(events.last.committed,isTrue);
        recordTestPick = (x,y) => 2;
        bridge.down(const PointerDownEvent(pointer: 5, position: Offset(150,430)),rect);
        bridge.up(const PointerUpEvent(pointer: 5, position: Offset(150,430)),rect);
        await tester.pumpAndSettle();
        expect(position.value,2);
        expect(actions, isEmpty);
        bridge.down(const PointerDownEvent(pointer: 6, position: Offset(150,430)),rect);
        bridge.up(const PointerUpEvent(pointer: 6, position: Offset(150,430)),rect);
        expect(actions, ['music:play']);
        actions.clear();
        await tester.pumpWidget(MaterialApp(home: QtSceneView(
          state: BasicViewState(phase: BasicPhase.detail, songs: songs,
            song: songs[2], playingTrack: songs[2], listPosition: 2),
          onAction: actions.add,
        )));
        bridge.down(const PointerDownEvent(pointer: 7, position: Offset(480,430)),rect);
        bridge.move(const PointerMoveEvent(pointer: 7, position: Offset(150,430)),rect);
        bridge.up(const PointerUpEvent(pointer: 7, position: Offset(150,430)),rect);
        expect(actions,isEmpty);
        bridge.down(const PointerDownEvent(pointer: 8, position: Offset(300,430)),rect);
        bridge.up(const PointerUpEvent(pointer: 8, position: Offset(300,430)),rect);
        expect(actions,['player:lyrics']);
        await tester.pumpWidget(const SizedBox());
      } finally {
        position.dispose();
        recordTestFrame = null;
        recordTestPick = null;
        debugDefaultTargetPlatformOverride = null;
      }
    },
  );
}
