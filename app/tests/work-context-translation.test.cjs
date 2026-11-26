const {clickAction}=require('./disclosures.cjs');

'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async ()=>{
  const browser = await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try {
    const page = await browser.newPage({viewport:{width:390,height:840}});
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    const entry = pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href;
    const click = (a,v)=>clickAction(page.locator(`[data-action="${a}"]${v?`[data-value="${v}"]`:''}`).first());
    const choose = async (name,label)=>{
      await page.locator('#typing-'+name+' + .choice-trigger').click();
      await page.locator('#choice-sheet').getByRole('button',{name:label,exact:true}).click();
    };
    await page.clock.setFixedTime(new Date(2026,10,20,11));
    await page.goto(entry);
    await click('nav','work');
    await click('work-read','work-docs-p01');
    const id = 'workctx-work-docs-p01~work-docs-w02-ja';
    assert.match(await page.locator('.work-context-terms').innerText(),/最新版/);
    await click('work-save-context',id);
    assert.equal(await page.locator('[data-action=work-save-context]').getAttribute('aria-pressed'),'true');
    await page.reload();
    await click('library-tab','saved');
    assert.match(await page.locator('[data-action=open-work-context]').innerText(),/最新版の資料はどちらにありますか/);
    await page.clock.setFixedTime(new Date(2026,10,21,11));
    await click('nav','home');
    await click('due-review');
    assert.match(await page.locator('.book-context-review blockquote').innerText(),/最新版の資料はどちらにありますか/);
    await click('reveal');
    assert.match(await page.locator('.book-context-meaning').innerText(),/latest version/);
    await click('open-work-context',id);
    assert.match(await page.locator('.reading-panel').first().innerText(),/最新版の資料はどちらにありますか/);
    assert.equal(await page.locator('[data-action=work-save-context][aria-pressed=true]').count(),1);
    await click('reader-back');
    assert.match(await page.locator('.book-context-meaning').innerText(),/latest version/);
    await click('rate','good');

    await click('nav','listen');
    await click('nav','typing');
    assert.equal(await page.locator('.typing-config').evaluate(element=>element.open),false);
    const start = await page.locator('[data-action=typing-start]').boundingBox();
    assert.ok(start.y+start.height<500);
    await page.locator('.typing-config summary').click();
    await choose('language','日语');
    await choose('mode','开放翻译 · 对照后自行评估');
    await choose('size','5 项');
    assert.match(await page.locator('#typing-setup-summary').innerText(),/日常短句 · 日语 · 开放翻译 · 5 项/);
    await page.reload();
    await click('nav','listen');
    await click('nav','typing');
    assert.equal(await page.locator('.typing-config').evaluate(element=>element.open),false);
    assert.match(await page.locator('#typing-setup-summary').innerText(),/日语 · 开放翻译 · 5 项/);
    await click('typing-start');
    const prior = await page.evaluate(()=>JSON.stringify(state.typingStats));
    const forms = ['おはよう。','こんばんは。','どうもありがとうございます。','さようなら。','おつかれさまです。'];
    for(const [index,form] of forms.entries()){
      await page.locator('#typing-input').fill(form);
      await page.getByRole('button',{name:'看参考表达',exact:true}).click();
      assert.equal(await page.locator('#typing-input').inputValue(),form);
      assert.equal(await page.locator('.open-translation-reference h2').innerText(),'参考表达');
      if(index===0){
        for(const width of [320,1280]){
          await page.setViewportSize({width,height:840});
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        }
        if(process.env.KOTOBLOOM_QA_OUT)await page.screenshot({path:path.join(process.env.KOTOBLOOM_QA_OUT,'open-translation.png'),animations:'disabled'});
      }
      await click('translation-rate',index===0?'again':'good');
    }
    assert.match(await page.locator('.finish-summary').innerText(),/自评能表达\s+4\s*\/\s*5/);
    assert.equal(await page.evaluate(()=>JSON.stringify(state.typingStats)),prior);
    await click('typing-retry');
    assert.match(await page.locator('.open-translation').innerText(),/看参考表达/);
    assert.deepEqual(errors,[]);
    console.log('PASS: contextual work vocabulary, next-day source and return, collapsed/persisted setup, free translation with separate self-assessment and retry');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1});
