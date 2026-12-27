'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
 const p=await browser.newPage({viewport:{width:1120,height:800}});
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.message)});
 p.setDefaultTimeout(4500);
 await p.addInitScript(()=>{
  window.calls=[];
  window.Android={loadSettings:()=>'{}',stopSpeech(){},setTheme(){},novelCommand(action,raw,token){
   const input=JSON.parse(raw);calls.push([action,input]);
   const rule={id:'first',name:'起点中文网',base:'https://m.qidian.com/',mobileQidian:true};
   const wrap=pageData=>'<script id="vite-plugin-ssr_pageContext">'+JSON.stringify({pageContext:{pageProps:{pageData}}})+'</script>';
   const bid=input.url?.split('/')[4]||'';
   const gated={bid:1234,bName:'仅前章免费',bAuth:'甲',cat:'推理',isVip:0,state:'完结'};
   const records=[gated,{...gated,bid:2345,bName:'会员作品',isVip:1},{...gated,bid:3456,bName:'空白章节'}];
   const catalog={bookId:bid,bookName:bid==='1234'?gated.bName:bid==='3456'?'空白章节':'第四嫌疑人',bookStatus:'完本',salesMode:0,chapterTotalCnt:2,
    vs:[{vS:0,cCnt:2,cs:[{cN:'第一章',id:7,cnt:80,sS:1},{cN:'第二章',id:8,cnt:83,sS:bid==='1234'?0:1}]}]};
   const data=action==='webCatalog'?{items:[rule]}:
    action==='webSearch'?{text:wrap({bookInfo:{records}})}:
    action==='webPage'?{url:input.url,text:input.url.endsWith('/catalog/')?wrap(catalog):
    bid==='3456'?'':('<main id="c-'+input.url.split('/')[5]+'" class="content"><p>第一行文字。</p><p>第二行文字。</p><script>throw Error("executed")</script></main>')}:
    {plugins:[],opds:[]};
   setTimeout(()=>receiveNovelResult({token,...data}),10);
  }};
 });
 await p.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
 await p.evaluate(()=>nav('books'));
 const web=p.locator('[data-channel=web]'),light=p.locator('[data-channel=light]');
 await web.click();
 await p.locator('.shelf-empty').waitFor();
 for(const width of [1120,390,320]){
  await p.setViewportSize({width,height:800});
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no overflow '+width);
 }
 await p.setViewportSize({width:1120,height:800});
 await p.locator('.archive-dock [data-value=discover]').click();
 await light.click();
 assert.equal(await p.evaluate(()=>bookShelfTab),'discover');
 await web.click();
 assert.equal(await p.locator('.archive-dock button').count(),2);
 await p.locator('[data-genre="科幻"]').click();
 assert.equal(await p.locator('.edition-tile').count(),4);
 await p.locator('.ink-feature').click();
 await p.waitForFunction(()=>shelfSession&&!shelfSession.pending);
 assert.equal(await p.locator('[data-shelf-result]').count(),1);
 assert.equal(await p.locator('.archive-result-list').innerText().then(s=>/仅前章免费|会员作品|空白章节/.test(s)),false);
 await p.locator('[data-shelf-result]').first().click();
 await p.locator('[data-novel=shelf]').waitFor();
 assert.equal(await p.locator('[data-novel=read]').count(),2);
 const id=await p.evaluate(()=>sourceRoom.view.book.id);
 await p.locator('[data-novel=shelf]').click();
 assert.equal(await p.evaluate(()=>state.onlineBookInfo[sourceRoom.view.book.id].web),true);
 const text=await p.evaluate(()=>readNovelChapter(sourceRoom.view.book,0));
 assert.equal(text,'<p>第一行文字。</p><p>第二行文字。</p>');
 await p.evaluate(()=>window.appBack());
 await p.evaluate(()=>window.appBack());
 assert.equal(await p.locator('#book-shelf-search').inputValue(),'');
 assert.equal(await p.evaluate(()=>bookShelfTab),'discover');
 await p.locator('.archive-dock [data-value=shelf]').click();
 await p.locator('.archive-stage .archive-volume-label').first().waitFor();
 assert.equal(await p.evaluate(()=>calls.filter(c=>c[0]==='webSearch').length),1);
 assert.equal(await p.evaluate(()=>calls.some(c=>c[0]==='sources'||c[0]==='search')),false);
 await light.click();
 assert.equal(await p.locator('.shelf-tile').filter({hasText:'第四嫌疑人'}).count(),0);
 await web.click();
 await p.evaluate(()=>nav('settings'));
 await p.locator('#source-hub-open').click();
 await p.locator('[data-source-tab=reading]').click();
 await p.locator('.web-source').first().waitFor();
 assert.equal(await p.locator('.web-source').count(),1);
 await p.reload();await p.evaluate(()=>nav('books'));
 await p.locator('.archive-stage').waitFor();
 assert.equal(await p.evaluate(()=>webMode),true);
 // A shelf restored without IndexedDB must recover the catalog under the saved id.
 await p.evaluate(id=>webStore(id,null),id);
 assert.deepEqual(await p.evaluate(async id=>{
  const restored=await getNovelBook(id);
  return [restored.id,restored.chapters.length,(await webStore(id)).id,await webStore('web-book:'+restored.bid)];
 },id),[id,2,id,id]);
 assert.equal(await p.evaluate(async id=>await readNovelChapter(await getNovelBook(id),0),id),text);

 await p.locator('.edition-actions [data-action=novel-shelf-detail]').first().click();
 await p.locator('[data-novel=read]').first().click();
 await p.locator('.book-prose p').first().waitFor();
 assert.equal(await p.locator('.book-prose p').first().innerText(),'第一行文字。');
 await p.locator('.book-token').first().waitFor();
 await p.waitForFunction(()=>{const rect=document.querySelector('.book-prose').getBoundingClientRect();return Math.abs(rect.x+rect.width/2-innerWidth/2)<2});
 const bounds=await p.locator('.book-prose').boundingBox();
 assert.ok(Math.abs(bounds.x+bounds.width/2-560)<2,'center web reader');
 await p.locator('.book-token').first().click();
 await p.locator('.book-peek-side .book-peek-content').waitFor();
 assert.equal(await p.evaluate(()=>bookPeek.segment.pos),'中文');
 assert.ok(await p.evaluate(()=>document.querySelector('.book-prose').getBoundingClientRect().right<=document.querySelector('.book-peek-side').getBoundingClientRect().left));
 await p.locator('[data-action=book-peek-close]').click();
 await p.locator('[data-action=book-reader-appearance]').click();
 assert.equal(await p.locator('[data-book-pref=showRuby]').isVisible(),true);
 await p.locator('#modal [data-action=close]').last().click();
 await p.locator('[data-action=book-contents]').click();
 assert.equal(await p.locator('[data-action=online-book-source]').count(),0);
 assert.deepEqual(await p.evaluate(()=>{
  const url='https://m.qidian.com/chapter/123/456/';
  const denied=(url2,text)=>{try{webBody({url:url2,text},url);return false;}catch{return true;}};
  return [denied(url,'<main id="c-456" class="content"><p>请先登录</p></main>'),denied('/login','login')];
 }),[true,true]);
 await p.evaluate(()=>{closeDialog();closeBook();});
 await web.waitFor();
 assert.deepEqual(await p.evaluate(async()=>{
  const source={id:'b7',adapter:'legado-b7',base:'https://www.biquge7.xyz/',
   ruleSearch:{bookList:'.tui_1_item',name:'.title a@text',author:'.author@text',bookUrl:'a@href',intro:'p@text'},
   ruleBookInfo:{name:'[property="og:novel:book_name"]@content',author:'[property="og:novel:author"]@content'},
   ruleToc:{chapterList:'.list ul li a',chapterName:'text',chapterUrl:'href'},
   ruleContent:{content:'.text@html',nextContentUrl:'text.下一页@href'}};
  const search='<div class="tui_1_item"><span class="title"><a href="/88">山水</a></span><span class="author">作者甲</span></div>';
  const meta=(name,value)=>'<meta property="og:novel:'+name+'" content="'+value+'">';
  const toc=meta('book_name','山水')+meta('author','作者甲')+meta('status','完结')+meta('latest_chapter_url','https://www.biquge7.xyz/88/3')+meta('latest_chapter_name','第3章')+
   '<div class="list"><ul>'+[1,2,3].map(n=>'<li><a href="/88/'+n+'">第'+n+'章</a></li>').join('')+'</ul></div>';
  const text='<meta name="description" content="全文免费在线阅读"><div class="text"><p>'+'第一行文字。'.repeat(10)+'</p><script>throw Error()</script></div>';
  const saved=novelRequest,original=webSources,previous=shelfSession;
  try{
   webSources=[...original,source];
   const results=webResults(source,{text:search}), book=results[0];
   const count=html=>legadoChapters(book,html).length;
   novelRequest=async(action,{url,id})=>{
    if(action==='webSearch')return {text:id==='b7'?search:''};
    return {url,text:url.endsWith('/88')?toc:text};
   };
   const session=shelfSession={query:'山水',errors:0,rows:[],more:[]};
   await loadWebResults(session);
   if(session.rows[0]?.items[0]?.bid!=='b7-88'||session.errors)throw Error('missing search result');
   if(count(toc.replace('第2章','第2章 锁定胜局（求订阅）'))!==3)throw Error('false positive in chapter title');
   const legacy=text.replace('<p>','旧版分段<br>').replace('</p>','');
   if(!legadoBody(source,{url:'test',text:legacy},'test').startsWith('<p>旧版分段</p><p>第一行'))throw Error('missing br');
   const checked=await webCheck(book);
   const detail=await webOpenHit(book);
   const body=await webReadChapter(detail,1);
   const denied=html=>{try{legadoBody(source,{url:'test',text:html},'test');return false;}catch{return true;}};
   return [book.bid,count(toc),count(toc.replace('完结','连载')),count(toc.replace('/88/2','/login')),
    count(toc.replace('第2章','付费')),checked,detail.chapters.length,body.html.includes('script'),
    denied(text+'<a>下一页</a>'),denied(text.replace('<p>','<p>请先登录</p><p>')),webSourceFits(original[0],book.bid)];
  }finally{novelRequest=saved;webSources=original;shelfSession=previous;}
 }),['b7-88',3,0,0,0,true,3,false,true,true,false]);
 assert.deepEqual(errors,[]);
 console.log('PASS channel layout, source separation, filtered catalog, book TOC, shelf persistence, word lookup, rejection of partial books, text sanitization and reload');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
