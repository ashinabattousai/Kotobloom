'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const {chromium}=require('playwright');
const assets=path.resolve(__dirname,'../assets');
const launch=()=>chromium.launch({executablePath:process.env.CHROME_PATH||undefined});

test('LNReader worker adapts compiled plugins, combines paginated chapters and routes requests through the host',async()=>{
 const vendor=fs.readFileSync(path.join(assets,'lnreader-libs.js')).toString('base64');
 const shell=fs.readFileSync(path.join(assets,'lnreader-sandbox.html'),'utf8').replace('__LNREADER_VENDOR_BASE64__',vendor);
 const leaked=[];
 const server=http.createServer((req,res)=>{
  if(req.url!=='/')leaked.push(req.url);
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(shell);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await launch();
 const url='http://127.0.0.1:'+server.address().port+'/';
 try{
  const plugin=[
   'const {load}=require("cheerio"), {Parser}=require("htmlparser2"), dayjs=require("dayjs");',
   'const {fetchApi}=require("@libs/fetch"), {storage}=require("@libs/storage");',
   'module.exports.default=new class {',
   ' id="sample";name="Fixture";site="https://novels.example.test";version="1.0.0";',
   ' filters={genre:{value:"all"},period:{defaultValue:"entire"}};',
   ' async popularNovels(page,options){if(options&&(options.filters.genre.value!=="all"||options.filters.period.value!=="entire"))throw Error("LNReader filter shape");return [{name:"Fixture",path:"/book"}];}',
   ' async searchNovels(query,page){return this.popularNovels();}',
   ' async parseNovel(path){',
   '  if(typeof Android!=="undefined"||typeof document!=="undefined")throw Error("bridge leak");',
   '  try{await self.fetch('+JSON.stringify(url+'blocked')+');throw Error("direct request");}catch(error){if(error.message==="direct request")throw error;}',
   '  const result=await fetchApi("/directory",{headers:{"Accept-Encoding":"gzip",Cookie:"spoof=1"}});',
   '  const $=load(await result.text());',
   '  storage.set("page",dayjs("2026-01-02").format("YYYY-MM-DD"));',
   '  return {name:$("h1").text(),author:"Test",chapters:[{name:"第1章",path:"/chapter/1"}],totalPages:2};',
   ' }',
   ' async parsePage(path,page){return {chapters:[{name:"Duplicate",path:"/chapter/1"},{name:"第"+page+"章",path:"/chapter/2"}]};}',
   ' async parseChapter(path){let value="";new Parser({ontext:t=>value=t}).end("<p>保ちます。</p>"); return "<p onclick=bad()>"+value+" <ruby>本<rt>ほん</rt></ruby></p><img src=\\"https://example.test/file\\"><script>bad()</script>";}',
   '};'
  ].join('\n');
  async function call(action,args={},code=plugin,fixture=null){
   const page=await browser.newPage();
   try{
    await page.goto(url);
    return await page.evaluate(({action,args,code,fixture})=>new Promise((resolve,reject)=>{
     const timeout=setTimeout(()=>reject(Error('LNReader worker timed out')),10000);
     const channel=new MessageChannel(),calls=[];
     channel.port1.onmessage=({data})=>{
      const message=JSON.parse(data);
      if(message.type==='result'){clearTimeout(timeout);channel.port1.close();resolve({message,calls});return;}
      calls.push(message);
      channel.port1.postMessage(JSON.stringify({type:'response',id:message.id,status:200,url:message.url,
       headers:{'content-type':'text/html;charset=utf-8'},bytesBase64:fixture||btoa('<h1>Novel title</h1>')}));
     };
     window.postMessage('lx-connect','*',[channel.port2]);
     channel.port1.postMessage(JSON.stringify({mode:'lnreader',action,args,code,site:action==='inspect'?'':'https://novels.example.test'}));
    }),{action,args,code,fixture});
   }finally{await page.close();}
  }
  const checked=await call('inspect');
  assert.equal(checked.message.value.result.id,'sample');
  assert.equal(checked.calls.length,0);
  const popular=await call('popular',{page:1});
  assert.equal(popular.message.error,undefined);
  assert.equal(popular.message.value.result[0].title,'Fixture');
  const detail=await call('detail',{path:'/book'});
  assert.equal(detail.message.value.result.title,'Novel title');
  assert.deepEqual(detail.message.value.result.chapters.map(row=>row.path),['/chapter/1','/chapter/2']);
  assert.equal(detail.message.value.storage.data.page.value,'2026-01-02');
  assert.equal(detail.calls.length,1);
  assert.deepEqual(detail.calls[0].headers,{});
  assert.equal(detail.calls[0].url,'https://novels.example.test/directory');
  const chapter=await call('chapter',{path:'/chapter/2'});
  assert.match(chapter.message.value.result.html,/<ruby>本<rt>ほん<\/rt><\/ruby>/);
  assert.doesNotMatch(chapter.message.value.result.html,/<script|onclick|<img/);
  assert.deepEqual(leaked,[]);
  if(process.env.KOTOBLOOM_LN_FIXTURE){
   const production=fs.readFileSync(process.env.KOTOBLOOM_LN_FIXTURE,'utf8');
   const built=await call('inspect',{},production);
   assert.equal(built.message.value.result.id,'kakuyomu');
   if(process.env.KOTOBLOOM_LN_SEARCH_HTML){
    const html=fs.readFileSync(process.env.KOTOBLOOM_LN_SEARCH_HTML).toString('base64');
    const result=await call('search',{query:'夏',page:1},production,html);
    assert.match(result.calls[0].url,/^https:\/\/kakuyomu\.jp\/search/);
    assert.ok(result.message.value.result.length>0);
    assert.match(result.message.value.result[0].path,/^\/works\//);
   }
  }
 }finally{
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
 }
});

test('book sources browse, defer downloading on shelf add, prefetch, then read cached chapters and import OPDS EPUB',async()=>{
 const types={'.js':'application/javascript','.css':'text/css','.json':'application/json','.gz':'application/octet-stream'};
 const server=http.createServer((request,response)=>{
  const file=path.join(assets,request.url.split('?')[0].slice(1)||'index.html');
  fs.readFile(file,(error,body)=>{
   if(error){response.writeHead(404).end();return;}
   response.setHeader('Content-Type',types[path.extname(file)]||'text/html');
   response.end(body);
  });
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await launch();
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
   const id='ln-11111111-1111-4111-8111-111111111111';
   const plugin={id:'sample',name:'社区书源',host:'example.test'};
   const profile={id:'opds-test',name:'OPDS fixture'};
   const chapters=[0,1,2].map(i=>({title:'第'+(i+1)+'章',cached:sessionStorage.getItem('ln-fixture-'+i)==='1'}));
   window.novelFixture={id,calls:[],offline:sessionStorage.getItem('ln-fixture-offline')==='1',chapters};
   function description(){return {id,title:'雨の日',author:'テスト',summary:'ささやかな物語。',chapters};}
   window.Android={stopSpeech(){},setTheme(){},loadSettings:()=>'{"providers":[]}',
    novelCommand(action,raw,token){
     const data=JSON.parse(raw);
     novelFixture.calls.push({action,data});
     let result;
     if(action==='sources')result={plugins:[plugin],opds:[profile],indexUrl:''};
     if(action==='opdsSave')result={plugins:[plugin],opds:[profile,{id:'public-test',name:data.name}],indexUrl:''};
     if(action==='index')result={url:data.url,items:[{name:'社区目录样本',lang:'ja',url:'https://example.test/plugin.js'}]};
     if(action==='pick')result={...plugin,name:'新书源',ticket:'check-1',fingerprint:'abcdef',version:'1',
      suggestedHosts:['cdn.example.test','static.example.test']};
     if(action==='approve')result={plugins:[plugin],opds:[profile],indexUrl:''};
     if(action==='popular'||action==='search')result={items:[{title:'雨の日',path:'/novel'}]};
     if(action==='detail'||action==='book')result=description();
     if(action==='chapter'){
      const chapter=chapters[data.page];
      if(novelFixture.offline&&!chapter.cached)result={error:'offline'};
      else{chapter.cached=true;sessionStorage.setItem('ln-fixture-'+data.page,'1');result={html:'<p>クラスメイトは本を読んだ。</p>',cached:true};}
     }
     if(action==='opdsBrowse')result={title:data.href?'EPUB 目录':'OPDS fixture',items:data.href?
      [{kind:'epub',title:'図書室',href:'https://example.test/book.epub'}]:
      [{kind:'folder',title:'目录 A',href:'https://example.test/list'}]};
     if(action==='opdsImport')result={id:'local-22222222-2222-4222-8222-222222222222',title:'図書室',author:'テスト',kind:'EPUB'};
     setTimeout(()=>NativeEvent('novelResult',{...result,token}),0);
    }
   };
  });
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.evaluate(()=>nav('books'));
  await page.evaluate(()=>nav('settings'));
  await page.locator('#source-hub-open').click();
  await page.locator('[data-source-tab=reading]').click();
  await page.getByRole('button',{name:'维基文库 · 英语'}).click();
  await page.locator('[data-novel=opds]').filter({hasText:'维基文库 · 英语'}).waitFor();
  assert.deepEqual(await page.evaluate(()=>novelFixture.calls.filter(call=>call.action.startsWith('opds'))),[
   {action:'opdsSave',data:{name:'维基文库 · 英语',url:'https://ws-export.wmcloud.org/opds/en/Ready_for_export.xml'}}
  ]);
  await page.locator('[data-source-network]').click();
  await page.locator('#novel-format').selectOption('index');
  await page.locator('#novel-community-index').click();
  await page.getByRole('button',{name:/社区目录样本/}).waitFor();
  assert.match(await page.evaluate(()=>novelFixture.calls.find(call=>call.action==='index').data.url),/raw\.githubusercontent\.com\/LNReader\/lnreader-plugins\/plugins\/v3\.0\.0/);
  assert.equal(await page.evaluate(()=>novelFixture.calls.some(call=>call.action==='approve')),false);
  await page.locator('[data-novel=pick]').click();
  await page.locator('#novel-trust').waitFor();
  assert.equal(await page.evaluate(()=>novelFixture.calls.some(call=>call.action==='approve')),false);
  await page.getByLabel('cdn.example.test',{exact:true}).check();
  await page.locator('#novel-trust button').click();
  await page.waitForFunction(()=>novelFixture.calls.some(call=>call.action==='approve'));
  assert.equal(await page.evaluate(()=>novelFixture.calls.find(call=>call.action==='approve').data.hosts),'cdn.example.test');
  await page.locator('[data-novel=check]').click();
  await page.getByText('已验证 · 热门与搜索',{exact:true}).waitFor();
  await page.evaluate(()=>enterReadingSection());
  await page.locator('#book-shelf-search').fill('雨');
  await page.getByRole('heading',{name:'雨の日'}).waitFor();
  await page.locator('#book-shelf-search').fill('');
  await page.evaluate(()=>nav('settings'));
  await page.locator('#source-hub-open').click();
  await page.locator('[data-source-tab=reading]').click();
  await page.locator('[data-novel=plugin]').click();
  await page.getByRole('button',{name:'雨の日'}).click();
  await page.locator('[data-novel=shelf]').click();
  assert.equal(await page.locator('#source-hub-books').isVisible(),true);
  if(process.env.KOTOBLOOM_LN_SCREENSHOT)await page.screenshot({path:process.env.KOTOBLOOM_LN_SCREENSHOT});
  assert.equal(await page.evaluate(()=>novelFixture.calls.some(call=>call.action==='chapter')),false);
  assert.ok(await page.evaluate(()=>state.onlineBooks.includes(novelFixture.id)));
  await page.locator('[data-novel=resume]').click();
  await page.locator('.book-prose .book-token').first().waitFor();
  await page.waitForFunction(()=>novelFixture.calls.some(call=>call.action==='chapter'&&call.data.page===1));
  await page.evaluate(()=>{novelFixture.offline=true;});
  await page.locator('[data-action=book-next]').click();
  await page.locator('.book-prose .book-token').first().click();
  await page.locator('[data-action=tape-mine-book]').click();
  await page.locator('#tape-card-form [type=submit]').click();
  await page.waitForFunction(()=>state.custom.at(-1)?.sourceRef.mediaId===novelFixture.id);
  assert.equal(await page.evaluate(()=>state.custom.at(-1).sourceRef.page),1);
  await page.locator('[data-action=book-back]').click();
  await page.evaluate(()=>{novelFixture.offline=false;});
  await page.locator('[data-novel=select-page]').click();
  await page.locator('[data-novel=batch]').click();
  await page.waitForFunction(()=>novelFixture.chapters.every(chapter=>chapter.cached));
  await page.locator('[data-novel=back]').click();
  await page.locator('[data-novel=back]').click();
  await page.evaluate(()=>nav('settings'));
  await page.locator('#source-hub-open').click();
  await page.locator('[data-source-tab=reading]').click();
  await page.locator('[data-novel=opds]').click();
  await page.getByRole('button',{name:'目录 A'}).click();
  await page.getByRole('button',{name:'図書室'}).click();
  await page.waitForFunction(()=>state.localBooks.some(row=>row.title==='図書室'));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.evaluate(()=>sessionStorage.setItem('ln-fixture-offline','1'));
  await page.reload();
  await page.evaluate(()=>nav('books'));
  await page.locator('[data-action=book-view][data-value=list]').click();
  await page.locator('#book-shelf-list [data-action=open-online-book][data-value^=ln-]').click();
  await page.locator('.book-prose .book-token').first().waitFor();
  assert.equal(await page.evaluate(()=>bookPage),1);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
});
