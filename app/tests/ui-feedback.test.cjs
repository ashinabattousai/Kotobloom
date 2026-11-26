'use strict';

const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium}=require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try {
    const page=await browser.newPage({viewport:{width:390,height:820},hasTouch:true,colorScheme:'dark',reducedMotion:'no-preference'});
    const failures=[];
    page.on('pageerror',error=>failures.push(error.message));
    await page.clock.setFixedTime(new Date(2026,10,23,12));
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
    const select=(action,value)=>page.locator('[data-action="'+action+'"]'+(value?'[data-value="'+value+'"]':'')).first();
    const chinese=page.locator('#show-chinese');
    const sheet=page.locator('.quick-tools');
    const openSheet=async()=>{if(!await sheet.evaluate(e=>e.open))await sheet.locator('summary').click();};
    await openSheet();
    const transition = await page.evaluate(async () => {
      const toggle = document.querySelector('[data-action=theme-flip]');
      const main = document.querySelector('#main').firstElementChild;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await Promise.all(toggle.getAnimations({subtree:true}).map(animation => animation.finished));
      toggle.click();
      const properties = node => node.getAnimations({subtree:true})
        .filter(animation => animation instanceof CSSTransition)
        .map(animation => animation.transitionProperty);
      return {
        theme: document.body.dataset.theme,
        sameContent: main === document.querySelector('#main').firstElementChild,
        page: properties(document.body).filter(property => property !== 'transform'),
        switch: properties(toggle)
      };
    });
    assert.equal(transition.theme,'light');
    assert.equal(transition.sameContent,true);
    assert.deepEqual(transition.page,[],'Theme switching must not animate paint or layout properties');
    assert.ok(transition.switch.includes('transform'),'Keep the local switch animation');
    await page.waitForFunction(() => document.querySelector('meta[name=theme-color]').content ===
      getComputedStyle(document.body).getPropertyValue('--bg').trim());
    await openSheet();assert.equal(await chinese.isChecked(),true);
    await select('lang','ja').click();
    await openSheet();await page.locator('label.header-chinese-switch').click();
    await openSheet();assert.equal(await chinese.isChecked(),false);
    await select('today-reading').click();
    await page.locator('.reading-panel [lang="ja"]').waitFor();
    assert.equal(await page.locator('.reading-panel').count(),1);
    assert.equal(await page.locator('.zh-hint').isVisible(),false);
    assert.doesNotMatch(await page.locator('#main').innerText(),/言芽原创学习材料/);
    await select('reader-back').click();
    await page.reload();
    await openSheet();assert.equal(await chinese.isChecked(),false);
    assert.equal(await page.evaluate(()=>state.lang),'ja');
    await openSheet();await page.locator('label.header-chinese-switch').click();
    await select('today-reading').click();
    await page.locator('.zh-hint').waitFor();
    await page.evaluate(()=>nav('food-diary'));
    await select('food-calendar').click();
    await page.getByRole('button',{name:'下个月'}).click();
    assert.match(await page.locator('.food-calendar-month').innerText(),/12月/);
    await page.getByRole('button',{name:'2026-12-02',exact:true}).click();
    assert.equal(await page.locator('#food-date').getAttribute('value'),'2026-12-02');
    await select('food-calendar').click();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#food-date').getAttribute('value'),'2026-12-02');
    await select('food-calendar').click();
    await page.getByRole('button',{name:'回到今天'}).click();
    assert.equal(await page.locator('#food-date').getAttribute('value'),'2026-11-23');
    for(const [width,height] of [[320,568],[390,820],[430,932],[740,390],[1120,800]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(()=>nav('home'));
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,width);
      await openSheet();assert.ok(await chinese.isVisible());
      await page.evaluate(()=>nav('food-diary'));
      await select('food-calendar').click();
      assert.equal(await page.locator('.food-calendar-day').count(),42);
      assert.equal(await page.locator('#modal').evaluate(modal=>modal.scrollWidth<=modal.clientWidth+1),true,width);
      await page.keyboard.press('Escape');
    }
    await page.setViewportSize({width:390,height:820});
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.evaluate(()=>nav('home'));
    const duration=await page.locator('.section-glider').evaluate(el=>getComputedStyle(el).transitionDuration);
    assert.ok(duration.split(',').every(value=>parseFloat(value)===0),'Respect reduced motion on section changes');
    const settings=await page.locator('.header-settings').boundingBox();
    assert.ok(settings.width>=48 && settings.height>=48,'Keep settings reachable by touch');
    await select('today-reading').click();
    await page.locator('.reading-panel').first().waitFor();
    assert.equal(await page.locator('#header').isVisible(),false,'Keep the narrow reader focused on the text');
    assert.deepEqual(failures,[]);
    console.log('PASS responsive calendar, native-sized controls, Chinese annotations, primary language and preferences');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
