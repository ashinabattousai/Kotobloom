'use strict';

const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const {chromium} = require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try {
    const page=await browser.newPage({viewport:{width:390,height:720},colorScheme:'dark'});
    let resumeApp;
    const delayedApp=new Promise(resolve=>{resumeApp=resolve;});
    await page.route('**/app.js',async route=>{await delayedApp;await route.continue();});
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href,{waitUntil:'commit'});
    await page.locator('.dock-search').waitFor({state:'attached'});
    try {
      assert.equal(await page.locator('.dock-search').isVisible(),false,'The dock must remain hidden until the first full app render');
    } finally {
      resumeApp();
    }
    await page.locator('.welcome-strip').waitFor();
    assert.equal(await page.locator('.dock-search').isVisible(),true);
    assert.equal(await page.evaluate(()=>document.body.dataset.theme),'dark');
    console.log('PASS cold start hides partial controls and reveals the initial themed view');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
