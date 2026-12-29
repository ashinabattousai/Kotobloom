'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const url=pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href;
test('周会签收、晋升持久化，直达返回与多尺寸雾界布局',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(6000);
  await p.goto(url);
  const choose=async tape=>{
   await p.evaluate(()=>nav('settings'));
   await p.locator('#tape-theme + .choice-trigger').click();
   await p.locator('#choice-sheet [data-scene='+tape+']').click();
   await p.waitForFunction(t=>document.body.dataset.tapeTheme===t,tape);
  };
  await choose('lotm');
  await p.evaluate(()=>{state.daily[Core.day()]=12;save()});
  await p.reload();
  const act=id=>p.locator('#lotm [data-mystery='+id+']').first().click();
  const enter=id=>p.locator('#main [data-mystery='+id+']').first().click();
  const back=()=>p.evaluate(()=>window.appBack());
  await enter('path');
  await act('promote');
  await p.getByText('小丑',{exact:true}).first().waitFor();
  await back();
  assert.equal(await p.locator('#lotm[open]').count(),0);
  await enter('week');await act('sign');
  assert.equal(await p.locator('#lotm h2').innerText(),'塔罗会纪要');
  await back();
  await enter('clock');await act('secret');
  assert.match(await p.locator('#lotm h2').innerText(),/单片眼镜/);
  await back();
  await p.reload();
  await enter('hall');
  assert.match(await p.locator('#lotm').innerText(),/小丑/);
  assert.doesNotMatch(await p.locator('#lotm').innerText(),/已抽得|大阿卡那|自由抽牌/);
  await act('week');
  assert.equal(await p.locator('#lotm h2').innerText(),'塔罗会纪要');
  await act('close');
  for(const [width,height] of [[320,640],[844,390],[768,1024],[1120,800],[1280,800]]){
   await p.setViewportSize({width,height});
   for(const theme of ['light','dark']){
    await p.evaluate(t=>{state.theme=t;applyAppearance()},theme);
    await enter('hall');
    for(const view of ['hall','path','week','stars','card']){
     if(view!=='hall')await act(view);
     assert.ok(await p.locator('#lotm').evaluate(d=>d.scrollWidth<=d.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1),width+' '+view);
     const edge=await p.locator('#lotm').evaluate(d=>{
      const r=d.getBoundingClientRect();
      return [r.x,r.y,r.right-innerWidth,r.bottom-innerHeight,getComputedStyle(d).backdropFilter,getComputedStyle(d,'::backdrop').backdropFilter];
     });
     assert.deepEqual(edge,[0,0,0,0,'none','none'],'full-screen '+width+' '+view);
     if(view==='card'){
      const b=await p.locator('.lm-card').boundingBox();
      assert.ok(b.width>75&&b.height>=145&&b.y+b.height<=height,'card '+width);
      await act('flip');
      assert.equal(await p.locator('.lm-card').getAttribute('aria-pressed'),'true');
      assert.equal(await p.locator('.lm-card').evaluate(b=>b.getAnimations({subtree:true}).length),0);
     }
     if(view!=='hall')await back();
    }
    await act('close');
   }
  }
  await choose('studio');
  await p.evaluate(()=>nav('home'));
  assert.equal(await p.locator('[data-mystery]').count(),0);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});

