'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {openPhone,measure}=require('../scripts/benchmark_sections.cjs');

test('The record room hands off a ready destination and cancels obsolete geometry',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 t.after(()=>browser.close());
 const {page,errors}=await openPhone(browser,'p3r');
 await page.evaluate(()=>{
  window.exits=[];
  const send=Android.setRhinePanel;
  Android.setRhinePanel=(top,dark)=>{
   if(top<0)exits.push([document.body.dataset.route,!!document.querySelector('#rhine-panel'),
     !!document.querySelector('#recent-shelf .archive-stage'),!!document.querySelector('.persona-cut')]);
   send(top,dark);
  };
  nav('music');
 });
 await page.waitForFunction(()=>panelCalls.at(-1)?.[0]>0);
 await page.evaluate(()=>{layoutRhineRoom();enterReadingSection()});
 await page.waitForFunction(()=>panelCalls.at(-1)?.[0]===-1);
 assert.deepEqual(await page.evaluate(()=>exits),[['books',false,true,true]]);
 await page.evaluate(()=>{nav('music');nav('home');nav('music')});
 await page.waitForFunction(()=>panelCalls.at(-1)?.[0]>0);
 await page.waitForTimeout(250);
 assert.equal(await page.evaluate(()=>panelCalls.at(-1)[0]>0&&route==='rhine'),true);
 assert.deepEqual(errors,[]);
});

test('Grey Fog prepares only two local backdrops while idle and keeps card draws on demand',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 t.after(()=>browser.close());
 const {page,errors}=await openPhone(browser,'p3r');
 await page.evaluate(()=>{
  window.decodedRooms=[];
  const original=Image.prototype.decode;
  Image.prototype.decode=function(){
   const url=new URL(this.src);
   if(url.pathname.includes('/media/lotm/'))decodedRooms.push(url.pathname.split('/').at(-1));
   return original.call(this);
  };
  Object.defineProperty(navigator,'deviceMemory',{value:8,configurable:true});
  state.tapeTheme='lotm';state.theme='dark';render();
 });
 await page.waitForFunction(()=>decodedRooms.includes('library.webp')&&decodedRooms.includes('opera.webp'));
 assert.deepEqual(await page.evaluate(()=>[...new Set(decodedRooms)].sort()),['back.webp','library.webp','opera.webp']);
 await page.evaluate(()=>nav('music'));
 assert.equal(await page.locator('.brand .lm-mini img').getAttribute('decoding'),'async');
 await page.evaluate(()=>enterReadingSection());
 assert.equal(await page.locator('#main .lm-mini img').getAttribute('decoding'),'async');
 await page.evaluate(()=>{decodedRooms.length=0;state.tapeTheme='p3r';nav('home')});
 await page.waitForTimeout(120);
 assert.deepEqual(await page.evaluate(()=>decodedRooms),[]);
 await page.evaluate(()=>{
  Object.defineProperty(navigator,'deviceMemory',{value:2});
  state.tapeTheme='lotm';render();
 });
 await page.waitForTimeout(320);
 assert.deepEqual(await page.evaluate(()=>decodedRooms.filter(n=>n!=='back.webp')),[]);
 assert.deepEqual(errors,[]);
});

