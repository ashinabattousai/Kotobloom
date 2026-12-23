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
 ['open-music','open-music','stream']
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

test('Archive audio resolves search, album and stream within its declared host',async()=>{
 const dir=path.join(root,'sources/archive-audio');
 const manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8'));
 const context={module:{exports:{}},encodeURIComponent,koto:{http:{request:async({url})=>{
  assert.equal(new URL(url).hostname,'archive.org');
  return {status:200,json:url.includes('/metadata/')?
   {files:[{name:'Chapter 1.mp3',size:42000,length:'02:00'},{name:'sample.mp3',size:25000}]}:
   {response:{numFound:1,docs:[{identifier:'novel',title:'Novel'}]}}};
 }}}};
 vm.runInNewContext(fs.readFileSync(path.join(dir,'main.js'),'utf8'),context);
 const plugin=context.module.exports;
 const [album]=(await plugin.search({query:'Novel'})).items;
 const tracks=(await plugin.album(album)).items;
 assert.equal(tracks.length,1);
 const audio=await plugin.stream(tracks[0]);
 assert.equal(audio.url,'https://archive.org/download/novel/Chapter%201.mp3');
 assert.ok(manifest.network.domains.includes(new URL(audio.url).hostname));
});

test('every packaged media source has a native installer and a visible preset',()=>{
 const java=fs.readFileSync(path.join(root,'app/src/com/kotobloom/app/MusicPluginActions.java'),'utf8');
 for(const folder of fs.readdirSync(path.join(root,'sources'))){
  const file=path.join(root,'sources',folder,'manifest.json');
  if(!fs.existsSync(file))continue;
  const {kind,id}=JSON.parse(fs.readFileSync(file,'utf8'));
  assert.equal(kind,'music');
  const key=folder;
  const ui=fs.readFileSync(path.join(root,'app/assets','plugin-ui.js'),'utf8');
  assert.ok(ui.includes("['"+key+"','"+id+"'"),folder);
  assert.ok(java.includes('kind.equals("'+kind+'") && id.equals("'+key+'"))file="'+key+'.kotoplug"'),folder);
  assert.ok(fs.statSync(path.join(assets,key+'.kotoplug')).size>0,folder);
 }
});

test('theater ships only anime rules and local video support',()=>{
 const rules=require('../assets/kazumi-rules.json');
 const files=fs.readdirSync(path.join(root,'sources/anime')).filter(f=>f.endsWith('.json'));
 assert.ok(rules.length>0);
 assert.equal(files.length,rules.length);
 for(const rule of rules){
  assert.deepEqual(rule,JSON.parse(fs.readFileSync(path.join(root,'sources/anime',rule.name+'.json'),'utf8')));
 }
 assert.equal(new Set(rules.map(r=>r.name)).size,rules.length);
 const media=fs.readdirSync(assets).filter(f=>f.endsWith('.kotoplug')).sort();
 const music=fs.readdirSync(path.join(root,'sources')).filter(d=>fs.existsSync(path.join(root,'sources',d,'manifest.json')));
 assert.deepEqual(media,music.map(d=>d+'.kotoplug').sort());
 assert.doesNotMatch(fs.readFileSync(path.join(root,'app/assets/theater-ui.js'),'utf8'),/pluginPreset|browseServer/);
});

test('offline source registration matches bundled identities and grants only declared network access',()=>{
 const java=file=>fs.readFileSync(path.join(root,'app/src/com/kotobloom/app',file+'.java'),'utf8');
 const books=java('LnReaderBridge'),music=java('MusicPluginStore');
 const novelUi=fs.readFileSync(path.join(root,'app/assets/book-sources.js'),'utf8');
 const installed=[...books.matchAll(/bundledBook\(plugins,(.*?)\);/g)].map(m=>JSON.parse('['+m[1]+']'));
 assert.deepEqual(installed.map(row=>row[0]+'.js').sort(),fs.readdirSync(assets).filter(s=>s.endsWith('.js')).sort());
 for(const [file,id,,host,version,...extra] of installed){
  const script=fs.readFileSync(path.join(assets,file+'.js'),'utf8');
  assert.ok(script.includes(id)&&script.includes(version),file);
  assert.ok(novelUi.includes("['"+file+"','"+host+"'"),host);
  assert.ok(script.includes('https://'+host),host);
  for(const domain of extra)assert.ok(script.includes('https://'+domain),domain);
 }
 const feeds=[...books.matchAll(/bundledOpds\(feeds,"([^"]+)","([^"]+)"\);/g)];
 assert.equal(feeds.length,3);
 for(const [,name,url] of feeds)assert.ok(novelUi.includes("{name:'"+name+"',url:'"+url+"'}"),name);
 const bundles=JSON.parse('['+music.match(/for\(String name:new String\[\]\{([^}]+)\}/)[1]+']');
 assert.deepEqual(bundles.map(key=>key+'.kotoplug').sort(),fs.readdirSync(assets).filter(s=>s.endsWith('.kotoplug')).sort());
 for(const key of bundles){
  const manifest=JSON.parse(fs.readFileSync(path.join(root,'sources',key,'manifest.json'),'utf8'));
  assert.deepEqual(manifest.permissions,['network']);
  assert.deepEqual(manifest.network.methods,['GET']);
 }
});
