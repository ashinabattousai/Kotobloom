'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium}=require('playwright');
const rules=require('../assets/kazumi-rules.json');

test('screening room layouts, saved preferences, keyboard, privacy and timed comments',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const p=await browser.newPage({viewport:{width:1120,height:800}});
  p.setDefaultTimeout(4500);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(rules=>{
   window.commands=[];
   window.Android={loadSettings:()=>'{"providers":[],"active":""}',stopSpeech(){},setTheme(){},musicCommand(){},theaterCommand(action,raw,token){
    const data=JSON.parse(raw);commands.push({action,data});
    const reply=value=>setTimeout(()=>NativeEvent('theaterResult',{action,token,...value}),0);
    if(action==='animeRules')reply({rules,index:[]});
    if(action==='animeCalendar')reply({days:Array.from({length:7},(_,i)=>({weekday:{id:i+1},items:[
     {name_cn:'测试番剧',type:2,rating:{score:7.6}},{name_cn:'单集',type:2,rating:{score:8.3}}]}))});
    if(action==='open')setTimeout(()=>NativeEvent('theaterState',{token,playing:true,ready:true,desired:true,position:500,duration:600000,width:1600,height:900,status:'ready',error:''}),0);
    if(action==='pick')reply({text:'<i><d p="1,1,25,16777215">测试</d><d p="1,5,25,0">屏蔽</d></i>'});
   }};
  },rules);
  await p.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  await p.evaluate(()=>nav('theater'));
  const click=selector=>p.locator(selector).first().click();
  await click('.an-star');
  await click('[data-anime=favorites]');
  assert.equal(await p.locator('[data-anime=favorite]').count(),1);
  await click('[data-anime=settings]');
  await click('[data-key=touch]');
  await p.selectOption('[data-option=step]','20');
  await click('[data-key=screen]');
  await p.selectOption('[data-option=sort]','score');
  await click('[data-key=other]');
  await click('[data-option=privateMode]');
  await p.reload();await p.evaluate(()=>nav('theater'));
  await p.waitForSelector('.an-toolbar');
  assert.deepEqual(await p.evaluate(()=>[cinema.step,cinema.privateMode,anime.favorites.length]),[20,true,1]);
  assert.equal(await p.locator('[data-anime=title] strong').first().textContent(),'单集');
  for(const [width,height] of [[360,740],[800,1120],[1120,800]]){
   await p.setViewportSize({width,height});
   assert.ok(await p.evaluate(()=>document.querySelector('#anime-search input').clientWidth>75&&document.body.scrollWidth<=innerWidth));
  }
  await p.evaluate(async()=>{
   const detail={name:'blbl',source:'example',title:'测试'};
   anime.current={detail,roads:[{name:'线路 1',episodes:[{label:'第1集'}]}],road:0,index:0,id:'episode'};
   await openTheaterItem({id:'episode',kind:'anime',title:'第1集',detail});
  });
  await p.waitForFunction(()=>theater.ready);
  assert.ok(await p.evaluate(()=>{saveTheaterPosition();return anime.history.length===0}));
  // A ready player may still be seeking to the saved position before it draws.
  const phase=phase=>p.evaluate(phase=>NativeEvent('theaterState',{token:theater.token,phase,
   playing:true,ready:true,desired:true,position:500,duration:600000,width:1600,height:900,error:''}),phase);
  const intro=p.locator('#theater-stage .c-intro');
  await p.evaluate(()=>theater.openedAt=performance.now()-8000);
  for(const [name,text] of [['connecting','正在连接片源'],['preparing','正在读取视频'],['resuming','正在恢复进度'],['buffering','正在缓冲画面']]){
   await phase(name);
   assert.equal(await intro.isVisible(),true);
   assert.equal(await intro.locator('.c-loading span').textContent(),text);
  }
  assert.equal(await intro.locator('[data-cinema=switch]').isVisible(),true);
  assert.match(await intro.locator('time').textContent(),/\d+ s/);
  const artwork=new Set();
  for(const [width,height] of [[360,740],[800,1120],[1120,800]]){
   await p.setViewportSize({width,height});
   for(const theme of ['clubroom','original','after-school','studio']){
    const data=await p.evaluate(async theme=>{
     document.body.dataset.tapeTheme=theme;
     await new Promise(requestAnimationFrame);layoutTheater();
     const image=getComputedStyle(document.querySelector('.c-intro')).backgroundImage;
     const src=image.match(/url\("([^"]+)"\)/)[1],preview=new Image();
     preview.src=src;await preview.decode();
     return [src,document.documentElement.scrollWidth<=innerWidth,
       getComputedStyle(document.querySelector('.c-scenery')).clipPath.startsWith('polygon(')];
    },theme);
    artwork.add(data[0]);assert.deepEqual(data.slice(1),[true,true]);
   }
  }
  assert.equal(artwork.size,4);
  await phase('');assert.equal(await intro.isVisible(),false);
  await p.evaluate(()=>NativeEvent('theaterState',{token:theater.token,status:'error',ready:false,
   position:500,duration:600000,error:'线路暂时不可用'}));
  assert.equal(await intro.locator('.c-loading span').textContent(),'线路暂时不可用');
  await click('[data-cinema=retry]');
  await p.waitForFunction(()=>theater.ready&&!theater.error);
  assert.equal(await p.evaluate(()=>commands.filter(c=>c.action==='open').at(-1).data.reuse),false);
  assert.equal(await intro.isVisible(),false);
  await p.keyboard.press('ArrowRight');
  assert.ok(await p.evaluate(()=>commands.some(c=>c.action==='seek'&&c.data.at===20500)));
  const seek=p.locator('#theater-seek'),box=await seek.boundingBox();
  await p.mouse.move(box.x+box.width*.04,box.y+box.height/2);await p.mouse.down();
  await p.mouse.move(box.x+box.width*.83,box.y+box.height/2,{steps:10});
  await p.mouse.up();
  const goal=await p.evaluate(()=>commands.filter(c=>c.action==='seek').at(-1).data.at);
  assert.ok(Math.abs(goal-498000)<15000,'drag to 83% sent '+goal);
  await p.evaluate(()=>NativeEvent('theaterState',{token:theater.token,playing:true,ready:true,desired:true,position:21400,duration:600000,width:1600,height:900,status:'state',error:''}));
  assert.ok(Math.abs(Number(await seek.inputValue())-goal)<1000,'late player tick pulled slider back to '+await seek.inputValue());
  await p.evaluate(at=>NativeEvent('theaterState',{token:theater.token,playing:true,ready:true,desired:true,position:at,duration:600000,width:1600,height:900,status:'state',error:''}),goal);
  // Quick successive drags must ignore a late completion from the first request.
  await p.evaluate(()=>{seekTheater(93000);seekTheater(472000);});
  const complete=async delta=>p.evaluate(delta=>NativeEvent('theaterState',{token:theater.token,seekSerial:theater.seekSerial+delta,seeking:false,playing:true,ready:true,desired:true,position:delta===0?472000:93000,duration:600000,width:1600,height:900,status:'state',error:''}),delta);
  await complete(-1);
  assert.equal(await seek.inputValue(),'472000');
  await complete(0);
  assert.ok(await p.evaluate(()=>!theater.pendingSeek));
  await click('.c-speed');
  const entries=p.locator('.c-quick [data-cinema=choose]');
  assert.equal(await entries.count(),9);
  assert.ok(await p.locator('.c-quick').evaluate(menu=>menu.scrollHeight<=menu.clientHeight+1),'all speeds fit on a wide tablet');
  const first=await entries.nth(0).boundingBox(),second=await entries.nth(1).boundingBox();
  assert.ok(second.y>first.y&&second.x===first.x);
  assert.equal(await p.locator('.c-quick [aria-pressed=true] svg').count(),1);
  await click('.c-quick [data-value="1.75"]');
  assert.ok(await p.locator('.c-quick').isHidden());
  assert.equal(await p.locator('.c-speed').textContent(),'1.75×');
  assert.ok(await p.locator('.c-episodes').isVisible());
  await click('.c-tabs [data-key=options]');
  for(const group of ['touch','screen','comments','other','play']){
   await click('.c-settings [data-key='+group+']');
   assert.ok(await p.evaluate(()=>document.querySelector('.c-side').scrollWidth<=document.querySelector('.c-side').clientWidth+2));
  }
  await click('#theater-rate + .choice-trigger');
  assert.equal(await p.locator('#choice-title').textContent(),'播放倍速');
  await click('[aria-label="关闭选项"]');
  await p.selectOption('#theater-rate','3');
  assert.ok(await p.evaluate(()=>commands.some(c=>c.action==='rate'&&c.data.rate===3)));
  await p.evaluate(()=>NativeEvent('theaterState',{token:theater.token,playing:true,ready:true,desired:true,position:500,duration:600000,width:1600,height:900,status:'rateUnavailable',error:''}));
  assert.equal(await p.locator('.c-speed').textContent(),'1×');
  assert.equal(await p.inputValue('#theater-rate'),'1');
  await click('.c-settings [data-key=comments]');
  await p.fill('[data-option=blocked]','屏蔽');
  await click('[data-cinema=import]');
  await p.waitForFunction(()=>cinemaState.comments.length===2);
  assert.equal(await p.evaluate(()=>{theater.position=1000;cinemaCommentsTick();return document.querySelector('#cinema-danmaku').textContent}),'测试');
  await click('[data-theater-action=fullscreen]');
  await click('.c-speed');
  await click('.c-quick [data-value="1"]');
  assert.equal(await p.locator('.c-speed').textContent(),'1×');
  await click('[data-cinema=drawer][data-key=options]');
  assert.ok(await p.locator('.c-side').isVisible());
  await click('[data-cinema=close]');
  await p.keyboard.press('f');
  await p.setViewportSize({width:390,height:820});
  assert.ok(await p.evaluate(()=>document.querySelector('.c-side').getBoundingClientRect().top>=document.querySelector('#theater-stage').getBoundingClientRect().bottom));
  await click('.c-speed');
  await click('.c-quick [data-value="0.75"]');
  assert.equal(await p.locator('.c-speed').textContent(),'0.75×');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
