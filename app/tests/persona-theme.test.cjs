'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path');
const {pathToFileURL}=require('node:url');

test('P5R / P3R: offline theme selection, navigation, image framing and reduced motion',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:1120,height:800}});
  const errors=[],external=[];
  page.setDefaultTimeout(5000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',req=>{if(/^https?:/.test(req.url()))external.push(req.url())});
  await page.addInitScript(()=>{
   window.Android={startupInsets:()=>'[0,0,0,0,0]',loadSettings:()=>'{"providers":[],"active":""}',
    stopSpeech(){},setTheme(dark,mode,tape){window.nativeTape=tape},musicCommand(){},
    setRhineIslandAllowed(){},setRhinePanel(){},hasEmbeddedRhine:()=>false};
  });
  const ready=async()=>{await page.waitForSelector('body:not(.app-booting)');await page.evaluate(()=>document.fonts.ready)};
  await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  await ready();
  const choose=async tape=>{
   await page.evaluate(()=>nav('settings'));
   await page.locator('#tape-theme + .choice-trigger').click();
   await page.locator('#choice-sheet [data-scene="'+tape+'"]').click();
   await page.waitForFunction(id=>window.nativeTape===id&&document.body.dataset.tapeTheme===id,tape);
  };
  const section=id=>page.locator('label[for="section-'+id+'"]').click();
  for(const tape of ['p5r','p3r']){
   await choose(tape);
   await page.reload();
   await ready();
   assert.equal(await page.evaluate(()=>state.tapeTheme),tape);
   assert.equal(await page.locator('.scene-date').count(),1);
   assert.equal(await page.locator('.persona-poster').count(),1);
   assert.match(await page.locator('.persona-poster').evaluate(el=>getComputedStyle(el).backgroundImage),new RegExp('scene-'+tape+'[.]svg'));
   await page.waitForFunction(()=>document.fonts.status==='loaded');
   assert.ok(await page.evaluate(()=>[...document.fonts].some(f=>f.family===(state.tapeTheme==='p3r'?'KBCurrent':'KBComic')&&f.status==='loaded')));
   await page.evaluate(()=>document.getAnimations().forEach(a=>{if(a.effect?.getComputedTiming().endTime<Infinity)a.finish()}));
   for(const width of [320,390,768,1120,1440]){
    await page.setViewportSize({width,height:844});
    for(const mode of ['dark','light']){
     await page.evaluate(m=>{state.theme=m;applyAppearance()},mode);
     await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
     const result=await page.evaluate(()=>{
      const rect=s=>document.querySelector(s).getBoundingClientRect();
      const word=rect('.poster-type'),prompt=rect('.practice-prompt'),foot=rect('.practice-foot');
      return {overflow:document.documentElement.scrollWidth>innerWidth,
       hidden:getComputedStyle(document.querySelector('.welcome-strip h1')).color!=='rgb(255, 255, 255)',
       overlap:word.top+2<prompt.bottom||foot.top+2<word.bottom};
     });
     assert.deepEqual(result,{overflow:false,hidden:false,overlap:false},tape+' / '+width+' / '+mode+' '+JSON.stringify(result));
    }
   }
   // A hold should alter both the selected control and ambient geometry.
   const point=async selector=>{
    const rect=await page.locator(selector).boundingBox();
    return [rect.x+rect.width/2,rect.y+rect.height/2];
   };
   const position=()=>page.locator('.persona-orbit').evaluate(el=>getComputedStyle(el).transform);
   const still=await position();
   const first=await point('label[for=section-home]');
   const last=await point('label[for=section-games]');
   await page.mouse.move(...first);
   await page.mouse.down();
   await page.waitForSelector('.persona-pressed');
   assert.equal(await page.locator('.persona-impact > *').count(),3);
   await page.mouse.move(...last,{steps:9});
   await page.waitForFunction(()=>document.querySelector('#app-sections').dataset.drop==='held');
   assert.notEqual(await position(),still);
   assert.equal(await page.locator('.persona-impact,.persona-pressed').count(),0);
   assert.equal(await page.locator('body').getAttribute('data-section'),'home');
   await page.mouse.up();
   await page.waitForFunction(()=>document.body.dataset.section==='games');
   await page.waitForFunction(()=>document.querySelector('#app-sections').dataset.drop==='idle');
   await section('home');
   await page.waitForFunction(()=>document.querySelector('#app-sections').dataset.drop==='idle');
   const toggle=await point('#header summary');
   await page.mouse.move(...toggle);
   await page.mouse.down();
   await page.waitForSelector('#header summary.persona-pressed');
   await page.mouse.up();
   await page.waitForSelector('#header details[open]');
   await page.waitForFunction(()=>!document.querySelector('.persona-impact,.persona-pressed'));
   await page.keyboard.press('Escape');
   await section('books');
   await page.waitForFunction(()=>document.body.dataset.section==='books');
   assert.equal(await page.locator('.persona-cut').count(),1);
   assert.equal(await page.locator('.persona-cut strong').textContent(),'READ');
   const cut=page.locator('.persona-cut');
   assert.equal(await cut.getAttribute('data-kind'),tape==='p5r'?'press':'tide');
   if(tape==='p5r'){
    assert.equal(await cut.locator('strong span').count(),4);
    assert.equal(await cut.locator('.ink-paper,.ink-tape,.ink-star').count(),3);
   }else{
    assert.equal(await cut.locator('.tide-pool,.tide-dial,.tide-wave,.tide-foam').count(),4);
    assert.equal(await cut.locator('strong').getAttribute('data-reflection'),'READ');
   }
   const layers=await page.evaluate(()=>{
    const stage=document.querySelector('.persona-cut');
    nav('food-diary');
    const outgoing=stage.getAnimations({subtree:true});
    nav('music');nav('games');
    return {cancelled:outgoing.every(a=>a.playState==='idle'),
     active:stage.getAnimations({subtree:true}).length,word:stage.querySelector('strong').textContent};
   });
   assert.ok(layers.cancelled&&layers.active>=6);
   assert.equal(layers.word,'PLAY');
   assert.equal(await page.locator('.persona-cut').evaluate(el=>el.getAnimations().length),1);
   await page.waitForFunction(()=>document.querySelector('.persona-cut').getAnimations({subtree:true}).length===0);
   assert.equal(await page.locator('.persona-cut').evaluate(el=>getComputedStyle(el).opacity),'0');
   await page.emulateMedia({reducedMotion:'reduce'});
   await section('home');
   await page.waitForSelector('.persona-poster');
   assert.equal(await page.locator('.persona-cut').evaluate(el=>el.getAnimations().length),0);
   assert.equal(await page.locator('.persona-impact,.persona-pressed').count(),0);
   assert.equal(await page.locator('.persona-poster.custom-art').count(),0,'no wallpaper from another theme');
   await page.evaluate(()=>toast('今日已打卡','checkin'));
   const badge=page.locator('#toast');
   assert.equal(await badge.getAttribute('data-kind'),'checkin');
   assert.equal(await badge.evaluate(el=>getComputedStyle(el).borderRadius),'0px');
   assert.equal(await badge.evaluate(el=>getComputedStyle(el,'::before').clipPath.startsWith('polygon(')),true);
   await page.evaluate(()=>toast('普通提示'));
   assert.equal(await badge.getAttribute('data-kind'),null);
   await page.evaluate(async id=>{
    const canvas=document.createElement('canvas');canvas.width=40;canvas.height=30;
    canvas.getContext('2d').fillRect(0,0,40,30);
    await saveThemeCover(id,{image:canvas.toDataURL(),x:26,y:72,zoom:135});
    nav('home');
   },tape);
   await page.waitForSelector('.persona-poster.custom-art');
   assert.equal(await page.locator('.persona-photo').evaluate(el=>el.style.objectPosition),'26% 72%');
   await page.emulateMedia({reducedMotion:'no-preference'});
  }
  await choose('studio');
  await page.evaluate(()=>nav('home'));
  assert.equal(await page.locator('.scene-date,.persona-poster,.poster-type,.persona-depth,.persona-impact').count(),0);
  assert.equal(await page.locator('.cassette-art').count(),1);
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
 }finally{await browser.close()}
});

