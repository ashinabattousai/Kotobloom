'use strict';

const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const entry=pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href;
const ready=page=>page.waitForFunction(()=>document.querySelector('#nav').dataset.fluidState==='idle');

async function shot(page,name,locator){
 if(!process.env.KOTOBLOOM_QA_OUT)return;
 const options={path:path.join(process.env.KOTOBLOOM_QA_OUT,name+'.png'),animations:'disabled'};
 await (locator?locator.screenshot(options):page.screenshot(options));
}

(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
   const errors=[];
   const page=await browser.newPage({viewport:{width:430,height:850},hasTouch:true,isMobile:true});
   page.on('pageerror',error=>errors.push(error.message));
   await page.goto(entry);
   await page.emulateMedia({reducedMotion:'no-preference'});
   await ready(page);
   const cdp=await page.context().newCDPSession(page);
   const button=route=>page.locator(`#nav [data-value=${route}]`);
   async function point(route){
     const rect=await button(route).boundingBox();
     return {x:Math.round(rect.x+rect.width/2),y:Math.round(rect.y+rect.height/2)};
   }
   function touch(type,point){
     return cdp.send('Input.dispatchTouchEvent',{type,touchPoints:point?[point]:[]});
   }
   const center=()=>page.locator('.liquid-thumb').evaluate(element=>{
     const rect=element.getBoundingClientRect();
     return rect.x+rect.width/2;
   });
   const root=await point('home'),far=await point('chat'),back=await point('words');
   const dock=page.locator('.glass-dock');
   const maps=await page.evaluate(()=>LiquidGlass.stats.maps);
   await touch('touchStart',root);
   await touch('touchMove',far);
   await page.waitForFunction(x=>{
     const lens=document.querySelector('.liquid-thumb'),rect=lens.getBoundingClientRect();
     return lens.style.getPropertyValue('--glint-x')==='88%'&&Math.abs(rect.x+rect.width/2-x)<3;
   },far.x);
   assert.equal(await page.locator('#nav').getAttribute('data-fluid-state'),'pressed');
   await shot(page,'dock-drag-right',dock);
   await touch('touchMove',back);
   await page.waitForFunction(x=>{
     const lens=document.querySelector('.liquid-thumb'),rect=lens.getBoundingClientRect();
     return lens.style.getPropertyValue('--glint-x')==='12%'&&Math.abs(rect.x+rect.width/2-x)<3;
   },back.x);
   await shot(page,'dock-drag-left',dock);
   assert.equal(await page.evaluate(()=>LiquidGlass.stats.maps),maps);
   const held=await page.evaluate(()=>LiquidGlass.stats.frames);
   await page.waitForTimeout(120);
   assert.equal(await page.evaluate(()=>LiquidGlass.stats.frames),held,'Holding still stops frame work');
   await touch('touchEnd');
   assert.equal(await page.evaluate(()=>route),'words');
   // A new intentional tap must work immediately after releasing a drag.
   const practice=await point('listen');
   await touch('touchStart',practice);
   await touch('touchEnd');
   assert.equal(await page.evaluate(()=>route),'listen');
   await ready(page);
   const settled=await page.evaluate(()=>LiquidGlass.stats.frames);
   await page.waitForTimeout(150);
   assert.equal(await page.evaluate(()=>LiquidGlass.stats.frames),settled);

   await page.evaluate(()=>nav('home'));
   await ready(page);
   await touch('touchStart',root);
   await touch('touchMove',far);
   await touch('touchCancel');
   await ready(page);
   assert.equal(await page.evaluate(()=>route),'home');
   assert.ok(Math.abs(await center()-root.x)<3);

   // A native vertical pan starting over the navigation still scrolls the lesson page.
   const before=await page.evaluate(()=>{scrollTo(0,240);return scrollY;});
   await touch('touchStart',root);
   for(let step=1;step<=7;step++)await touch('touchMove',{...root,y:root.y-step*16});
   await touch('touchEnd');
   await page.waitForFunction(before=>scrollY>before+35,before);
   assert.equal(await page.evaluate(()=>route),'home');

   await page.emulateMedia({reducedMotion:'reduce'});
   await page.waitForFunction(()=>document.querySelector('#nav').dataset.fluidState==='reduced');
   const relaxed=await page.evaluate(()=>LiquidGlass.stats.frames);
   await touch('touchStart',root);
   await touch('touchMove',far);
   assert.ok(Math.abs(await center()-root.x)<3);
   await touch('touchEnd');
   assert.equal(await page.evaluate(()=>route),'chat');
   assert.ok(Math.abs(await center()-far.x)<3);
   assert.equal(await page.evaluate(()=>LiquidGlass.stats.frames),relaxed);

   const desktop=await browser.newPage({viewport:{width:1280,height:820}});
   desktop.on('pageerror',error=>errors.push(error.message));
   await desktop.addInitScript(()=>{
     window.Android={loadSettings:()=>JSON.stringify({providers:[],active:''}),stopSpeech(){},
       speakTracked(text,lang,speed,token){window.testAudioToken=token;}};
   });
   await desktop.goto(entry);
   await ready(desktop);
   // Contrasting bands under the real dock let us check the actual filter, not its declaration.
   const diagnostic=await desktop.addStyleTag({content:`
     .ambient-scene{display:none!important}
     body::before{content:none!important}
     main{visibility:hidden}
     body{background:repeating-linear-gradient(115deg,#6d8cfe 0 22px,#db54a0 22px 44px,#ffd472 44px 66px)!important}
   `});
   const nav=desktop.locator('#nav');
   const bent=await nav.screenshot({animations:'disabled'});
   await desktop.evaluate(()=>{
     const thumb=document.querySelector('.liquid-thumb');
     const filter=thumb.style.getPropertyValue('--liquid-refraction').match(/#([^"]+)/)[1];
     document.getElementById(filter).querySelector('feDisplacementMap').setAttribute('scale','0');
   });
   assert.notDeepEqual(bent,await nav.screenshot({animations:'disabled'}),'The nav lens bends real backdrop pixels');
   await diagnostic.evaluate(element=>element.remove());
   await desktop.reload();
   await ready(desktop);
   const cover=await desktop.locator('.study-home-links .tape-cover').first().boundingBox();
   await desktop.setViewportSize({width:1280,height:Math.ceil(cover.y+91)});
   await desktop.evaluate(()=>{
     const tile=document.querySelector('.study-home-links .tape-cover').getBoundingClientRect();
     const dock=document.querySelector('.glass-dock').getBoundingClientRect();
     scrollBy(0,tile.top-(dock.top-19));
   });
   await shot(desktop,'dock-over-study-cover');

   await desktop.setViewportSize({width:1280,height:820});
   const click=action=>desktop.locator(`[data-action="${action}"]`).first().click();
   await desktop.evaluate(()=>{openLesson('ja-work',false,1);});
   await click('play-lesson-line');
   const player=desktop.locator('#lesson-player');
   assert.equal(await player.getAttribute('data-playback'),'preparing');
   await desktop.evaluate(()=>NativeEvent('audioStarted',window.testAudioToken));
   assert.equal(await player.getAttribute('data-playback'),'playing');
   assert.equal(await desktop.locator('#global-player').isVisible(),false);
   await click('lesson-player-toggle');
   await shot(desktop,'lesson-glass-tablet');
   for(const [width,height]of [[320,570],[400,510],[1000,390],[1280,820]]){
     await desktop.setViewportSize({width,height});
     await desktop.waitForFunction(()=>{
       const dock=document.querySelector('.glass-dock').getBoundingClientRect();
       const player=document.querySelector('#lesson-player').getBoundingClientRect();
       return dock.top-player.bottom>=9||player.left-dock.right>=9;
     });
     const capsule=await player.boundingBox(),dock=await desktop.locator('.glass-dock').boundingBox();
     assert.ok(capsule.y>=0&&capsule.x>=0&&capsule.x+capsule.width<=width);
     assert.ok(dock.y-capsule.y-capsule.height>=9||capsule.x-dock.x-dock.width>=9,`Capsule clears dock at ${width} × ${height}`);
     if(width>=1000)assert.ok(capsule.x>width/2);
   }
   await click('lesson-player-toggle');
   await desktop.emulateMedia({reducedMotion:'reduce'});
   const contrast=await desktop.evaluate(()=>{
     const canvas=document.createElement('canvas');
     canvas.width=canvas.height=1;
     const ctx=canvas.getContext('2d',{willReadFrequently:true});
     function luminance(layers){
       ctx.clearRect(0,0,1,1);
       for(const [color,alpha]of layers){
         ctx.fillStyle=color;
         ctx.globalAlpha=alpha;
         ctx.fillRect(0,0,1,1);
       }
       return Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3)
         .map(channel=>channel/255)
         .map(channel=>channel<=.04045?channel/12.92:((channel+.055)/1.055)**2.4)
         .reduce((total,value,i)=>total+value*[.2126,.7152,.0722][i],0);
     }
     const ratio=(text,layers)=>{
       const levels=[luminance([[text,1]]),luminance(layers)].sort((a,b)=>b-a);
       return (levels[0]+.05)/(levels[1]+.05);
     };
     const results=[];
     for(const theme of ['light','dark'])for(const tapeTheme of ['studio','clubroom','after-school','original']){
       state.theme=theme;state.tapeTheme=tapeTheme;applyAppearance();
       const body=getComputedStyle(document.body);
       const tint=parseFloat(getComputedStyle($('.glass-dock')).getPropertyValue('--dock-tint'))/100;
       const backdrop=theme==='dark'?'white':'black';
       const dockBg=[[backdrop,1],[body.getPropertyValue('--surface'),tint]];
       const lens=getComputedStyle($('.liquid-thumb'),'::before').backgroundColor;
       const dockInk=getComputedStyle($('#nav button')).color;
       const playerBg=getComputedStyle($('#lesson-player')).backgroundColor;
       const captionInk=getComputedStyle($('#lesson-player-caption')).color;
       results.push({theme,tapeTheme,nav:ratio(dockInk,dockBg),
         lens:ratio(dockInk,[...dockBg,[lens,1]]),player:ratio(captionInk,[[backdrop,1],[playerBg,1]])});
     }
     return results;
   });
   for(const values of contrast){
     assert.ok(Math.min(values.nav,values.lens,values.player)>=4.5,JSON.stringify(values));
   }
   await click('lesson-player-toggle');
   assert.equal(await desktop.locator('#lesson-player-details').isVisible(),true);
   assert.equal(await desktop.locator('#lesson-player-details').evaluate(e=>getComputedStyle(e).animationName),'none');
   await desktop.evaluate(()=>{state.appearance='solid';applyAppearance();});
   assert.equal(await player.evaluate(e=>getComputedStyle(e).backdropFilter),'none');
   assert.equal(await nav.evaluate(e=>getComputedStyle(e,'::before').backdropFilter),'none');
   const bounds=await nav.boundingBox();
   assert.ok(bounds.width>0);
   assert.deepEqual(errors,[]);
   console.log('PASS: touch reversal and edge glint, drag and cancel, immediate next tap, vertical pan, reduced motion, real backdrop pixel refraction, dock clearance and player audio states');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
