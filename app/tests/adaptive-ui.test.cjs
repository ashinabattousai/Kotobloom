async function openTypingSetup(page) {
  const summary = page.locator('.typing-config:not([open]) summary');
  if(await summary.count()) await summary.click();
}
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const{chromium}=require('playwright');
const root=path.resolve(__dirname,'../assets'),out=process.env.KOTOBLOOM_QA_OUT||path.join(require('node:os').tmpdir(),'kotobloom-v0813/qa');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((q,r)=>fs.readFile(path.join(root,q.url==='/'?'index.html':q.url.split('?')[0]),(e,d)=>{if(e)return r.writeHead(404).end();r.setHeader('Content-Type',q.url.endsWith('.js')?'application/javascript':q.url.endsWith('.css')?'text/css':'text/html');r.end(d)}));
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});try{
 const p=await b.newPage(),errors=[],failures=[];let states=0;p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:'+server.address().port);
 // Simulate text enlargement independently of window size. Native uses WebSettings textZoom.
 async function scaleText(scale,selector='#main *,#header *,#nav button,#nav button span'){
  await p.evaluate(()=>{for(const{e,value,priority}of window.__qaFontNodes||[])if(e.isConnected){if(value)e.style.setProperty('font-size',value,priority);else e.style.removeProperty('font-size');}window.__qaFontNodes=[];});
  if(scale===1)return;await p.evaluate(({scale,selector})=>{const nodes=[...document.querySelectorAll(selector)].filter(e=>!e.closest('svg'));const sizes=nodes.map(e=>parseFloat(getComputedStyle(e).fontSize));nodes.forEach((e,i)=>{window.__qaFontNodes.push({e,value:e.style.getPropertyValue('font-size'),priority:e.style.getPropertyPriority('font-size')});e.style.setProperty('font-size',sizes[i]*scale+'px','important')});},{scale,selector});
 }
 async function inspect(label){
  const bad=await p.evaluate(()=>{
   const failures=[];if(document.documentElement.scrollWidth>innerWidth+1)failures.push('page overflow');
   for(const e of document.querySelectorAll('.glass-dock,.book-toolbar,dialog[open],#book-peek')){const r=e.getBoundingClientRect();if(r.width&&r.height&&(r.left<-.5||r.right>innerWidth+.5||r.top<-.5||r.bottom>innerHeight+.5))failures.push(e.className+' outside viewport');}
   for(const e of document.querySelectorAll('#main button,#main input,#main textarea')){const r=e.getBoundingClientRect();if(!r.width||!r.height||r.top>innerHeight||r.bottom<0)continue;let scroller=false;for(let n=e.parentElement;n&&n.id!=='main';n=n.parentElement)if(/auto|scroll/.test(getComputedStyle(n).overflowX)&&n.scrollWidth>n.clientWidth){scroller=true;break;}if(!scroller&&(r.left<-.5||r.right>innerWidth+.5))failures.push(e.className+': '+e.textContent.slice(0,20));}
   return failures;
  });states++;if(bad.length)failures.push({label,bad});
 }
 for(const[width,height]of[[320,568],[390,380],[600,700],[800,450],[840,1180],[1280,800]]){await p.setViewportSize({width,height});for(const theme of ['light','dark'])for(const scale of [1,1.3])for(const r of ['home','words','work','training','typing','lookup','chat','listen','settings','books','book','cover','music','theater','personal-listening','skill-review','accent','food-diary','games']){
  await p.evaluate(({theme,r})=>{state.theme=theme;review=null;typingSession=null;return nav(r);},{theme,r});await p.waitForTimeout(30);await scaleText(scale);await p.waitForTimeout(45);await inspect(`${width}x${height}/${theme}/${scale}/${r}`);
  if(scale===1&&theme==='light'&&width===800&&['home','settings','typing'].includes(r))await p.screenshot({path:path.join(out,`adaptive-${r}-landscape.png`),animations:'disabled'});
 }}
 if(failures.length)console.log(JSON.stringify(failures.slice(0,8)));
 // A short window must keep expanded sheets, provider forms and word details reachable.
 await p.setViewportSize({width:390,height:380});await p.evaluate(()=>{state.theme='light';nav('settings')});await p.locator('#source-hub-open').click();await p.locator('[data-action=provider-add]').first().click();await scaleText(1.3,'#modal *');await inspect('large text provider form');
 const dialog=p.locator('#modal'),close=dialog.locator('.modal-close');
 await dialog.evaluate(el=>{el.scrollTop=el.scrollHeight;});
 const dialogBox=await dialog.boundingBox(),closeBox=await close.boundingBox();
 assert.ok(closeBox.y>=dialogBox.y && closeBox.y+closeBox.height<=dialogBox.y+dialogBox.height,'Keep dismissal in view after scrolling a long form');
 await close.click();
 await dialog.waitFor({state:'hidden'});
 await p.evaluate(()=>{typingKind='word';nav('typing')});await openTypingSetup(p);await p.locator('#typing-book + .choice-trigger').click();await scaleText(1.3,'#choice-sheet *');await inspect('large text choice sheet');await p.keyboard.press('Escape');
 await p.evaluate(async()=>{await loadStudyVocabulary();wordDialog([...studyWordMap.values()].find(w=>w.word==='abandon').id);});await p.locator('#modal .word-senses summary').click();await scaleText(1.3,'#modal *');await inspect('expanded vocabulary detail');await p.keyboard.press('Escape');
 // With the software keyboard taking space, the app chrome yields to the input.
 for(const r of ['lookup','chat','typing']){await p.evaluate(r=>{document.body.classList.add('keyboard-open');nav(r)},r);await p.waitForTimeout(50);assert.equal(await p.locator('#header').isVisible(),false);assert.equal(await p.locator('.glass-dock').isVisible(),false);await inspect('keyboard/'+r);}
 await p.evaluate(()=>document.body.classList.remove('keyboard-open'));
 await p.setViewportSize({width:800,height:450});await p.evaluate(()=>{for(const[side,value]of Object.entries({left:44,right:28,top:24,bottom:20}))document.documentElement.style.setProperty('--safe-'+side,value+'px');openBook(0)});await p.waitForTimeout(80);
 const word=p.getByRole('button',{name:'最新版',exact:true}).first();await word.scrollIntoViewIfNeeded();await p.waitForTimeout(100);await word.click();const peek=await p.locator('#book-peek').boundingBox();assert.ok(peek.x>=56&&peek.x+peek.width<=760&&peek.y>=36&&peek.y+peek.height<=418,'Popup clears asymmetric cutouts and system bars');await inspect('asymmetric insets reading');await p.keyboard.press('Escape');
 await p.evaluate(()=>providerDialog());await inspect('asymmetric insets dialog');await p.keyboard.press('Escape');await p.evaluate(()=>{for(const side of ['left','right','top','bottom'])document.documentElement.style.removeProperty('--safe-'+side)});
 // The new static order and query cache must preserve exact ranking and live personal edits.
 await p.evaluate(()=>loadLookupResources());
 assert.equal(await p.evaluate(()=>LOOKUP_ORDER.length===studyWordMap.size&&new Set(LOOKUP_ORDER).size===studyWordMap.size),true);
 assert.equal(await p.evaluate(()=>{const words=[...studyWordMap.values()],compare=new Intl.Collator('zh-CN').compare;return LOOKUP_ORDER.every((n,i)=>!i||compare(words[LOOKUP_ORDER[i-1]].word,words[n].word)<=0)}),true);
 for(const q of ['a','会議'])assert.deepEqual(await p.evaluate(q=>lookupMatches(q).map(w=>w.id),q),await p.evaluate(q=>{const term=lookupNorm(q),rows=[];for(const w of studyWordMap.values()){const v=lookupRecord(w),rank=v.word===term?0:v.reading===term?1:v.word.startsWith(term)||v.reading.startsWith(term)?2:v.word.includes(term)||v.reading.includes(term)?3:v.meaning.includes(term)?4:9;if(rank<9)rows.push({w,rank});}return rows.sort((a,b)=>a.rank-b.rank||lookupOrder(a.w.word,b.w.word)).map(x=>x.w.id)},q));
 await p.evaluate(()=>{for(let i=0;i<15;i++)lookupMatches('cache-test-'+i)});assert.ok(await p.evaluate(()=>lookupCache.size<=8));assert.ok(await p.evaluate(()=>bookSegmentCache.size<=12));
 assert.deepEqual(errors,[]);assert.deepEqual(failures,[]);console.log(`PASS adaptive: ${states} compact/landscape/tablet/split-window and 130% type states; all routes, expanded dialogs, keyboard clearance, exact preordered lookup ranking and bounded caches. Chromium; native textZoom requires device acceptance.`);
}finally{await b.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
