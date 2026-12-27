'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

const root=path.resolve(__dirname,'../..');
const films=['en-travel','ja-culture'];
const inputs=films.flatMap(name=>['mp4','png'].map(ext=>'preview-media/'+name+'.'+ext));
const ready=inputs.every(file=>fs.existsSync(path.join(root,'inputs',file)));

test('Android sample entry follows the installed examples, theme and current brightness',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
 page.setDefaultTimeout(6000);
 await page.goto(pathToFileURL(path.join(root,'app/assets/index.html')).href);
 await page.waitForSelector('body:not(.app-booting)');
 await page.evaluate(()=>{
  window.Android={previewMediaExamples:(...args)=>window.exampleRequest=args};
  state.tapeTheme='p5r';
  applyAppearance();
  nav('settings');
 });
 const entry=page.locator('#theme-active-preview .media-examples');
 assert.equal(await entry.count(),0,'no samples packaged');
 await page.evaluate(()=>document.documentElement.setAttribute('data-has-examples',''));
 for(const theme of ['p5r','p3r']){
  await page.evaluate(id=>{
   state.tapeTheme=id;
   state.theme=id==='p5r'?'light':'dark';
   applyAppearance();
   nav('settings');
  },theme);
  assert.equal(await page.locator('[data-wallpaper-index]').count(),0);
  await entry.click();
  assert.deepEqual(await page.evaluate(()=>window.exampleRequest),[theme,theme==='p3r']);
 }
 await page.evaluate(()=>{state.tapeTheme='studio';applyAppearance();nav('settings')});
 assert.equal(await entry.count(),0,'ordinary themes have no sample entry');
});

test('standalone Persona media preview plays local samples and pauses when leaving', {
 skip:ready?false:'Generate optional media samples with node app/scripts/persona-preview/render.cjs'
},async t=>{
 const html=path.join(os.tmpdir(),'kotobloom-media-'+randomUUID()+'.html');
 t.after(()=>fs.rmSync(html,{force:true}));
 execFileSync(process.execPath,[path.join(root,'app/scripts/preview_persona.cjs'),html,
  '--media-examples'],{cwd:root});
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 t.after(()=>browser.close());
 for(const theme of ['p5r','p3r']){
  const page=await browser.newPage({viewport:{width:1180,height:860}});
  const errors=[],remote=[];
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(/^https?:/,route=>{
   remote.push(route.request().url());
   return route.abort();
  });
  try{
   await page.goto(pathToFileURL(html).href);
   await page.locator('iframe').waitFor();
   const app=page.mainFrame().childFrames()[0];
   await page.locator('[data-tape="'+theme+'"]').click();
   await app.locator('body[data-tape-theme="'+theme+'"] .persona-piece').waitFor();
   assert.equal(await app.locator('[data-persona-wallpapers],.wallpaper-portrait').count(),0);
   await page.locator('#samples').click();
   const rows=app.locator('.record-entry-main');
   await rows.first().waitFor();
   const tracks=await rows.evaluateAll(els=>els.map(el=>el.dataset.recordId));
   assert.equal(tracks.length,6);
   assert.equal(new Set(tracks).size,6);

   // Require time to advance for every recording, not just a selected row.
   await rows.first().click();
   for(const [index,id] of tracks.entries()){
    if(index)await app.locator('.record-controls [data-record-action=next]').click();
    await app.waitForFunction(id=>recordRoom.track===id&&recordRoom.speed&&
     recordRoom.at>100&&recordRoom.lines.length>0,id);
   }
   await app.locator('#header [data-value=theater]').click();
   await app.waitForFunction(()=>route==='theater'&&!recordRoom.speed);
   assert.equal(await app.locator('.persona-cut strong').textContent(),'CINEMA');
   await app.locator('.room-nav [data-room-view=screen]').click();
   assert.equal(await app.locator('.room-nav [aria-current=page]').getAttribute('data-room-view'),'library');
   const cards=app.locator('.sample-film');
   await cards.first().waitFor();
   assert.equal(await cards.count(),films.length);
   for(const [index,id] of films.entries()){
    await cards.nth(index).click();
    await app.waitForFunction(id=>theater.active?.id===id&&theater.ready,id);
    await app.locator('[data-theater-action=toggle]').click();
    await app.waitForFunction(()=>theater.playing&&theater.video.currentTime>.15);
    const cues=app.locator('#theater-transcript .theater-cue');
    assert.equal(await cues.count(),4);
    await cues.nth(1).locator('[data-theater-action=cue]').click();
    await app.waitForFunction(()=>{
     const line=theater.main[1],ms=theater.video.currentTime*1000;
     return ms>=line.start&&ms<line.end&&currentTheaterCue()===1&&
      document.querySelector('#theater-overlay .theater-primary')?.textContent===line.text&&
      document.querySelector('#theater-overlay .theater-secondary')?.textContent===line.translation;
    });
    if(index===films.length-1)await app.locator('#header [data-value=music]').click();
    else await app.locator('.room-nav [data-room-view=library]').click();
    await app.waitForFunction(()=>theater.video.paused&&!theater.playing);
   }
   assert.equal(await app.locator('.persona-cut strong').textContent(),'MUSIC');
   assert.equal(await app.locator('.persona-cut').getAttribute('data-kind'),theme==='p5r'?'press':'tide');
   assert.deepEqual(errors,[],theme+' page errors');
   assert.deepEqual(remote,[],theme+' remote requests');
  }finally{await page.close()}
 }
});
