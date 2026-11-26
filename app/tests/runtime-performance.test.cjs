'use strict';

const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium}=require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const page=await browser.newPage({viewport:{width:390,height:820}});
    const files=[];
    page.on('request',request=>files.push(new URL(request.url()).pathname.split('/').at(-1)));
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
    await page.locator('.welcome-strip').waitFor();
    assert.equal(files.includes('pitch-accent-data.js'),false,'Do not load pitch data to open the home screen');

    await page.locator('.dock-search').click();
    await page.locator('.lookup-empty').waitFor();
    assert.equal(await page.locator('#lookup-input').evaluate(node=>node===document.activeElement),true);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(files.includes('library-data.js'),false,'Focusing an empty lookup must leave time for the keyboard');

    await page.locator('#lookup-input').fill('abandon');
    await page.locator('.lookup-word-list .compact-word').first().waitFor();
    assert.equal(files.filter(name=>name==='library-data.js').length,1);
    assert.equal(await page.locator('#lookup-input').evaluate(node=>node===document.activeElement),true,'Loading results preserves focus');

    await page.evaluate(()=>nav('accent'));
    await page.locator('.accent-result').first().waitFor();
    assert.equal(files.filter(name=>name==='pitch-accent-data.js').length,1);
    await page.locator('#accent-query').fill('橋');
    await page.locator('.accent-result').filter({hasText:'橋'}).first().waitFor();

    const changes=await page.evaluate(()=>{
      const root=document.documentElement;
      let windowResize=0,viewportChanges=0;
      addEventListener('resize',()=>{windowResize++;});
      addEventListener('app-insets-change',()=>{viewportChanges++;});
      window.applyAppInsets(6,48,12,20,false);
      const afterFirst=viewportChanges;
      window.applyAppInsets(6,48,12,20,false);
      return {windowResize,afterFirst,viewportChanges,top:root.style.getPropertyValue('--safe-top')};
    });
    assert.deepEqual(changes,{windowResize:0,afterFirst:1,viewportChanges:1,top:'48px'});
    console.log('PASS startup payloads, lookup focus and deduped inset updates');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
