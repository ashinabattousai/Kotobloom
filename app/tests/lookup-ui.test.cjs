const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(__dirname,'../assets');
const server=http.createServer((req,res)=>{const file=path.join(root,req.url==='/'?'index.html':req.url);fs.readFile(file,(e,d)=>{if(e)return res.writeHead(404).end();res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.jpg')?'image/jpeg':file.endsWith('.webp')?'image/webp':'text/html');res.end(d);});});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});try{
 const p=await b.newPage({viewport:{width:390,height:844}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{window.requests=[];window.Android={loadSettings:()=>JSON.stringify({active:'one',providers:[{id:'one',name:'test',url:'https://example.test/v1',key:'test',model:'test'}]}),stopSpeech:()=>{},chat:s=>{requests.push(JSON.parse(s));}};});
 await p.goto('http://127.0.0.1:'+server.address().port);await p.locator('.header-search').click();
 const search=async s=>{
  await p.locator('#lookup-input').fill(s);
  await p.locator('#lookup-form').evaluate(f=>f.requestSubmit());
  await p.locator('#lookup-results .lookup-word-list').waitFor();
 };
 await search('abandon');assert.ok(await p.locator('.compact-word').count());assert.equal(await p.evaluate(()=>lookupMatches('abandon')[0].word.toLowerCase()),'abandon');
 const japanese=await p.evaluate(()=>[...studyWordMap.values()].find(w=>w.lang==='ja'&&w.reading&&/^[ぁ-ん]+$/.test(w.reading)));
 await search(japanese.word);assert.ok(await p.locator('.compact-word').count());assert.ok(await p.evaluate(q=>lookupMatches(q).some(w=>w.lang==='ja'),japanese.reading));
 assert.equal(await p.evaluate(()=>lookupNorm('ハミガキ')), 'はみがき');assert.equal(await p.evaluate(()=>lookupNorm('ＢＲＵＳＨ')), 'brush');
 // Search acceleration must continue to reflect edited, removed and imported personal cards.
 assert.ok(await p.evaluate(()=>{const original=state.custom;try{state.custom=[{id:'live-search',word:'testmutablebefore',reading:'',meaning:'custom before'}];if(!lookupMatches('testmutablebefore').some(w=>w.id==='live-search'))return false;state.custom[0].word='testmutableafter';if(lookupMatches('testmutablebefore').some(w=>w.id==='live-search'))return false;if(!lookupMatches('testmutableafter').some(w=>w.id==='live-search'))return false;state.custom=[];return !lookupMatches('testmutableafter').some(w=>w.id==='live-search');}finally{state.custom=original;}}));
 await search('<script>unknown</script>');assert.equal(await p.locator('#lookup-results script').count(),0);if(!await p.locator('.lookup-online').evaluate(x=>x.open))await p.locator('.lookup-online summary').click();await p.locator('[data-action="lookup-ai"]').click();
 const old=await p.evaluate(()=>requests.at(-1).id);await search('serendipity');await p.evaluate(id=>NativeEvent('api',{id,text:'STALE'}),old);assert.equal(await p.locator('.lookup-answer').count(),0);
 if(!await p.locator('.lookup-online').evaluate(x=>x.open))await p.locator('.lookup-online summary').click();await p.locator('[data-action="lookup-ai"]').click();const id=await p.evaluate(()=>requests.at(-1).id);await p.evaluate(id=>NativeEvent('api',{id,text:'中文：意外发现美好事物\nEN: serendipity\nJA: 思いがけない幸運'}),id);await p.locator('[data-action="lookup-save"]').click();await p.locator('[data-action="lookup-save"]').click();assert.equal(await p.evaluate(()=>state.custom.filter(w=>w.word==='serendipity').length),1);assert.ok(await p.evaluate(()=>state.saved[state.custom.find(w=>w.word==='serendipity').id]));
 await p.reload();await p.locator('.header-search').click();await search('serendipity');assert.ok(await p.locator('.compact-word').count());
 for(const width of [320,390,800]){await p.setViewportSize({width,height:900});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 await p.setViewportSize({width:390,height:844});await search('abandon');
 await p.locator('[data-action="lookup-filter"][data-value="ja"]').click();assert.ok(await p.evaluate(()=>lookupMatches(lookupQuery).filter(w=>w.lang==='ja').length===document.querySelectorAll('.compact-word').length));
 await p.locator('[data-action="lookup-filter"][data-value="all"]').click();
 await p.locator('[data-action="word-detail"]').first().click();await p.locator('[data-action="word-practice"]').click();assert.equal(await p.locator('.review').count(),1);
 await p.locator('[data-action="nav"][data-value="home"]').click();await p.locator('.header-search').click();await p.locator('[data-action="lookup-clear"]').click();assert.ok(await p.locator('.lookup-history button').count());
 await p.locator('#lookup-input').fill('ありがとう');await p.waitForTimeout(400);assert.equal(await p.evaluate(()=>lookupQuery),'ありがとう');
 await p.reload();assert.ok(await p.evaluate(()=>state.lookupHistory.includes('abandon')));assert.equal(await p.evaluate(()=>state.custom.find(w=>w.word==='serendipity').source),'AI 查词');
 await p.locator('.header-search').click();await p.locator('[data-action="lookup-forget"]').click();assert.equal(await p.evaluate(()=>state.lookupHistory.length),0);
 await search('abandon');await p.screenshot({animations:'disabled',path:path.resolve(__dirname,'../../outputs/言芽-0.8.2-查词.png')});assert.deepEqual(errors,[]);console.log('PASS: global EN/JA/kana lookup, normalization, exact ranking, escaped query, stale API result, saved-card dedup/persistence and responsive layout. API mocked.');
}finally{await b.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;server.close();});