test('Persona check-ins keep a legible completion mark in both palettes and all three locales',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 t.after(()=>browser.close());
 const {page,errors}=await openPhone(browser,'p3r');
 await page.emulateMedia({reducedMotion:'reduce'});
 for(const tape of ['p3r','p5r']){
  for(const [width,height,mode,locale] of [[320,640,'light','zh'],[350,786,'dark','zh'],
    [360,800,'dark','en'],[390,844,'light','ja'],[800,1200,'dark','zh'],[1240,800,'light','zh']]){
   await page.setViewportSize({width,height});
   await page.evaluate(({tape,mode,locale})=>{
    state.tapeTheme=tape;state.theme=mode;state.showChinese=locale==='zh';state.lang=locale==='ja'?'ja':'en';
    state.studyLog[Core.day()]={ms:300000,checkedIn:true};render();
   },{tape,mode,locale});
   const el=page.locator('[data-action=study-check-in]');
   await el.locator('span').filter({hasText:{zh:'今日已打卡',en:'Checked in today',ja:'今日の記録済み'}[locale]}).waitFor();
   const stamp=await el.evaluate(async e=>{
    await document.fonts.ready;
    const label=e.firstElementChild,s=getComputedStyle(e);
    const text=document.createRange();text.selectNodeContents(label);
    const bounds=e.getBoundingClientRect(),card=e.closest('.study-log-card').getBoundingClientRect();
    return {ink:s.color,fill:s.backgroundImage,lines:text.getClientRects().length,
     check:getComputedStyle(e,'::before').clipPath,
     fits:bounds.left>=card.left&&bounds.right<=card.right&&bounds.width>=96&&
      e.scrollWidth<=e.clientWidth+1&&bounds.height>=44&&e.getAttribute('aria-disabled')==='true'};
   });
   assert.ok(stamp.fits,tape+' '+width+' '+JSON.stringify(stamp));
   assert.ok(stamp.lines<=(locale==='zh'?1:2));
   assert.match(stamp.check,/polygon/);
   assert.match(stamp.fill,tape==='p3r'?/rgb\(5, 34, 106\)/:/rgb\(237, 0, 38\)/);
  }
 }
 assert.deepEqual(errors,[]);
});

test('full-screen cuts accept another tap immediately and each sound control emits one command',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 t.after(()=>browser.close());
 for(const tape of ['p5r','p3r']){
  const {page,errors}=await openPhone(browser,tape);
  const sequence=await page.evaluate(()=>{
   nav('music');
   const cut=document.querySelector('.persona-cut');
   const bounds=cut.getBoundingClientRect(),first=cut.getAnimations({subtree:true});
   const duration=cut.getAnimations()[0].effect.getTiming().duration;
   enterReadingSection();
   return {full:bounds.top===0&&bounds.width===innerWidth&&bounds.height===innerHeight,
    passes:getComputedStyle(cut).pointerEvents==='none',
    cancelled:first.every(a=>a.playState==='idle'),duration,
    count:document.querySelectorAll('.persona-cut').length,word:cut.querySelector('strong').textContent};
  });
  assert.deepEqual(sequence,{full:true,passes:true,cancelled:true,duration:tape==='p5r'?625:810,count:1,word:'READ'});
  await page.evaluate(()=>{sfxCalls.length=0});
  await page.locator('label[for=section-music]').tap();
  await page.locator('label[for=section-books]').tap();
  assert.deepEqual(await page.evaluate(()=>sfxCalls),['switch','switch']);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(()=>{nav('settings');sfxCalls.length=0});
  const panel=page.locator('.persona-audio');
  await panel.locator('summary').tap();
  for(const key of ['tap','switch','back'])await panel.locator('[data-listen='+key+']').tap();
  assert.deepEqual(await page.evaluate(()=>sfxCalls),['tap','switch','back']);
  await panel.locator('[data-pick=back]').tap();
  assert.equal(await page.evaluate(()=>lastPicked),'back');
  await panel.locator('[data-level="0"]').tap();
  assert.equal(await panel.locator('[data-listen]').count(),0);
  await panel.locator('[data-level="2"]').tap();
  assert.equal(await panel.locator('[data-listen]').count(),3);
  await page.evaluate(()=>{state.tapeTheme='studio';render();sfxCalls.length=0;PersonaUI.cue('tap')});
  assert.equal(await panel.count(),0);
  assert.deepEqual(await page.evaluate(()=>sfxCalls),[]);
  assert.deepEqual(errors,[]);
  await page.close();
 }
});

