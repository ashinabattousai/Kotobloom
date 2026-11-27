const {clickAction}=require('./disclosures.cjs');
'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {chromium}=require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const assets=path.resolve(__dirname,'../assets');
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.woff2':'font/woff2','.webp':'image/webp'};
const server=http.createServer((request,response)=>{
 const relative=new URL(request.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
 fs.readFile(path.join(assets,relative),(error,bytes)=>{
   if(error)return response.writeHead(404).end();
   response.setHeader('Content-Type',types[path.extname(relative)]||'application/octet-stream');
   response.end(bytes);
 });
});

(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
   const page=await browser.newPage({viewport:{width:1280,height:1050}});
   const errors=[],requests=[];
   page.on('pageerror',error=>errors.push(error.message));
   page.on('request',request=>{if(request.url().endsWith('.woff2'))requests.push(request.url());});
   await page.goto('http://127.0.0.1:'+server.address().port);
   assert.equal(requests.length,0,'System preference should leave custom fonts unloaded');
   const click=(action,value)=>clickAction(page.locator(`[data-action="${action}"]${value?`[data-value="${value}"]`:''}`).first());
   const choose=async(lang,name)=>{
     await page.locator('#study-font-'+lang+' + .choice-trigger').click();
     await page.locator('#choice-sheet').getByRole('button',{name}).click();
     await page.evaluate(()=>document.fonts.ready);
   };
   const cdp=await page.context().newCDPSession(page);
   await cdp.send('DOM.enable');
   await cdp.send('CSS.enable');
   async function actualFont(selector){
     const {root}=await cdp.send('DOM.getDocument');
     const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector});
     return (await cdp.send('CSS.getPlatformFontsForNode',{nodeId})).fonts;
   }
   await click('nav','settings');
   await choose('ja',/Noto Sans JP/);
   await choose('en',/Noto Serif ·/);
   assert.ok((await actualFont('.study-font-sample[lang=ja]')).some(font=>font.isCustomFont&&/Noto Sans JP/.test(font.familyName)));
   assert.ok((await actualFont('.study-font-sample[lang=en]')).some(font=>font.isCustomFont&&/Noto Serif JP/.test(font.familyName)));
   await choose('ja',/Noto Serif JP/);
   await choose('en',/Noto Sans ·/);
   const japanese=await actualFont('.study-font-sample[lang=ja]');
   const english=await actualFont('.study-font-sample[lang=en]');
   assert.ok(japanese.some(font=>font.isCustomFont&&/Noto Serif JP/.test(font.familyName)),JSON.stringify(japanese));
   assert.ok(english.some(font=>font.isCustomFont&&/Noto Sans JP/.test(font.familyName)),JSON.stringify(english));
   assert.ok(!(await actualFont('.study-font-field label')).some(font=>font.isCustomFont));
   assert.deepEqual(await page.evaluate(()=>state.studyFonts),{ja:'serif',en:'sans'});
   if(process.env.KOTOBLOOM_QA_OUT){
     await page.locator('.study-font-settings').screenshot({path:path.join(process.env.KOTOBLOOM_QA_OUT,'study-font-settings.png'),animations:'disabled'});
   }
   await page.reload();
   assert.equal(await page.locator('body').getAttribute('data-ja-font'),'serif');
   assert.equal(await page.locator('body').getAttribute('data-en-font'),'sans');
   await click('nav','books');
   await click('book-view','list');
   await click('book-open','work-handoff');
   await page.locator('.book-token').first().waitFor();
   await page.evaluate(()=>document.fonts.ready);
   assert.ok((await actualFont('.book-token')).some(font=>font.isCustomFont));
   await click('book-back');
   await click('nav','words');
   await page.locator('.dock-search').click();
   await page.locator('#lookup-input').fill('あれこれ');
   await page.locator('#lookup-input').press('Enter');
   await click('word-detail','n2-8c1e168b75');
   assert.match(await page.locator('#modal .word-example-line p').first().innerText(),/あれこれと話/);
   assert.match(await page.locator('#modal .word-definition').innerText(),/本句中/);
   assert.equal(await page.locator('#modal').getByText('もうかれこれ１０時です。',{exact:true}).count(),0);
   assert.match(await page.locator('#modal .word-provenance').textContent(),/98212/);
   assert.deepEqual(await page.evaluate(()=>{
     const word=studyWordMap.get('n2-8c1e168b75');
     return [word.tatoebaId,word.exampleAudio,word.translationLang];
   }),[98212,'','zh']);
   await page.keyboard.press('Escape');
   for(const width of [320,390,800,1280]){
     await page.setViewportSize({width,height:780});
     await page.evaluate(()=>nav('settings'));
     const fits=await page.locator('.study-font-field').evaluateAll(fields=>fields.every(field=>field.scrollWidth<=field.clientWidth));
     assert.ok(fits,width+' font controls');
   }
   const data=await page.evaluate(()=>{
     const old={version:1,lang:'ja',custom:[],progress:{},studyFonts:{ja:'unknown',en:'serif'}};
     const coverage=Object.fromEntries(['classic','work-ja','daily-ja','work-en'].map(pack=>{
       const items=LESSONS.filter(lesson=>(lesson.packId||'classic')===pack);
       return [pack,[items.length,items.filter(hasBundledAudio).length,items.filter(item=>!!item.reading).length,
         items.filter(item=>item.turns?.every(turn=>!!turn.translation)).length,
         items.filter(item=>item.turns?.every(turn=>!!turn.equivalent)).length]];
     }));
     return {fonts:Core.validateImport(old).studyFonts,coverage};
   });
   assert.deepEqual(data.fonts,{ja:'system',en:'serif'});
   assert.deepEqual(data.coverage,{classic:[12,12,0,0,0],'work-ja':[10,0,10,10,0],'daily-ja':[10,0,10,10,0],'work-en':[5,0,0,5,5]});
   assert.deepEqual(errors,[]);
   console.log('PASS: actual WOFF2 rendering in both scripts, Chinese labels, persistence, book fonts, corrected N2 word and 37 materials checked');
 }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
