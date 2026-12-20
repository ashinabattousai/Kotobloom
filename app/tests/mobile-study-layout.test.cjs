'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

test('phone study home, shelf, diary and theme controls share available space', async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH || undefined});
  try {
    const page = await browser.newPage({isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    await page.addInitScript(() => {
      window.Android = {loadSettings:()=>JSON.stringify({providers:[],active:''}),stopSpeech(){}};
    });
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
    for (const [width,height] of [[320,740],[360,760],[412,900]]) {
      await page.setViewportSize({width,height});
      for (const theme of ['dark','light']) {
        await page.evaluate(theme => {
          state.tapeTheme = 'after-school';
          state.theme = theme;
          nav('home');
          window.scrollTo(0,0);
        },theme);
        await page.evaluate(() => document.fonts.ready);
        const home = await page.evaluate(() => {
          const rect = s => document.querySelector(s).getBoundingClientRect();
          return {
            check:rect('.study-log-check button').bottom,
            dock:rect('.glass-dock').top,
            tapes:rect('.tape-trio').bottom,
            labels:[...document.querySelectorAll('.tape-trio .tape-cover')].map(button=>
              button.querySelector('.tape-cover-art').getBoundingClientRect().bottom <=
              button.querySelector('strong').getBoundingClientRect().top),
          };
        });
        assert.ok(home.check < home.dock,JSON.stringify(home));
        if(width >= 360) assert.ok(home.tapes < home.dock,JSON.stringify(home));
        assert.deepEqual(home.labels,[true,true,true]);
        await page.locator('.home-shelf').click();
        await page.locator('#recent-shelf .edition-actions [data-action=book-open]').waitFor();
        assert.equal(await page.locator('#section-books').isChecked(),true);
        assert.ok(await page.locator('.shelf-next').isVisible());
        for (const route of ['books','food-diary','games','settings']) {
          await page.evaluate(route => nav(route),route);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth<=innerWidth),
            route+' at '+width+'px in '+theme);
          if(route==='food-diary') {
            const actions = await page.locator('.food-summary-actions').boundingBox();
            const training = await page.locator('.food-training-entry').boundingBox();
            assert.ok(actions.y+actions.height <= training.y);
          }
        }
      }
    }
  } finally { await browser.close(); }
});

test('secondary phone screens keep controls legible at narrow widths', async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH || undefined});
  try {
    const page = await browser.newPage({isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
    for (const width of [320,360,412]) {
      await page.setViewportSize({width,height:765});
      await page.evaluate(()=>showLibraryOverview());
      const columns = page.locator('#library-collections-heading + .library-rows .library-row');
      const first = await columns.first().boundingBox();
      const second = await columns.nth(1).boundingBox();
      assert.equal(first.y,second.y);
      assert.ok(first.x+first.width <= second.x+1);
      await page.evaluate(()=>nav('lookup'));
      assert.ok(await page.locator('.lookup-heading h1').evaluate(el=>
        el.getBoundingClientRect().height<=parseFloat(getComputedStyle(el).lineHeight)+1));
      await page.evaluate(()=>nav('listen'));
      await page.locator('[data-action=lesson-pack][data-value=work-ja]').click();
      const selected = page.locator('.practice-packs [aria-pressed=true] small');
      assert.equal(await page.locator('.pack-summary').textContent(),await selected.textContent());
      await page.locator('[data-action=lesson-pack][data-value=classic]').click();
      assert.equal(await page.locator('.pack-summary').isVisible(),false);
      const lesson = await page.locator('.lesson-entry').first().boundingBox();
      const dock = await page.locator('.glass-dock').boundingBox();
      assert.ok(lesson.y+lesson.height<dock.y,'First short listening item fits above dock at '+width);
      await page.locator('.practice-hub [data-action=today-reading]').click();
      await page.locator('.reader-player').waitFor();
      assert.ok(await page.locator('.reader-options').evaluate(el=>el.offsetHeight<=54));
      assert.ok(await page.locator('[data-action=reader-sequence]').evaluate(el=>el.offsetHeight<=54));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.evaluate(()=>nav('home'));
    }
  } finally { await browser.close(); }
});
