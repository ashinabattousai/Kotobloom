'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:1120,height:800},reducedMotion:'no-preference'});
  page.setDefaultTimeout(5000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  await page.evaluate(()=>{
   const ids=Array.from({length:10},()=> 'ln-'+crypto.randomUUID());
   state.localBooks=Array.from({length:9},(_,i)=>({id:'local-'+i,title:'本'+i,author:'著者',pages:5}));
   state.onlineBooks=ids;
   state.onlineBookInfo=Object.fromEntries(ids.map((id,i)=>[id,novelMetadata({
    web:true,official:true,id,bid:'b7-'+i,title:'网文'+i,author:'乙',provider:'b7',chapters:[{title:'首章'}]
   })]));
   nav('books');
  });
  const geometry=()=>page.evaluate(async()=>{
   await document.fonts.ready;
   await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
   return ['.archive-stage','.archive-volume','.archive-volume-cover','.shelf-jacket','.archive-dock'].map(selector=>{
   const el=document.querySelector(selector),{x,y,width,height}=el.getBoundingClientRect();
   return [el.className,...[x,y,width,height].map(Math.round)];
   });
  });
  const light=await geometry();
  await page.locator('[data-channel=web]').click();
  assert.deepEqual(await geometry(),light);
  assert.equal(await page.locator('.shelf-tile').count(),10);
  assert.match(await page.locator('.archive-caption').innerText(),/网文0/);
  await page.locator('[data-action=book-archive-step][data-value="1"]').click();
  await page.waitForFunction(()=>!activeArchive.motion&&activeArchive.position===1);
  await page.locator('[data-channel=light]').click();
  assert.equal(await page.locator('.shelf-tile').filter({hasText:'网文'}).count(),0);
  await page.locator('[data-channel=web]').click();
  assert.match(await page.locator('.archive-caption').innerText(),/网文1/);
  await page.locator('[data-channel=light]').click();
  await page.evaluate(async()=>{
   const canvas=document.createElement('canvas');
   canvas.width=128;canvas.height=128;canvas.getContext('2d').fillRect(0,0,128,128);
   await webStore('reader-wall',canvas.toDataURL());
   state.readerPrefs=cleanReaderPrefs({wallpaper:true,opacity:32,effect:'paper',mode:'page'});
   await openBook(null,findReadingBook('work-handoff'));
  });
  await page.waitForFunction(()=>document.querySelector('.reader-wall')?.style.backgroundImage.includes('data:image'));
  assert.deepEqual(await page.evaluate(()=>{
   const wall=document.querySelector('.reader-wall');
   return [getComputedStyle(wall).opacity,wall.getAnimations().length];
  }),['0.32',0]);
  await page.evaluate(()=>window.readerTurn(1));
  assert.equal(await page.evaluate(()=>document.querySelector('.book-prose').getAnimations().some(a=>a.effect.getKeyframes().some(k=>k.transform?.includes('rotateY')))),false);
  assert.equal(await page.evaluate(()=>{
   closeBook();
   return document.querySelector('.reading-library').getAnimations().length;
  }),0,'fixed tablet rail must not inherit a transformed containing block');
  await page.evaluate(async()=>{
   state.readerPrefs=cleanReaderPrefs({paper:''});
   await openBook(null,findReadingBook('work-handoff'));
   bookReaderAppearance();
   readerSettingsPage('方案');
  });
  assert.equal(await page.locator('#reader-transfer-box').isVisible(),false);
  await page.locator('[data-reader-do=paste]').click();
  for(const width of [390,1120]){
   await page.setViewportSize({width,height:800});
   for(const theme of ['light','dark']){
    const colors=new Set();
    for(const tape of ['studio','clubroom','after-school','original']){
     const [color,overflow]=await page.evaluate(([theme,tape])=>{
      state.theme=theme;state.tapeTheme=tape;applyAppearance();
      const panel=document.querySelector('#reader-settings');
      return [getComputedStyle(document.querySelector('#reader-json')).backgroundColor,panel.scrollWidth-panel.clientWidth];
     },[theme,tape]);
     assert.equal(overflow,0);
     colors.add(color);
    }
    assert.equal(colors.size,4,'Follow-paper transfer controls must match the four app themes');
   }
  }
  await page.fill('#reader-json',JSON.stringify({effect:'slide',opacity:43}));
  await page.locator('[data-reader-do=import]').click();
  assert.deepEqual(await page.evaluate(()=>[state.readerPrefs.effect,state.readerPrefs.opacity]),['slide',43]);
  assert.deepEqual(errors,[]);
  console.log('PASS matching shelf geometry, channel selection, anchored dock and wallpaper');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