test('Printed rails retain their markers and menu without attaching hidden glass filters',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 t.after(()=>browser.close());
 const {page,errors}=await openPhone(browser,'p3r');
 await page.waitForFunction(()=>[...document.fonts].some(f=>f.family==='Tape Shelf Serif'&&f.status==='loaded'));
 assert.equal(await page.evaluate(()=>[...document.fonts].find(f=>f.family==='Tape Japanese Serif')?.status),'unloaded');
 await page.emulateMedia({reducedMotion:'reduce'});
 const sections=page.locator('#app-sections');
 for(const tape of ['p3r','studio','p5r','studio']){
  await page.evaluate(theme=>{state.tapeTheme=theme;render();enterReadingSection()},tape);
  await page.waitForFunction(()=>document.querySelector('.novel-channel>.drop-lens')?.offsetWidth>0);
  const rails=await page.evaluate(()=>{
   window.LiquidGlass.refresh(true);
   return [...document.querySelectorAll('.novel-channel,.archive-dock,.archive-view-controls')].map(el=>{
    const marker=el.querySelector('.drop-lens'),button=el.querySelector('button[aria-pressed=true],button[aria-current=page],button.active');
    const x=n=>{const r=n.getBoundingClientRect();return r.left+r.width/2};
    return {aligned:!!button&&!!marker&&!marker.hidden&&Math.abs(x(marker)-x(button))<2,
     refracts:!!marker?.style.getPropertyValue('--liquid-refraction')};
   });
  });
  assert.equal(rails.length,3);
  for(const rail of rails)assert.deepEqual(rail,{aligned:true,refracts:tape==='studio'},tape+' '+JSON.stringify(rails));
  await page.locator('label[for=section-music]').tap();
  await page.waitForSelector('body[data-route=rhine]');
  const menu=page.locator('#header .quick-tools summary');
  await menu.tap();
  await sections.waitFor({state:'hidden'});
  await menu.tap();
  await sections.waitFor({state:'visible'});
 }
 assert.deepEqual(errors,[]);
});

test('Persona switch positions and follow marks show both states at phone width',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 t.after(()=>browser.close());
 for(const tape of ['p3r','p5r']){
  const {page,errors}=await openPhone(browser,tape,null,{width:320,height:710});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(()=>{state.showChinese=true;state.theme='dark';render()});
  const menu=page.locator('.quick-tools > summary');
  await menu.tap();
  const language=page.locator('#header .header-chinese-switch');
  const mode=page.locator('#header .header-day-night');
  const handles=()=>page.evaluate(()=>['.zh-bb8','.header-day-night__circle-container'].map(selector=>{
   const el=document.querySelector('#header '+selector),r=el.getBoundingClientRect(),p=el.parentElement.getBoundingClientRect();
   const css=getComputedStyle(el);
   return {right:r.left+r.width/2>p.left+p.width/2,flat:css.boxShadow==='none'&&css.clipPath!=='none',
    fits:r.left>=p.left&&r.right<=p.right&&r.top>=p.top&&r.bottom<=p.bottom&&p.right<=innerWidth};
  }));
  const expected=right=>Array(2).fill({right,flat:true,fits:true});
  assert.deepEqual(await handles(),expected(true));
  await mode.tap();
  assert.equal(await mode.getAttribute('aria-checked'),'false');
  await language.tap();
  assert.equal(await language.locator('input').isChecked(),false);
  if(!await mode.isVisible())await menu.tap();
  assert.deepEqual(await handles(),expected(false));
  await menu.tap();
  await page.evaluate(()=>{
   nav('theater');
   const room=document.querySelector('.theater-room');
   const panel=document.createElement('section');
   panel.id='theater-source-panel';
   room.replaceChildren(panel);
   anime.days[anime.day]=[{title:'日落'},{title:'星空'}];
   anime.favorites=[{title:'星空'}];
   panel.innerHTML=animeSchedule();
  });
  const tags=await page.locator('.an-posters .an-star').evaluateAll(els=>els.map(el=>{
   const css=getComputedStyle(el,'::before'),r=el.getBoundingClientRect();
   return {on:el.ariaPressed,fill:css.background,cut:css.clipPath,hit:r.height>=44&&r.width>=44,
    corner:document.elementFromPoint(r.x+3,r.y+3)?.closest('.an-star')===el};
  }));
  assert.deepEqual(tags.map(v=>v.on),['false','true']);
  assert.ok(tags.every(v=>v.hit&&v.corner&&v.cut!=='none'),JSON.stringify(tags));
  assert.notEqual(tags[0].fill,tags[1].fill);
  assert.deepEqual(errors,[]);
  await page.close();
 }
});