// The personal build supplies the image root. Exercise the picker with test
// responses so the public test suite never reads or requires private pictures.
test('local theme stills persist independently and follow a same-theme restore',async()=>{
 const fs=require('node:fs');
 const assets=path.resolve(__dirname,'../assets');
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  page.setDefaultTimeout(6000);
  const html=fs.readFileSync(path.join(assets,'index.html'),'utf8')
   .replace('<html ','<html data-persona-wallpapers="wallpapers/" ');
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!=='https://kotobloom.test')return route.abort();
   if(url.pathname==='/index.html')return route.fulfill({body:html,contentType:'text/html'});
   if(url.pathname.startsWith('/wallpapers/'))return route.fulfill({
    contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="20" height="30"/>'});
   const file=path.resolve(assets,'.'+url.pathname);
   if(!file.startsWith(assets+path.sep)||!fs.existsSync(file))return route.abort();
   return route.fulfill({path:file});
  });
  await page.goto('https://kotobloom.test/index.html');
  const home=async id=>{
   await page.evaluate(()=>nav('home'));
   const file=await page.locator('.wallpaper-portrait').evaluate(async el=>{
    const img=new Image();
    img.src=getComputedStyle(el).backgroundImage.slice(5,-2);
    await img.decode();
    return new URL(img.src).pathname;
   });
   assert.equal(file,'/wallpapers/'+id+'.jpg');
  };
  await page.waitForSelector('body:not(.app-booting)');
  for(const [tape,ids] of Object.entries({
   p5r:['p5-time','p5-joker','p5-futaba','p5-makoto'],
   p3r:['p3-hero','p3-aigis','p3-party','p3-school']
  })){
   await page.evaluate(theme=>{updateLearning({tapeTheme:theme});applyAppearance()},tape);
   for(const [index,id] of ids.entries()){
    await page.evaluate(()=>nav('settings'));
    const button=page.locator('[data-wallpaper-index="'+index+'"]');
    await button.click();
    assert.equal(await button.getAttribute('aria-pressed'),'true');
    await home(id);
   }
  }
  await page.reload();
  await page.waitForSelector('body:not(.app-booting)');
  assert.deepEqual(await page.evaluate(()=>state.personaCovers),{p5r:3,p3r:3});
  await home('p3-school');
  await page.evaluate(()=>{state.personaCovers.p3r=1;applyAppearance()});
  assert.equal(await page.locator('body').getAttribute('data-wallpaper'),'p3-aigis');
  await page.evaluate(()=>{state.tapeTheme='studio';applyAppearance()});
  assert.equal(await page.locator('body').getAttribute('data-wallpaper'),null);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});