test('每个场景只显示一张原图，离线翻面、拖动变光、停手静止，无整副牌加载',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--disable-webgl']});
 try{
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const errors=[],requests=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>requests.push(r.url()));
  p.setDefaultTimeout(6500);
  let releaseBack;
  const delayedBack=new Promise(resolve=>{releaseBack=resolve});
  await p.route('**/lotm/back.webp',async route=>{await delayedBack;await route.continue()});
  await p.goto(url);
  await p.waitForSelector('body:not(.app-booting)');
  await p.evaluate(()=>{state.tapeTheme='lotm';nav('home')});
  const mini=p.locator('#main .lm-mini'),card=p.locator('#lotm .lm-card');
  const first=await mini.getAttribute('data-i');
  await mini.locator('img').evaluate(img=>img.decode());
  await p.evaluate(()=>{render();MysteryUI.refresh()});
  assert.equal(await mini.getAttribute('data-i'),first);
  const faceUrls=()=>new Set(requests.filter(x=>/\/lotm\/\d+\.webp$/.test(x)));
  assert.equal(faceUrls().size,1);
  assert.ok(requests.some(x=>x.endsWith('/lotm/back.webp')),'warm only the shared reverse');
  await mini.tap();
  await card.waitFor();
  const warm=()=>card.locator('.lm-turner').evaluate(el=>el.classList.contains('has-back'));
  assert.equal(await warm(),false,'show the loaded front while waiting for the reverse');
  releaseBack();
  assert.deepEqual(await card.locator('img').evaluateAll(async list=>Promise.all(list.map(async img=>{await img.decode();return img.naturalWidth}))),[450,450]);
  assert.equal(await p.locator('#lotm canvas,#lotm select,#lotm input,#lotm .lm-deck').count(),0);
  await p.waitForTimeout(580);
  const lightInsideFrame=await card.locator('.lm-side').evaluateAll(sides=>sides.every(side=>{
   const ink=getComputedStyle(side.querySelector('img')),frame=getComputedStyle(side);
   const foil=getComputedStyle(side.querySelector('.lm-foil-cut'));
   return frame.overflow==='visible'&&ink.borderRadius===frame.borderRadius&&ink.borderRadius!=='0px'&&
    foil.overflow==='hidden'&&foil.borderRadius==='0px'&&parseFloat(foil.left)>0&&parseFloat(foil.top)>0;
  }));
  assert.ok(lightInsideFrame,'round the artwork and keep the moving highlight inside the border');
  const glare=()=>card.locator('.lm-foil').first().evaluate(el=>Number(getComputedStyle(el).opacity));
  assert.ok(await glare()<=.3,'resting foil must leave the illustration readable');
  const b=await card.boundingBox();
  await p.mouse.move(b.x+b.width*.5,b.y+b.height*.5);await p.mouse.down();
  await p.mouse.move(b.x+b.width*.85,b.y+b.height*.25,{steps:6});
  await p.waitForFunction(()=>document.querySelector('.lm-tilt').style.transform.includes('rotateY')&&
    document.querySelector('.lm-foil').style.transform.includes('translate3d'));
  await p.waitForFunction(()=>Number(getComputedStyle(document.querySelector('.lm-foil')).opacity)>.9);
  await p.mouse.up();
  assert.equal(await card.getAttribute('aria-pressed'),'false','a drag must not flip the card');
  await p.waitForFunction(()=>document.querySelector('.lm-card').getAnimations({subtree:true}).length===0);
  assert.ok(await glare()<=.3,'stopping the drag restores the low glare');
  await card.tap();
  assert.equal(await card.getAttribute('aria-pressed'),'true');
  await card.tap();
  assert.equal(await card.getAttribute('aria-pressed'),'false');
  await p.waitForFunction(()=>document.querySelector('.lm-card').getAnimations({subtree:true}).length===0);
  // Chromium can suppress the next compatibility click after a fast flick.
  const cdp=await p.context().newCDPSession(p);
  const touch=(type,x)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x?
   [{x:b.x+b.width*x,y:b.y+b.height*.45,id:1}]:[]});
  await touch('touchStart',.2);
  for(const x of [.4,.7,.9])await touch('touchMove',x);
  await touch('touchEnd');
  assert.equal(await card.getAttribute('aria-pressed'),'false');
  await card.evaluate(el=>{
   window.suppressCompat=e=>e.stopImmediatePropagation();
   el.addEventListener('click',window.suppressCompat,true);
  });
  await touch('touchStart',.5);
  await touch('touchEnd');
  assert.equal(await card.getAttribute('aria-pressed'),'true','tap after flick without a compatibility click');
  await card.evaluate(el=>el.removeEventListener('click',window.suppressCompat,true));
  await touch('touchStart',.4);
  await touch('touchCancel');
  assert.equal(await card.getAttribute('aria-pressed'),'true','cancel does not flip');
  await card.press('Enter');
  assert.equal(await card.getAttribute('aria-pressed'),'false','keyboard activation is independent');
  await cdp.detach();
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('#lotm[open]').count(),0);
  const seen=new Set([first]);
  for(const route of ['books','food-diary','music','games','home']){
   await p.evaluate(r=>nav(r),route);
   await mini.waitFor();
   assert.equal(await mini.count(),1);
   const next=await mini.getAttribute('data-i');
   assert.ok(!seen.has(next),route);
   seen.add(next);
   await mini.tap();
   assert.equal(await warm(),true,'the next entrance can start with the cached reverse');
   assert.equal(await card.locator('img').first().getAttribute('src'),'media/lotm/'+next+'.webp');
   await p.evaluate(()=>window.appBack());
   assert.equal(await p.locator('#lotm[open]').count(),0);
  }
  assert.equal(faceUrls().size,seen.size);
  assert.ok(!requests.some(x=>/lotm-(holo|art)\.js/.test(x)));
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});

