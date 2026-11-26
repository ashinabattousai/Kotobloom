'use strict';

const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {createServer}=require('node:http');
const path=require('node:path');
const {chromium}=require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {clickAction}=require('./disclosures.cjs');

const id='aozora-999991';
const work={id,title:'夏の手紙',author:'日川 文',kind:'新字新仮名',summary:'',source:'青空文庫',
  sourceUrl:'https://www.aozora.gr.jp/cards/000035/card999991.html',cover:'indigo',dynamic:true};
const source='<div class="main_text"><h3>一</h3>本を読んでいた。<br><ruby><rb>手紙</rb><rt>てがみ</rt></ruby>を受け取った。'
  +'<h3>二</h3>書き始める。<br></div>';
const dictionary={'読む':{'よむ':['阅读','zh']},'手紙':{'てがみ':['信','zh']},'書く':{'かく':['写','zh']}};
let tokenizerFiles=0;
const mime={'.js':'application/javascript','.css':'text/css','.json':'application/json','.gz':'application/octet-stream'};
const assets=path.resolve(__dirname,'../assets');
const server=createServer(async(request,response)=>{
  const file=request.url.split('?')[0].slice(1)||'index.html';
  if(file.startsWith('book-tokenizer/')) tokenizerFiles++;
  try{
    const body=await readFile(path.join(assets,file));
    response.setHeader('Content-Type',mime[path.extname(file)]||'text/html');
    response.end(body);
  }catch{response.writeHead(404).end();}
});

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const page=await browser.newPage({viewport:{width:1120,height:800}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(({work,source,dictionary})=>{
      window.downloads=0;
      const event=(name,data)=>setTimeout(()=>window.NativeEvent(name,data),0);
      window.Android={
        loadSettings:()=>JSON.stringify({providers:[],active:''}),
        stopSpeech:()=>{},
        searchOnlineBooks:(query,offset,token)=>event('onlineBookCatalog',{token,total:4000,
          books:query==='夏の手紙'?[work]:[],count:query==='夏の手紙'?1:0,offset,cached:false}),
        openOnlineBook:(id,token)=>{window.downloads++;event('onlineBook',{token,body:source});},
        lookupOnlineBookWords:(_query,token)=>event('onlineBookWords',{token,matches:dictionary})
      };
    },{work,source,dictionary});
    const click=(a,v)=>clickAction(page.locator(`[data-action="${a}"]${v?`[data-value="${v}"]`:''}`).first());
    await page.goto('http://127.0.0.1:'+server.address().port);
    await click('nav','books');
    await click('book-shelf-tab','discover');
    await click('book-archive-search');
    await page.locator('#book-discover-query').fill(work.title);
    await click('add-online-book',id);
    assert.equal(await page.evaluate(()=>window.downloads),0);
    assert.equal(tokenizerFiles,0);
    await click('book-shelf-tab','shelf');
    await click('book-view','list');
    await click('open-online-book',id);
    await page.locator('.book-token').first().waitFor();
    assert.ok(tokenizerFiles>0);
    assert.equal(await page.evaluate(()=>currentBook.online.dynamic),true);
    const word=await page.evaluate(()=>bookSegments.flat().find(s=>s.lemma==='読む').text);
    await page.getByRole('button',{name:word,exact:true}).first().click();
    assert.match(await page.locator('.book-peek-base').innerText(),/読む/);
    assert.match(await page.locator('.book-peek-reading').innerText(),/よんでいた/);
    assert.match(await page.locator('.book-peek-meaning').innerText(),/阅读|读/);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#book-peek').count(),0);
    assert.equal(await page.locator('.book-prose rt').innerText(),'てがみ');
    await click('book-next');
    await page.locator('.book-token').first().waitFor();
    await click('book-back');
    await page.reload();
    await click('nav','books');
    await click('book-view','list');
    await click('open-online-book',id);
    await page.locator('.book-token').first().waitFor();
    assert.equal(await page.evaluate(()=>bookPage),1);
    assert.deepEqual(errors,[]);
    console.log('PASS live novel: native catalog fixture, no tokenizer on startup/add, real Worker, morphology, local definitions, ruby, saved shelf and progress');
  }finally{
    await browser.close();
    server.close();
  }
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
