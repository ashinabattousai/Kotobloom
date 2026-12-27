const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const{chromium}=require('playwright');
const root=path.resolve(__dirname,'../assets'),out=process.env.KOTOBLOOM_QA_OUT||path.join(require('node:os').tmpdir(),'kotobloom-v089/qa');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((req,res)=>{const file=path.join(root,req.url==='/'?'index.html':req.url.split('?')[0]);fs.readFile(file,(e,d)=>{if(e)return res.writeHead(404).end();res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.jpg')?'image/jpeg':file.endsWith('.webp')?'image/webp':'text/html');res.end(d);});});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true});try{
 const p=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
 await p.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(kind,...args){
    return kind==='webgl2'?null:get.call(this,kind,...args);
  };
 });
 p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:'+server.address().port);await p.waitForFunction(()=>window.LiquidGlass&&document.querySelector('.liquid-thumb'));await p.emulateMedia({reducedMotion:'no-preference'});
 // Background photograph must decode offline; ambient light moves, then pauses for focused reading and hidden pages.
 await p.evaluate(async()=>{const image=new Image();image.src='media/sakura-sky.jpg';await image.decode();});
 assert.equal(await p.locator('.room-light').evaluate(e=>getComputedStyle(e).animationName),'none','Ambient field must stay static');
 assert.equal(await p.locator('.practice-feature').evaluate(e=>getComputedStyle(e).webkitTapHighlightColor),'rgba(0, 0, 0, 0)');await p.keyboard.press('Tab');assert.ok(await p.evaluate(()=>{const e=document.activeElement,s=getComputedStyle(e);return e.matches(':focus-visible')&&s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>=2;}),'Keyboard focus must stay visible');
 // A diagnostic grid makes actual backdrop displacement measurable; it is never shipped as decoration.
 await p.addStyleTag({content:'body{background:repeating-linear-gradient(90deg,#cc6699 0 10px,#bbddff 10px 20px)!important}body::before{content:none!important}#mineral-particles,.ambient-scene{display:none!important}'});
 await p.evaluate(async()=>{
  await document.fonts.ready;
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 });
 const header=await p.locator('.header-tools').boundingBox();
 // Leave the fractional clipping edge outside the area used to measure the backdrop.
 const clip={x:Math.ceil(header.x)+2,y:Math.ceil(header.y)+2,width:Math.floor(header.width)-5,height:Math.floor(header.height)-5};
 const capture=()=>p.screenshot({clip,animations:'disabled'});
 const bent=await capture(), repeat=await capture();
 assert.deepEqual(bent,repeat,'Stable interior render before changing optics');
 await p.evaluate(()=>document.querySelectorAll('feDisplacementMap').forEach(e=>e.setAttribute('scale',0)));
 const flat=await capture();assert.notDeepEqual(bent,flat,'The filter must actually bend backdrop pixels, rather than only declare a CSS value');fs.writeFileSync(path.join(out,'optical-bent.png'),bent);fs.writeFileSync(path.join(out,'optical-flat.png'),flat);
 await p.reload();await p.waitForFunction(()=>window.LiquidGlass);await p.emulateMedia({reducedMotion:'no-preference'});
 for(const width of[390,1200]){await p.setViewportSize({width,height:844});await p.evaluate(()=>nav('home'));await p.waitForFunction(()=>document.querySelector('#nav').dataset.fluidState==='idle');
  const a=await p.locator('#nav [data-value=home]').boundingBox(),b=await p.locator('#nav [data-value=listen]').boundingBox();await p.mouse.move(a.x+a.width/2,a.y+a.height/2);await p.mouse.down();await p.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:8});assert.equal(await p.locator('#nav').getAttribute('data-fluid-state'),'pressed');await p.mouse.up();assert.equal(await p.evaluate(()=>route),'listen');await p.waitForFunction(()=>document.querySelector('#nav').dataset.fluidState==='idle');
  const before=await p.evaluate(()=>LiquidGlass.stats.frames);await p.waitForTimeout(160);assert.equal(await p.evaluate(()=>LiquidGlass.stats.frames),before,'No idle render loop');
 }
 await p.setViewportSize({width:390,height:844});await p.locator('.header-search').click();assert.equal(await p.evaluate(()=>route),'lookup');assert.equal(await p.locator('#lookup-input').evaluate(e=>e===document.activeElement),false,'Opening does not summon the keyboard');
 await p.locator('#lookup-input').click();assert.equal(await p.locator('#lookup-input').evaluate(e=>e===document.activeElement),true);await p.waitForFunction(()=>!document.querySelector('.liquid-morph'));await p.evaluate(()=>{nav('home');nav('words');nav('chat');nav('listen');});await p.waitForFunction(()=>document.querySelector('#nav').dataset.fluidState==='idle');assert.equal(await p.locator('#nav [aria-current]').getAttribute('data-value'),'listen');
 await p.emulateMedia({reducedMotion:'reduce'});await p.evaluate(()=>nav('home'));assert.equal(await p.evaluate(()=>LiquidGlass.stats.active),false);assert.equal(await p.locator('#nav').getAttribute('data-fluid-state'),'reduced');
 // Regression: a collapsing header margin exposed a flat strip above the body canvas.
 for(const width of[320,390,800,1200]){await p.setViewportSize({width,height:844});await p.evaluate(()=>{const r=document.documentElement;r.style.setProperty('--safe-top','28px');r.style.setProperty('--safe-bottom','32px');nav('home');});const g=await p.evaluate(()=>({top:document.body.getBoundingClientRect().top,header:document.querySelector('#header').getBoundingClientRect().top,navBottom:document.querySelector('#nav').getBoundingClientRect().bottom,overflow:document.documentElement.scrollWidth>innerWidth}));assert.equal(g.top,0,'Canvas must reach top of viewport');assert.ok(g.header>=28,'Header avoids status bar');assert.ok(g.navBottom<=844-32,'Navigation avoids gesture area');assert.equal(g.overflow,false);}
 await p.setViewportSize({width:390,height:450});await p.evaluate(()=>{document.body.classList.add('keyboard-open');nav('lookup');});assert.equal(await p.locator('#nav').isVisible(),false);const input=await p.locator('#lookup-input').boundingBox();assert.ok(input.y>=28&&input.y+input.height<450,'Lookup input remains within keyboard-reduced viewport');await p.evaluate(()=>{document.body.classList.remove('keyboard-open');document.documentElement.style.removeProperty('--safe-top');document.documentElement.style.removeProperty('--safe-bottom');});assert.deepEqual(errors,[]);
 await p.evaluate(()=>{state.appearance='solid';applyAppearance();nav('home')});for(const selector of ['#nav','.header-tools','.liquid-thumb']){const value=await p.locator(selector).evaluate(e=>getComputedStyle(e,'::before').backdropFilter);assert.equal(value,'none','Reduced transparency disables '+selector+' backdrop');}
 console.log('PASS liquid: backdrop pixel displacement A/B, horizontal phone/tablet dock drag, idle stop, interruption, lookup focus/morph cleanup, reduced motion, no top canvas gap, system-bar/gesture insets and keyboard-reduced viewport. Chromium; native acceptance separate.');
}finally{await browser.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