test('Android section changes reuse the same shelf, update progress and keep the reading action above the dock',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 t.after(()=>browser.close());
 const {page,errors}=await openPhone(browser,'p3r');
 const first=await measure(page,'books');
 assert.ok(first.newVolumes>=10);
 const music=await measure(page,'music');
 assert.equal(await page.locator('.archive-dock:visible').count(),0);
 assert.equal(await page.evaluate(()=>panelCalls.at(-1)[0]>0),true);
 await page.evaluate(()=>{
  const id=readingBooks[0].id;
  state.books={...state.books,[id]:{page:1,updatedAt:Date.now()}};
 });
 const warm=await measure(page,'books');
 assert.equal(warm.newVolumes,0,'do not rebuild the 3D volumes when returning from music');
 assert.match(await page.locator('.edition-actions button').first().textContent(),/继续阅读/);
 assert.ok(first.buttonClearance>=6&&warm.buttonClearance>=6,'fixed dock overlaps the reading action');
 assert.equal(music.cutMs,810,'retain the full P3 clock sequence');
 assert.equal(warm.cutMs,810);
 await page.evaluate(()=>{
  nav('music');
  state.localBooks=[{id:'local-live',title:'新しい一冊',author:'テスト',pages:9}];
  state.books['local-live']={page:2,updatedAt:Date.now()+1};
  enterReadingSection();
 });
 await page.locator('.shelf-tile[data-value=local-live]').waitFor({state:'attached'});
 assert.equal(await page.locator('.archive-volume').count(),20);
 await page.locator('#book-shelf-search').fill('新しい');
 await page.locator('#book-shelf-list .book-shelf-row').filter({hasText:'新しい一冊'}).waitFor();
 await page.evaluate(()=>{nav('music');enterReadingSection()});
 assert.equal(await page.locator('#book-shelf-search').inputValue(),'');
 assert.equal(await page.locator('.archive-stage').count(),1);
 assert.deepEqual(errors,[]);
});

test('P5R and P3R keep the title, arrows and main action clear on phone and resize',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 t.after(()=>browser.close());
 const {page,errors}=await openPhone(browser,'p5r');
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.evaluate(()=>enterReadingSection());
 for(const tape of ['p5r','p3r','studio']){
  await page.evaluate(theme=>{state.tapeTheme=theme;render()},tape);
  const binding=await page.evaluate(()=>{
   const cover=getComputedStyle(document.querySelector('#recent-shelf .archive-volume-cover'));
   const header=getComputedStyle(document.querySelector('.reading-library .archive-header'));
   return {size:cover.backgroundSize,repeat:cover.backgroundRepeat,z:header.zIndex};
  });
  assert.equal(binding.size,'10% 100%',tape);
  assert.equal(binding.repeat,'no-repeat',tape);
  if(tape!=='studio')assert.equal(binding.z,'1',tape);
  for(const [width,height] of [[360,800],[320,640],[393,852],[412,915],[768,1024]]){
   await page.setViewportSize({width,height});
   await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
   const result=await page.evaluate(()=>{
    const rect=s=>document.querySelector('#recent-shelf '+s).getBoundingClientRect();
    const dock=document.querySelector('.archive-dock').getBoundingClientRect();
    const title=rect('h2'),button=rect('.edition-actions button'),stage=rect('.archive-stage'),arrows=rect('.archive-flip');
    const clear=r=>r.bottom<=dock.top||r.top>=dock.bottom||r.right<=dock.left||r.left>=dock.right;
    return {uncovered:[title,button,arrows,stage].every(clear)&&(innerWidth>=720||arrows.top>=button.bottom),
     valid:stage.height>155&&stage.width>=Math.min(innerWidth*.75,320)&&title.width>=90&&button.height>=40&&document.documentElement.scrollWidth<=innerWidth};
   });
   assert.deepEqual(result,{uncovered:true,valid:true},tape+' '+width+'x'+height+' '+JSON.stringify(result));
  }
 }
 assert.deepEqual(errors,[]);
});

