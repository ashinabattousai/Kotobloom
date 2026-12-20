'use strict';

// Read inert JSON, never evaluate a site's code or navigate to its URLs.
function webData(markup){
 const block=markup.match(/<script\b[^>]*\bid=["']vite-plugin-ssr_pageContext["'][^>]*>([\s\S]*?)<\/script>/i);
 if(!block)return null;
 try{return JSON.parse(block[1]).pageContext.pageProps.pageData;}catch{return null;}
}
const webUnavailable='书源暂未返回完整内容，请稍后重试。';
const webGate=/(?:登录|登陆|注册|订阅|购买|解锁|充值|付费|验证)(?:后|即可|才能|继续|本章|阅读|查看)|(?:打开|下载|前往|唤起|跳转至?).{0,12}(?:客户端|app|应用商店)|(?:请先|立即|点击|账号|手机号)(?:登录|登陆|注册)|扫码(?:阅读|下载)|^(?:登录|请登录|注册|跳转|https?:\/\/)/i;
// Legado CSS, @text, @href, @content and @html. No page scripts or remote nodes enter the UI.
function legadoPage(text){
 const inert=document.createElement('template');
 inert.innerHTML=text;
 inert.content.querySelectorAll('script,style,iframe,noscript,object,form,button,svg,link,base').forEach(n=>n.remove());
 return inert.content;
}
function legadoField(node,expression){
 const [selector,op]=expression.includes('@')?expression.split('@'):['',expression];
 const item=selector?node.querySelector(selector):node;
 if(!item)return '';
 if(op==='text')return item.textContent.trim();
 if(op==='href'||op==='content')return (item.getAttribute(op)||'').trim();
 return '';
}
function legadoResults(source,response){
 const root=legadoPage(response.text),rule=source.ruleSearch,hits=[];
 for(const item of root.querySelectorAll(rule.bookList)){
  const ref=legadoField(item,rule.bookUrl).match(/^\/(\d{1,12})$/);
  const title=legadoField(item,rule.name),author=legadoField(item,rule.author);
  if(!ref||!title||!author||title.length>160||author.length>100||webGate.test(title))continue;
  const intro=legadoField(item,rule.intro);
  hits.push({source,bid:'b7-'+ref[1],title,author,summary:webGate.test(intro)?'':intro.slice(0,320)});
 }
 return hits;
}
function legadoChapters(hit,markup){
 const {source,bid}=hit,root=legadoPage(markup);
 const info=source.ruleBookInfo,toc=source.ruleToc,num=bid.slice(3);
 const attr=name=>root.querySelector('meta[property="og:novel:'+name+'"]')?.content?.trim();
 if(!/^\d{1,12}$/.test(num)||attr('status')!=='完结'||legadoField(root,info.name)!==hit.title||
    legadoField(root,info.author)!==hit.author)return [];
 const links=root.querySelectorAll(toc.chapterList);
 const entries=root.querySelectorAll('.list ul li');
 if(!links.length||links.length!==entries.length||links.length>=10000)return [];
 const chapters=[];
 for(const [i,link] of links.entries()){
  const title=legadoField(link,toc.chapterName),path=legadoField(link,toc.chapterUrl);
  if(path!=='/'+num+'/'+(i+1)||!title||webGate.test(title)||!entries[i].contains(link)||
     /^(?:锁定|付费|登录|解锁|订阅|vip)$|限制阅读|付费章节|章节(?:已)?(?:锁定|屏蔽)|VIP章节|仅限会员|(?:请|需要|点击|立即)(?:订阅|登录|解锁)|[【\[(（](?:VIP|付费|锁定|需订阅|订阅|登录)[】\])）]/i.test(entries[i].textContent.trim())||
     entries[i].querySelector('.vip,.lock,[data-vip="1"],[disabled]'))return [];
  chapters.push({title,url:source.base.slice(0,-1)+path});
 }
 const latest=attr('latest_chapter_url')||'';
 if(!latest.endsWith('/'+num+'/'+chapters.length)||attr('latest_chapter_name')!==chapters.at(-1).title)return [];
 return chapters;
}
function legadoBody(source,response,url){
 if(response.url!==url)throw Error(webUnavailable);
 const root=legadoPage(response.text);
 const [selector,op]=source.ruleContent.content.split('@');
 const content=root.querySelector(selector);
 const next=source.ruleContent.nextContentUrl.split('@')[0].slice(5);
 if(!content||op!=='html'||!root.querySelector('meta[name="description"]')?.content.includes('全文免费在线阅读')||
    [...root.querySelectorAll('a')].some(a=>a.textContent.trim()===next))throw Error(webUnavailable);
 content.querySelectorAll('a,aside,nav,footer,header,[hidden],[role=button],.ad').forEach(el=>el.remove());
 // Legado @html preserves both block paragraphs and older <br> layouts.
 content.querySelectorAll('br').forEach(el=>el.replaceWith('\n'));
 content.querySelectorAll('p,div').forEach(el=>el.after('\n'));
 const lines=content.textContent.split(/\r?\n+/).map(s=>s.trim()).filter(s=>s&&s!==';');
 if(!lines.length||lines.join('').length<40||lines.some(s=>webGate.test(s)&&s.length<120||
    /本章未完|章节已锁定|本章已屏蔽|仅限会员|章节不存在|[\ue000-\uf8ff]/.test(s)))throw Error(webUnavailable);
 return lines.map(s=>'<p>'+esc(s)+'</p>').join('');
}

function webResults(source,response){
 if(source.adapter==='legado-b7')return legadoResults(source,response);
 const items=webData(response.text)?.bookInfo?.records;
 if(!Array.isArray(items))return [];
 return items.filter(v=>v.isVip===0&&v.state==='完结'&&v.cat!=='轻小说'&&/^\d{1,15}$/.test(v.bid)&&v.bName&&v.bAuth)
  .map(v=>({source,bid:String(v.bid),title:String(v.bName).slice(0,160),author:String(v.bAuth).slice(0,100),
   summary:webGate.test(v.desc)?'':String(v.desc||'').slice(0,320)}));
}
function webChapters(hit,markup){
 const data=webData(markup);
 if(!data||String(data.bookId)!==hit.bid||data.bookStatus!=='完本'||data.salesMode!==0||
    data.bookName!==hit.title||!Array.isArray(data.vs)||/_unPay_|_lockIcon_|_vipIcon_/.test(markup))return [];
 const chapters=[],seen=new Set();
 for(const volume of data.vs){
  if(volume.vS!==0||volume.hS||!Array.isArray(volume.cs)||volume.cCnt!==volume.cs.length)return [];
  for(const c of volume.cs){
   if(c.sS!==1||!(c.cnt>0)||!/^\d{1,15}$/.test(c.id)||seen.has(c.id)||!c.cN||webGate.test(c.cN))return [];
   seen.add(c.id);
   chapters.push({title:c.cN,url:'https://m.qidian.com/chapter/'+hit.bid+'/'+c.id+'/'});
  }
 }
 return chapters.length===data.chapterTotalCnt&&chapters.length<10000?chapters:[];
}
function webBody(response,url){
 if(response.url!==url)throw Error(webUnavailable);
 const template=document.createElement('template');
 template.innerHTML=response.text;
 const body=template.content.querySelector('main.content[id="c-'+url.split('/')[5]+'"]');
 if(!body)throw Error(webUnavailable);
 body.querySelectorAll('script,style,a,button,iframe,form,aside,nav,footer,header,svg,sup,[hidden],[role="button"]').forEach(el=>el.remove());
 const lines=[...body.querySelectorAll('p')].map(p=>p.textContent.trim()).filter(Boolean);
 if(!lines.length||lines.some(s=>webGate.test(s)&&s.length<120||/[\ue000-\uf8ff]/.test(s)))throw Error(webUnavailable);
 return lines.map(line=>'<p>'+esc(line)+'</p>').join('');
}


let webDatabase;
function webStore(key,value){
 if(!webDatabase)webDatabase=new Promise((resolve,reject)=>{
  const req=indexedDB.open('kotobloom.webnovel',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('library');
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error);
 });
 return webDatabase.then(db=>new Promise((resolve,reject)=>{
  const tx=db.transaction('library',value===undefined?'readonly':'readwrite');
  const store=tx.objectStore('library');
  const request=value===undefined?store.get(key):value===null?store.delete(key):store.put(value,key);
  tx.oncomplete=()=>resolve(request.result);
  tx.onabort=()=>reject(tx.error);
 }));
}
const webPage=(source,url)=>novelRequest('webPage',{id:source.id,url},19000);
const webRejected=new Set();
const webChecked=new Map();
function webReject(bid){
 webRejected.add(bid);webChecked.delete(bid);
 if(webMode&&shelfSession){
  for(const row of shelfSession.rows)row.items=row.items.filter(item=>item.bid!==bid);
 }
}
async function webCheck(hit){
 const {bid,source}=hit;
 if(!webCanSearch(source)||webRejected.has(bid))return false;
 const known=webChecked.get(bid);
 if(known&&Date.now()-known.time<600000)return true;
 try{
  const b7=source.adapter==='legado-b7';
  if(b7!==bid.startsWith('b7-'))return false;
  const page=await webPage(source,b7?source.base+bid.slice(3):'https://m.qidian.com/book/'+bid+'/catalog/');
  const chapters=b7?legadoChapters(hit,page.text):webChapters(hit,page.text);
  if(!chapters.length){webReject(bid);return false;}
  const samples=new Map();
  const checks=[0,chapters.length-1];
  if(b7)checks.push(Math.floor(chapters.length/2));
  for(const at of new Set(checks)){
   const {url}=chapters[at];
   const response=await webPage(source,url);
   samples.set(url,b7?legadoBody(source,response,url):webBody(response,url));
  }
  if(webChecked.size>=24)webChecked.delete(webChecked.keys().next().value);
  webChecked.set(bid,{chapters,samples,time:Date.now()});
  return true;
 }catch{return false;}
}
async function webOpenHit(hit){
 if(!await webCheck(hit))throw Error(webUnavailable);
 const {source,bid,title,author,summary}=hit;
 const {chapters}=webChecked.get(bid);
 const key='web-book:'+bid;
 const id=await webStore(key)||'ln-'+crypto.randomUUID();
 const detail={web:true,official:true,id,bid,title,author,summary,provider:source.id,chapters};
 await webStore(key,id);
 await webStore(id,detail);
 return detail;
}
// Only webOpenHit saves a checked directory. Resuming must not re-run discovery.
async function webShelfDetail(meta,id){
 const local=await webStore(id);
 if(local?.web&&local.id===id&&local.bid===meta.bid&&local.provider&&
    Array.isArray(local.chapters)&&local.chapters.length&&local.chapters.length===meta.pages)return local;
 // A restored shelf can predate its IndexedDB directory. Repair under the original
 // id so the existing reading position, bookmarks and saved words remain attached.
 const source=(await webCatalog()).find(s=>webSourceFits(s,meta.bid)&&webCanSearch(s));
 if(!source)throw Error('请在书源中启用这本书的网文书源。');
 webRejected.delete(meta.bid);
 if(!await webCheck({...meta,source}))throw Error('暂时无法恢复目录，请稍后重试。书架和进度已保留。');
 const book={...meta,id,official:true,provider:source.id,chapters:webChecked.get(meta.bid).chapters};
 await webStore(id,book);
 await webStore('web-book:'+meta.bid,id);
 return book;
}
// Bounded rolling cache: the current chapter and its neighbours, including the
// existing next-page warmup. Only validated paragraph markup is stored.
const webResumeSlots=3;
const webResumeKey=(id,page)=>'resume-v1:'+id+':'+(page%webResumeSlots);
function clearWebResume(id){
 for(let slot=0;slot<webResumeSlots;slot++)webStore(webResumeKey(id,slot),null).catch(()=>{});
}
async function webReadChapter(book,page){
 const detail=novelBooks.get(book.id)||await webStore(book.id);
 const chapter=detail?.chapters?.[page];
 const source=(await webCatalog()).find(s=>s.id===detail?.provider);
 if(!source||!webCanSearch(source))throw Error('请在书源中启用这本书的网文书源。');
 if(!chapter||!detail.bid)throw Error('暂时无法加载本章目录。');
 const {url,title}=chapter;
 const key=webResumeKey(book.id,page);
 const saved=onlineShelfIds().includes(book.id);
 const cached=saved?await webStore(key).catch(()=>null):null;
 if(cached&&cached.provider===source.id&&cached.url===url&&cached.title===title&&
    typeof cached.html==='string'&&/^(?:<p>[^<>]+<\/p>)+$/.test(cached.html))return {html:cached.html};
 let html=webChecked.get(detail.bid)?.samples.get(url);
 if(!html){
  const response=await webPage(source,url);
  try{html=source.adapter==='legado-b7'?legadoBody(source,response,url):webBody(response,url);}
  catch(error){
   // A failed fetch must never invalidate a saved shelf entry. Restriction
   // markers still disqualify the book from new results and recommendations.
   if(/章节已锁定|本章已屏蔽|仅限会员|付费章节|订阅后阅读|请先登录/.test(response.text))webReject(detail.bid);
   throw error;
  }
 }
 if(saved&&html.length<=128000&&onlineShelfIds().includes(book.id)){
  webStore(key,{provider:source.id,url,title,html}).catch(()=>{});
 }
 return {html};
}
