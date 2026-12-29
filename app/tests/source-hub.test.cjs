'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');

test('source settings centralize imports and keep plugin approval explicit',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:1110,height:740}});
  page.setDefaultTimeout(3500);
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
   window.calls=[];
   window.Android={loadSettings:()=>'{"providers":[]}',stopSpeech(){},setTheme(){},
    hasFoodKey:()=>false,saveFoodKey:()=>'',
    musicCommand(){},musicOnlineVersion:()=>4,
    novelCommand(action,raw,token){
     calls.push([action,JSON.parse(raw)]);
     const result=action==='webCatalog'?{items:[{id:'a',name:'测试网文',base:'https://example.test/',mobileQidian:true}]}:
      action==='inspectRemote'||action==='pick'?{ticket:'t',name:'测试源',version:'1',host:'example.test',fingerprint:'test'}:{plugins:[],opds:[]};
     setTimeout(()=>receiveNovelResult({token,...result}),10);
    }};
  });
  await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  await page.evaluate(()=>nav('settings'));
  const click=s=>page.locator(s).first().click();
  assert.equal(await page.locator('#source-hub-open').count(),1);
  await click('#source-hub-open');
  assert.equal(await page.evaluate(()=>calls.length),0);
  await click('[data-source-tab=reading]');
  await click('[data-source-network]');
  await page.locator('#novel-remote-form input').fill('http://example.test/unsafe.js');
  await click('#novel-remote-form button');
  assert.equal(await page.evaluate(()=>calls.some(([a])=>a==='inspectRemote')),false);
  await page.locator('#novel-remote-form input').fill('https://example.test/source.js');
  await click('#novel-remote-form button');
  await page.locator('#novel-trust').waitFor();
  assert.equal(await page.evaluate(()=>calls.some(([a])=>a==='approve')),false);
  await click('#novel-trust button');
  await page.waitForFunction(()=>calls.some(([a])=>a==='approve'));
  await click('[data-web-source]');
  assert.equal(await page.evaluate(()=>webPreferences.disabled.includes('a')),true);
  for(const width of [1110,390,320]){
   await page.setViewportSize({width,height:740});
   for(const id of ['study','reading','music','food']){
    await click('[data-source-tab='+id+']');
    if(id==='food')await page.locator('#food-key-settings').waitFor();
    if(id==='reading')await page.locator('[data-novel=pick]').waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),id+' '+width);
   }
  }
  await click('#food-key-settings');await click('#food-key-back');
  await click('[data-source-tab=music]');
  await page.evaluate(()=>NativeEvent('musicOnline',{type:'pluginList',items:[
   ...publicMusicPresets.map(([,id,name])=>({id,name,version:'1'})),{id:'bad',name:'无效',unavailable:true}
  ]}));
  assert.equal(await page.getByText('已安装 3 个音乐插件').isVisible(),true);
  assert.equal(await page.locator('[data-online-action=pluginPreset]').count(),0);
  await click('[data-online-action=showLx]');
  await click('.lx-candidates summary');
  const index=page.locator('.lx-candidates');
  const guide=require('node:fs').readFileSync(path.resolve(__dirname,'../../docs/唱片室音源索引.md'),'utf8');
  const aggregate='https://raw.githubusercontent.com/pdone/lx-music-source/main/allinone/latest.js';
  assert.equal(await index.locator('input').inputValue(),aggregate);
  assert.equal(await index.locator('select').count(),0);
  assert.equal(await index.locator('button').count(),1);
  assert.ok(guide.includes(aggregate));
  assert.equal((guide.match(/pdone\/lx-music-source\/main\//g)||[]).length,1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await click('[data-online-action=showNavidrome]');
  await click('[data-online-action=setup]');
  await page.locator('[data-online-form=setup]').waitFor();
  await page.evaluate(()=>window.appBack());
  await page.evaluate(()=>NativeEvent('musicOnline',{type:'settings',id:'a',server:'https://a.test',profiles:[{id:'a',server:'https://a.test'},{id:'b',server:'https://b.test'}]}));
  await page.locator('[data-online-action=addServer]').waitFor();
  await page.locator('[data-online-action=refreshSnapshot]').waitFor();
  await click('[data-online-action=lists]');
  assert.equal(await page.evaluate(()=>route),'settings');
  assert.equal(await page.locator('[data-source-tab=music]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#food-find').count(),0);
  await page.evaluate(()=>window.appBack());
  assert.equal(await page.locator('#source-hub-open').isVisible(),true);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
