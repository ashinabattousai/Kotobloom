async function openTypingSetup(page) {
  const summary = page.locator('.typing-config:not([open]) summary');
  if(await summary.count()) await summary.click();
}
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(__dirname,'../assets'),out=process.env.KOTOBLOOM_QA_OUT||path.resolve(__dirname,'../../outputs');
const server=http.createServer((q,r)=>{const f=path.join(root,q.url==='/'?'index.html':q.url.split('?')[0]);fs.readFile(f,(e,d)=>{if(e)return r.writeHead(404).end();r.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':'text/html');r.end(d);});});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await browser.newPage({viewport:{width:1200,height:850}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:'+server.address().port);await p.evaluate(()=>nav('typing'));
 assert.equal(await p.locator('#typing-kind').inputValue(),'sentence');assert.equal(await p.locator('#typing-mode').inputValue(),'recall');
 await openTypingSetup(p);await p.locator('#typing-language').selectOption('en');await p.locator('[data-action=typing-start]').click();
 const word=await p.evaluate(()=>typingSession.items[0].word),tokens=word.split(/\s+/);
 assert.equal(await p.locator('[data-slot]').count(),tokens.length);assert.equal(await p.locator('.typing-card h1').textContent(),await p.evaluate(()=>typingSession.items[0].meaning));assert.ok(!(await p.locator('.typing-card').textContent()).includes(word));
 await p.locator('[data-slot="0"]').fill(tokens[0]);await p.locator('[data-slot="0"]').press('Space');assert.equal(await p.locator('[data-slot="1"]').evaluate(e=>e===document.activeElement),true);await p.keyboard.press('Backspace');assert.equal(await p.locator('[data-slot="0"]').evaluate(e=>e===document.activeElement),true);
 await p.locator('[data-slot="0"]').dispatchEvent('keydown',{key:'Enter',keyCode:229,isComposing:true});assert.equal(await p.evaluate(()=>typingSession.checked),false);
 // Paste follows the same clipboard path as a device keyboard.
 await p.locator('[data-slot="0"]').evaluate((el,text)=>{const d=new DataTransfer();d.setData('text',text);el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}));},word.toUpperCase().replace(/[.!?]/g,''));
 await p.locator('#typing-form').evaluate(f=>f.requestSubmit());assert.equal(await p.locator('.slot-wrong').count(),0);assert.equal(await p.evaluate(()=>typingSession.correct),1);
 await p.locator('#typing-form').evaluate(f=>f.requestSubmit());await p.locator('[data-slot="0"]').fill('wrong');await p.locator('[data-action=typing-hint]').click();assert.equal(await p.locator('[data-slot="0"]').inputValue(),'wrong');await p.locator('#typing-form').evaluate(f=>f.requestSubmit());assert.ok(await p.locator('.slot-reference').count());assert.equal(await p.evaluate(()=>typingSession.errors),1);
 await p.screenshot({path:path.join(out,'言芽-0.8.3-逐词反馈.png'),animations:'disabled'});
 await p.locator('[data-action=typing-exit]').click();await openTypingSetup(p);await p.locator('#typing-kind + .choice-trigger').click();await p.getByRole('button',{name:'收藏词',exact:true}).click();assert.equal(await p.locator('#typing-kind + .choice-trigger').evaluate(e=>e===document.activeElement),true);await p.evaluate(()=>nav('settings'));await p.locator('#theme-mode + .choice-trigger').click();assert.equal(await p.locator('#choice-sheet').evaluate(e=>e.open),true);await p.getByRole('button',{name:'深色',exact:true}).click();assert.equal(await p.locator('body').getAttribute('data-theme'),'dark');
 await p.reload();assert.equal(await p.locator('body').getAttribute('data-theme'),'dark');
 for(const width of [320,390,800,1200]){await p.setViewportSize({width,height:900});for(const theme of ['light','dark']){await p.evaluate(theme=>{state.theme=theme;applyAppearance();},theme);for(const r of ['home','words','typing','lookup','work','training','chat','listen','settings']){await p.evaluate(r=>nav(r),r);await p.waitForTimeout(260);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,width+'/'+theme+'/'+r);}}}
 await p.setViewportSize({width:1200,height:850});await p.evaluate(()=>{state.theme='light';nav('typing');typingSession=null;typingKind='sentence';typingMode='recall';renderTyping();startTyping();});await p.screenshot({path:path.join(out,'言芽-0.8.3-句子翻译.png'),animations:'disabled'});
 await p.setViewportSize({width:390,height:844});await p.screenshot({path:path.join(out,'言芽-0.8.3-手机翻译.png'),animations:'disabled'});
 await p.evaluate(()=>{state.theme='dark';applyAppearance();});await p.screenshot({path:path.join(out,'言芽-0.8.3-深色翻译.png'),animations:'disabled'});
 await p.evaluate(()=>{typingSession=null;renderTyping();});await openTypingSetup(p);await p.locator('#typing-mode + .choice-trigger').click();await p.screenshot({path:path.join(out,'言芽-0.8.3-选择菜单.png'),animations:'disabled'});await p.keyboard.press('Escape');assert.equal(await p.locator('#choice-sheet').evaluate(e=>e.open),false);
 await p.evaluate(()=>{state.theme='system';applyTheme();save();});await p.emulateMedia({colorScheme:'light'});assert.equal(await p.locator('body').getAttribute('data-theme'),'light');await p.emulateMedia({colorScheme:'dark'});await p.waitForFunction(()=>document.body.dataset.theme==='dark');assert.equal(await p.locator('body').getAttribute('data-theme'),'dark');
 assert.deepEqual(errors,[]);console.log('PASS translation slots: hidden answer, word count, Space/Backspace/IME, paste, punctuation/case, feedback, hints, persistent themes, system changes, choice sheet/Escape, 72 route/theme/viewport layouts. Browser only; speech not exercised.');
 }finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
