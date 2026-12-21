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
    if(action==='animeRules')reply({rules,index:[]});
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
   }};
  },rules);
  await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  await page.evaluate(()=>nav('theater'));
  const click=(action,value)=>page.locator('[data-anime="'+action+'"]'+(value==null?'':'[data-value="'+value+'"]')).first().click({timeout:5000});
  await click('rules');
  await click('refresh');
  await click('install','blbl');
  await click('enable','blbl');
  assert.equal(await page.evaluate(()=>anime.enabled.includes('blbl')),false);
  await click('back');
  await click('title');
  await page.waitForFunction(()=>!anime.pending);
  assert.deepEqual(await page.evaluate(()=>anime.results.find(x=>x.rule.name==='DM84').items.map(x=>x.title)),['甲','乙']);
  await page.getByRole('button',{name:'示例番剧',exact:true}).click({timeout:5000});
  await click('road','1');
  await click('play','0');
  await page.waitForFunction(()=>theater.tab==='screen');
  assert.equal(await page.evaluate(()=>testCommands.find(c=>c.action==='animePrepare').data.url),'https://example.org/c.mp4');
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
  await click('rules');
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
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