test('星辰详情返回保持原位，原生唱片室的牌签避让播放界面',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--disable-webgl']});
 try{
  const p=await browser.newPage({viewport:{width:360,height:660},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  p.setDefaultTimeout(6000);
  await p.addInitScript(()=>{window.calls=[];window.Android={startupInsets:()=>'[0,0,0,0,0]',loadSettings:()=>'{"providers":[],"active":""}',stopSpeech(){},setTheme(dark,mode,tape){window.nativeTape=tape},musicCommand(){},setRhineIslandAllowed(){},musicOnlineVersion:()=>4,setRhinePanel(top,dark){calls.push({top,dark})},hasEmbeddedRhine:()=>true}});
  await p.goto(url);
  await p.waitForSelector('body:not(.app-booting)');
  await p.evaluate(()=>{state.tapeTheme='lotm';state.appearance='solid';nav('home')});
  await p.locator('#main [data-mystery=hall]').tap();
  await p.locator('#lotm [data-mystery=stars]').tap();
  await p.locator('#lotm [data-mystery=star]').last().tap();
  await p.locator('#lotm .lm-mini').tap();
  assert.match(await p.locator('#lotm h2').innerText(),/审判/);
  await p.evaluate(()=>appBack());
  assert.match(await p.locator('#lotm [aria-pressed=true]').innerText(),/审判/);
  await p.locator('#lotm [data-mystery=close]').tap();
  await p.locator('label[for=section-music]').tap();
  await p.waitForFunction(()=>calls.at(-1)?.top>0);
  const top=await p.evaluate(()=>calls.at(-1).top);
  await p.locator('#header .lm-mini').tap();
  await p.waitForFunction(()=>calls.at(-1)?.top===-1);
  await p.evaluate(()=>appBack());
  await p.waitForFunction(y=>calls.at(-1)?.top===y,top);
  await p.locator('label[for=section-home]').tap();
  assert.equal(await p.locator('#header .lm-mini').count(),0);
  assert.equal(await p.locator('#header .lm-mark').count(),1);
 }finally{await browser.close()}
});

test('请柬、快捷标题与学习区在窄屏和平板保留对比度和独立空间',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--disable-webgl']});
 try{
  const p=await browser.newPage({viewport:{width:800,height:1120},isMobile:true,reducedMotion:'reduce'});
  await p.goto(url);
  await p.evaluate(()=>{state.tapeTheme='lotm';state.theme='dark';nav('home')});
  await p.locator('.lm-letter').click();
  const contrast=await p.locator('#lotm .lm-paper>small').first().evaluate(el=>{
   const y=rgb=>rgb.map(x=>x/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
    .reduce((acc,x,i)=>acc+x*[.2126,.7152,.0722][i],0);
   const ink=getComputedStyle(el).color.match(/\d+/g).slice(0,3).map(Number);
   return (y([206,185,143])+.05)/(y(ink)+.05);
  });
  assert.ok(contrast>=4.5,'Faint invitation date on parchment: '+contrast);
  await p.locator('#lotm [data-mystery=close]').click();
  for(const [width,height] of [[320,640],[390,844],[768,1024],[800,1120],[1120,800],[1280,800]]){
   await p.setViewportSize({width,height});
   await p.evaluate(()=>{document.querySelector('.practice-prompt').textContent='A rainy afternoon on the way home from the library.'});
   const facts=await p.evaluate(()=>{
    const rect=s=>document.querySelector(s).getBoundingClientRect();
    const card=document.querySelector('.home-study');
    const art=getComputedStyle(card,'::after');
    const artLeft=rect('.home-study').right-parseFloat(art.right)-parseFloat(art.width);
    const titles=[...document.querySelectorAll('.tape-trio strong')];
    return {
      labels:titles.every(n=>n.offsetHeight<=parseFloat(getComputedStyle(n).fontSize)*1.75&&n.scrollWidth<=n.clientWidth+1),
      promptClear:rect('.practice-prompt').right<=artLeft+1,
      noOverflow:document.documentElement.scrollWidth<=innerWidth
    };
   });
   assert.deepEqual(facts,{labels:true,promptClear:true,noOverflow:true},'home width '+width);
   if(height>width){
    const coverage=await p.locator('.glass-dock').evaluate(el=>{
     const paper=getComputedStyle(el,'::before'),dock=el.getBoundingClientRect();
     return parseFloat(paper.width)>=innerWidth&&dock.bottom-parseFloat(paper.bottom)>=innerHeight-1&&
       /^rgb\(/.test(paper.backgroundColor)&&paper.content!=='none';
    });
    assert.ok(coverage,'opaque footer must extend to the bottom at '+width);
   }
  }
 }finally{await browser.close()}
});
test('黄铜分栏常显五个名称，触摸、滑动与切回普通主题均可用',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  await p.goto(url);
  await p.waitForSelector('body:not(.app-booting)');
  await p.evaluate(()=>{state.tapeTheme='lotm';nav('home')});
  const rail=p.locator('#app-sections');
  await p.waitForFunction(()=>!document.querySelector('#app-sections').dataset.optics,null,{timeout:1400});
  for(const [width,height] of [[320,640],[390,844],[800,1120],[1120,800],[1440,960]]){
   await p.setViewportSize({width,height});
   const entries=await rail.locator('label').evaluateAll(list=>list.map(el=>{
    const caption=el.querySelector('.section-caption'),box=el.getBoundingClientRect(),r=caption.getBoundingClientRect();
    return [caption.innerText,getComputedStyle(caption).opacity,box.height>=44&&box.width>=44&&r.width>10&&r.x>=box.x&&r.right<=box.right];
   }));
   assert.deepEqual(entries,['学习','阅读','饮食','影音','游戏'].map(x=>[x,'1',true]),'width '+width);
   assert.equal(await rail.evaluate(b=>getComputedStyle(b).boxShadow),'none');
  }
  await p.evaluate(async()=>{await loadInterfaceCopy();state.showChinese=false});
  for(const lang of ['en','ja']){
   await p.evaluate(l=>{state.lang=l;nav('home');syncInterfaceLocale()},lang);
   for(const width of [320,360,390,520,640,1040,1120,1280]){
    await p.setViewportSize({width,height:840});
    assert.ok(await rail.locator('label').evaluateAll(nodes=>nodes.every(label=>{
     const clip=label.getBoundingClientRect(),cap=label.querySelector('.section-caption').getBoundingClientRect();
     return cap.left>=clip.left&&cap.right<=clip.right;
    })),lang+' '+width+' caption overflow');
   }
  }
  await p.evaluate(()=>{state.showChinese=true;nav('home');syncInterfaceLocale()});
  await p.setViewportSize({width:390,height:844});
  const slot=key=>rail.locator('label[for=section-'+key+']');
  await slot('food-diary').tap();
  await p.waitForSelector('body[data-section=food-diary] .lm-banner');
  const from=await slot('food-diary').boundingBox(),to=await slot('games').boundingBox();
  await p.mouse.move(from.x+from.width/2,from.y+25);
  await p.mouse.down();
  await p.mouse.move(to.x+to.width/2,to.y+25,{steps:6});
  await p.mouse.up();
  await p.waitForSelector('body[data-section=games] .lm-games');
  await p.waitForFunction(()=>document.querySelector('#app-sections').dataset.drop==='idle');
  await rail.locator('.section-glider').evaluate(async el=>Promise.allSettled(el.getAnimations().map(a=>a.finished)));
  const cursor=await rail.locator('.lm-needle').boundingBox();
  assert.ok(cursor&&Math.abs(cursor.x+cursor.width/2-to.x-to.width/2)<2);
  await p.evaluate(()=>{state.tapeTheme='studio';nav('home')});
  await p.waitForFunction(()=>document.querySelector('#app-sections').dataset.drop==='idle');
  assert.equal(await rail.locator('.lm-needle').isVisible(),false);
  assert.equal(await slot('books').locator('.section-caption').evaluate(el=>getComputedStyle(el).opacity),'0');
 }finally{await browser.close()}
});

