'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const zlib=require('node:zlib');
const assets=path.join(__dirname,'../assets');

test('Chinese segmentation preserves paragraph offsets, empty rows and supplementary characters',async()=>{
 const context={window:{Android:{},Intl},novelRequest:async(action,{text})=>{
  assert.equal(action,'segmentChinese');
  assert.equal(text,'钢铁城堡。\n\n𠀀');
  return {lengths:[2,2,1,1,1,2]};
 }};
 vm.createContext(context);
 vm.runInContext(fs.readFileSync(path.join(assets,'live-book-reader.js'),'utf8'),context);
 const rows=await context.chineseBookRows(['钢铁城堡。','','𠀀']);
 assert.deepEqual(JSON.parse(JSON.stringify(rows.map(row=>row.map(token=>[token[0],token[4]])))),
  [[['钢铁','中文'],['城堡','中文'],['。','标点']],[],[['𠀀','中文']]]);
});

test('offline shards include the modern single-character sense and the full compound',()=>{
 const shard=(word)=>(word.codePointAt(0)%256).toString(16).padStart(2,'0')+'.gz';
 for(const [word,reading,part] of [['城','chéng','城市'],['城堡','chéngbǎo','建筑']]){
  const entries=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(assets,'chinese-gloss',shard(word)))));
  assert.equal(entries[word][0],reading);
  assert.ok(entries[word][1].includes(part));
 }
});

