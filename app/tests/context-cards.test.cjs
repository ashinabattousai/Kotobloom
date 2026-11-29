'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const Core=require('../assets/core.js');
const Tape=require('../assets/context-card-data.js');

const name='clip-'+'a'.repeat(64)+'.wav';
const now=Date.UTC(2026,10,29);
const listening={kind:'listening',mediaId:'listen-1',itemTitle:'Listening',cue:1,startMs:880,endMs:2200};
const book={kind:'book',mediaId:'book-1',itemTitle:'Reading',page:3,paragraph:1,from:12};
const card=(id,sourceRef)=>({id:'custom-'+id,lang:'ja',word:'言葉',reading:'ことば',meaning:'词语',
 example:'言葉を学ぶ。',translation:'学习词语。',sourceRef,createdAt:now,audioClip:name,pitch:[0,3,3,-1]});

test('context metadata survives backup validation and rejects invalid source paths',()=>{
 const initial=Core.emptyLearning();
 initial.custom=[card('a',listening),card('b',book),card('c',{...book,mediaId:'../bad'})];
 const restored=Core.validateImport(JSON.parse(JSON.stringify(initial)));
 assert.deepEqual(restored.custom[0].sourceRef,listening);
 assert.equal(restored.custom[0].audioClip,name);
 assert.equal(restored.custom[0].audioDurationMs,1320);
 assert.deepEqual(restored.custom[0].pitch,[0,3]);
 assert.deepEqual(restored.custom[1].sourceRef,book);
 assert.equal(restored.custom[1].audioClip,undefined);
 assert.equal(restored.custom[2].sourceRef,undefined);
});

test('source-specific review keeps material IDs distinct and excludes cards not due',()=>{
 const cards=[card('a',listening),card('b',book),card('c',listening),
  card('d',{...listening,mediaId:'listen-2'})];
 const groups=Tape.groupCards(cards,{'custom-c':{due:now+1}},now);
 assert.deepEqual(groups.map(group=>[group.id,group.cards.length,group.due.map(card=>card.id)]),[
  ['listening:listen-1',2,['custom-a']],['book:book-1',1,['custom-b']],['listening:listen-2',1,['custom-d']]
 ]);
});

test('clip bounds follow subtitle padding, offsets and source duration',()=>{
 const cues=[{start:100,end:700},{start:1200,end:2100}];
 assert.deepEqual(Tape.clipRange(cues,0,1,-50,2000),{startMs:0,endMs:2000});
 assert.deepEqual(Tape.clipRange(cues,1,1,80,5000),{startMs:1160,endMs:2380});
 assert.equal(Tape.clipRange(cues,1,1,0,500),null);
 assert.equal(Tape.clipRange([{start:0,end:40000}],0,0,0,50000),null);
});

test('shared clips are retained by current cards or the recoverable pre-import state',()=>{
 const old={custom:[card('a',listening),card('b',listening)]};
 const current={custom:[card('b',listening),{audioClip:'../folder.wav'}]};
 assert.deepEqual(Tape.mediaRefs(current,old),[name]);
 assert.deepEqual(Tape.mediaRefs({custom:[]},old),[name]);
 assert.deepEqual(Tape.mediaRefs({custom:[]}),[]);
});
