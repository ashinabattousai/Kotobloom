
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {pathToFileURL} = require('node:url');
const {chromium} = require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async ()=>{
  const browser = await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try {
    const page = await browser.newPage({viewport:{width:1280,height:850}});
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    const entry = pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href;
    await page.clock.setFixedTime(new Date(2026,10,20,11));
    await page.goto(entry);
    const click = (action,value) => page.locator(`[data-action="${action}"]${value?`[data-value="${value}"]`:''}`).first().click();
    const choose = async (filter,label)=>{
      await page.locator(`#lesson-${filter}-filter + .choice-trigger`).click();
      await page.locator('#choice-sheet').getByRole('button',{name:label,exact:true}).click();
    };
    const lessonCount = () => page.locator('#lesson-results [data-action=lesson]').count();
    const saveShot = name => process.env.KOTOBLOOM_QA_OUT? page.screenshot({
      path:path.join(process.env.KOTOBLOOM_QA_OUT,name+'.png'),animations:'disabled'
    }):null;

    await click('nav','words');
    await click('practice-materials');
    assert.equal(await lessonCount(),10);
    assert.equal(await page.locator('[data-action=lesson-pack][data-value=work-ja]').getAttribute('aria-pressed'),'true');
    await choose('feature','有重点读音');
    assert.equal(await lessonCount(),10);
    await click('lesson-pack','work-en');
    assert.equal(await lessonCount(),0);
    await click('reset-lesson-filters');
    assert.equal(await lessonCount(),5);
    await choose('feature','有日语对应表达');
    assert.equal(await lessonCount(),5);
    await click('lesson','pack-work-en-status');
    await click('transcript');
    await click('translation');
    assert.match(await page.locator('.pack-transcript').innerText(),/最後にもう一度確認しています/);
    assert.match(await page.locator('.pack-transcript').innerText(),/你[\s\S]*同事/);
    await page.locator('.pack-prompt summary').click();
    assert.match(await page.locator('.pack-prompt details p').innerText(),/仍需要作决定/);
    await click('lesson-mode','shadow');
    assert.match(await page.locator('.shadow-current').innerText(),/The draft is ready\. I am doing one last check/);
    await page.locator('.pack-turn-notes summary').click();
    assert.match(await page.locator('.pack-turn-notes').innerText(),/初稿已经好了/);
    await page.evaluate(()=>window.scrollTo(0,0));
    await saveShot('pack-shadow-wide');
    await click('save-lesson-sentence','lesson-pack-work-en-status-0');
    await page.setViewportSize({width:320,height:660});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await click('lessons');
    await choose('feature','全部材料');
    await click('lesson-pack','daily-ja');
    assert.equal(await lessonCount(),10);
    await choose('audio','内置合成音频');
    assert.equal(await lessonCount(),0);
    await click('lesson-pack','classic');
    assert.equal(await lessonCount(),12);
    await page.setViewportSize({width:390,height:900});
    await page.evaluate(()=>window.scrollTo(0,0));
    await saveShot('pack-filter-phone');

    const bundled = await page.evaluate(()=>[...bundledLessonIds]);
    for(const id of bundled){
      const body = fs.readFileSync(path.resolve(__dirname,'../assets/lesson-audio',id+'.ogg'));
      assert.equal(body.subarray(0,4).toString(),'OggS',id);
    }
    await page.context().setOffline(true);
    await click('lesson','ja-work');
    await click('slow-lesson');
    await page.waitForFunction(()=>browserAudio?.currentTime>0);
    assert.equal(await page.evaluate(()=>browserAudio.playbackRate),.8);
    assert.match(await page.locator('#lesson-player-caption').innerText(),/内置合成音频.*播放中/);
    await page.evaluate(()=>window.offlineClip=browserAudio);
    const beforeLookup = await page.evaluate(()=>browserAudio.currentTime);
    await page.locator('.dock-search').click();
    await page.locator('#lookup-input').fill('担当者');
    await page.waitForFunction(time=>browserAudio===window.offlineClip && browserAudio.currentTime>time,beforeLookup);
    await page.locator('#lesson-player [data-action=lesson-player-stop]').click();
    await page.waitForFunction(()=>!browserAudio);
    await page.context().setOffline(false);

    await page.reload();
    await page.clock.setFixedTime(new Date(2026,10,21,11));
    await click('due-review');
    await click('reveal');
    assert.match(await page.locator('.sentence-review').innerText(),/The draft is ready/);
    await click('open-lesson-source','lesson-pack-work-en-status-0');
    assert.match(await page.locator('.shadow-current').innerText(),/one last check/);
    assert.deepEqual(errors,[]);
    console.log('PASS: 10/10/5 dialogues, pack navigation and filters, bilingual turns, comprehension and next-day review, all 12 audio assets and actual offline Chromium playback at 0.8×');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1});
