'use strict';
// Offline Chromium comparison of the WebView assets in two local preview APKs.
// Requires Playwright and JSZip. Never connects to a device or starts Android.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');
const JSZip=require('jszip');
const origin='https://appassets.androidplatform.net';
const types={
 html:'text/html; charset=utf-8',js:'application/javascript; charset=utf-8',css:'text/css',
 json:'application/json',webp:'image/webp',svg:'image/svg+xml',woff2:'font/woff2',
 png:'image/png',jpg:'image/jpeg',mp4:'video/mp4',ogg:'audio/ogg'
};

async function mount(browser,zip){
 const page=await browser.newPage({viewport:{width:1120,height:800},hasTouch:true,isMobile:true,deviceScaleFactor:1});
 const errors=[];
 page.setDefaultTimeout(10000);
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  const file=url.origin===origin&&zip.file('assets/'+decodeURIComponent(url.pathname.slice(1)));
  if(!file){errors.push('Unavailable offline resource '+url.pathname);return route.abort()}
  await route.fulfill({contentType:types[path.extname(file.name).slice(1)]||'application/octet-stream',body:await file.async('nodebuffer')});
 });
 await page.addInitScript(()=>{
  window.Android={
   startupInsets:()=>'[0,0,0,0,0]',startupTapeTheme:()=>localStorage.getItem('bench-theme')||'studio',
   loadSettings:()=>'{"providers":[],"active":""}',hasEmbeddedRhine:()=>true,musicOnlineVersion:()=>4,
   stopSpeech(){},setTheme(){},musicCommand(){},setRhineIslandAllowed(){},rhineControl(){},setRhinePanel(){}
  };
 });
 await page.goto(origin+'/index.html');
 await page.waitForSelector('body:not(.app-booting)');
 await page.evaluate(()=>{
  state.tapeTheme='lotm';state.theme='dark';localStorage.setItem('bench-theme','lotm');applyAppearance();save();
 });
 await page.reload();
 await page.waitForSelector('body[data-tape-theme=lotm]:not(.app-booting) .lm-mast');
 await page.evaluate(()=>document.fonts.ready);
 // Match the displayed illustration without changing the app's random generator.
 const mini=page.locator('.lm-mast .lm-mini');
 for(let i=0;i<220&&await mini.getAttribute('data-i')!=='0';i++){
  await page.evaluate(()=>{nav('games');nav('home')});
 }
 assert.equal(await mini.getAttribute('data-i'),'0');
 await mini.locator('img').evaluate(img=>img.decode());
 await page.waitForTimeout(790);
 return {page,errors};
}

async function openCard(page){
 // Sample the largest gap between animation callbacks over the first 490 ms.
 // This includes the interval from the click to the first callback.
 await page.evaluate(()=>{
  window.openTiming=new Promise(resolve=>document.addEventListener('click',()=>{
   const start=performance.now();
   let last=start,peak=0;
   function sample(){
    const now=performance.now();
    peak=Math.max(peak,now-last);
    last=now;
    if(now-start<490)requestAnimationFrame(sample);
    else resolve(Number(peak.toFixed(1)));
   }
   requestAnimationFrame(sample);
  },{capture:true,once:true}));
 });
 await page.locator('#lotm .lm-mini[data-i="0"]').tap();
 await page.waitForSelector('#lotm .lm-card');
 return page.evaluate(()=>window.openTiming);
}

async function measure(zip){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--disable-background-networking']});
 try{
  const {page,errors}=await mount(browser,zip);
  await page.locator('#main [data-mystery=hall]').first().tap();
  await page.waitForTimeout(570);
  const first=await openCard(page);
  await page.locator('#lotm [data-mystery=back]').tap();
  await page.waitForTimeout(570);
  const repeat=await openCard(page);
  assert.deepEqual(errors,[]);
  return {first,repeat};
 }finally{await browser.close()}
}

async function main(){
 const files=process.argv.slice(2);
 assert.equal(files.length,2,'Provide the earlier and current APK paths');
 const packages=await Promise.all(files.map(async file=>JSZip.loadAsync(await fs.readFile(file))));
 const results=[[],[]];
 for(let round=0;round<5;round++){
  for(const i of round%2?[1,0]:[0,1])results[i].push(await measure(packages[i]));
 }
 for(const [i,rows] of results.entries()){
  const median=key=>rows.map(r=>r[key]).sort((a,b)=>a-b)[Math.floor(rows.length/2)];
  console.log(JSON.stringify({apk:path.basename(files[i]),maxGapMs:rows,medianMs:{first:median('first'),repeat:median('repeat')}}));
 }
}
main().catch(error=>{console.error(error);process.exitCode=1});