test('平板内置书架复用原始矢量封面，收手后停止合成，仍能滑动切书',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const p=await browser.newPage({viewport:{width:1120,height:800},hasTouch:true,isMobile:true});
  p.setDefaultTimeout(6000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{window.Android={startupInsets:()=>'[0,0,0,0,0]',loadSettings:()=>'{"providers":[],"active":""}',stopSpeech(){},setTheme(){},rhineControl(){},musicCommand(){}}});
  await p.goto(url);
  await p.waitForSelector('body:not(.app-booting)');
  await p.evaluate(()=>{state.tapeTheme='lotm';state.theme='dark';nav('books')});
  const stage=p.locator('#recent-shelf .archive-stage');
  await stage.waitFor();
  assert.equal(await p.evaluate(()=>readingBooks.length),10);
  assert.equal(await stage.locator('.archive-volume').count(),20);
  assert.equal(await stage.locator('.shelf-art path').count(),0);
  const cover=await stage.locator('.shelf-art img').evaluateAll(async list=>{
   await Promise.all(list.map(img=>img.decode()));
   return [list.length,new Set(list.map(el=>el.src)).size,list.every(el=>el.naturalWidth>0)];
  });
  assert.deepEqual(cover,[18,9,true]);
  const current=()=>p.locator('.archive-caption h2').first().innerText();
  const initial=await current();
  const r=await stage.boundingBox();
  await p.mouse.move(r.x+r.width*.73,r.y+r.height*.62);
  await p.mouse.down();
  await p.mouse.move(r.x+r.width*.47,r.y+r.height*.62,{steps:12});
  // Release after the velocity window, so a loop cannot coast back to the same book.
  await p.waitForTimeout(110);
  await p.mouse.up();
  await p.waitForFunction(()=>activeArchive&&!activeArchive.motion&&!archivePointer);
  assert.notEqual(await current(),initial);
  assert.equal(await stage.locator('.archive-volume').first().evaluate(e=>getComputedStyle(e).willChange),'auto');
  await p.evaluate(()=>nav('home'));
  await p.locator('label[for=section-books]').tap();
  assert.equal(await p.locator('#main .lm-mini').count(),1);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});

