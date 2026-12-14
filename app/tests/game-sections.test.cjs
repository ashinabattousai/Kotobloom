'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
  try {
    const page=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:320,height:700}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      window.Android={loadSettings:()=>'{"providers":[],"active":""}',stopSpeech(){},setTheme(){},
        gameOrigin:()=>'https://example.test',gameBrowser(){window.steamOpened=true;},
        gameCall(key,path,payload){
          const [id,action]=path.split('/');
          if(id!=='steam')throw new Error('Unexpected game provider '+id);
          if(sessionStorage.fixtureOffline){
            setTimeout(()=>NativeEvent('gameResult',{id:key,error:'fixture offline'}),10);
            return;
          }
          let data={linked:false};
          if(action==='start')data={ticket:'fixture',url:'https://steamcommunity.com/openid/login'};
          if(action==='poll'){window.steamBound=true;data={linked:true};}
          if(action==='sync'&&window.steamBound)data={linked:true,updated:Date.now(),visible:true,account:'fixture',games:[
            {id:42,name:'語彙の旅',minutes:90,recent:30},{id:84,name:'Word Town',minutes:30,recent:0}]};
          if(action==='achievement-summary'){window.summaryCalls=(window.summaryCalls||0)+1;data={games:[{id:42,total:12,done:3},{id:84,total:1,done:1}]};}
          if(action==='achievements')data={total:12,done:3,allBadges:[{name:'Fixture Locked',achieved:false,description:'Read 10 words'}]};
          if(action==='achievements'&&JSON.parse(payload).appid===84)data={total:1,done:1,allBadges:[{name:'Town Complete',achieved:true}]};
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
              Math.max(rect('#food-date').top-rect('.food-heading h1').bottom,
                rect('#food-date').left-rect('.food-heading h1').right),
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
    assert.deepEqual(await page.locator('.room-nav [data-room-view]').allTextContents(),['总览','游戏库','成就','账号与同步']);
    const link=page.locator('[data-game-action=start]');
    await page.locator('.room-nav [data-room-view=accounts]').click();
    await link.click();
    await page.waitForFunction(()=>window.steamOpened);
    await page.waitForSelector('[data-game-action=sync]');
    await page.locator('.room-nav [data-room-view=library]').click();
    await page.getByText('語彙の旅').waitFor();
    const poster=await page.locator('.game-library-cover .game-cover').first().boundingBox();
    assert.ok(Math.abs(poster.width/poster.height-2/3)<0.02,'game library uses portrait Steam artwork');
    const tile=await page.locator('.game-list li').first().boundingBox();
    const caption=await page.locator('.game-tile-copy').first().boundingBox();
    assert.ok(poster.width>=tile.width-4&&caption.y>=poster.y+poster.height-1,'artwork spans the tile above the caption');
    await page.locator('[data-sort-games=unfinished]').click();
    assert.equal(await page.evaluate(()=>window.summaryCalls||0),0);
    await page.locator('[data-sync-achievements]').click();
    await page.locator('.game-library-title[data-game-detail="steam-42"]').waitFor({timeout:2000});
    await page.locator('[data-sort-games=recent]').click();
    await page.locator('.game-library-title[data-game-detail="steam-42"]').click();
    await page.locator('#modal [data-achievement-filter]').selectOption('locked');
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
    assert.equal(await page.locator('[data-trophy-results] .game-detail-achievements').count(),0);
    const picker=page.locator('[data-trophy-game]');
    assert.deepEqual(await picker.locator('option').allTextContents(),['选择游戏','語彙の旅','Word Town']);
    await picker.selectOption('42');
    await page.locator('[data-trophy-results]').getByText('3 / 12',{exact:true}).waitFor();
    await page.locator('[data-trophy-search]').fill('Town');
    await picker.selectOption('84');
    await page.getByText('Town Complete',{exact:true}).waitFor();
    assert.equal(await page.getByText('Fixture Locked',{exact:true}).count(),0);
    await page.locator('[data-trophy-results] [data-achievement-filter]').selectOption('locked');
    await page.getByText('当前筛选下没有成就条目。',{exact:true}).waitFor();
    await page.evaluate(()=>{
      const cache=JSON.parse(localStorage.getItem(gameCacheKey));
      cache.snapshots.miyoushe={linked:true,accounts:[{name:'Retired account'}]};
      localStorage.setItem(gameCacheKey,JSON.stringify(cache));
      sessionStorage.fixtureOffline='1';
    });
    await page.reload();
    await section('games');
    await page.locator('.room-nav [data-room-view=library]').click();
    await page.getByText('語彙の旅',{exact:true}).waitFor();
    assert.deepEqual(await page.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem(gameCacheKey)).snapshots)),['steam']);
    await page.getByText('Fixture Local',{exact:true}).click();
    assert.equal(await page.locator('#game-note').inputValue(),'Learned a phrase.');
    await page.locator('#modal .modal-close').click();
    await page.evaluate(()=>{sessionStorage.removeItem('fixtureOffline');window.steamBound=true;});
    await page.locator('.room-nav [data-room-view=accounts]').click();
    await page.locator('.game-platform').filter({hasText:'② Steam'}).locator('details summary').click();
    await page.locator('[data-game-action=unlink]').click();
    await page.locator('#confirm-action').click();
    await link.waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS responsive sections, intake touch, study/audio navigation, Steam binding, library, achievements, cache upgrade and unlink');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
