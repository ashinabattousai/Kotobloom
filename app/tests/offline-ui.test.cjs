const {clickAction}=require('./disclosures.cjs');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(__dirname,'../assets');
const server=http.createServer((req,res)=>{const p=path.join(root,req.url==='/'?'index.html':req.url.split('?')[0]);fs.readFile(p,(e,data)=>{if(e)return res.writeHead(404).end();res.setHeader('Content-Type',p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':p.endsWith('.webp')?'image/webp':p.endsWith('.ogg')?'audio/ogg':'text/html');res.end(data);});});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});try{
 const p=await b.newPage({viewport:{width:390,height:844}});const errors=[],external=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(new URL(r.url()).hostname!=='127.0.0.1')external.push(r.url());});await p.goto('http://127.0.0.1:'+server.address().port);
 const action=(name,id)=>p.locator(`[data-action="${name}"]${id?'[data-value="'+id+'"]':''}`).first();
 for(const id of ['ja-work','en-coffee']){
   await action('nav','listen').click();
   await action('lesson',id).click();
   await action('slow-lesson').click();
   await p.waitForFunction(name=>browserAudio?.src.endsWith(name+'.ogg')&&browserAudio.currentTime>.1,id);
   assert.equal(await p.evaluate(()=>browserAudio.error),null);
   await p.locator('#lesson-player [data-action=lesson-player-stop]').click();
   assert.equal(await p.evaluate(()=>browserAudio),null);
 }
 await action('nav','home').click();
 await clickAction(action('daily-scene','scene-1'));
 await action('phrase').click();
 for(const width of [320,390,800]){
   await p.setViewportSize({width,height:844});
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 await action('reader-done').click();
 await action('reader-done').click();
 assert.equal(await p.evaluate(()=>Object.values(state.daily)[0]),1);
 assert.deepEqual(external,[]);
 assert.deepEqual(errors,[]);
 console.log('PASS offline: bundled EN/JA audio decodes and stops, responsive reader, deduplicated progress, no external assets.');
}finally{await b.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
