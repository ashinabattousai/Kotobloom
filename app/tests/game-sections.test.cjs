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
        openMiyousheTools(){window.officialOpened=true;},
        gameCall(key,path){
          const [id,action]=path.split('/');
          if(sessionStorage.fixtureOffline){
            setTimeout(()=>NativeEvent('gameResult',{id:key,error:'fixture offline'}),10);
            return;
          }
          let data={linked:false};
          if(action==='start')data=id==='steam'?{ticket:'fixture',url:'https://steamcommunity.com/openid/login'}:
            {ticket:'fixture-cn',image:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2FEAAAAASUVORK5CYII='};
          if(action==='poll'&&id==='steam'){window.steamBound=true;data={linked:true};}
          if(action==='sync'&&id==='steam'&&window.steamBound)data={linked:true,updated:Date.now(),visible:true,account:'fixture',games:[{id:42,name:'語彙の旅',minutes:90,recent:30}]};
          if(action==='sync'&&id==='miyoushe')data={linked:true,updated:Date.now(),accounts:[
            {uid:'123456789',name:'Fixture',server:'Test',notesStatus:'verification_required',characters:2,
             abyss:'10-3',achievements:80,statsUpdated:Date.now()}]};
          if(action==='achievement-summary')data={games:[{id:42,total:12,done:3}]};
          if(action==='achievements')data={total:12,done:3,allBadges:[{name:'Fixture Locked',achieved:false,description:'Read 10 words'}]};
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
      await page.locator('.quick-tools summary').click();
      await page.locator('#header .header-settings').click();
      await page.evaluate(()=>window.appBack());
      await page.waitForSelector('#section-food-diary:checked',{timeout:1000});
      await section('music');
      await page.waitForSelector('#section-music:checked');
      await page.getByRole('heading',{name:/磁带精听室/}).waitFor();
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
    await page.locator('.room-nav [data-room-view=genshin]').click();
    await page.getByText('实时便笺需要米游社验证',{exact:true}).waitFor();
    await page.getByText('深渊 10-3 · 角色 2 · 成就 80',{exact:true}).waitFor();
    await page.getByRole('button',{name:'查看授权选项'}).click();
    const mi=page.locator('.game-platform').filter({hasText:'米游社 · 原神'});
    await mi.getByRole('button',{name:'打开米游社官方工具'}).click();
    await page.waitForFunction(()=>window.officialOpened);
    await mi.getByRole('button',{name:'重新扫码授权'}).click();
    await mi.locator('.game-qr').waitFor();
    assert.match(await mi.innerText(),/原绑定仍有效/);
    await mi.getByRole('button',{name:'取消本次等待'}).click();
    await mi.getByRole('button',{name:'重新扫码授权'}).waitFor();
    assert.match(await mi.innerText(),/账号已绑定/);
    const link=page.locator('[data-platform="steam"][data-game-action=start]');
    await page.locator('.room-nav [data-room-view=accounts]').click();
    await link.click();
    await page.waitForFunction(()=>window.steamOpened);
    await page.waitForSelector('[data-platform=steam][data-game-action=sync]');
    await page.locator('.room-nav [data-room-view=library]').click();
    await page.getByText('語彙の旅').waitFor();
    const poster=await page.locator('.game-library-cover .game-cover').first().boundingBox();
    assert.ok(Math.abs(poster.width/poster.height-2/3)<0.02,'game library uses portrait Steam artwork');
    const tile=await page.locator('.game-list li').first().boundingBox();
    const caption=await page.locator('.game-tile-copy').first().boundingBox();
    assert.ok(poster.width>=tile.width-4&&caption.y>=poster.y+poster.height-1,'artwork spans the tile above the caption');
    await page.locator('[data-sort-games=unfinished]').click();
    await page.locator('.game-library-title[data-game-detail="steam-42"]').waitFor({timeout:2000});
    await page.locator('[data-sort-games=recent]').click();
    await page.locator('.game-library-title[data-game-detail="steam-42"]').click();
    await page.locator('#game-achievement-filter').selectOption('locked');
    await page.getByText('Read 10 words').waitFor();
    await page.locator('#modal .modal-close').click();
    await page.locator('[data-local-game-add]').click();
    await page.locator('#local-game-name').fill('Fixture Local');
    await page.locator('#local-game-platform').selectOption('Switch');
    await page.locator('#local-game-minutes').fill('90');
    await page.locator('#local-game-lang').selectOption('ja');
    await page.locator('#local-game-form [type=submit]').click();
    assert.match(await page.locator('.game-detail-hero').innerText(),/1\.5 h/);
    assert.deepEqual(await page.evaluate(()=>Core.validateImport(state).localGames.map(game=>[game.minutes,game.lang])),[[90,'ja']]);
    await page.locator('#game-note').fill('Learned a phrase.');
    await page.locator('#game-details-form [name=status]').selectOption('playing');
    await page.locator('#game-details-form [name=rating]').selectOption('8');
    await page.locator('#game-details-form [type=submit]').click();
    await page.locator('#modal .modal-close').click();
    await page.locator('[data-game-search]').evaluate(input=>{window.gameSearchInput=input;});
    await page.locator('[data-game-search]').fill('Fixture');
    assert.equal(await page.locator('.game-list li').count(),1);
    assert.ok(await page.evaluate(()=>document.activeElement===window.gameSearchInput),
      'Filtering keeps the original input and its IME session');
    await page.locator('[data-game-search]').fill('');
    await page.locator('.room-nav [data-room-view=trophies]').click();
    await page.getByRole('heading',{name:/3 \/ 12/}).waitFor();
    await page.evaluate(()=>{sessionStorage.fixtureOffline='1';});
    await page.reload();
    await section('games');
    await page.locator('.room-nav [data-room-view=library]').click();
    await page.getByText('語彙の旅',{exact:true}).waitFor();
    await page.getByText('Fixture Local',{exact:true}).click();
    assert.equal(await page.locator('#game-note').inputValue(),'Learned a phrase.');
    await page.locator('#modal .modal-close').click();
    await page.evaluate(()=>{sessionStorage.removeItem('fixtureOffline');window.steamBound=true;});
    await page.locator('.room-nav [data-room-view=accounts]').click();
    await page.locator('.game-platform').filter({hasText:'② Steam'}).locator('details summary').click();
    await page.locator('[data-platform="steam"][data-game-action=unlink]').click();
    await page.locator('#confirm-action').click();
    await link.waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS responsive sections, intake touch, study/audio navigation and simulated Steam binding, sync, achievements, unlink, and Miyoushe authorization recovery');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