test('Persona source and playlist dialogs keep the label clickable and all actions on screen',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 t.after(()=>browser.close());
 const {page,errors}=await openPhone(browser,'p3r');
 await page.emulateMedia({reducedMotion:'reduce'});
 const modal=page.locator('#modal');
 for(const tape of ['p3r','p5r']){
  for(const [width,height,mode,locale] of [[320,640,'dark','zh'],[382,849,'light','ja'],[1120,800,'dark','en']]){
   await page.setViewportSize({width,height});
   await page.evaluate(({tape,mode,locale})=>{
    state.tapeTheme=tape;state.theme=mode;state.showChinese=locale==='zh';state.lang=locale==='ja'?'ja':'en';
    render();
    window.sourceChanges=[];
    Android.musicLxFallbackEnabled=()=>true;
    Android.setMusicLxFallback=enabled=>{sourceChanges.push(enabled);return true};
    recordOnline.lx={name:'仓库音源整合',hosts:['cdn.example.org','music.example.org']};
    lxSourceDialog();
   },{tape,mode,locale});
   const area=modal.locator('.lx-fallback-row');
   const box=area.locator('#lx-fallback');
   await area.waitFor();
   assert.equal(await box.isChecked(),true);
   const sizes=await area.evaluate(el=>[el.clientHeight,el.firstElementChild.offsetWidth,el.firstElementChild.offsetHeight]);
   assert.ok(sizes[0]>=44&&sizes[1]===22&&sizes[2]===22,tape+' '+width+' '+sizes);
   await area.locator('span').tap();
   assert.equal(await box.isChecked(),false);
   assert.deepEqual(await page.evaluate(()=>sourceChanges),[false]);
   for(const type of ['lxScript','playlist']){
    if(type==='playlist')await page.evaluate(()=>{closeDialog();playlistDialog()});
    await modal.locator('[data-online-form='+type+']').waitFor();
    const result=await modal.evaluate(el=>{
     const r=el.getBoundingClientRect();
     const actions=[...el.querySelectorAll('button.btn')];
     return {fits:r.left>=0&&r.right<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1,
      actions:actions.length,hit:actions.every(e=>e.offsetHeight>=44&&e.scrollWidth<=e.clientWidth+1)};
    });
    assert.deepEqual(result,{fits:true,actions:3,hit:true},[tape,width,type,JSON.stringify(result)].join(' '));
   }
   await page.evaluate(()=>closeDialog());
  }
 }
 assert.deepEqual(errors,[]);
});

test('Phone shelf reuses only local side art and respects the latest selection, order and single-book state',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 t.after(()=>browser.close());
 const {page,errors}=await openPhone(browser,'p3r',null,{width:360,height:808});
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.waitForFunction(()=>preparedArchive?.deck.classList.contains('paper-ready'));
 assert.deepEqual(await page.evaluate(()=>({
  dom:document.querySelectorAll('.archive-stage').length,entry:archiveSelection.shelf,
  attached:preparedArchive.stage.isConnected,active:!!activeArchive
 })),{dom:0,entry:'',attached:false,active:false});
 const first=await page.evaluate(()=>{
  const deck=preparedArchive.deck;
  state.books={...state.books,'shelf-demo-4':{page:1,updatedAt:Date.now()}};
  enterReadingSection();
  return [deck===activeArchive.deck,activeArchive.books[0].id,archiveSelection.shelf,!!preparedArchive];
 });
 assert.deepEqual(first,[true,'shelf-demo-4','shelf-demo-4',false]);
 const verify=()=>page.evaluate(()=>{
  const view=activeArchive;
  return view.nodes.filter(n=>n.jacket&&!n.element.hidden).every(n=>{
   const e=n.element,side=Math.abs(n.lane-Math.round(view.position))>1;
   const style=getComputedStyle(e,'::before'),art=getComputedStyle(e.querySelector('.shelf-art'));
   return (side?style.backgroundImage.includes('shelf-paper.png')&&art.display==='none':
     style.backgroundImage==='none'&&art.display!=='none')&&
    getComputedStyle(n.spine).display!=='none'&&n.spine.textContent===n.book.title&&
    Number(e.querySelector('.shelf-no').textContent)===n.index+1;
  });
 });
 assert.equal(await verify(),true);
 for(const step of [1,3,-2,10,-13]){
  await page.evaluate(i=>moveArchive(i),step);
  assert.equal(await verify(),true,'Side art must follow the selected volume');
 }
 const single=await page.evaluate(()=>{
  setArchiveBooks(activeArchive,[readingBooks[1]]);
  const node=activeArchive.nodes[0],e=node.element;
  return [getComputedStyle(e,'::before').backgroundImage,getComputedStyle(e.querySelector('.shelf-art')).display];
 });
 assert.deepEqual(single,['none','block']);
 assert.deepEqual(errors,[]);
});

