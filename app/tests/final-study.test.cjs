'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const Core = require('../assets/core.js');

(async () => {
  const old = {version:1,lang:'ja',custom:[],progress:{known:{due:100,step:1,reviews:1}}};
  assert.deepEqual(Core.validateImport(old).skillProgress, Core.emptySkillProgress());
  old.skillProgress = JSON.parse('{"listen":{"__proto__":{"due":0,"step":0,"attempts":1,"reviews":0},"bad":{"due":-1,"step":0,"attempts":1,"reviews":0}},"read":{}}');
  assert.deepEqual(Core.validateImport(old).skillProgress, Core.emptySkillProgress());

  const browser = await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try {
    const page = await browser.newPage({viewport:{width:1280,height:880}});
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(base => {
      if (!localStorage.getItem('kotobloom.learning')) localStorage.setItem('kotobloom.learning',JSON.stringify(base));
      window.Android = {
        loadSettings:()=>JSON.stringify({active:'',providers:[]}),
        stopSpeech(){},
        speakTracked(_text,_lang,_speed,token){window.testSpeechToken=token;},
        startLessonTake(token){window.testRecordToken=token; NativeEvent('lessonRecording',{token,status:'started'});},
        finishLessonTake(token){NativeEvent('lessonRecording',{token,status:'ready'});},
        cancelLessonTake(){},
        openExternal(url){window.testExternal=url;}
      };
    },old);
    await page.clock.setFixedTime(new Date(2026,10,20,10));
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
    await page.context().setOffline(true);
    const click = (action,value)=>page.locator(`[data-action="${action}"]${value?`[data-value="${value}"]`:''}`).first().click();
    const learning = ()=>page.evaluate(()=>JSON.parse(localStorage.getItem('kotobloom.learning')));
    const token = ()=>page.evaluate(()=>testSpeechToken);
    const emit = (signal,value)=>page.evaluate(([signal,value])=>NativeEvent(signal,value),[signal,value]);
    const geometry = ()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);

    await click('nav','listen');
    await click('nav','accent');
    await page.locator('.accent-result').first().waitFor();
    assert.equal(await page.locator('.accent-result').count(),5);
    const query = page.locator('#accent-query');
    await query.fill('ハシ');
    for (const [word,code,tail] of [['橋',2,'低'],['箸',1,'低'],['端',0,'高']]) {
      const card = page.locator('.accent-result').filter({has:page.getByRole('heading',{name:word+' はし',exact:true})});
      assert.match(await card.locator('figcaption').innerText(),new RegExp('型 '+code));
      assert.match(await card.getByRole('img').getAttribute('aria-label'),new RegExp('助词 '+tail+'$'));
    }
    assert.deepEqual(await page.evaluate(()=>accentMorae('ちょっとスーパー')),['ちょ','っ','と','す','ー','ぱ','ー']);
    await page.setViewportSize({width:320,height:700});
    assert.ok(await geometry());
    await query.fill('唯一の未登録サンプル');
    assert.match(await page.locator('#accent-results').innerText(),/没有匹配/);
    await click('accent-ojad');
    assert.match(await page.evaluate(()=>testExternal),/u-tokyo\.ac\.jp/);

    await page.evaluate(()=>{wordDialog('missing');dialog(wordAccent({lang:'ja',word:'橋',reading:'はし'}));});
    assert.match(await page.locator('#modal .accent-figure').innerText(),/尾高型 2/);
    assert.equal(await page.evaluate(()=>wordAccent({lang:'ja',word:'橋',reading:'ばし'})),'');
    await click('close');
    await page.evaluate(()=>window.appBack());

    await click('nav','skill-review');
    assert.match(await page.locator('.study-detail').innerText(),/完整听完/);
    await click('nav','listen');
    await click('lesson','ja-work');
    await click('lesson-mode','shadow');
    const id = 'lesson-ja-work-0';
    await click('play-lesson-line');
    const canceled = await token();
    await click('play-lesson-line');
    const active = await token();
    await emit('audioEnded',canceled);
    assert.deepEqual((await learning()).skillProgress.listen,{});
    await emit('audioEnded',active);
    await emit('audioEnded',active);
    assert.equal((await learning()).skillProgress.listen[id].attempts,1);

    await click('start-lesson-take');
    await emit('lessonRecording',{token:'wrong',status:'ready'});
    assert.deepEqual((await learning()).skillProgress.speak,{});
    await click('finish-lesson-take');
    assert.equal((await learning()).skillProgress.speak[id].attempts,1);

    await click('nav','listen');
    await click('today-reading');
    await click('reader-done');
    const read = Object.entries((await learning()).skillProgress.read);
    assert.equal(read.length,1);
    assert.equal(read[0][1].attempts,1);
    await page.reload();
    await click('nav','skill-review');
    await page.clock.setFixedTime(new Date(2026,10,21,11));
    await click('skill-open',id);
    assert.equal(await page.locator('.skill-line').count(),0);
    assert.match(await page.locator('.study-detail').innerText(),/1 次练习 · 1 句到期/);
    await click('skill-play');
    await emit('audioEnded',await token());
    await click('skill-reveal');
    assert.match(await page.locator('.skill-line').innerText(),/提案/);
    await click('skill-rate','again');
    const afterRating = await learning();
    assert.equal(afterRating.skillProgress.listen[id].reviews,1);
    assert.equal(afterRating.skillProgress.listen[id].attempts,1);
    assert.equal(afterRating.skillProgress.listen[id].due,new Date(2026,10,21,11,10).getTime());
    assert.equal(afterRating.skillProgress.speak[id].reviews,0);
    assert.deepEqual(afterRating.progress,old.progress);
    assert.deepEqual(Core.validateImport(afterRating).skillProgress,afterRating.skillProgress);
    await click('skill-switch','speak');
    await click('skill-open',id);
    await click('skill-source');
    assert.match(await page.locator('.shadow-current').innerText(),/提案/);
    await page.evaluate(()=>window.appBack());
    assert.equal(await page.locator('body').getAttribute('data-route'),'skill-review');
    await click('skill-switch','read');
    await click('skill-open',read[0][0]);
    await click('skill-source');
    assert.equal(await page.locator('body').getAttribute('data-route'),'reader');
    await page.evaluate(()=>window.appBack());
    assert.equal(await page.locator('body').getAttribute('data-route'),'skill-review');
    assert.ok(await geometry());
    assert.deepEqual(errors,[]);
    console.log('PASS final study: offline accent contrast and exact lookup, real practice hooks via simulated native events, independent reviews, backup compatibility, and source return.');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