test('廷根书桌内的练习、来信与打卡互不遮挡，切换主题不加载额外字体',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const p=await browser.newPage({viewport:{width:1120,height:800},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  p.setDefaultTimeout(6200);
  const errors=[],requests=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>requests.push(r.url()));
  await p.goto(url);
  await p.waitForSelector('body:not(.app-booting)');
  await p.evaluate(()=>document.fonts.ready);
  const extra=()=>requests.filter(s=>/lotm-title\.woff2|lotm\/(?:laid|orrery|thorn)\.svg/.test(s));
  assert.deepEqual(extra(),[]);
  await p.evaluate(()=>{state.tapeTheme='lotm';state.theme='dark';nav('home')});
  const mast=p.locator('#main .lm-mast.home-study');
  await mast.waitFor();
  await p.evaluate(()=>document.fonts.ready);
  assert.ok(extra().some(s=>s.endsWith('lotm-title.woff2')));
  assert.ok(await p.evaluate(()=>document.fonts.check('600 18px Tingen','黑荆棘安保公司')));
  const face=await mast.locator('.lm-mini').getAttribute('data-i');
  const exercise=p.locator('.lm-mast [data-action=typing-quick-start]');
  const prompt=await exercise.locator('.practice-prompt').innerText();
  for(const theme of ['light','dark']){
   await p.evaluate(t=>{state.theme=t;nav('home');},theme);
   await p.evaluate(()=>document.fonts.ready);
   for(const [width,height] of [[320,640],[390,844],[720,360],[800,1120],[1120,800],[1280,800],[1440,900]]){
    await p.setViewportSize({width,height});
    const result=await p.evaluate(()=>{
     const get=s=>document.querySelector(s),box=s=>get(s).getBoundingClientRect();
     const here=box('.lm-start'),study=box('.lm-mast .typing-entry'),card=box('.lm-mast .lm-mini');
     const header=box('#header .brand'),rail=box('#app-sections');
     const background=getComputedStyle(get('.lm-mast'),'::before');
     const stamp=box('[data-action=study-check-in]');
     const active=getComputedStyle(get('#nav button.active span')).color;
     return {
      width:document.documentElement.scrollWidth<=innerWidth+1,
      header:header.bottom<=rail.top+1||header.right<=rail.left+1,
      cover:background.display!=='none'&&background.backgroundImage.includes('scene-lotm.webp'),
      start:here.bottom<=innerHeight&&here.height>=48&&here.left>=study.left-1&&here.right<=study.right+1,
      hit:study.right<=card.left&&card.width>=48&&card.right<=innerWidth,
      stamp:innerWidth<1040||innerHeight<800||stamp.bottom<=innerHeight,
      ink:active==='rgb(255, 242, 216)',
      placement:innerWidth<816||box('.study-home-links').right<=box('.study-log-card').left
     }
    });
    for(const [name,ok] of Object.entries(result))assert.ok(ok,theme+' '+width+' '+name);
   }
  }
  await p.setViewportSize({width:1120,height:800});
  await p.locator('[data-action=study-check-in]').tap();
  assert.equal(await p.locator('[data-action=study-check-in]').getAttribute('aria-disabled'),'true');
  await p.locator('[data-action=study-history]').tap();
  assert.ok(await p.locator('#study-log-history').isVisible());
  assert.equal(await mast.locator('.lm-mini').getAttribute('data-i'),face);
  await exercise.tap();
  await p.locator('#typing-form').waitFor();
  assert.equal(await p.locator('.translation-prompt').innerText(),prompt);
  assert.ok((await p.locator('#typing-form').boundingBox()).width>=600);
  await p.evaluate(()=>{state.tapeTheme='studio';nav('home')});
  assert.equal(await p.locator('.lm-mast,.lm-start,.lm-journal').count(),0);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});

