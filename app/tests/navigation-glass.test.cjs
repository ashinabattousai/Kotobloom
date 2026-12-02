'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

test('normal application navigation renders optical rails and recovers after context loss',async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:1100,height:780}});
    const cdp=await page.context().newCDPSession(page);
    const preference=value=>cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-transparency',value}]});
    await preference('no-preference');
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
    const rails=page.locator('[data-optics=webgl2]');
    await page.waitForFunction(()=>document.querySelectorAll('[data-optics=webgl2]').length===2);
    const bar=page.locator('#app-sections');
    const before=await bar.screenshot();
    await page.locator('label[for=section-food-diary]').click();
    await page.waitForFunction(()=>document.body.dataset.section==='food-diary');
    assert.notDeepEqual(await bar.screenshot(),before);
    await page.evaluate(()=>{
      window.loss=document.querySelector('#app-sections canvas').getContext('webgl2').getExtension('WEBGL_lose_context');
      window.loss.loseContext();
    });
    await page.waitForFunction(()=>!document.querySelector('#app-sections').dataset.optics);
    await page.evaluate(()=>window.loss.restoreContext());
    await bar.locator('canvas:visible').waitFor();
    await preference('reduce');
    await page.waitForFunction(()=>!document.querySelector('[data-optics]'));
    assert.equal(await rails.count(),0);
    await page.locator('label[for=section-home]').click();
    await preference('no-preference');
    await page.waitForFunction(()=>document.querySelectorAll('[data-optics=webgl2]').length===2);
    if(process.env.KOTOBLOOM_GLASS_PREVIEW)await page.screenshot({path:process.env.KOTOBLOOM_GLASS_PREVIEW});
  } finally {await browser.close();}
});
