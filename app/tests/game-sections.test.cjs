'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try {
    const page=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:320,height:700}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      window.Android={loadSettings:()=>'{"providers":[],"active":""}',stopSpeech(){},setTheme(){},
        gameOrigin:()=>'https://example.test',gameBrowser(){window.steamOpened=true;},
        gameCall(key,path){
          const [id,action]=path.split('/');
          let data={linked:false};
          if(action==='start')data={ticket:'fixture',url:'https://steamcommunity.com/openid/login'};
          if(action==='poll'){window.steamBound=true;data={linked:true};}
          if(action==='sync'&&id==='steam'&&window.steamBound)data={linked:true,updated:Date.now(),visible:true,account:'fixture',games:[{id:42,name:'語彙の旅',minutes:90,recent:30}]};
          if(action==='achievements')data={total:12,done:3};
          if(action==='unlink')window.steamBound=false;
          setTimeout(()=>NativeEvent('gameResult',{...data,id:key}),10);
        }};
    });
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
    await page.waitForSelector('#section-home:checked');
    const section=id=>page.locator('label[for="section-'+id+'"]').click();
    for(const width of [320,390,800,1200]){
      await page.setViewportSize({width,height:width>=800?800:740});
      await section('food-diary');
      for(const theme of ['light','dark']){
        await page.evaluate(value=>{state.theme=value;render();},theme);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        assert.match(await page.locator('.intake-pair').innerText(),/2,000/);
        if(width<700){
          await page.evaluate(()=>{
            document.documentElement.style.setProperty('--safe-top','25px');
            window.scrollTo({top:0,behavior:'instant'});
          });
          assert.ok(Math.abs(await page.locator('#header').evaluate(e=>e.getBoundingClientRect().top)-31)<1);
          const gaps=()=>page.evaluate(()=>{
            const rect=s=>document.querySelector(s).getBoundingClientRect();
            return [rect('#app-sections').top-rect('#header').bottom,
              rect('.food-heading').top-rect('#app-sections').bottom,
              rect('#food-date').top-rect('.food-heading h1').bottom,
              rect('.food-summary').top-rect('#food-date').bottom];
          });
          assert.ok((await gaps()).every(x=>x>=0),'separate mobile header, sections, title and date');
          await page.evaluate(()=>window.scrollTo({top:135,behavior:'instant'}));
          assert.ok((await gaps()).every(x=>x>=0),'header must scroll away before the diary reaches it');
          assert.ok(await page.locator('#header').evaluate(e=>e.getBoundingClientRect().bottom<=0));
          await page.evaluate(()=>{document.documentElement.style.removeProperty('--safe-top');window.scrollTo({top:0,behavior:'instant'});});
        }
        const first=page.locator('.intake-card').first();
        await first.tap();
        assert.equal(await first.getAttribute('aria-pressed'),'true');
        await first.tap();
        assert.equal(await first.getAttribute('aria-pressed'),'false');
        const cover=await page.locator('.food-summary').boundingBox(), card=await first.boundingBox(), ledger=await page.locator('.food-ledger').boundingBox();
        assert.ok(card.y>=cover.y && card.y+card.height<=cover.y+cover.height,'the nutrition flip is contained in one summary card');
        assert.ok(width>=800?ledger.x>card.x+card.width:ledger.y>=card.y+card.height-1);
        if(process.env.KOTO_SHOTS && theme==='light' && [390,1200].includes(width)){
          await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
          await page.waitForTimeout(350);
          await page.screenshot({path:path.join(process.env.KOTO_SHOTS,'sections-'+width+'.png')});
        }
      }
      await page.locator('#header .header-settings').click();
      await page.evaluate(()=>window.appBack());
      await page.waitForSelector('#section-food-diary:checked',{timeout:1000});
      await section('music');
      await page.waitForSelector('#section-music:checked');
      await page.getByRole('heading',{name:'音乐与听力'}).waitFor();
      await page.locator('#personal-subtitle-file').waitFor({state:'attached'});
      await page.evaluate(()=>window.appBack());
      await page.waitForSelector('#section-home:checked');
      assert.ok(await page.locator('#nav [data-value=words]').isVisible());
    }
    await page.evaluate(()=>{nav('listen');nav('typing');nav('settings');window.appBack();});
    assert.equal(await page.evaluate(()=>route),'typing');
    await page.evaluate(()=>window.appBack());
    assert.equal(await page.evaluate(()=>route),'listen');
    await section('games');
    const link=page.locator('[data-platform="steam"][data-game-action=start]');
    await link.click();
    await page.waitForFunction(()=>window.steamOpened);
    await page.getByText('語彙の旅').waitFor();
    await page.getByRole('button',{name:'成就',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('#toast').textContent.includes('3 / 12'));
    await page.locator('[data-platform="steam"][data-game-action=unlink]').click();
    await page.locator('#confirm-action').click();
    await link.waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS responsive sections, intake touch, study/audio navigation and simulated Steam binding, sync, achievements, unlink');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
