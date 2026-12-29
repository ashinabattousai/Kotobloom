'use strict';
// Measure work attributable to the WebView. Native GL/Flutter timing is measured on Android.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const origin='https://appassets.androidplatform.net';
const mime={js:'application/javascript',css:'text/css',html:'text/html',json:'application/json',
 webp:'image/webp',svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',woff2:'font/woff2'};

async function openPhone(browser,theme,zip,viewport={width:360,height:800}){
 const page=await browser.newPage({viewport,hasTouch:true,isMobile:true,deviceScaleFactor:3});
 page.setDefaultTimeout(8000);
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route(/^https?:/,async handler=>{
  const url=new URL(handler.request().url());
  const name=decodeURIComponent(url.pathname.slice(1));
  const file=url.origin===origin&&zip?.file('assets/'+name);
  if(!file){errors.push('Unexpected URL: '+name);return handler.abort()}
  return handler.fulfill({body:await file.async('nodebuffer'),contentType:mime[name.split('.').at(-1)]||'application/octet-stream'});
 });
 await page.addInitScript(tape=>{
  window.panelCalls=[];window.sfxCalls=[];
  window.Android={
   startupInsets:()=>'[0,108,0,42,false]',startupTapeTheme:()=>tape,setTheme(){},
   loadSettings:()=>'{"providers":[],"active":""}',stopSpeech(){},musicCommand(){},
   hasEmbeddedRhine:()=>true,musicOnlineVersion:()=>4,setRhineIslandAllowed(){},rhineControl(){},
   setRhinePanel(top,dark){panelCalls.push([top,dark])},
   pickLocalBook(){},playThemeCue(key){sfxCalls.push(key)},
   themeCueSettings(name){return this[name+'Cues']??2},
   setThemeCueVolume(level){
    const key=document.body.dataset.tapeTheme+'Cues';
    this[key]=((this[key]??2)&~3)|level;
   },
   pickThemeCue(type){window.lastPicked=type},
   resetThemeCue(type){window.lastReset=type}
  };
 },theme);
 const source=process.env.KOTOBLOOM_ASSET_ROOT||path.join(__dirname,'../assets');
 await page.goto(zip?origin+'/index.html':pathToFileURL(path.resolve(source,'index.html')).href);
 await page.waitForSelector('body:not(.app-booting)');
 await page.evaluate(tape=>{
  state.tapeTheme=tape;state.theme='light';render();
  window.seenSpines=new WeakSet();
 },theme);
 assert.equal(await page.evaluate(()=>readingBooks.length),10,'Load the real Android starter shelf');
 await page.evaluate(()=>document.fonts.ready);
 await page.waitForTimeout(350);
 return {page,errors};
}

async function measure(page,id){
 await page.evaluate(()=>{
  panelCalls.length=0;
  window.sectionTiming=new Promise(done=>{
   document.querySelector('#app-sections').addEventListener('change',()=>{
    const start=performance.now();
    document.addEventListener('change',()=>{
     const sync=performance.now()-start;
     const cut=document.querySelector('.persona-cut')?.getAnimations()[0]?.effect.getComputedTiming().endTime||0;
     requestAnimationFrame(()=>requestAnimationFrame(()=>done({sync,paint:performance.now()-start,cut})));
    },{once:true});
   },{capture:true,once:true});
  });
 });
 await page.locator('label[for=section-'+id+']').tap();
 await page.waitForFunction(section=>document.body.dataset.section===section,id);
 const timing=await page.evaluate(()=>sectionTiming);
 await page.waitForTimeout(880);
 return page.evaluate(({sync,paint,cut})=>{
  const books=Array.from(document.querySelectorAll('.archive-volume'));
  const built=books.filter(el=>!seenSpines.has(el)).length;
  books.forEach(el=>seenSpines.add(el));
  const button=document.querySelector('.edition-actions button')?.getBoundingClientRect();
  const dock=document.querySelector('.archive-dock')?.getBoundingClientRect();
  return {syncMs:+sync.toFixed(1),nextFrameMs:+paint.toFixed(1),cutMs:cut,
   panelCalls:panelCalls.length,newVolumes:built,
   buttonClearance:button&&dock?Math.round(dock.top-button.bottom):null};
 },timing);
}

async function main(){
 const [source, ...themes]=process.argv.slice(2);
 const zip=source&&source!=='source'?await require('jszip').loadAsync(await fs.readFile(source)):null;
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  for(const theme of themes.length?themes:['studio','p3r','p5r']){
   const {page,errors}=await openPhone(browser,theme,zip);
   for(let pass=1;pass<=3;pass++)for(const route of ['music','books']){
    const timing=await measure(page,route);
    console.log(JSON.stringify({theme,route,pass,...timing}));
   }
   assert.deepEqual(errors,[]);
   await page.close();
  }
 }finally{await browser.close()}
}
module.exports={openPhone,measure};
if(require.main===module)main().catch(error=>{console.error(error);process.exitCode=1});
