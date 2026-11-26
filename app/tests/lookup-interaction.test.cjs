'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    let resume;
    const delayed = new Promise(resolve => { resume = resolve; });
    let attempts = 0;
    await page.route('**/lexicon.js', async request => {
      if (++attempts === 1) {
        await delayed;
        return request.abort();
      }
      return request.continue();
    });
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
    await page.locator('.header-search').click();
    const input = page.locator('#lookup-input');
    try {
      assert.equal(await input.count(),1,'Lookup can accept input while the dictionary is loading');
      await input.fill('abandon');
      await input.press('Enter');
      await page.locator('#lookup-results [role=status]').waitFor();
    } finally {
      resume();
    }
    const retry = page.getByRole('button',{name:'重试',exact:true});
    await retry.waitFor();
    await input.fill('ありがとう');
    await input.press('Enter');
    await retry.click();
    await page.locator('.compact-word').first().waitFor();
    assert.equal(await input.inputValue(),'ありがとう');
    assert.equal(await page.locator('#lookup-results h2').textContent(),'ありがとう');
    const original = await input.elementHandle();
    await page.locator('[data-action=lookup-filter][data-value=ja]').click();
    assert.equal(await original.evaluate(node => node === document.querySelector('#lookup-input')),true);
    await page.locator('[data-action=lookup-clear]').click();
    await page.locator('[data-action=lookup-history][data-value=abandon]').last().click();
    assert.equal(await original.evaluate(node => node === document.querySelector('#lookup-input')),true);
    assert.equal(await input.inputValue(),'abandon');
    assert.equal(await page.locator('[data-action=lookup-filter][aria-pressed=true]').getAttribute('data-value'),'all');
    await page.reload();
    let releaseNavigation;
    const holdNavigation = new Promise(resolve => { releaseNavigation = resolve; });
    await page.route('**/lexicon.js', async request => {
      await holdNavigation;
      return request.continue();
    });
    await page.locator('.header-search').click();
    await input.fill('abandon');
    await input.press('Enter');
    await page.locator('[data-action=app-back]').click();
    releaseNavigation();
    await page.waitForFunction(() => lookupResourcesReady);
    assert.equal(await page.locator('.welcome-strip').count(),1,'Completing an old lookup must preserve the destination');
    assert.deepEqual(errors,[]);
    console.log('PASS immediate lookup, delayed dictionary, retry with latest query and stable form on history, filter and clear');
  } finally {
    await browser.close();
  }
})().catch(error => {console.error(error);process.exitCode=1;});
