'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');

const root=path.resolve(__dirname,'../..');
const assets=path.join(root,'app/assets/source-presets');

for (const [folder,bundle,action] of [
 ['incompetech','incompetech','stream'],
 ['open-music','open-music','stream'],
 ['blender-films','blender','streams'],
 ['w3school','w3school','streams'],
 ['nasa','nasa','streams']
]) {
 test(`${bundle} has a bundled source and playable items within its declared domains`,async()=>{
  assert.ok(fs.statSync(path.join(assets,bundle+'.kotoplug')).size>0);
  const dir=path.join(root,'sources',folder);
  const manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8'));
  const context={module:{exports:{}},encodeURIComponent};
  vm.runInNewContext(fs.readFileSync(path.join(dir,'main.js'),'utf8'),context);
  const plugin=context.module.exports;
  const {items}=await plugin.home();
  assert.ok(items.length>0);
  for(const item of items){
   const found=await plugin.search({query:item.title});
   assert.ok(found.items.some(row=>row.id===item.id),item.title);
   const stream=await plugin[action]({id:item.id,episodeId:item.id});
   const parsed=new URL(stream.url);
   assert.equal(parsed.protocol,'https:');
   assert.ok(manifest.network.domains.includes(parsed.hostname),parsed.hostname);
   if(action==='streams')assert.equal(stream.format,'mp4');
  }
 });
}

test('all five bundled novel presets match their source files',()=>{
 const read=file=>fs.readFileSync(path.join(root,file),'utf8').replace(/\r\n/g,'\n');
 for(const id of ['cite','sf','narou']){
  assert.equal(read('app/assets/source-presets/'+id+'.js'),read('sources/'+id+'/main.js'));
 }
 assert.equal(read('app/assets/source-presets/kakuyomu.js'),
  read('sources/kakuyomu/upstream.js')+'\n'+read('sources/kakuyomu/compat.js'));
 assert.equal(read('app/assets/source-presets/wanderinginn.js'),read('sources/wanderinginn/upstream.js'));
});
