import 'dart:io';
import 'package:rhine_music_database/hud/portrait/portrait_saved_overview.dart';
import 'package:rhine_music_database/hud/portrait/portrait_canvas.dart';
import 'dart:ui' show Offset;
import 'package:rhine_music_database/hud/input/hit_layer.dart';

import 'package:flutter_test/flutter_test.dart';
import 'package:rhine_music_database/basic/basic_hud.dart';
import 'package:rhine_music_database/basic/basic_hud_resources.dart';
import 'package:rhine_music_database/basic/basic_models.dart';
import 'package:rhine_music_database/hud/text/glyph_font.dart';
import 'package:rhine_music_database/hud/text/glyph_run.dart';

SirenSong _song(String id, String title) => SirenSong(
      id: id,
      title: title,
      artist: '乐队',
      album: '专辑',
      albumId: 'album-1',
      cover: '',
      sourceUrl: 'https://example.invalid/$id.mp3',
      lyricUrl: '',
      durationMs: 180000,
    );

/// 真字形表（不用替身）：缺字判定必须来自 Assets/fonts/misans-glyphs.json 的实际情况。
Future<BasicGlyphPorts> _realPorts() async {
  final String glyphJson = await File(basicGlyphTableAsset).readAsString();
  final GlyphFontSet fonts = parseGlyphResources(glyphJson: glyphJson, letteringJson: '{}');
  final GlyphText text = GlyphText.resourceOnly(fonts);
  return BasicGlyphPorts(glyphs: fonts, text: text);
}

