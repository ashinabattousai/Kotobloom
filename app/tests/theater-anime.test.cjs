'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium}=require('playwright');
const rules=require('../assets/kazumi-rules.json');

test('anime rule catalog, concurrent results, XPath scoping, route and episode selection',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:1080,height:785}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(rules=>{
   window.testCommands=[];
   window.Android={loadSettings:()=>'{"providers":[],"active":""}',stopSpeech(){},setTheme(){},musicCommand(){},theaterCommand(action,raw,token){
    const data=JSON.parse(raw);
    testCommands.push({action,data});
    const reply=payload=>setTimeout(()=>NativeEvent('theaterResult',{action,token,...payload}),0);
    if(action==='animeRules')reply({rules,index:[],bundled:rules.map(rule=>rule.name)});
    if(action==='animeIndex')reply({index:rules});
    if(action==='animeInstall')reply({rule:rules.find(r=>r.name===data.name)});
    if(action==='animeCalendar')reply({days:Array.from({length:7},(_,i)=>({weekday:{id:i+1},items:[{name_cn:'示例番剧',type:2}]}))});
    if(action==='animeFetch'){
     if(data.name==='giriGiriLove')reply({text:JSON.stringify({info:data.url.includes('get_list')?
      {rows:[{vod_name:'示例番剧',vod_id:42}]}:{vod_play_from:'cht$$$chs',vod_play_url:'1$https://example.org/a.mp4#2$https://example.org/b.mp4$$$1$https://example.org/c.mp4'}})});
     else if(data.name==='DM84')reply({text:'<ul class="v_list"><li><a class="title" href="/1">甲</a></li><li><a class="title" href="/2">乙</a></li></ul>'});
     else reply({error:'网络暂不可用'});
    }
    if(action==='animePrepare')reply({id:'anime-test'});
    if(action==='animeDownload')reply({download:23});
    if(action==='animeDownloads')reply({folder:'下载 / Download',items:[
     {id:23,title:'示例番剧 · 1',bytes:1048576,total:4194304,status:'下载中',active:true},
     {id:17,title:'示例番剧 · 2',bytes:4194304,total:4194304,status:'已完成',ready:true},
     {id:15,title:'示例番剧 · 3',bytes:0,total:-1,status:'等待网络',active:true}
    ]});
    if(action==='animeDownloadOpen')reply({});
   }};
  },rules);
  await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  await page.evaluate(()=>nav('settings'));
  const click=(action,value)=>page.locator('[data-anime="'+action+'"]'+(value==null?'':'[data-value="'+value+'"]')).first().click({timeout:5000});
  await page.locator('#source-hub-open').click({timeout:4000});
  await page.locator('[data-source-tab=theater]').click({timeout:4000});
  await page.waitForFunction(()=>anime.initialized);
  assert.deepEqual(await page.evaluate(()=>anime.enabled),rules.map(rule=>rule.name));
  await click('refresh');
  await click('install','blbl');
  await click('enable','blbl');
  await page.evaluate(async()=>{anime.initialized=false;await loadAnimeRules();});
  assert.equal(await page.evaluate(()=>anime.enabled.includes('blbl')),false);
  await page.setViewportSize({width:360,height:760});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.setViewportSize({width:1080,height:785});
  await page.evaluate(()=>nav('theater'));
  assert.equal(await page.locator('[data-anime=rules]').count(),0);
  await click('title');
  await page.waitForFunction(()=>!anime.pending);
  assert.deepEqual(await page.evaluate(()=>anime.results.find(x=>x.rule.name==='DM84').items.map(x=>x.title)),['甲','乙']);
  await page.getByRole('button',{name:'示例番剧',exact:true}).click({timeout:5000});
  await click('road','1');
  await click('play','0');
  await page.waitForFunction(()=>theater.tab==='screen');
  assert.equal(await page.evaluate(()=>testCommands.find(c=>c.action==='animePrepare').data.url),'https://example.org/c.mp4');
  const download=page.locator('[data-cinema=download]');
  assert.equal((await download.innerText()).trim(),'下载当前集 MP4');
  assert.equal(await download.locator('svg').count(),1);
  await download.click();
  await page.locator('.c-download-item').first().waitFor({timeout:3000});
  assert.equal(await page.locator('.c-download-folder').innerText(),'保存位置 · 下载 / Download');
  assert.match(await page.locator('.c-download-item').first().innerText(),/下载中 · 25%/);
  assert.equal(await page.locator('.c-download-item progress:not([value])').count(),1);
  assert.equal(await page.evaluate(()=>testCommands.find(c=>c.action==='animeDownload').data.wifi),true);
  await page.locator('[data-cinema=download-open][data-key="17"]').click();
  assert.equal(await page.evaluate(()=>testCommands.find(c=>c.action==='animeDownloadOpen').data.id),17);
  await page.locator('[data-cinema=downloads]').click();
  assert.equal(await page.locator('.c-download-panel').count(),0);
  const directoryRequests=()=>page.evaluate(()=>testCommands.filter(c=>c.action==='animeFetch').length);
  const before=await directoryRequests();
  const resume=async()=>page.evaluate(async()=>{
   const record=theater.active;
   backTheater();
   await animeDetail(record.detail,record);
  });
  await resume();
  assert.equal(await directoryRequests(),before);
  await page.evaluate(()=>{lastDirectory.time-=181000;});
  await resume();
  assert.equal(await directoryRequests(),before+1);
  await page.evaluate(()=>{cinema.privateMode=true;});
  await resume();
  assert.equal(await directoryRequests(),before+2);
  await page.evaluate(()=>backTheater());
  await page.setViewportSize({width:375,height:800});
  await click('back');
  await click('back');
  await click('downloads');
  await page.locator('.c-download-item').first().waitFor({timeout:3000});
  await page.locator('[data-cinema=download-open]:not([data-key])').click();
  assert.deepEqual(await page.evaluate(()=>testCommands.filter(c=>c.action==='animeDownloadOpen').at(-1).data),{});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.ok(await page.evaluate(()=>testCommands.some(c=>c.action==='animeFetch'&&c.data.directory)));
  const started=await page.evaluate(async()=>{
   anime.enabled=anime.rules.slice(0,12).map(r=>r.name);
   const before=testCommands.length;
   const search=animeSearch('新番');
   backAnimeSources();
   await search;
   return testCommands.slice(before).filter(c=>c.action==='animeFetch').length;
  });
  assert.ok(started>0&&started<=4,'obsolete searches must not start another batch');
  await page.evaluate(async()=>{
   animeStore('enabled',[]);anime.enabled=[];anime.initialized=false;
   await loadAnimeRules();
  });
  assert.deepEqual(await page.evaluate(()=>anime.enabled),[]);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
