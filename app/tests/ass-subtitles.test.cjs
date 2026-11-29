'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {parseStudySubtitles,groupSimultaneousCues}=require('../assets/subtitles.js');
const {theaterCanPlay,theaterCueIndex,theaterCueBounds}=require('../assets/theater-state.js');
const TapeCards=require('../assets/context-card-data.js');

test('ASS decodes styling, ignores vector signs and keeps both languages',()=>{
 const ass='\uFEFF'+[
  '[Script Info]','Title: fixture','[Events]',
  'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  'Dialogue: 0,0:00:01.23,0:00:03.45,Default,,0,0,0,,{\\i1}おはよう、みんな。{\\i0}, ね\\N大家早上好。',
  'Dialogue: 1,0:00:01.23,0:00:03.45,Default,,0,0,0,,{\\p1}m 0 0 l 10 10{\\p0}',
  'Comment: 0,0:00:01.23,0:00:03.45,Default,,0,0,0,,ignored'
 ].join('\r\n');
 assert.deepEqual(parseStudySubtitles(ass),[{start:1230,end:3450,text:'おはよう、みんな。, ね',translation:'大家早上好。'}]);
});

test('SSA field names and same-time dialogue work with embedded commas',()=>{
 const ssa=[
  '[Events]','Format: Marked, Start, End, Text, Style',
  'Dialogue: Marked=0,0:00:04.5,0:00:08.050,Hello, friend,Default',
  'Dialogue: Marked=0,0:00:04.5,0:00:08.050,你好，朋友,Translation'
 ].join('\n');
 assert.deepEqual(parseStudySubtitles(ssa),[{start:4500,end:8050,text:'Hello, friend',translation:'你好，朋友'}]);
});

test('existing title subtitles and timestamp overlaps remain readable',()=>{
 const srt='1\n00:00:01,000 --> 00:00:03,000\n水をください。\n译文：请给我水。\n\n2\n00:00:02,000 --> 00:00:02,500\nちょっと。';
 const cues=parseStudySubtitles(srt);
 assert.equal(cues[0].translation,'请给我水。');
 assert.equal(theaterCueIndex(cues,2200),1);
 assert.equal(theaterCueIndex(cues,2600),0);
 assert.equal(theaterCueIndex(cues,3000),-1);
 assert.deepEqual(theaterCueBounds(cues[0],-1800,4000),{start:0,end:1200});
 assert.equal(groupSimultaneousCues([cues[0],{...cues[0],text:'お願いします。'}])[0].text,'水をください。\nお願いします。');
});

test('returning to the foreground preserves the lookup pause',()=>{
 const state={visible:true,foreground:true,wantsPlay:true,lookup:false,ready:true};
 assert.equal(theaterCanPlay(state),true);
 state.lookup=true;
 assert.equal(theaterCanPlay(state),false);
 state.foreground=false;
 assert.equal(theaterCanPlay(state),false);
 state.foreground=true;
 assert.equal(theaterCanPlay(state),false);
 state.lookup=false;
 assert.equal(theaterCanPlay(state),true);
 state.wantsPlay=false;
 assert.equal(theaterCanPlay(state),false);
});

test('video card retains separate, validated image and audio references',()=>{
 const shot='snap-'+'a'.repeat(64)+'.webp',clip='clip-'+'b'.repeat(64)+'.m4a';
 const card={sourceRef:{kind:'video',mediaId:'view-42',itemTitle:'Test',cue:4100,startMs:880,endMs:3200},imageSnap:shot,audioClip:clip};
 assert.equal(TapeCards.cardMetadata(card).imageSnap,shot);
 assert.equal(TapeCards.cardMetadata(card).audioDurationMs,2320);
 assert.deepEqual(TapeCards.mediaRefs({custom:[card,card]}),[clip,shot]);
 assert.deepEqual(TapeCards.mediaRefs({custom:[{...card,imageSnap:clip,audioClip:shot}]}),[]);
});