void main(){
 test('Persona controls keep both their shaped face and original touch targets',() async {
   final ports=await _realPorts();
   final saved=PortraitCanvas.tape;
   addTearDown(()=>PortraitCanvas.tape=saved);
   for (final tape in ['p5r','p3r','lotm']) {
     PortraitCanvas.tape=tape;
     for (final dark in [true,false]) {
       for (final portrait in [true,false]) {
         final w=portrait?1080.0:1720.0, h=portrait?1800.0:1080.0;
         final frame=BasicHudFrame.build(state:BasicViewState(phase:BasicPhase.library,
           songs:[_song('a','月光')],catalogLoaded:true,dark:dark),
           ports:ports,width:w,height:h,portrait:portrait,localMusicEnabled:false);
         final layer=HitLayer(geometry:StageGeometry.withScale(stageScale:1.0,logicalWidth:w,logicalHeight:h),android:true);
         for(final action in ['search','kotobloom:sources','saved']){
           final hit=frame.hits.firstWhere((hit)=>hit.action==action);
           final center=Offset(hit.x+hit.width/2,hit.y+hit.height/2);
           expect(layer.hitAt(frame.hits,center)?.action,action);
           expect(hit.height,greaterThanOrEqualTo(80));
           final ink=PortraitCanvas.controlFill(action=='search');
           expect(frame.commands.any((op)=>op[0]=='fill-path' &&
             op[2].toString()==ink.toString() && (op[1] as String).contains(' L ')),isTrue,
             reason:'$tape $action, dark=$dark, portrait=$portrait');
         }
       }
     }
   }
 });
 test('tablet music navigation, empty and queue', ()async{
   final ports=await _realPorts();
   for(final loaded in [false,true]){
     for(final modal in ['', 'queue', 'search']){
       final frame=BasicHudFrame.build(state:BasicViewState(phase:BasicPhase.library,
         songs: loaded?[_song('a','月光')]:[],catalogLoaded:true,dark:false),
         ports:ports,width:1720,height:1080,portrait:false,localMusicEnabled:false,modal:modal);
       final label=frame.commands.where((c)=>c[0]=='text').map((c)=>c[1]).join('|');
       expect(label, isNot(matches(RegExp('塞壬|RHINE LAB|MUSIC DATABASE|Tab Mode|MONSTER SIREN|POWERED|音乐检索  /'))));
       const layer=HitLayer(geometry:StageGeometry(logicalWidth:1720,logicalHeight:1080),android:true);
       if(modal=='queue'){
         expect(label, contains('播放队列'));
         expect(layer.hitAt(frame.hits,const Offset(1350,164))?.action,'close-modal');
         expect(frame.commands.any((op)=>op[0]=='text' && op[1]=='← 返回' && (op[4] as num)>=22),isTrue);
         final panels=frame.commands.where((op)=>op[0]=='fill-path' && ports.pathFor(op[1] as String)!.getBounds().width>1200);
         expect(panels,isNotEmpty);
         expect((panels.first[2] as List)[3],lessThan(1));
       }
       if(modal=='search')expect(label, contains('搜索曲库和已连接的音源'));
       if(modal=='') {
         expect(layer.hitAt(frame.hits,const Offset(1660,1030))?.action,'player:open');
         expect(layer.hitAt(frame.hits,const Offset(1379,95))?.action,'kotobloom:sources');
         expect(layer.hitAt(frame.hits,const Offset(1560,95))?.action,'saved');
         if (!loaded) {
           expect(frame.commands.any((op)=>op[0]=='fill-path' &&
             ports.pathFor(op[1] as String)!.getBounds().contains(const Offset(952,490))),isTrue);
           expect(layer.hitAt(frame.hits,const Offset(952,490))?.action,'kotobloom:sources');
           expect(label, contains('还没有歌曲'));
           expect(frame.hits.any((hit)=>hit.action=='archive:tab-mode'),false);
         }
         expect(frame.commands.any((op)=>op[0]=='fill' && op[4]==1720 && op[5]==3),false);
         expect(frame.hits.any((hit)=>hit.action=='kotobloom:sources'),true);
         expect(frame.hits.any((hit)=>hit.action=='search'&&hit.x<100),true);
       }
     }
   }
 });
 test('tablet library keeps collection, import and playback separate', () async {
   final ports=await _realPorts();
   const rows=[
     PortraitSavedOverviewRow(title:'喜欢的歌曲',subtitle:'收藏的音乐',action:'music:collection:1',icon:'heart'),
     PortraitSavedOverviewRow(title:'我的歌单',subtitle:'导入和创建的歌单',action:'music:collection:2',icon:'folder'),
     PortraitSavedOverviewRow(title:'全部歌曲',subtitle:'唱片室中的曲目',action:'music:collection:3',icon:'folder'),
   ];
   final previousTape = PortraitCanvas.tape;
   addTearDown(() => PortraitCanvas.tape = previousTape);
   for(final tape in ['studio','clubroom','original','after-school','p5r','p3r','lotm']){
     PortraitCanvas.tape=tape;
     for(final dark in [false,true]){
       for(final w in [1100.0,1720.0,2270.0]){
         final frame=BasicHudFrame.build(state:BasicViewState(phase:BasicPhase.library,
           songs:[_song('a','月光')],catalogLoaded:true,dark:dark),
           ports:ports,width:w,height:1080,portrait:false,localMusicEnabled:false,
           modal:'saved',savedOverview:true,savedOverviewRows:rows);
         final layer=HitLayer(geometry:StageGeometry(logicalWidth:w,logicalHeight:1080),android:true);
         final first=frame.hits.firstWhere((h)=>h.action=='music:collection:1');
         final second=frame.hits.firstWhere((h)=>h.action=='music:collection:2');
         final third=frame.hits.firstWhere((h)=>h.action=='music:collection:3');
         expect(first.y,second.y);
         expect(first.x+first.width,lessThan(second.x));
         expect(first.y+first.height,lessThan(third.y));
         for(final action in [...rows.map((r)=>r.action),'mobile:history','kotobloom:rotation','kotobloom:sources']){
           final hit=frame.hits.singleWhere((h)=>h.action==action);
           expect(hit.height,greaterThan(72));
           expect(layer.hitAt(frame.hits,Offset(hit.x+hit.width/2,hit.y+hit.height/2))?.action,action);
         }
         expect(layer.hitAt(frame.hits,const Offset(40,80))?.action,'close-modal');
         final panel=frame.commands.firstWhere((op)=>op[0]=='fill-path' &&
             ports.pathFor(op[1] as String)!.getBounds().width>950);
         expect((panel[2] as List)[3],lessThan(1));
         for(final lane in [1,2,3]){
           final detail=BasicHudFrame.build(state:BasicViewState(phase:BasicPhase.library,
             songs:[],catalogLoaded:true,dark:dark),ports:ports,width:w,height:1080,
             portrait:false,modal:'saved',savedOverview:false,savedLane:lane);
           expect(detail.hits.any((h)=>h.action=='mobile:mine'),isTrue);
         }
       }
     }
   }
 });
}
