const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const {chromium} = require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async () => {
  const browser = await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844}});
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(() => {
      window.Android = {
        loadSettings:()=>JSON.stringify({providers:[],active:''}),
        stopSpeech(){},
        startLessonTake(token){window.__pendingTake = token;},
        finishLessonTake(token){NativeEvent('lessonRecording',{token,status:'ready'});},
        cancelLessonTake(){window.__lastCancelled = window.__pendingTake;},
        playLessonTake(take,play){window.__lastTake = take;NativeEvent('audioStarted',play);},
        speakTracked(text,lang,speed,token){window.__lastSpeech={text,lang,speed};NativeEvent('audioStarted',token);NativeEvent('audioEnded',token);}
      };
    });
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
    await page.getByRole('button',{name:'JP',exact:true}).click();
    assert.match(await page.locator('[data-action=typing-quick-start]').innerText(), /中文 → 日语/);
    await page.locator('[data-action=typing-quick-start]').click();
    assert.equal(await page.locator('#typing-input').getAttribute('lang'),'ja');
    await page.getByRole('button',{name:'今天',exact:true}).click();
    assert.match(await page.locator('[data-action=typing-quick-start]').innerText(),/继续/);

    await page.getByRole('button',{name:'练习',exact:true}).click();
    await page.getByRole('button',{name:/把问题说清楚/}).click();
    await page.getByRole('button',{name:'逐句跟读',exact:true}).click();
    await page.getByRole('button',{name:'下一句',exact:true}).click();
    assert.match(await page.locator('.shadow-current').innerText(),/担当者を増やす/);
    await page.reload();
    await page.getByRole('button',{name:/继续跟读.*把问题说清楚/}).click();
    assert.match(await page.locator('.shadow-current').innerText(),/担当者を増やす/);
    for(const viewport of [{width:320,height:568},{width:1280,height:800}]) {
      await page.setViewportSize(viewport);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      if (process.env.KOTOBLOOM_QA_OUT) {
        await page.screenshot({path:path.join(process.env.KOTOBLOOM_QA_OUT,`listen-${viewport.width}.png`),animations:'disabled'});
      }
    }
    await page.getByRole('button',{name:'录一遍',exact:true}).click();
    await page.evaluate(()=>NativeEvent('lessonRecording',{token:window.__pendingTake,status:'error',error:'未获得麦克风权限'}));
    assert.equal(await page.getByRole('button',{name:'听示范',exact:true}).isEnabled(),true);
    await page.getByRole('button',{name:'录一遍',exact:true}).click();
    await page.evaluate(()=>NativeEvent('lessonRecording',{token:window.__pendingTake,status:'started'}));
    assert.equal(await page.getByRole('button',{name:'听示范',exact:true}).isEnabled(),false);
    await page.getByRole('button',{name:'结束录音',exact:true}).click();
    await page.getByRole('button',{name:'示范和我的录音',exact:true}).click();
    assert.equal(await page.evaluate(()=>window.__lastTake),await page.evaluate(()=>window.__pendingTake));
    assert.match(await page.evaluate(()=>window.__lastSpeech.text),/担当者を増やす/);
    await page.getByRole('button',{name:'重录',exact:true}).click();
    await page.getByRole('button',{name:'上一句',exact:true}).click();
    assert.equal(await page.evaluate(()=>window.__lastCancelled),await page.evaluate(()=>window.__pendingTake));
    await page.evaluate(()=>NativeEvent('lessonRecording',{token:window.__lastCancelled,status:'ready'}));
    assert.equal(await page.getByRole('button',{name:'听自己',exact:true}).count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS recording bridge UI: permission error, stop, compare and stale events (simulated)');
    console.log('PASS JP quick start, resume lesson after reload and compact/wide shadowing layouts');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1});