test('On tablet the archive retains touch and keyboard selection after returning from media',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 t.after(()=>browser.close());
 const {page,errors}=await openPhone(browser,'p3r',null,{width:1120,height:800});
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.evaluate(()=>enterReadingSection());
 const stage=page.locator('#recent-shelf .archive-stage');
 const count=page.locator('#recent-shelf .archive-flip output');
 await stage.waitFor();
 const start=await count.textContent();
 const bounds=await stage.boundingBox();
 const x=bounds.x+bounds.width*.76,y=bounds.y+bounds.height*.48;
 await page.mouse.move(x,y);
 await page.mouse.down();
 await page.mouse.move(x-104,y,{steps:16});
 // A fast fling can legitimately wrap around all ten books. Hold the new
 // position until the gesture's 60 ms velocity window expires.
 await page.waitForTimeout(90);
 await page.mouse.up();
 await page.waitForFunction(()=>!activeArchive?.motion);
 const next=await count.textContent();
 assert.notEqual(next,start);
 await page.evaluate(()=>{nav('music');enterReadingSection()});
 assert.equal(await count.textContent(),next);
 await stage.press('ArrowRight');
 await page.waitForFunction(()=>!activeArchive?.motion);
 assert.notEqual(await count.textContent(),next);
 const tile=page.locator('#book-shelf-list .shelf-tile').first();
 await tile.scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>!document.querySelector('.shelf-grid.shelf-below-fold'));
 assert.equal(await page.locator('#book-shelf-list .shelf-tile').count(),10);
 assert.equal(await page.locator('#recent-shelf .archive-volume').count(),20);
 assert.deepEqual(errors,[]);
});

test('The themed player and library leave the focused book and each other reachable',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 t.after(()=>browser.close());
 const {page,errors}=await openPhone(browser,'p3r');
 await page.emulateMedia({reducedMotion:'reduce'});
 for(const tape of ['p3r','p5r','lotm']){
  for(const [width,height,dark] of [[320,640,true],[360,800,true],[393,852,false],[1120,800,true]]){
   await page.setViewportSize({width,height});
   await page.evaluate(({tape,dark})=>{
    state.tapeTheme=tape;state.theme=dark?'dark':'light';state.showChinese=true;
    render();enterReadingSection();
    renderRhineIsland({title:'演示曲目 · A title that needs to be shortened',artist:'Test',playing:true});
   },{tape,dark});
   for(const size of ['normal','large','mini']){
    await page.evaluate(size=>document.querySelector('#rhine-live').dataset.size=size,size);
    await page.evaluate(async()=>{
     await document.fonts.ready;
     for(let i=0;i<5;i++)await new Promise(done=>requestAnimationFrame(done));
    });
    const result=await page.evaluate(()=>{
     const g=s=>document.querySelector(s);
     const rect=s=>g(s).getBoundingClientRect();
     const stage=rect('#recent-shelf .archive-stage'),dock=rect('.archive-dock'),player=rect('#rhine-live');
     const clear=(a,b)=>a.bottom<=b.top+.1||a.top>=b.bottom-.1||a.left>=b.right-.1||a.right<=b.left+.1;
     const toggle=g('#rhine-live [data-command=toggle]');
     return {clear:clear(player,dock)&&clear(player,stage)&&clear(stage,dock),
      fits:player.left>=0&&player.right<=innerWidth&&player.bottom<=innerHeight&&
       dock.left>=0&&dock.right<=innerWidth&&g('#rhine-live').scrollWidth<=g('#rhine-live').clientWidth+1,
      flat:getComputedStyle(g('#rhine-live')).backdropFilter==='none',
      control:toggle.offsetWidth>=44&&toggle.offsetHeight>=44&&toggle.getAttribute('aria-label')==='暂停'};
    });
    assert.deepEqual(result,{clear:true,fits:true,flat:true,control:true},[tape,width,size,JSON.stringify(result)].join(' '));
   }
   await page.evaluate(()=>{renderRhineIsland({title:'',artist:'',playing:false})});
   await page.locator('#rhine-live').waitFor({state:'hidden'});
   if(tape==='lotm'&&width<720){
    const shelf=await page.locator('#recent-shelf').boundingBox();
    const banner=await page.locator('.lm-books').boundingBox();
    assert.ok(banner.y>=shelf.y+shelf.height,'tarot banner follows the portrait shelf');
   }
  }
 }
 assert.deepEqual(errors,[]);
});
