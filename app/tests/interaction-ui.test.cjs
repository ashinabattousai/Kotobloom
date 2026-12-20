const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const{chromium}=require('playwright');
const root=path.resolve(__dirname,'../assets');
const server=http.createServer((q,r)=>{const f=path.join(root,q.url==='/'?'index.html':q.url.split('?')[0]);fs.readFile(f,(e,d)=>{if(e)return r.writeHead(404).end();r.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':f.endsWith('.webp')?'image/webp':'text/html');r.end(d)});});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true});try{
 const p=await b.newPage({viewport:{width:1200,height:850}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{window.haptics=0;window.Android={loadSettings:()=>JSON.stringify({providers:[],active:''}),stopSpeech:()=>{},haptic:()=>haptics++};});
 await p.goto('http://127.0.0.1:'+server.address().port);await p.locator('.welcome-strip').waitFor();
 const motion=await p.evaluate(()=>{
  const main=document.querySelector('#main');
  const pageAnimations=()=>main.getAnimations({subtree:true}).filter(a=>
    !(a instanceof CSSAnimation)&&a.effect.target.parentElement===main);
  nav('work');
  const previous=pageAnimations();
  nav('home');
  nav('words');
  const current=pageAnimations();
  return {
    previous:previous.length,
    cancelled:previous.every(a=>a.playState==='idle'),
    count:current.length,
    activeTargets:new Set(current.map(a=>a.effect.target)).size,
    parent:main.getAnimations().length
  };
 });
 assert.ok(motion.previous&&motion.cancelled,'Interrupt all old page transitions');
 assert.ok(motion.count>0,'Animate the incoming children');
 assert.equal(motion.activeTargets,motion.count,'Each incoming child has one transition');
 assert.equal(motion.parent,0,'Keep the main element outside the animation');
 await p.waitForFunction(()=>!!document.querySelector('.library-overview')&&!document.querySelector('#main').getAnimations({subtree:true}).length,null,{timeout:5000});
 await p.evaluate(()=>window.scrollTo(0,650));const y=await p.evaluate(()=>scrollY);await p.locator('.header-search').click();
 const lookup=p.locator('#lookup-input');
 assert.equal(await lookup.evaluate(e=>e===document.activeElement),false,'Opening lookup should not summon the keyboard');
 await lookup.click();
 assert.equal(await lookup.evaluate(e=>e===document.activeElement),true,'Tap focuses the search field');
 await p.evaluate(()=>appBack());await p.waitForTimeout(300);assert.ok(Math.abs(await p.evaluate(()=>scrollY)-y)<2);
 await p.evaluate(()=>nav('home'));await p.waitForTimeout(300);
 await p.locator('.home-more summary').click();const link=p.locator('.saved-practice-row .small-link').first();await link.scrollIntoViewIfNeeded();const box=await link.boundingBox();await p.mouse.move(box.x+20,box.y+20);await p.mouse.down();await p.waitForTimeout(110);assert.notEqual(await link.evaluate(e=>getComputedStyle(e).scale),'none');await p.mouse.move(box.x+50,box.y-20);await p.mouse.up();await p.waitForTimeout(270);assert.equal(await link.evaluate(e=>e.getAnimations().length),0,'Scroll/cancel clears pressed state');assert.equal(await p.evaluate(()=>route),'home');
 await p.locator('.header-search').click();assert.ok(await p.evaluate(()=>haptics)>0,'Native feedback requested on a trusted control activation');
 for(const width of [320,390,800,1200]){await p.setViewportSize({width,height:850});for(const r of ['home','words','lookup','work','training','chat','listen','settings','typing']){await p.evaluate(r=>nav(r),r);await p.waitForTimeout(270);const v=await p.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,bad:[...document.querySelectorAll('.small-link,a[href]')].filter(e=>e.getBoundingClientRect().height&&(/underline/.test(getComputedStyle(e).textDecorationLine)||e.getBoundingClientRect().height<44)).map(e=>e.textContent)}));assert.equal(v.overflow,false,width+'/'+r);assert.deepEqual(v.bad,[],width+'/'+r+' link touch targets');}}
 await p.emulateMedia({reducedMotion:'reduce'});await p.evaluate(()=>nav('home'));assert.equal(await p.evaluate(()=>document.querySelector('#main').getAnimations({subtree:true}).length),0);assert.deepEqual(errors,[]);
 console.log('PASS interaction: interrupted navigation/cleanup, lookup focus and return scroll, press cancellation, native haptic bridge request, 44px quiet links across 320–1200 and reduced motion; hardware sensation not assessed.');
 }finally{await b.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
