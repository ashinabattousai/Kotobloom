const {clickAction}=require('./disclosures.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(__dirname,'../assets'),out=process.env.KOTOBLOOM_QA_OUT||path.join(process.env.TEMP,'kotobloom-v0812/qa');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((q,r)=>fs.readFile(path.join(root,q.url==='/'?'index.html':q.url.split('?')[0]),(e,d)=>{if(e)return r.writeHead(404).end();r.setHeader('Content-Type',q.url.endsWith('.js')?'application/javascript':q.url.endsWith('.css')?'text/css':'text/html');r.end(d)}));
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1200,height:950}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:'+server.address().port);
 const click=a=>clickAction(p.locator(`[data-action="${a}"]`).first());
 assert.equal(await p.locator('.home-book [data-action=book-open]').count(),1);await click('book-open');await p.locator('.book-prose').waitFor();
 assert.equal(await p.evaluate(()=>bookPage),3);assert.equal(await p.locator('.glass-dock').isVisible(),false);assert.equal(await p.locator('.book-prose').getAttribute('lang'),'ja');
 const progress=await p.evaluate(()=>JSON.stringify(state.progress));
 const original=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../resources/books/pancreas-text.json'),'utf8')).leaves.map(p=>p.paragraphs);
 const integrity=await p.evaluate(original=>BOOK_DATA.pages.every((page,i)=>bookPageSegments(i).map(ss=>ss.map(s=>s.text).join('')).join('\n')===original[i].join('\n')),original);assert.equal(integrity,true,'All page segments preserve source order and text');
 await p.getByRole('button',{name:'クラスメイト',exact:true}).first().click();assert.equal(await p.locator('#book-peek').count(),1);assert.ok((await p.locator('.book-peek-meaning').textContent()).length>1);
 assert.equal(await p.evaluate(()=>document.querySelector('#modal').open),false);await p.keyboard.press('Escape');assert.equal(await p.locator('#book-peek').count(),0);
 await p.getByRole('button',{name:'山内桜良',exact:true}).click();assert.match(await p.locator('#book-peek').textContent(),/やまうちさくら/);assert.doesNotMatch(await p.locator('#book-peek').textContent(),/cherry blossom/);await p.evaluate(()=>window.appBack());assert.equal(await p.evaluate(()=>route),'book');assert.equal(await p.locator('#book-peek').count(),0);
 const grammarTarget=await p.evaluate(()=>bookSegments.flat().find(s=>s.text.includes('行かなくて'))?.text);assert.ok(grammarTarget);await p.getByRole('button',{name:grammarTarget,exact:true}).click();await p.locator('#book-peek [data-value=grammar]').click();assert.match(await p.locator('.book-peek-content').textContent(),/必须|不得不/);await p.screenshot({path:path.join(out,'grammar-popup.png'),animations:'disabled'});await p.keyboard.press('Escape');
 // Every size/theme uses real text and a real lexical popup; the page stays in place.
 for(const width of [320,390,800,1200])for(const theme of ['light','dark']){
  await p.setViewportSize({width,height:width===800?450:900});await p.evaluate(theme=>{state.theme=theme;applyAppearance();openBook(3)},theme);await p.waitForTimeout(60);
  await p.getByRole('button',{name:'クラスメイト',exact:true}).first().click();const before=await p.evaluate(()=>scrollY);const bounds=await p.locator('#book-peek').boundingBox();assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=width+1&&bounds.y+bounds.height<= (width===800?450:900)+1,JSON.stringify({width,theme,bounds}));assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await p.waitForTimeout(80);assert.equal(await p.evaluate(()=>scrollY),before);if(width===390||width===1200)await p.screenshot({path:path.join(out,`book-${width}-${theme}.png`),animations:'disabled'});await p.keyboard.press('Escape');
 }
 await p.setViewportSize({width:390,height:900});await p.evaluate(()=>openBook(3));await p.waitForTimeout(60);await p.evaluate(()=>window.scrollTo(0,550));await p.waitForTimeout(300);const remembered=await p.evaluate(()=>({...bookRecord()}));assert.equal(remembered.page,3);assert.ok(remembered.paragraph>0);
 await p.evaluate(()=>nav('home'));await click('book-open');await p.waitForTimeout(100);assert.ok(Math.abs((await p.evaluate(()=>scrollY))-550)<50);await p.reload();await p.evaluate(()=>openBook());await p.waitForTimeout(100);assert.equal(await p.evaluate(()=>bookPage),3);assert.ok((await p.evaluate(()=>scrollY))>450);
 await click('book-next');await p.waitForTimeout(60);assert.equal(await p.evaluate(()=>bookPage),4);await click('book-previous');assert.equal(await p.evaluate(()=>bookPage),3);
 await click('book-contents');await p.locator('#book-page-input').fill('277');await p.locator('#book-jump-form button').click();await p.waitForTimeout(60);assert.equal(await p.evaluate(()=>bookPage),276);assert.equal(await p.locator('[data-action=book-next]').isDisabled(),true);
 await p.evaluate(()=>openBook(0));await p.waitForTimeout(60);assert.equal(await p.locator('[data-action=book-previous]').isDisabled(),true);await click('book-reader-appearance');await p.locator('[data-action=book-font][data-value="2"]').click();assert.equal(await p.evaluate(()=>bookRecord().fontSize),24);await p.reload();assert.equal(await p.evaluate(()=>bookRecord().fontSize),24);
 assert.equal(await p.evaluate(()=>JSON.stringify(state.progress)),progress);assert.deepEqual(errors,[]);
 // Exercise the bridge contract without making a paid or external request.
 await p.addInitScript(()=>{window.requests=[];window.Android={loadSettings:()=>JSON.stringify({active:'test',providers:[{id:'test',name:'test',url:'https://example.test/v1',key:'test',model:'test'}]}),stopSpeech:()=>{},chat:s=>requests.push(JSON.parse(s))};});
 await p.reload();await p.evaluate(()=>openBook(3));await p.waitForTimeout(100);
 const extra=await p.evaluate(()=>bookSegments.flat().find(s=>s.wordId?.startsWith('book-ja-')));assert.ok(extra);
 await p.getByRole('button',{name:extra.text,exact:true}).first().scrollIntoViewIfNeeded();await p.waitForTimeout(150);await p.getByRole('button',{name:extra.text,exact:true}).first().click();
 assert.equal(await p.evaluate(()=>requests.length),0,'Opening a word remains offline');
 await p.locator('#book-peek [data-action=save-item]').click();assert.equal(await p.evaluate(id=>!!state.saved[id],extra.wordId),true);
 await p.locator('#book-peek [data-action=book-online]').click();assert.equal(await p.evaluate(()=>requests.length),1);
 const request=await p.evaluate(()=>requests[0]);assert.ok(request.messages.at(-1).content.includes(extra.text));assert.ok(request.messages.at(-1).content.length<650,'Only the nearby context is sent');
 await p.evaluate(id=>NativeEvent('api',{id,text:'<script>unsafe</script> 中文解释'}),request.id);assert.equal(await p.locator('#book-peek script').count(),0);assert.match(await p.locator('.book-peek-answer').textContent(),/中文解释/);
 await p.locator('#book-peek [data-action=book-lookup]').click();assert.equal(await p.evaluate(()=>route),'lookup');assert.ok(await p.evaluate(id=>lookupMatches(lookupQuery).some(w=>w.id===id),extra.wordId));
 await p.evaluate(()=>appBack());await p.waitForTimeout(100);assert.equal(await p.evaluate(()=>route),'book');assert.equal(await p.evaluate(()=>bookPage),3);
 await p.getByRole('button',{name:extra.text,exact:true}).first().scrollIntoViewIfNeeded();await p.waitForTimeout(150);await p.getByRole('button',{name:extra.text,exact:true}).first().click();await p.locator('#book-peek [data-action=book-online]').click();const stale=await p.evaluate(()=>requests.at(-1).id);await p.keyboard.press('Escape');await p.evaluate(id=>NativeEvent('api',{id,text:'STALE'}),stale);assert.equal(await p.locator('#book-peek').count(),0);assert.deepEqual(errors,[]);
 console.log('PASS book: 277 text-preserving pages, original ruby for names, lemma lookup, contextual grammar, nonmodal anchor bounds at 8 size/theme states, Escape/back, no scroll jump, saved progress across navigation/reload, page limits, jump/chapters/font persistence, saved dictionary words, lookup return, explicit online bridge with bounded context, escaped/stale responses, no grading side effects.');
 }finally{await b.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
