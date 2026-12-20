'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {test}=require('node:test');
const {chromium}=require('playwright');

test('theater bridges anime playback, responsive captions and video card creation',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:1250,height:770},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
   const local={id:'theater-fixture',title:'Local lesson',kind:'local'};
   const video={token:'',desired:false,lookup:false,position:1700};
   window.fixture={video,commands:[],local,shortcuts:[],player,progress:[]};
   function player(status='state'){
    if(status==='ended')video.desired=false;
    NativeEvent('theaterState',{id:video.id,token:video.token,desired:video.desired,ready:true,
     playing:video.desired&&!video.lookup,position:video.position,duration:video.id===local.id?10000:600000,width:1920,height:1080,error:'',status});
   }
   window.Android={loadSettings:()=>'{"providers":[],"active":""}',stopSpeech(){},setTheme(){},
    musicCommand(){},captureCardAudio(){},captureVideoCard(token,start,end,at,request){
     fixture.shortcuts.push({token,start,end,at});
     setTimeout(()=>NativeEvent('tapeMedia',{token:request,image:'snap-'+'a'.repeat(64)+'.webp',audio:'clip-'+'b'.repeat(64)+'.m4a'}),0);
    },
    availableCardMedia(raw,token){setTimeout(()=>NativeEvent('tapeMedia',{token,available:JSON.parse(raw)}),0);},
    theaterCommand(action,raw,token){
     const data=JSON.parse(raw);
     fixture.commands.push({action,data,token});
     const reply=value=>setTimeout(()=>NativeEvent('theaterResult',{...value,action,token}),0);
     const playback=callback=>setTimeout(()=>{if(token===video.token){callback();player();}},0);
     if(action==='library')reply({items:[local]});
     if(action==='pick'&&data.kind==='video')reply(local);
     if(action==='open'){video.id=data.id;video.token=token;video.position=data.id===local.id?Math.max(data.at,1700):data.at;video.lookup=video.desired=false;setTimeout(()=>player('ready'),0);}
     if(action==='play')playback(()=>{video.desired=data.value;});
     if(action==='lookup')playback(()=>{video.lookup=data.value;});
     if(action==='seek')playback(()=>{video.position=data.at;});
    }
   };
  });
  const theater=(action,value)=>page.locator('[data-theater-action="'+action+'"]'+(value?'[data-value="'+value+'"]':'')).first();
  await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  await page.locator('label[for=section-music]').click();
  await page.locator('[data-action=nav][data-value=theater]:visible').click();
  assert.equal(await page.locator('label[for=section-music]').textContent(),'影音');
  const sidebar=page.getByRole('navigation',{name:'放映室侧栏'});
  assert.equal(await sidebar.getByRole('button',{name:'番剧'}).getAttribute('aria-current'),'page');
  await sidebar.getByRole('button',{name:'片库'}).click();
  await theater('open','0').click();
  await page.waitForFunction(()=>theater.ready);
  await page.evaluate(async()=>{
   await applyTheaterSubtitles('main','1\n00:00:01,200 --> 00:00:03,400\n学校に行きます。');
   await applyTheaterSubtitles('secondary','WEBVTT\n\n00:00:01.000 --> 00:00:03.500\n我要去学校。');
  });
  const layout=()=>page.evaluate(()=>{
   const stage=document.querySelector('#theater-stage').getBoundingClientRect();
   const side=document.querySelector('.theater-rail').getBoundingClientRect();
   return {right:stage.right,bottom:stage.bottom,width:stage.width,height:stage.height,top:side.top,left:side.left,rail:side.width};
  });
  const wide=await layout();
  assert.equal(wide.rail,340);
  assert.ok(wide.right<=wide.left);
  assert.ok(Math.abs(wide.width/wide.height-16/9)<0.01);
  await page.setViewportSize({width:390,height:844});
  const compact=await layout();
  assert.ok(compact.top>=compact.bottom);
  assert.ok(compact.width<390);
  for(const [width,height] of [[390,380],[800,390],[1280,800]]){
   await page.setViewportSize({width,height});
   await page.evaluate(()=>{
    for(const [side,size] of Object.entries({left:24,right:12,top:18,bottom:14})){
     document.documentElement.style.setProperty('--safe-'+side,size+'px');
    }
   });
   await theater('fullscreen').click();
   const frame=await page.locator('#theater-stage').boundingBox();
   const transport=await page.locator('.theater-transport').boundingBox();
   assert.ok(frame.x>=24 && frame.x+frame.width<=width-12,'Video frame clears side cutouts');
   assert.ok(frame.y>=18 && frame.height>=94,'Video stays visible under the title '+JSON.stringify({width,height,frame}));
   assert.ok(transport.y>=frame.y+frame.height-1 && transport.y+transport.height<=height-13,'Playback controls remain on screen '+JSON.stringify({width,height,frame,transport}));
   const tools=page.locator('.theater-playback-tools summary');
   await tools.click();
   assert.ok(await page.locator('#theater-rate').isVisible());
   await page.evaluate(()=>window.appBack());
   assert.ok(await tools.isVisible());
   assert.equal(await page.locator('.theater-playback-tools').getAttribute('open'),null);
   assert.ok(await tools.evaluate(el=>el===document.activeElement));
   await theater('fullscreen').click();
  }
  await page.evaluate(()=>{
   for(const side of ['left','right','top','bottom'])document.documentElement.style.removeProperty('--safe-'+side);
  });
  await page.setViewportSize({width:390,height:844});
  await page.locator('.theater-track-controls summary').click();
  await theater('translation').click();
  assert.equal(await page.locator('#theater-overlay .theater-secondary').evaluate(node=>getComputedStyle(node).filter),'blur(5.5px)');
  await theater('translation').click();
  assert.equal(await page.locator('#theater-overlay .theater-secondary').count(),0);
  await theater('translation').click();
  await theater('ab').click();
  await page.evaluate(()=>seekTheater(2050));
  await page.waitForFunction(()=>theater.position===2050);
  await theater('ab').click();
  await page.waitForFunction(()=>fixture.commands.some(cmd=>cmd.action==='loop'&&cmd.data.start===1700&&cmd.data.end===2050));
  await theater('ab').click();
  await page.waitForFunction(()=>theater.playing);
  await page.locator('#theater-overlay .theater-word').first().click();
  await page.waitForFunction(()=>fixture.video.lookup&&!theater.playing);
  await page.evaluate(()=>{
   Object.defineProperty(document,'hidden',{configurable:true,value:true});
   document.dispatchEvent(new Event('visibilitychange'));
   Object.defineProperty(document,'hidden',{configurable:true,value:false});
   document.dispatchEvent(new Event('visibilitychange'));
  });
  assert.ok(await page.evaluate(()=>fixture.video.lookup&&!theater.playing&&theater.wantsPlay));
  await theater('mine').click();
  assert.equal(await page.locator('#tape-draft-translation').textContent(),'我要去学校。');
  await page.locator('#tape-card-form [type=submit]').click();
  await page.locator('#modal').waitFor({state:'hidden'});
  const saved=await page.evaluate(()=>({card:state.custom.at(-1),args:fixture.shortcuts.at(-1)}));
  assert.equal(saved.card.sourceRef.kind,'video');
  assert.equal(saved.args.start,1080);
  assert.equal(saved.args.end,3600);
  assert.match(saved.card.audioClip,/\.m4a$/);
  assert.match(saved.card.imageSnap,/\.webp$/);
  await page.waitForFunction(()=>theater.playing);
  await page.evaluate(()=>showTapeCard(state.custom.at(-1)));
  assert.match(await page.locator('#modal .tape-snapshot').getAttribute('src'),/\.webp$/);
  await page.locator('#modal [data-action=tape-jump]').click();
  await page.waitForFunction(()=>fixture.commands.some(cmd=>cmd.action==='open'&&cmd.data.at===1080));
  await theater('tab','sources').click();
  await page.evaluate(async()=>{
   const play=index=>openTheaterItem({id:'ep-'+index,kind:'anime',title:'第 '+index+' 集'});
   window.hasNextAnimeEpisode=()=>theater.active?.id!=='ep-3';
   window.playNextAnimeEpisode=()=>play(Number(theater.active.id.slice(3))+1);
   window.onAnimeProgress=(record,position,duration)=>fixture.progress.push({id:record.id,position,duration});
   await play(1);
  });
  await page.waitForFunction(()=>theater.playing);
  assert.equal(await page.locator('.theater-rail').count(),0);
  await theater('jump','10').click();
  await page.waitForFunction(()=>fixture.video.position===10000);
  await page.locator('.c-tabs [data-key=options]').click();
  await page.selectOption('#theater-rate','1.5');
  await page.selectOption('#theater-fit','fill');
  await page.fill('#theater-opening','75');
  await page.fill('#theater-ending','60');
  await page.uncheck('#theater-auto-next');
  const prefs=await page.evaluate(()=>JSON.parse(localStorage.getItem('kotobloom.theater.playback')));
  assert.deepEqual(prefs,{rate:1.5,fit:'fill',opening:75,ending:60,autoNext:false});
  await page.locator('.c-tabs [data-key=episodes]').click();
  await theater('next-episode').click();
  await page.waitForFunction(()=>fixture.video.id==='ep-2'&&fixture.video.position===75000&&theater.playing);
  await page.evaluate(()=>seekTheater(555000));
  await page.waitForFunction(()=>theater.ended&&!theater.playing);
  assert.equal(await theater('toggle').getAttribute('aria-label'),'重播');
  await theater('toggle').click();
  await page.waitForFunction(()=>theater.playing&&fixture.video.position===0);
  await page.locator('.c-tabs [data-key=options]').click();
  await page.check('#theater-auto-next');
  await page.evaluate(()=>fixture.player('ended'));
  await page.waitForFunction(()=>fixture.video.id==='ep-3'&&fixture.video.position===75000&&theater.playing);
  assert.equal(await theater('next-episode').count(),0);
  assert.ok(await page.evaluate(()=>fixture.progress.some(p=>p.id==='ep-2'&&p.position===p.duration)));
  await page.evaluate(()=>window.appBack());
  await page.waitForFunction(()=>theater.tab==='sources');
  assert.ok(await page.evaluate(()=>!fixture.commands.some(c=>c.action==='subtitles')));
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
