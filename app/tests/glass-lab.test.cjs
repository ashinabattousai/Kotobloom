'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const { chromium } = require('playwright');

test('controlled WebGL2 lens visibly refracts the stage and retains HTML text', async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({viewport:{width:650,height:590}});
    const session = await page.context().newCDPSession(page);
    const setTransparency = value => session.send('Emulation.setEmulatedMedia', {
      features: [{name:'prefers-reduced-transparency',value}]
    });
    await setTransparency('no-preference');
    const lab = pathToFileURL(path.resolve(__dirname,'../assets/glass-lab.html')).href;
    await page.goto(lab);
    const stage = page.locator('.stage');
    await page.getByRole('button',{name:'WebGL2 折射'}).click();
    assert.equal(await stage.getAttribute('data-mode'),'webgl');
    assert.deepEqual(await page.locator('#optics input').evaluateAll(items=>items.map(x=>Number(x.value))),
      [55,8,1.5,87,1.5,.90,1]);
    const before = await stage.screenshot();
    const text = await page.locator('.lens').boundingBox();
    await page.locator('#position').focus();
    await page.keyboard.press('ArrowRight');
    const after = await stage.screenshot();
    assert.notDeepEqual(before,after);
    assert.deepEqual(await page.locator('.lens').boundingBox(),text);
    await page.getByRole('button',{name:'实色',exact:true}).click();
    assert.equal(await stage.getAttribute('data-mode'),'solid');
    await page.getByRole('button',{name:'SVG 位移'}).click();
    assert.ok(['balanced','solid'].includes(await stage.getAttribute('data-mode')));
    await setTransparency('reduce');
    await page.waitForFunction(() => document.querySelector('.stage').dataset.mode === 'solid');
    await page.getByRole('button',{name:'WebGL2 折射'}).click();
    assert.equal(await stage.getAttribute('data-mode'),'solid');
  } finally {
    await browser.close();
  }
});