test('长书名、放大文字和多语言操作保留真实的点击区域',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const p=await browser.newPage({viewport:{width:320,height:640},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  p.setDefaultTimeout(6500);
  await p.goto(url);
  await p.waitForSelector('body:not(.app-booting)');
  await p.evaluate(async()=>{
   await loadInterfaceCopy();
   state.tapeTheme='lotm';state.nickname='VeryLongNickname';
   state.lastStudy={kind:'sentence',title:'We will have to change trains twice before we arrive at the station.'};
   state.goal=200;state.daily[Core.day()]=128;state.studyLog[Core.day()]={ms:900000,checkedIn:true};
   document.documentElement.style.setProperty('font-size','20px','important');
   document.documentElement.style.setProperty('--safe-top','26px');
   document.documentElement.style.setProperty('--safe-bottom','16px')
  });
  for(const language of ['zh-CN','en','ja']){
   await p.evaluate(l=>{state.lang=l==='ja'?'ja':'en';state.showChinese=l==='zh-CN';nav('home');syncInterfaceLocale()},language);
   await p.evaluate(()=>document.fonts.ready);
   for(const [width,height] of [[320,640],[390,844],[720,360],[800,1120],[1040,780],[1120,800]]){
    await p.setViewportSize({width,height});
    const flags=await p.evaluate(async()=>{
     await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
     const box=s=>document.querySelector(s).getBoundingClientRect();
     const btn=box('.lm-start'),face=box('.lm-mini'),card=box('.lm-mast .typing-entry');
     const fit=[...document.querySelectorAll('.lm-scene,.study-log-card,.lm-start,.lm-journal button,#nav button')]
      .every(el=>el.scrollWidth<=el.clientWidth+2);
     return {fit,noOverflow:document.documentElement.scrollWidth<=innerWidth+1,
      unique:document.querySelectorAll('.lm-mast .practice-foot span').length===0,
      action:btn.top<innerHeight&&btn.right<=card.right+1&&btn.right<face.left,
      preserved:document.querySelector('.practice-prompt').textContent===state.lastStudy.title};
    });
    for(const [name,ok] of Object.entries(flags))assert.ok(ok,language+' '+width+' '+name);
   }
  }
 }finally{await browser.close()}
});
