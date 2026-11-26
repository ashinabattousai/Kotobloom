const {clickAction}=require('./disclosures.cjs');
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try {
    const page = await browser.newPage({viewport:{width:390,height:820}});
    const errors = [];
    page.on('pageerror', error=>errors.push(error.message));
    await page.addInitScript(()=>{
      window.Android = {
        loadSettings:()=>JSON.stringify({providers:[],active:''}),
        stopSpeech(){},
        startLessonTake(token){NativeEvent('lessonRecording',{token,status:'started'});},
        finishLessonTake(token){NativeEvent('lessonRecording',{token,status:'ready'});},
        keepLessonTake(token,id){sessionStorage.setItem(id,token);return true;},
        hasSavedLessonTake(id){return !!sessionStorage.getItem(id);},
        deleteSavedLessonTake(id){sessionStorage.removeItem(id);return true;},
        playLessonTake(id,token){window.playedId=id;NativeEvent('audioStarted',token);},
        speakTracked(text,lang,speed,token){window.spokenText=text;NativeEvent('audioStarted',token);NativeEvent('audioEnded',token);}
      };
    });
    await page.clock.setFixedTime(new Date(2026,10,20,10));
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
    const click = (action,value) => clickAction(page.locator(`[data-action="${action}"]${value?`[data-value="${value}"]`:''}`).first());
    const id = 'lesson-ja-work-1';
    const phrase = /担当者を増やす/;
    await click('nav','listen');
    await click('lesson','ja-work');
    await click('lesson-mode','shadow');
    await click('lesson-line','1');
    await click('start-lesson-take');
    await click('finish-lesson-take');
    await click('keep-lesson-take');
    await click('save-lesson-sentence',id);
    assert.equal(await page.locator('[data-action=save-lesson-sentence]').getAttribute('aria-pressed'),'true');

    await page.reload();
    assert.match(await page.locator('[data-action=due-review]').innerText(),/已清空/);
    await click('library-tab','saved');
    assert.match(await page.locator('[data-action=open-lesson-source]').innerText(),phrase);
    await click('open-lesson-source',id);
    assert.match(await page.locator('.shadow-current').innerText(),phrase);
    await click('play-saved-lesson-audio',id);
    assert.equal(await page.evaluate(()=>window.playedId),id);
    await click('lessons');
    assert.equal(await page.locator('[data-action=open-lesson-source]').count(),1);

    await page.clock.setFixedTime(new Date(2026,10,21,10));
    await click('nav','home');
    assert.match(await page.locator('[data-action=due-review]').innerText(),/1 项/);
    await click('due-review');
    assert.doesNotMatch(await page.locator('.sentence-review').innerText(),phrase);
    await click('speak-word',id);
    assert.match(await page.evaluate(()=>window.spokenText),phrase);
    await click('play-saved-lesson-audio',id);
    assert.equal(await page.evaluate(()=>window.playedId),id);
    await click('reveal');
    assert.match(await page.locator('.sentence-review').innerText(),phrase);
    for (const width of [320,1280]) {
      await page.setViewportSize({width,height:800});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if (process.env.KOTOBLOOM_QA_OUT) {
        await page.screenshot({path:path.join(process.env.KOTOBLOOM_QA_OUT,`sentence-review-${width}.png`),animations:'disabled'});
      }
    }
    await click('open-lesson-source',id);
    await click('lessons');
    assert.match(await page.locator('.sentence-review').innerText(),phrase);
    await click('rate','good');
    await click('nav','home');
    assert.match(await page.locator('[data-action=due-review]').innerText(),/已清空/);
    await click('library-tab','saved');
    await click('open-lesson-source',id);
    await click('delete-saved-lesson-audio',id);
    await page.getByRole('button',{name:'确认',exact:true}).click();
    assert.equal(await page.locator('[data-action=play-saved-lesson-audio]').count(),0);
    await click('save-lesson-sentence',id);
    await click('lessons');
    assert.equal(await page.locator('[data-action=open-lesson-source]').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS: next-day saved sentence review, session reload, audio bridge, source round trip, rating, deletion and 320/1280 layouts');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1});
