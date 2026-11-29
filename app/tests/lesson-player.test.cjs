
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async ()=>{
  const browser = await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try {
    const page = await browser.newPage({viewport:{width:1280,height:800}});
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      window.calls = [];
      window.Android = {
        loadSettings:()=>JSON.stringify({active:'',providers:[]}),
        stopSpeech(){calls.push({type:'stop'});},
        speakTracked(text,lang,speed,token){calls.push({type:'speech',text,lang,speed,token});},
        playLessonTake(id,token){calls.push({type:'take',id,token});},
        hasSavedLessonTake(id){return id==='lesson-ja-work-1';}
      };
    });
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
    const action=(a,v)=>page.locator(`[data-action="${a}"]${v?`[data-value="${v}"]`:''}`).first();
    const call = ()=>page.evaluate(()=>calls.at(-1));
    const player = page.locator('#lesson-player');
    const caption = page.locator('#lesson-player-caption');
    const playerDetails = page.locator('#lesson-player-details');
    const emit = (name,value)=>page.evaluate(([name,value])=>NativeEvent(name,value),[name,value]);
    const click = (a,v)=>action(a,v).click();
    const setViewport = (width,height)=>page.setViewportSize({width,height});
    const verifyGeometry = async()=>{
      const playerRect = await player.boundingBox();
      const dockRect = await page.locator('.glass-dock').boundingBox();
      const {width,height} = page.viewportSize();
      assert.ok(playerRect.x>=0 && playerRect.y>=0 && playerRect.x+playerRect.width<=width+1 && playerRect.y+playerRect.height<=height+1);
      if (dockRect) assert.ok(playerRect.y+playerRect.height<dockRect.y+1 || playerRect.x>=dockRect.x+dockRect.width-1);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    };

    await click('nav','listen');
    await click('lesson','ja-work');
    await click('lesson-mode','shadow');
    await click('play-lesson-line');
    const first = await call();
    assert.match(first.text,/提案/);
    await emit('audioStarted',first.token);
    await page.locator('.dock-search').click();
    await page.locator('#lookup-input').fill('担当者');
    await page.locator('#lookup-input').press('Enter');
    assert.deepEqual(await call(),first,'Looking up a word preserves the current audio call');
    assert.match(await caption.innerText(),/第 1 句.*播放中/);

    await click('lesson-player-toggle');
    assert.equal(await playerDetails.isVisible(),true);
    await verifyGeometry();
    if (process.env.KOTOBLOOM_QA_OUT) {
      await page.screenshot({path:path.join(process.env.KOTOBLOOM_QA_OUT,'lookup-player-tablet.png'),animations:'disabled'});
    }
    await click('lesson-player-next');
    const second = await call();
    assert.match(second.text,/担当者を増やす/);
    await emit('audioEnded',first.token);
    assert.match(await caption.innerText(),/第 2 句.*准备中/);
    await emit('audioStarted',second.token);
    await emit('audioEnded',second.token);
    assert.match(await caption.innerText(),/第 2 句.*已播完/);
    await click('lesson-player-compare');
    const demo = await call();
    assert.match(demo.text,/担当者を増やす/);
    await emit('audioEnded',demo.token);
    const take = await call();
    assert.equal(take.id,'lesson-ja-work-1');
    await emit('audioStarted',take.token);
    assert.match(await caption.innerText(),/我的录音.*播放中/);

    await setViewport(320,640);
    await verifyGeometry();
    await page.evaluate(()=>{
      document.body.classList.add('keyboard-open');
      window.dispatchEvent(new Event('resize'));
    });
    await setViewport(320,375);
    assert.equal(await playerDetails.isVisible(),false);
    assert.deepEqual(await call(),take);
    assert.equal(await player.isVisible(),false);
    await setViewport(320,280);
    assert.equal(await player.isVisible(),false);
    await page.evaluate(()=>document.body.classList.remove('keyboard-open'));
    await setViewport(390,830);
    await click('lesson-player-toggle');
    await click('lesson-player-return');
    assert.match(await page.locator('.shadow-current').innerText(),/担当者を増やす/);
    assert.deepEqual(await call(),take,'Returning to the original sentence does not restart audio');
    await emit('audioSuspended','');
    assert.equal(await player.isVisible(),false);

    await click('play-lesson-line');
    const failure = await call();
    await emit('audioError',{token:failure.token,error:'测试失败'});
    assert.match(await caption.innerText(),/未能播放/);
    await click('lesson-player-toggle');
    await click('lesson-player-replay');
    assert.notEqual((await call()).token,failure.token);
    await page.keyboard.press('Escape');
    assert.equal(await playerDetails.isVisible(),false);
    await click('lesson-player-stop');
    assert.equal(await player.isVisible(),false);
    assert.deepEqual(errors,[]);
    console.log('PASS: playback continuity and source return, stable line selection, stale events, A/B audio bridge, replay after failure and compact IME geometry');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1});
