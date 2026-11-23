const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(__dirname,'../assets'),out=process.env.KOTOBLOOM_QA_OUT||path.join(process.env.TEMP,'kotobloom-v0811/qa');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((q,r)=>fs.readFile(path.join(root,q.url==='/'?'index.html':q.url.split('?')[0]),(e,d)=>{if(e)return r.writeHead(404).end();r.setHeader('Content-Type',q.url.endsWith('.js')?'application/javascript':q.url.endsWith('.css')?'text/css':'text/html');r.end(d)}));
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1200,height:950}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:'+server.address().port);
 await p.evaluate(async()=>{
  await loadStudyResources();
  const ready=await Promise.all(Array.from({length:WordKnowledgeStore.partitionCount},(_,index)=>WordKnowledgeStore.load(index)));
  if(!ready.every(Boolean))throw Error('The fixture could not read all dictionary partitions.');
 });
 const progress=await p.evaluate(()=>JSON.stringify(state.progress));
 for(const width of [320,390,800,1200])for(const theme of ['light','dark']){
  await p.setViewportSize({width,height:950});await p.evaluate(theme=>{state.theme=theme;applyAppearance();nav('home')},theme);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  if(width===1200&&theme==='dark')await p.screenshot({path:path.join(out,'home.png'),animations:'disabled'});
  for(const lang of ['en','ja']){
   await p.evaluate(lang=>{const w=lang==='en'?[...studyWordMap.values()].find(w=>w.word==='abandon'):studyWordMap.get(BOOKS.find(b=>b.id==='n1').ids.find(id=>wordKnowledge(studyWordMap.get(id)).examples?.length>1));wordDialog(w.id)},lang);
   assert.ok(await p.locator('#modal .word-example').count());assert.equal(await p.locator('#modal .word-knowledge .meaning').isVisible(),true);
   await p.locator('#modal .word-senses summary').click();assert.ok(await p.locator('#modal .word-senses li').count());
   const more=p.locator('#modal .word-more summary');if(await more.count())await more.click();
   assert.equal(await p.locator('#modal').evaluate(e=>e.scrollWidth>e.clientWidth),false,`${width}/${theme}/${lang}`);
   await p.locator('#modal [data-action=knowledge-audio]').first().evaluate(el=>{window.lastSpoken=null;window.originalPlayStudyAudio=playStudyAudio;playStudyAudio=(text,lang)=>window.lastSpoken={text,lang};el.click();playStudyAudio=window.originalPlayStudyAudio});
   assert.equal(await p.evaluate(()=>lastSpoken.lang),lang);
   if(width===1200&&theme==='dark'&&lang==='en')await p.screenshot({path:path.join(out,'word-senses.png'),animations:'disabled'});
   await p.evaluate(()=>closeDialog());
  }
 }
 // Every book has actual enriched cards, and every original work head has a paired example.
 const coverage=await p.evaluate(()=>BOOKS.map(book=>{const ws=book.ids.map(id=>studyWordMap.get(id));return {id:book.id,n:ws.length,examples:ws.filter(w=>wordExamples(w).length).length,rich:ws.filter(w=>Object.keys(wordKnowledge(w)).length).length}}));
 assert.equal(coverage.length,14);for(const row of coverage){assert.ok(row.examples>0,row.id);assert.ok(row.rich>0,row.id);if(row.id.startsWith('work-'))assert.equal(row.examples,row.n)}
 for(const book of coverage){await p.evaluate(id=>{const b=BOOKS.find(b=>b.id===id),w=b.ids.map(i=>studyWordMap.get(i)).find(w=>wordExamples(w).length);review={ids:[w.id],cards:[w],index:0,revealed:false};nav('words')},book.id);assert.equal(await p.locator('#main .word-knowledge').count(),0);await p.locator('[data-action=reveal]').click();assert.equal(await p.locator('#main .word-examples').count(),1);assert.equal(await p.locator('.ratings button').count(),4);assert.doesNotMatch(await p.locator('#main').textContent(),/根据这次回忆|安排下一次复习/);}
 await p.evaluate(()=>{review=null;state.custom.push({id:'custom-knowledge-test',lang:'en',word:'<img src=x>',meaning:'personal meaning',example:'My own example.',translation:'自己的例句'});wordDialog('custom-knowledge-test')});
 assert.equal(await p.locator('#modal img').count(),0);assert.match(await p.locator('#modal').textContent(),/My own example/);await p.evaluate(()=>closeDialog());
 assert.equal(await p.evaluate(()=>JSON.stringify(state.progress)),progress);
 await p.setViewportSize({width:1200,height:950});await p.evaluate(()=>{state.theme='dark';applyAppearance();const w=[...studyWordMap.values()].find(w=>w.word==='abandon');review={ids:[w.id],cards:[w],index:0,revealed:true};nav('words')});await p.screenshot({path:path.join(out,'word-review.png'),animations:'disabled'});
 assert.deepEqual(errors,[]);console.log('PASS vocabulary: 14 enriched libraries, all 512 work cards with paired examples, 16 responsive bilingual detail states, senses/examples/audio, hidden answer, ratings, custom-card escaping, unchanged review progress. Coverage:',JSON.stringify(coverage));
 }finally{await b.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
