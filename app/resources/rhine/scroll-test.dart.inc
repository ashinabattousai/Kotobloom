void main() {
  testWidgets('portrait search opens on the original page without the keyboard', (tester) async {
    tester.view.physicalSize = const Size(1080, 1944);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final audio = _RecordingAudio();
    final controller = BasicController(
      audio: audio,
      repository: _repository(<String>['s1','s2','s3','s4']),
    );
    int picks = 0;
    recordTestPick = (x,y) { picks++; return 2; };
    recordTestFrame = (row,yaw,detail,spin,song) {};
    try {
      await tester.pumpWidget(BasicApp(controller:controller,audio:audio,bundle:_StubBundle()));
      await tester.pump();
      await tester.pump(const Duration(milliseconds:400));
      await tester.pump(const Duration(seconds:2));

      await tester.tapAt(const Offset(220,22));
      await tester.pump();
      await tester.pump(const Duration(milliseconds:500));
      await tester.pump();
      final field = find.byType(EditableText);
      expect(field, findsOneWidget);
      expect(tester.testTextInput.isVisible, isFalse);
      await tester.tap(field);
      await tester.pump();
      expect(tester.testTextInput.isVisible, isTrue);
      tester.testTextInput.hide();
      await tester.tap(field);
      await tester.pump();
      expect(tester.testTextInput.isVisible, isTrue);
      await tester.pumpWidget(const SizedBox());
    } finally {
      recordTestPick = null;
      recordTestFrame = null;
      controller.dispose();
    }
  });
  testWidgets('portrait empty space routes tap to the visible record through BasicApp', (tester) async {
    tester.view.physicalSize = const Size(1080, 1944);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final audio = _RecordingAudio();
    final controller = BasicController(
      audio: audio,
      repository: _repository(<String>['s1','s2','s3','s4']),
    );
    int picks = 0;
    recordTestPick = (x,y) { picks++; return 2; };
    recordTestFrame = (row,yaw,detail,spin,song) {};
    try {
      await tester.pumpWidget(BasicApp(controller:controller,audio:audio,bundle:_StubBundle()));
      await tester.pump();
      await tester.pump(const Duration(milliseconds:400));
      await tester.pump(const Duration(seconds:2));
      expect(controller.state.song?.id,'s1');
      await tester.tapAt(const Offset(270,245));
      await tester.pump();
      await tester.pump(const Duration(milliseconds:500));
      await tester.pump();
      expect(picks,1);
      expect(controller.state.song?.id,'s3');
      expect(controller.state.playing,isFalse);
      await tester.tapAt(const Offset(270,245));
      await tester.pump();
      await tester.pump(const Duration(milliseconds:500));
      expect(controller.state.phase,BasicPhase.detail);
      expect(controller.state.playingTrack?.id,'s3');
      final prepare = audio.calls.lastWhere((c) => c.startsWith('prepare:'));
      final generation = int.parse(prepare.split(':').last);
      audio._state = BasicAudioState(playing:true,durationMs:240000,generation:generation);
      for (final listener in audio._listeners.toList()) {
        listener(audio.state);
      }
      controller.pumpForTest(10);
      await tester.pump();
      final track = find.byWidgetPredicate((w) => w is Listener &&
          w.onPointerUp != null && w.behavior == HitTestBehavior.opaque);
      final rect = track.evaluate().map((e) => tester.getRect(find.byWidget(e.widget)))
          .singleWhere((r)=>r.width>280 && r.height<55 && r.center.dy>420);
      await tester.dragFrom(rect.center,Offset(rect.width*.25,0));
      await tester.pump();
      final seeks = audio.calls.where((c)=>c.startsWith('seek:'));
      expect(seeks,hasLength(1));
      expect(double.parse(seeks.single.split(':')[1]),closeTo(180000,1000));
      await controller.next();
      await tester.pump();
      expect(controller.state.playingTrack?.id, 's4');
      expect(controller.state.song?.id, 's4');
      await controller.previous();
      await tester.pump();
      expect(controller.state.playingTrack?.id,'s3');
      expect(controller.state.song?.id,'s3');
      await tester.pumpWidget(const SizedBox());
    } finally {
      recordTestPick = null;
      recordTestFrame = null;
      controller.dispose();
    }
  });
  test('fractional native steps publish once per visible selection', () async {
    final audio = _RecordingAudio();
    final controller = BasicController(
      audio: audio,
      repository: _repository(<String>['s1', 's2', 's3', 's4', 's5']),
    );
    addTearDown(controller.dispose);
    await controller.boot();
    controller.applyNativeArchiveScroll(0, discreteArchive: true, started: true);
    controller.applyNativeArchiveScroll(1.05, discreteArchive: true);
    expect(controller.state.selection?.id, 's2');
    var changes = 0;
    controller.addListener(() => changes++);
    for (int i = 6; i < 49; ++i) {
      controller.applyNativeArchiveScroll(1 + i / 100, discreteArchive: true);
    }
    expect(changes, 0);
    controller.applyNativeArchiveScroll(1.55, discreteArchive: true);
    expect(controller.state.selection?.id, 's3');
    controller.applyNativeArchiveScroll(1.55, discreteArchive: true, committed: true);
    await Future<void>.delayed(Duration.zero);
    expect(controller.state.listPosition, 2.0);
    expect(controller.state.playing, isFalse);
  });
}
