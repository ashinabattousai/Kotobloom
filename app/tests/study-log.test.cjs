const {clickAction}=require('./disclosures.cjs');
'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async()=>{
  const browser = await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try {
    const page = await browser.newPage({viewport:{width:390,height:820},timezoneId:'Asia/Tokyo',reducedMotion:'reduce',colorScheme:'light'});
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      const start = Date.parse('2026-11-23T23:58:55+09:00');
      let elapsed = 0;
      const RealDate = Date;
      window.Date = class extends RealDate {
        constructor(...args) {super(...(args.length?args:[start+elapsed]));}
        static now() {return start+elapsed;}
      };
      Object.defineProperty(performance,'now',{value:()=>elapsed});
      window.advanceTestTime = (ms,{withoutSampling=false}={})=>{
        if (withoutSampling) {
          elapsed += ms;
          syncStudyClock();
          return;
        }
        while(ms>0){
          const step = Math.min(5000,ms);
          elapsed += step;
          ms -= step;
          syncStudyClock();
        }
      };
      window.Android={loadSettings:()=>JSON.stringify({providers:[],active:''}),stopSpeech(){},
        isStudyForeground:()=>true,setTheme:dark=>{window.systemBarsDark=dark;},
        exportBackup:text=>{window.exportedLearning=JSON.parse(text);}};
      if (!localStorage.getItem('kotobloom.learning')) {
        localStorage.setItem('kotobloom.learning',JSON.stringify({
          version:1,lang:'en',custom:[],progress:{},daily:{'2026-11-23':3}
        }));
      }
    });
    const url = pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href;
    await page.goto(url);
    const byAction = action=>page.locator('[data-action="'+action+'"]');
    const go = name=>page.evaluate(name=>nav(name),name);
    const snapshot = ()=>page.evaluate(()=>state.studyLog);
    const advance = ms=>page.evaluate(ms=>advanceTestTime(ms),ms);
    const dayOne = '2026-11-23', dayTwo = '2026-11-24';
    const checkIn = byAction('study-check-in');
    const toggle = page.locator('[data-action=theme-flip]');
    const chart = page.locator('.study-log-chart');

    assert.equal(await page.locator('#study-log-practice').textContent(),'3 / 10');
    assert.match(await page.locator('.study-log-minutes').textContent(),/0 分钟/);
    assert.equal(await chart.locator('[data-empty=true]').count(),7);
    await page.locator('.quick-tools > summary').click();await toggle.click();
    assert.equal(await toggle.getAttribute('aria-checked'),'true');
    assert.equal(await page.evaluate(()=>document.body.dataset.theme),'dark');
    assert.equal(await page.evaluate(()=>systemBarsDark),true);
    assert.ok(await toggle.locator('.header-day-night__moon').evaluate(moon=>
      getComputedStyle(moon).display==='block' && new DOMMatrix(getComputedStyle(moon).transform).m41===0));
    await clickAction(page.locator('.header-settings'));
    assert.equal(await page.locator('#theme-mode').inputValue(),'dark');
    await page.locator('.quick-tools > summary').click();await toggle.focus();
    await page.keyboard.press('Space');
    assert.equal(await page.locator('#theme-mode').inputValue(),'light');
    assert.equal(await toggle.getAttribute('aria-checked'),'false');
    await go('home');
    await checkIn.click();
    assert.equal(await checkIn.getAttribute('aria-disabled'),'true');
    await checkIn.dispatchEvent('click');
    assert.deepEqual(await snapshot(),{[dayOne]:{checkedIn:true,ms:0}});
    await go('food-diary');
    await advance(10000);
    assert.equal((await snapshot())[dayOne].ms,0);
    await go('typing');
    await advance(15000);
    assert.equal((await snapshot())[dayOne].ms,0);
    await page.evaluate(()=>syncStudyClock(true));
    await advance(65000);
    let log = await snapshot();
    assert.equal(log[dayOne].ms,40000);
    assert.equal(log[dayTwo].ms,20000);
    await page.evaluate(()=>NativeEvent('studyForeground','false'));
    await advance(120000);
    assert.deepEqual(await snapshot(),log);
    await page.evaluate(()=>NativeEvent('studyForeground','true'));
    await advance(360000);
    log = await snapshot();
    assert.equal(log[dayTwo].ms,20000);
    await page.keyboard.press('Shift');
    await advance(10000);
    assert.equal((await snapshot())[dayTwo].ms,20000);
    await page.evaluate(()=>advanceTestTime(90000,{withoutSampling:true}));
    assert.equal((await snapshot())[dayTwo].ms,20000);
    await page.evaluate(()=>{activeAudioToken='study-test';audioMessage='正在朗读英语';syncStudyClock();});
    await advance(310000);
    assert.equal((await snapshot())[dayTwo].ms,330000);
    await go('home');
    assert.equal(await checkIn.getAttribute('aria-disabled'),'false');
    assert.equal(await page.locator('#study-log-streak').textContent(),'连续打卡 1 天');
    await checkIn.click();
    assert.equal(await page.locator('#study-log-streak').textContent(),'连续打卡 2 天');
    assert.equal(await chart.locator('[data-empty=false]').count(),2);
    await byAction('study-history').click();
    assert.equal(await byAction('study-history').getAttribute('aria-expanded'),'true');
    assert.equal(await page.locator('#study-log-history li').count(),7);
    assert.match(await page.locator('#study-log-history li').first().innerText(),/5 分钟\s+已打卡/);

    for (const [width,height,color] of [[320,568,'dark'],[390,820,'light'],[1280,800,'light']]) {
      await page.setViewportSize({width,height});
      await page.evaluate(color=>{
        state.theme=color;
        render();
        document.getElementById('toast').classList.remove('show');
        window.scrollTo({top:0,behavior:'instant'});
      },color);
      const fit = await page.evaluate(()=>{
        const header = document.getElementById('header').getBoundingClientRect();
        const toggle = document.querySelector('[role=switch]').getBoundingClientRect();
        const card = document.querySelector('.study-log-card');
        return toggle.height>=44 && toggle.left>=header.left && toggle.right<=header.right+1 &&
          card.scrollWidth<=card.clientWidth+1 && document.documentElement.scrollWidth<=innerWidth+1;
      });
      assert.ok(fit,width+'px study card and theme switch fit');
      if (process.env.KOTOBLOOM_QA_OUT) {
        await page.screenshot({path:path.join(process.env.KOTOBLOOM_QA_OUT,'study-home-'+width+'.png'),animations:'disabled'});
      }
    }
    await go('settings');
    await byAction('export').click();
    await page.waitForFunction(()=>window.exportedLearning);
    const backup = await page.evaluate(()=>exportedLearning);
    assert.equal(backup.studyLog[dayTwo].checkedIn,true);
    assert.equal(backup.studyLog[dayTwo].ms,330000);
    await page.evaluate(()=>NativeEvent('import',JSON.stringify(exportedLearning)));
    await page.locator('#confirm-action').click();
    await page.waitForFunction(()=>!backupBusy);
    assert.deepEqual(await snapshot(),backup.studyLog);
    await page.reload();
    assert.deepEqual(await snapshot(),backup.studyLog);
    assert.equal(await toggle.getAttribute('aria-checked'),'false');
    const damaged = '{"version":1,"lang":';
    await page.evaluate(raw=>localStorage.setItem('kotobloom.learning',raw),damaged);
    await page.reload();
    await clickAction(page.locator('.header-settings'));
    await clickAction(toggle);
    assert.equal(await page.evaluate(()=>localStorage.getItem('kotobloom.learning')),damaged);
    const recovery=JSON.stringify({version:1,lang:'ja',custom:[],progress:{}});
    await page.evaluate(value=>{
      window.originalStorageSet=Storage.prototype.setItem;
      Storage.prototype.setItem=()=>{throw new DOMException('Fixture','QuotaExceededError');};
      NativeEvent('import',value);
    },recovery);
    await page.locator('#confirm-action').click();
    await page.waitForFunction(()=>!backupBusy);
    assert.equal(await page.evaluate(()=>localStorage.getItem('kotobloom.learning')),damaged);
    await page.evaluate(value=>{
      Storage.prototype.setItem=window.originalStorageSet;
      NativeEvent('import',value);
    },recovery);
    await page.locator('#confirm-action').click();
    await page.waitForFunction(()=>!backupBusy);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('kotobloom.learning')).lang),'ja');
    assert.deepEqual(errors,[]);
    console.log('PASS study duration, rollover, inactive and background exclusion, check-in, chart, theme switch and backup.');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
