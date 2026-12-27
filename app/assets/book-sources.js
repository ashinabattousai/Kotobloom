'use strict';

const lnreaderCommunityIndex='https://raw.githubusercontent.com/LNReader/lnreader-plugins/plugins/v3.0.0/.dist/plugins.min.json';
const publicNovelPresets=[
 ['sf','m.sfacg.com','菠萝包轻小说'],
 ['narou','ncode.syosetu.com','小説を読もう！· 日文原作'],
 ['cite','www.cite.com.tw','城邦讀書花園 · 小說試閱'],
 ['kakuyomu','kakuyomu.jp','カクヨム Kakuyomu'],
 ['wanderinginn','wanderinginn.com','The Wandering Inn']
];
const publicOpdsPresets=[
 {name:'维基文库 · 英语',url:'https://ws-export.wmcloud.org/opds/en/Ready_for_export.xml'},
 {name:'textos.info · 西班牙语',url:'https://www.textos.info/novedades.atom'},
 {name:'The Anarchist Library · 英语',url:'https://theanarchistlibrary.org/opds'}
];
const novelIdPattern=/^ln-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const novelCalls=new Map(),novelBooks=new Map(),novelChapterCalls=new Map();
let novelSerial=0;
const sourceRoom={catalog:null,view:null,busy:false,error:'',revision:0,index:null,indexPage:0,indexQuery:'',
 chaptersPage:0,selected:new Set(),batch:null,checks:new Map()};
const novelAvailable=()=>typeof window.Android?.novelCommand==='function';

function novelRequest(action,args={},deadline){
 const token='novel-'+(++novelSerial);
 return new Promise((resolve,reject)=>{
  if(!novelAvailable()){reject(Error('此功能可在 Android 应用中使用。'));return;}
  const timeout=setTimeout(()=>receiveNovelResult({token,error:'书源请求超时。'}),
   deadline??(action==='pick'||action==='webLogin'?600000:80000));
  novelCalls.set(token,{resolve,reject,timeout});
  try{
   if(action==='webLogin')Android.novelWebLogin(args.id,token);
   else Android.novelCommand(action,JSON.stringify(args),token);
  }catch{receiveNovelResult({token,error:'暂时无法使用书源。'});}
 });
}

function receiveNovelResult(value){
 const call=novelCalls.get(value?.token);
 if(!call)return;
 clearTimeout(call.timeout);novelCalls.delete(value.token);
 if(value.error)call.reject(Error(value.error));else call.resolve(value);
}

function novelMetadata(book){
 return {id:book.id,title:book.title,author:book.author,summary:book.summary,...(book.web?{source:'网文书源',kind:'网文',web:true,bid:book.bid}:{source:'轻小说书源',kind:'轻小说'}),
  cover:'plum',pages:book.chapters.length,dynamic:true};
}

function getNovelBook(id){
 const existing=novelBooks.get(id);
 if(existing)return Promise.resolve(existing);
 const meta=state.onlineBookInfo?.[id];
 if(meta?.web)return webShelfDetail(meta,id).then(book=>{novelBooks.set(id,book);return book;});
 return novelRequest('book',{id}).then(value=>{novelBooks.set(id,value);return value;});
}

function readNovelChapter(book,page){
 const key=book.id+':'+page;
 if(!novelChapterCalls.has(key)){
  const request=book.web?webReadChapter(book,page):novelRequest('chapter',{id:book.id,page});
  novelChapterCalls.set(key,request.then(result=>{
   const detail=novelBooks.get(book.id);
   if(detail?.chapters[page]&&!detail.official)detail.chapters[page].cached=true;
   return result.html;
  }).finally(()=>novelChapterCalls.delete(key)));
 }
 return novelChapterCalls.get(key);
}

async function loadNovelLeaf(book,page){
 const leaf=book.pages[page];
 if(leaf.paragraphs.length)return;
 const html=await readNovelChapter(book,page);
 const parsed=await parseLiveAozora(book,html,'body');
 leaf.paragraphs=parsed.pages.flatMap(part=>part.paragraphs);
 if(route==='book'&&currentBook===book&&bookPage===page)renderBook();
}

async function openNovelReader(id,page=null,open=null){
 const version=navigationVersion,tab=bookShelfTab;
 try{
  const detail=await getNovelBook(id);
  if(!detail.chapters.length)throw Error('作品没有可显示的章节。');
  if(version!==navigationVersion||route==='books'&&tab!==bookShelfTab)return;
  const book=currentBook?.id===id&&currentBook.online?.novel&&currentBook.pages.length===detail.chapters.length?currentBook:{
   ...novelMetadata(detail),startPage:0,online:{dynamic:true,novel:true},glosses:{},
   pages:detail.chapters.map(chapter=>({heading:chapter.title,paragraphs:[]})),
   chapters:detail.chapters.map((chapter,index)=>({title:chapter.title,page:index}))
  };
  if(open)open(book);else openBook(page===null?null:Math.min(page,book.pages.length-1),book);
 }catch(error){if(version===navigationVersion)toast(error.message);}
}

function addNovelShelf(book){
 const id=book.id,ids=onlineShelfIds();
 if(ids.includes(id))return;
 if(ids.length>=100)return toast('书架已添加 100 本在线作品。');
 if(updateLearning({onlineBooks:[...ids,id],onlineBookInfo:{...state.onlineBookInfo,[id]:novelMetadata(book)}})){
  toast('已加入书架');
  if(sourceRoom.view?.inline)refreshOnlineShelf();
  paintSources();
 }
}

function paintSources(){
 const room=sourceRoom,host=$('#shelf-detail');
 if(room.view?.inline&&host){
  host.innerHTML=room.error?'<p role="alert">'+esc(room.error)+'</p>':room.view.book?novelDetailMarkup(room.view.book):'<p role="status">正在读取章节…</p>';
  return;
 }
 if($('#source-hub-books')||route==='books'&&bookShelfTab==='sources')renderBookSources();
}

function refreshBookSources(){
 const room=sourceRoom;
 if(room.loading)return;
 room.loading=true;
 novelRequest('sources').then(value=>{room.catalog=value;room.error='';})
  .catch(error=>{room.error=error.message;}).finally(()=>{room.loading=false;paintSources();});
}

function sourceRoomHome(){
 const room=sourceRoom;
 room.revision++;room.view=null;room.busy=false;room.error='';
 paintSources();
}

function openNovelDetail(id){
 if(route==='books'&&bookShelfTab!=='sources')return shelfNovelDialog(()=>getNovelBook(id));
 const room=sourceRoom;
 const serial=++room.revision;
 room.view={kind:'detail',id,fromShelf:route==='books'&&bookShelfTab!=='sources'};room.chaptersPage=0;room.selected=new Set();room.error='';room.busy=true;
 if(route!=='books')nav('books');
 if(bookShelfTab!=='sources')selectBookShelf('sources');
 paintSources();
 return getNovelBook(id).then(value=>{
  if(serial===room.revision)room.view.book=value;
 }).catch(error=>{if(serial===room.revision)room.error=error.message;})
  .finally(()=>{if(serial===room.revision){room.busy=false;paintSources();}});
}

async function sourceRoomTask(work,use){
 const room=sourceRoom,serial=++room.revision;
 room.busy=true;room.error='';paintSources();
 try{
  const value=await work();
  if(serial===room.revision)use(value);
  else if(value?.ticket)novelRequest('discard',{ticket:value.ticket}).catch(()=>{});
 }catch(error){if(serial===room.revision)room.error=error.message;}
 finally{if(serial===room.revision){room.busy=false;paintSources();}}
}

function browseNovelSource(source,query='',page=1){
 const previous=sourceRoom.view;
 sourceRoom.view={kind:'ln',source,query,page,items:previous?.source===source?previous.items:[]};
 return sourceRoomTask(()=>novelRequest(query?'search':'popular',{id:source.id,query,page}),result=>{
  sourceRoom.view.items=result.items||[];
 });
}

function loadNovelDetail(source,item){
 const parent=sourceRoom.view;
 sourceRoom.view={kind:'detail',parent};
 sourceRoom.chaptersPage=0;sourceRoom.selected=new Set();
 return sourceRoomTask(()=>novelRequest('detail',{id:source.id,path:item.path}),book=>{
  novelBooks.set(book.id,book);sourceRoom.view.book=book;
  if(onlineShelfIds().includes(book.id))updateLearning({onlineBookInfo:{...state.onlineBookInfo,[book.id]:novelMetadata(book)}});
 });
}

function browseOpdsSource(source,href='',trail=[]){
 sourceRoom.view={kind:'opds',source,href,trail};
 return sourceRoomTask(()=>novelRequest('opdsBrowse',{id:source.id,href}),feed=>{sourceRoom.view.feed=feed;});
}

function connectOpdsSource(data){
 return sourceRoomTask(()=>novelRequest('opdsSetup',data),value=>{
  sourceRoom.catalog=value;
  sourceRoom.view={kind:'opds',source:value.opds.find(row=>row.id===value.id),href:'',trail:[],feed:value.feed};
 }).finally(()=>{if(Object.hasOwn(data,'password'))data.password='';});
}

function showNovelTrust(info){
 let approved=false;
 dialog(`<h2>信任轻小说插件</h2><p data-user-copy><strong>${esc(info.name)}</strong> ${esc(info.version)}</p>
  <p>允许插件通过原生接口访问以下站点并保存该站点的会话。</p>
  <strong data-user-copy>${esc(info.host)}</strong>
  <form id="novel-trust" class="source-form">
   ${info.suggestedHosts?.length?`<fieldset><legend>从脚本发现的地址（由你勾选）</legend>${info.suggestedHosts.map(host=>
   `<label class="row"><input type="checkbox" name="suggested" ${info.searchHost===host?'checked':''} value="${esc(host)}"> <span>${esc(host)}</span></label>`).join('')}</fieldset>`:''}
   <label>额外授权主机名（可选）<input name="hosts" placeholder="api.example.com" maxlength="400"></label>
   <details><summary>文件 SHA-256</summary><code class="source-fingerprint">${esc(info.fingerprint)}</code></details>
   <button type="submit" class="btn">信任并启用</button>
  </form>`);
 $('#novel-trust').onsubmit=event=>{
  event.preventDefault();
  const data=new FormData(event.currentTarget);
  const hosts=[data.get('hosts'),...data.getAll('suggested')].filter(Boolean).join(' ');
  approved=true;closeDialog();
  sourceRoomTask(()=>novelRequest('approve',{ticket:info.ticket,hosts}),catalog=>{sourceRoom.catalog=catalog;});
 };
 $('#modal').addEventListener('close',()=>{if(!approved)novelRequest('discard',{ticket:info.ticket}).catch(()=>{});},{once:true});
}

async function inspectNovel(action,args={}){
 if(sourceRoom.busy)return;
 await sourceRoomTask(()=>novelRequest(action,args),value=>{
  if(!value.cancelled&&$('#source-hub-books'))showNovelTrust(value);
  else if(value.ticket)novelRequest('discard',{ticket:value.ticket}).catch(()=>{});
 });
}

async function batchNovelChapters(book){
 if(sourceRoom.batch||!sourceRoom.selected.size)return;
 const queue=[...sourceRoom.selected].filter(index=>!book.chapters[index].cached).sort((a,b)=>a-b).slice(0,20);
 if(!queue.length)return;
 const selected=sourceRoom.selected;
 const job={book:book.id,done:0,total:queue.length,stop:false};
 sourceRoom.batch=job;sourceRoom.error='';paintSources();
 try{
  for(const index of queue){
   if(job.stop)break;
   await readNovelChapter(book,index);
   selected.delete(index);
   job.done++;paintSources();
  }
  toast('已缓存 '+job.done+' 章');
 }catch(error){sourceRoom.error=error.message;}
 finally{sourceRoom.batch=null;paintSources();}
}

async function checkNovelSource(source){
 const key=source.id+':'+(source.fingerprint||'');
 return sourceRoomTask(async()=>{
  const args={id:source.id,page:1};
  const results=[];
  for(const [action,input] of [['popular',args],['search',{...args,query:'a'}]]){
   try{
    const data=await novelRequest(action,input,8000);
    results.push(!Array.isArray(data.items)?'未返回作品列表':action==='popular'&&!data.items.length?'热门列表为空':null);
   }catch(error){results.push(error.message);}
  }
  if(results.every(error=>!error))return '已验证 · 热门与搜索';
  if(results.some(error=>!error))return '部分可用 · '+(results[0]?'热门':'搜索')+'未完成';
  return '检测失败 · '+(results[0]||'请重试');
 },status=>sourceRoom.checks.set(key,status));
}

// One search session owns all providers. A new query invalidates late replies.
let shelfSession;
const shelfKey=text=>bookHira(text||'').toLowerCase().replace(/\s+/g,'');
function endShelfSearch(){
 clearTimeout(shelfSession?.timer);
 shelfSession=null;
}
function requestShelfSearch(){
 const query=shelfSearch.trim();
 bookSearch=query;
 if(!query)return clearShelfSearch();
 if(shelfSession?.query!==query){
  endShelfSearch();
  const session=shelfSession={query,rows:[],pending:novelAvailable(),errors:0,more:[],hits:[]};
  if(session.pending)session.timer=setTimeout(()=>webMode?loadWebResults(session):loadShelfSources(session),webMode?550:320);
 }
 if(!webMode){loadOnlineCatalog();queueLiveCatalog();}
 refreshOnlineShelf();
}
async function loadShelfSources(session,continuation=false){
 const current=()=>session===shelfSession&&route==='books'&&bookShelfTab!=='sources';
 if(!current()){if(session===shelfSession)endShelfSearch();return;}
 session.pending=true;
 try{
  if(!continuation){
   const catalog=sourceRoom.catalog||await novelRequest('sources');
   if(!current())return;
   sourceRoom.catalog=catalog;
   session.rows=[...catalog.plugins.map(source=>({source,page:1,items:[]})),
    ...catalog.opds.map(source=>({source,queue:[''],seen:new Set(),items:[]}))];
  }
  const jobs=continuation?session.more.splice(0):[...session.rows];
  async function worker(){
   while(current()&&jobs.length){
    const row=jobs.shift(),id=row.source.id;
    try{
     if(row.queue){
      // OPDS 1.2 feeds may only expose navigation. Read a bounded batch,
      // retaining the frontier for the same "more" button as other providers.
      for(let i=0;i<5&&row.queue.length&&current();i++){
       const href=row.queue.shift();
       if(row.seen.has(href))continue;
       row.seen.add(href);
       const feed=await novelRequest('opdsBrowse',{id,href},12000);
       if(feed.next)row.queue.push(feed.next);
       for(const item of feed.items||[]){
        if(item.kind==='folder')row.queue.push(item.href);
        else if(item.kind==='epub'&&shelfMatches(item,session.query))row.items.push(item);
       }
      }
      if(row.queue.length)session.more.push(row);
     }else{
      const value=await novelRequest('search',{id,page:row.page,query:session.query},15000);
      const paths=new Set(row.items.map(i=>i.path));
      const batch=(value.items||[]).filter(item=>item.title&&item.path&&!paths.has(item.path));
      row.items.push(...batch);
      if(batch.length&&value.hasNext!==false){row.page++;session.more.push(row);}
     }
    }catch{session.errors++;}
    if(current())refreshOnlineShelf();
   }
  }
  await Promise.all(Array.from({length:Math.min(3,jobs.length)},worker));
 }catch{session.errors++;}
 finally{
  session.pending=false;
  if(current())refreshOnlineShelf();
 }
}
function shelfMatches(book,query){
 const q=shelfKey(query);
 return [book.title,book.author,book.authorReading,book.kind].some(value=>shelfKey(value).includes(q));
}
function renderShelfMatches(list,works,query){
 const session=shelfSession;
 if(!session||session.query!==query)return;
 const live=!webMode&&liveCatalogResult?.query===query?liveCatalogResult:null;
 const names=new Map(),rows=[];
 function add(item,type,source){
  const title=shelfKey(item.title),author=shelfKey(item.author);
  if(!title)return;
  const known=names.get(title)||new Set();
  if(known.size&&(!author||known.has('')||known.has(author))){
   return;
  }
  names.set(title,known.add(author));
  rows.push({item,type,source});
 }
 for(const book of works)if(!(book.web&&webRejected.has(book.bid))&&shelfMatches(book,query))add(book,'owned');
 if(!webMode)for(const book of onlineCatalog||[])if(shelfMatches(book,query))add(book,'online');
 if(live?.books&&session.lastPage!==live){
  session.lastPage=live;
  session.catalog=[...(live.offset?session.catalog||[]:[]),...live.books];
 }
 for(const book of session.catalog||[])add(book,'online');
 for(const row of session.rows)for(const item of row.items)add(item,row.queue?'epub':'novel',row.source);
 session.hits=rows;
 const pending=session.pending||(!webMode&&((!live&&liveCatalogEnabled())||(!onlineCatalog&&!catalogError)));
 const more=live&&live.offset+18<live.count;
 const issue=!webMode&&(live?.error||session.errors||catalogError);
 list.innerHTML='<div class="archive-result-list">'+rows.map(({item,type},index)=>{
  if(type==='owned')return archiveRow(item,false);
  const data=type==='online'?'data-action="add-online-book" data-value="'+esc(item.id)+'"':'data-shelf-result="'+index+'"';
  return `<article class="discover-book unified-match">${editionJacket(item)}
   <div class="discover-book-details"><h2 data-user-copy>${esc(item.title)}</h2>
    ${item.author?`<p class="sub" data-user-copy>${esc(item.author)}</p>`:''}
    <button class="small-link" ${data}>${type==='novel'?'查看章节':'加入书架'}</button></div></article>`;
 }).join('')+'</div>'+
 (webMode?webSearchStatus(session,rows.length):pending?'<p role="status" class="sub">正在搜索…</p>':!rows.length?'<p role="status" class="sub">没有找到匹配的作品。</p>':'')+
 (issue?'<p class="sub">部分书目暂时无法读取。<button class="small-link" data-retry-shelf>重试</button></p>':'')+
 (!pending&&(more||session.more.length)?'<button class="small-link" data-more-shelf>'+(webMode?'查看更多全本':'更多作品')+'</button>':'');
 list.onclick=async event=>{
  const button=event.target.closest('button');
  if(!button||session!==shelfSession)return;
  if(button.hasAttribute('data-retry-shelf')){
   endShelfSearch();catalogError=false;requestShelfSearch();return;
  }
  if(button.hasAttribute('data-more-shelf')){
   button.disabled=true;
   if(more)queueLiveCatalog(live.offset+18,true);
   if(session.more.length){if(webMode)loadWebResults(session,true);else loadShelfSources(session,true);}
   return;
  }
  const hit=rows[button.dataset.shelfResult];
  if(!hit)return;
  const {item,source,type}=hit;
  if(webMode&&type==='novel')return shelfNovelDialog(()=>webOpenHit(item));
  if(type==='novel')return shelfNovelDialog(()=>novelRequest('detail',{id:source.id,path:item.path}));
  if(state.localBooks.length>=40)return toast('本地书架已满。');
  button.disabled=true;
  try{
   const value=await novelRequest('opdsImport',{id:source.id,href:item.href,title:item.title});
   if(state.localBooks.some(existing=>existing.id===value.id))toast('这本书已在书架上。');
   else receiveLocalBook(value);
  }catch(error){toast(error.message);}
  finally{button.disabled=false;}
 };
}

function shelfNovelDialog(load){
 const room=sourceRoom;
 room.view={kind:'detail',inline:true};
 room.chaptersPage=0;room.selected=new Set();
 dialog('<div class="reading-sources" id="shelf-detail"></div>');
 $('#modal').addEventListener('close',()=>{
  if(!room.view?.inline)return;
  room.revision++;room.busy=false;room.error='';room.view=null;
 },{once:true});
 return sourceRoomTask(load,book=>{novelBooks.set(book.id,book);room.view.book=book;});
}


function sourceListMarkup(catalog){
 const index=sourceRoom.index;
 const query=sourceRoom.indexQuery.trim().toLocaleLowerCase();
 const rows=(index?.items||[]).map((row,i)=>({...row,i})).filter(row=>[row.name,row.lang].some(value=>value?.toLocaleLowerCase().includes(query)));
 const offset=sourceRoom.indexPage*24;
 return `<div class="source-actions row wrap">
   <h2>添加源</h2>
   <button class="btn secondary" type="button" data-novel="pick">本地导入</button>
   <button class="btn secondary" type="button" data-source-network data-novel="network" aria-expanded="${!!sourceRoom.network}">网络导入</button>
  </div>
  <div id="novel-network" ${sourceRoom.network?'':'hidden'}>
   <label>来源格式<select id="novel-format">
    <option value="remote">LNReader 脚本</option>
    <option value="index">LNReader 社区索引</option>
    <option value="opds">OPDS 目录</option>
   </select></label>
   <form id="novel-remote-form" class="source-form">
    <label>脚本下载链接<input type="url" name="url" placeholder="https://…/source.js" maxlength="2048" required></label>
    <button class="btn" type="submit">读取并查看权限</button>
   </form>
   ${networkSourceForms(index,catalog,rows,offset)}
  </div>
  <div class="source-presets row wrap"><span class="sub">可用来源</span>
   ${publicNovelPresets.filter(([,host])=>!catalog.plugins.some(row=>row.host===host))
     .map(([key,,name])=>`<button type="button" class="btn secondary" data-novel="preset" data-value="${key}">${name}</button>`).join('')}
   ${publicOpdsPresets.map(({name},i)=>catalog.opds.some(row=>row.name===name)?'':
     `<button type="button" class="btn secondary" data-novel="opds-preset" data-value="${i}">${name}</button>`).join('')}
  </div>
  <p class="sub">已配置 ${catalog.plugins.length} 个轻小说源 · ${catalog.opds.length} 个 OPDS 书库</p>
  <ul class="source-list" aria-label="已配置书源">
   ${catalog.plugins.map((row,i)=>`<li><button type="button" class="source-title" data-novel="plugin" data-value="${i}"><strong data-user-copy>${esc(row.name)}</strong><small data-user-copy>${esc(row.host)}</small><small>${esc(sourceRoom.checks.get(row.id+':'+(row.fingerprint||''))||'未检测')}</small></button>
    <div class="row wrap"><button class="small-link" data-novel="check" data-value="${i}" ${sourceRoom.busy?'disabled':''}>检测</button>
     <button class="small-link" data-novel="web-login" data-value="${i}">网页登录</button>
     ${row.login?`<button class="small-link" data-novel="qr-login" data-value="${i}">扫码登录</button>`:''}
     <button class="small-link" data-novel="remove" data-value="${i}">移除</button></div></li>`).join('')}
   ${catalog.opds.map((row,i)=>`<li><button type="button" class="source-title" data-novel="opds" data-value="${i}"><strong data-user-copy>${esc(row.name)}</strong><small>OPDS 书库</small></button>
    <button class="small-link" data-novel="opds-remove" data-value="${i}">移除</button></li>`).join('')}
  </ul>`;
}

function networkSourceForms(index,catalog,rows,offset){
 return `<div data-source-format="opds" hidden>
   <form id="novel-opds-form" class="source-form">
    <label>名称（可选）<input name="name" maxlength="100"></label>
    <label>OPDS 目录 HTTPS 地址<input name="url" type="url" required maxlength="1024"></label>
    <label>用户名（可选）<input name="user" autocomplete="username" maxlength="120"></label>
    <label>密码（可选）<input name="password" type="password" autocomplete="current-password" maxlength="512"></label>
    <button class="btn" type="submit">连接书库</button>
   </form>
  </div>
  <div data-source-format="index" hidden>
   <form id="novel-index-form" class="source-form">
    <label>plugins.min.json 的 HTTPS 地址<input name="url" type="url" value="${esc(catalog.indexUrl||'')}" required maxlength="1024"></label>
    <button class="btn secondary" type="submit">读取自定义索引</button>
    <button class="btn secondary" type="submit" id="novel-community-index" formnovalidate>读取 LNReader 社区索引</button>
   </form>
   ${index?`<form id="novel-index-filter" class="source-form">
     <label>筛选名称或语言<input name="query" type="search" value="${esc(sourceRoom.indexQuery)}" maxlength="80"></label>
     <button class="btn secondary" type="submit">筛选</button></form>
    <ul class="source-list">${rows.slice(offset,offset+24).map(row=>`<li><button type="button" class="source-title" data-novel="install-index" data-value="${row.i}">
     <strong data-user-copy>${esc(row.name)}</strong><small data-user-copy>${esc(row.lang||'')}</small></button></li>`).join('')}</ul>
    ${rows.length?sourcePager('index',sourceRoom.indexPage,offset+24<rows.length):'<p class="sub">没有符合条件的插件。</p>'}`:''}
  </div>`;
}

function sourcePager(name,page,next){
 return `<div class="row wrap source-pager">${page>0?`<button class="small-link" data-novel="${name}-page" data-value="-1">上一页</button>`:''}
  ${next?`<button class="small-link" data-novel="${name}-page" data-value="1">下一页</button>`:''}</div>`;
}

function novelDetailMarkup(book){
 const room=sourceRoom,page=room.chaptersPage,offset=page*24;
 const cached=book.chapters.filter(chapter=>chapter.cached).length;
 const busy=room.batch?.book===book.id;
 return `<section class="source-work">
  ${room.view?.inline?editionJacket(book):''}
  <h2 data-user-copy>${esc(book.title)}</h2>
  ${book.author?`<p class="sub" data-user-copy>${esc(book.author)}</p>`:''}
  ${book.summary?`<p class="source-summary" data-user-copy>${esc(book.summary)}</p>`:''}
  <div class="row wrap">
   <button class="btn" data-novel="resume">${state.books[book.id]?'继续阅读':book.web?'开始阅读':'在线读'}</button>
   <button class="btn secondary" data-novel="shelf" ${onlineShelfIds().includes(book.id)?'disabled':''}>${onlineShelfIds().includes(book.id)?'已加入书架':'加入书架'}</button>
  </div></section>
  <div class="source-chapter-head row between wrap"><h3>章节目录</h3><small>${book.chapters.length} 章 · ${book.official?'站内阅读':'已缓存 '+cached+' 章'}</small></div>
  ${book.partial?'<p class="sub">站点目录超出本次可读取范围。</p>':''}
  <div class="row wrap" ${book.official?'hidden':''}><button class="small-link" data-novel="select-page"  ${busy?'disabled':''}>勾选本页未缓存章节</button>
   ${busy?`<button class="small-link" data-novel="batch-stop">停止缓存</button><span role="status">${room.batch.done} / ${room.batch.total}</span>`:
    `<button class="btn secondary" data-novel="batch" ${room.selected.size&&!room.batch?'':'disabled'}>缓存所选 ${room.selected.size||''}</button>`}
  </div>
  <ol class="source-list source-chapters" start="${offset+1}">
   ${book.chapters.slice(offset,offset+24).map((chapter,i)=>`<li>
     <button class="source-title" data-novel="read" data-value="${offset+i}"><span data-user-copy>${esc(chapter.title)}</span></button>
     ${book.official?'':chapter.cached?'<small>已缓存</small>':`<input type="checkbox" data-novel-chapter="${offset+i}" aria-label="选择缓存第 ${offset+i+1} 章" ${room.selected.has(offset+i)?'checked':''} ${busy?'disabled':''}>`}
    </li>`).join('')}
  </ol>${sourcePager('chapter',page,offset+24<book.chapters.length)}`;
}

function novelBrowseMarkup(view){
 return `<h2 data-user-copy>${esc(view.source.name)}</h2>
  <ul class="source-list">${(view.items||[]).map((item,i)=>`<li><button class="source-title" data-novel="detail" data-value="${i}"><strong data-user-copy>${esc(item.title)}</strong></button></li>`).join('')}</ul>
  ${!sourceRoom.busy&&!sourceRoom.error&&!view.items?.length?'<p class="sub">暂无作品。可返回书源列表检查登录，或试试其他关键词。</p>':''}
  ${sourcePager('ln',view.page-1,!!view.items?.length)}`;
}

function opdsBrowseMarkup(view){
 const feed=view.feed;
 if(!feed)return `<h2 data-user-copy>${esc(view.source.name)}</h2>`;
 return `<h2 data-user-copy>${esc(feed.title||view.source.name)}</h2><ul class="source-list">
  ${feed.items.map((item,i)=>`<li><button class="source-title" data-novel="${item.kind==='epub'?'epub':'opds-folder'}" data-value="${i}">
    <strong data-user-copy>${esc(item.title)}</strong>${item.author?`<small data-user-copy>${esc(item.author)}</small>`:''}</button>${item.kind==='epub'?'<small>EPUB</small>':''}</li>`).join('')}
  </ul>
  ${!feed.items.length?'<p class="sub">这一页没有目录或可导入的 EPUB。</p>':''}
  ${feed.next?'<button class="small-link" data-novel="opds-next">下一页</button>':''}`;
}

function renderBookSources(){
 const host=$('#source-hub-books');
 if(!host&&(route!=='books'||bookShelfTab!=='sources'))return;
 const room=sourceRoom,view=room.view;
 let content='';
 if(!novelAvailable())content='<p class="sub">自定义书源可在 Android 应用中使用。</p>';
 else if(view?.kind==='detail')content=view.book?novelDetailMarkup(view.book):'';
 else if(view?.kind==='ln')content=novelBrowseMarkup(view);

 else if(view?.kind==='opds')content=opdsBrowseMarkup(view);
 else if(host&&room.catalog)content=sourceListMarkup(room.catalog);
 const back=view?'<button class="small-link" data-novel="back">'+icon('back',18)+' 返回</button>':'';
 const body=`${room.error?`<p class="source-status" role="alert">${esc(room.error)}</p>`:''}
    ${room.busy||room.loading?'<p class="sub" role="status">正在读取书源…</p>':''}
    ${!room.catalog&&room.error&&!view?'<button class="btn secondary" data-novel="retry">重试</button>':''}
    ${content}`;
 if(host){
  host.innerHTML=back+body;
  $('#web-source-body').hidden=!!view;
  const format=$('#novel-format');
  if(format){
   format.value=room.openForm||'remote';
   format.onchange=()=>{
    room.openForm=format.value;
    $('#novel-remote-form').hidden=format.value!=='remote';
    for(const block of host.querySelectorAll('[data-source-format]'))block.hidden=block.dataset.sourceFormat!==format.value;
   };
   format.onchange();
  }
 }else if(!view){
  selectBookShelf('shelf');return;
 }else{
  $('#main').innerHTML=`<div class="reading-library reading-sources">
    <header class="archive-header"><h1>作品</h1>${back}</header>
    <section class="source-body">${body}</section>${bookArchiveDock()}</div>`;
 }
 if(novelAvailable()&&!room.catalog&&!room.loading&&!room.error)refreshBookSources();
}

function changeNovelSelection(page,checked){
 const selected=sourceRoom.selected;
 if(checked&&selected.size>=20){toast('每次最多缓存 20 章。');return;}
 if(checked)selected.add(page);else selected.delete(page);
}

function sourceBack(){
 const room=sourceRoom,view=room.view;
 if(!view)return false;
 if(view.kind==='detail'&&view.parent){
  room.view=view.parent;room.revision++;room.busy=false;room.error='';paintSources();
 }else if(view.kind==='detail'&&view.fromShelf){
  sourceRoomHome();selectBookShelf('shelf');
 }else if(view.kind==='opds'&&view.trail.length){
  browseOpdsSource(view.source,view.trail.at(-1),view.trail.slice(0,-1));
 }else sourceRoomHome();
 return true;
}

document.addEventListener('click',event=>{
 const button=event.target.closest('[data-novel]');
 if(!button||button.disabled)return;
 if(!button.closest('#source-hub-books')&&(route!=='books'||(bookShelfTab!=='sources'&&!button.closest('#shelf-detail'))))return;
 const {novel:action,value}=button.dataset;
 const number=Number(value),room=sourceRoom,view=room.view,book=view?.book,source=room.catalog?.plugins[number];
 if(view?.inline&&(action==='resume'||action==='read'))closeDialog();
 switch(action){
  case 'back':return sourceBack();
  case 'retry':return refreshBookSources();
  case 'network':{
   room.network=!room.network;
   $('#novel-network').hidden=!room.network;
   button.setAttribute('aria-expanded',String(room.network));
   return;
  }
  case 'pick':return inspectNovel('pick');
  case 'preset':room.network=false;return inspectNovel('inspectPreset',{id:value});
  case 'opds-preset':{
   if(room.busy||!publicOpdsPresets[number])return;
   room.network=false;
   return sourceRoomTask(()=>novelRequest('opdsSave',publicOpdsPresets[number]),catalog=>{room.catalog=catalog;});
  }
  case 'install-index':return inspectNovel('inspectRemote',{url:room.index.items[number].url});
  case 'index-page':room.indexPage+=number;return paintSources();
  case 'plugin':return browseNovelSource(source);
  case 'check':if(source&&!room.busy)return checkNovelSource(source);return;
  case 'remove':return confirmDialog('移除插件？','已缓存的章节仍可在书架打开。',()=>sourceRoomTask(
   ()=>novelRequest('remove',{id:source.id}),value=>{room.catalog=value;}));
  case 'web-login':return novelRequest('webLogin',{id:source.id}).then(result=>{
   if(!result.cancelled)toast('登录会话已保存。');
  }).catch(error=>toast(error.message));
  case 'qr-login':return showSourcePluginLogin(source,{
   supportsLogin:source.login,send:args=>novelRequest('login',args).then(receivePluginLogin)
    .catch(error=>{if(pluginLogin?.epoch===args.epoch)pluginLoginFailed(error.message);}),done:()=>{}
  });
  case 'opds':return browseOpdsSource(room.catalog.opds[number]);
  case 'opds-remove':return confirmDialog('移除书库？','此前导入的 EPUB 会保留。',()=>sourceRoomTask(
   ()=>novelRequest('opdsRemove',{id:room.catalog.opds[number].id}),value=>{room.catalog=value;}));
  case 'opds-folder':return browseOpdsSource(view.source,view.feed.items[number].href,[...view.trail,view.href]);
  case 'opds-next':return browseOpdsSource(view.source,view.feed.next,[...view.trail,view.href]);
  case 'epub':{
   if(room.busy)return;
   if(state.localBooks.length>=40)return toast('本地书架已满。');
   const item=view.feed.items[number];
   return sourceRoomTask(()=>novelRequest('opdsImport',{id:view.source.id,href:item.href,title:item.title}),value=>{
    if(state.localBooks.some(existing=>existing.id===value.id)){toast('这本书已在书架上。');return;}
    receiveLocalBook(value);
   });
  }
  case 'ln-page':return browseNovelSource(view.source,view.query,view.page+number);
  case 'detail':return loadNovelDetail(view.source,view.items[number]);
  case 'resume':case 'read':
   if(route==='settings')bookShelfTab='sources';
   return openNovelReader(book.id,action==='read'?number:null);
  case 'shelf':return addNovelShelf(book);
  case 'chapter-page':room.chaptersPage+=number;return paintSources();
  case 'select-page':{
   const start=room.chaptersPage*24;
   for(let i=start;i<Math.min(start+24,book.chapters.length)&&room.selected.size<20;i++){
    if(!book.chapters[i].cached)room.selected.add(i);
   }
   return paintSources();
  }
  case 'batch':return batchNovelChapters(book);
  case 'batch-stop':if(room.batch)room.batch.stop=true;return;
 }
});

document.addEventListener('change',event=>{
 const input=event.target;
 if(input.matches('[data-novel-chapter]')){
  const index=Number(input.dataset.novelChapter);
  changeNovelSelection(index,input.checked);
  input.checked=sourceRoom.selected.has(index);
  const button=$('[data-novel=batch]');
  if(button){button.disabled=!sourceRoom.selected.size;button.textContent='缓存所选 '+(sourceRoom.selected.size||'');}
 }
});

document.addEventListener('submit',event=>{
 const form=event.target,room=sourceRoom;
 if(!form.closest('#source-hub-books'))return;
 if(form.id==='novel-remote-form'){
  event.preventDefault();
  const raw=form.elements.url.value.trim();
  let url;
  try{url=new URL(raw);}catch{}
  if(url?.protocol!=='https:'||url.username||url.password||url.hash)return toast('请填写完整的 HTTPS 脚本下载链接。');
  return inspectNovel('inspectRemote',{url:url.href});
 }
 if(form.id==='novel-index-filter'){
  event.preventDefault();room.indexQuery=form.elements.query.value;room.indexPage=0;paintSources();
 }else if(form.id==='novel-opds-form'||form.id==='novel-index-form'){
  event.preventDefault();
  if(room.busy)return;
  const opds=form.id==='novel-opds-form';
  const data=Object.fromEntries(new FormData(form));
  if(!opds&&event.submitter?.id==='novel-community-index')data.url=lnreaderCommunityIndex;
  room.openForm=opds?'opds':'index';
  if(opds){connectOpdsSource(data);return;}
  sourceRoomTask(()=>novelRequest('index',data),value=>{
   room.index=value;room.indexPage=0;room.catalog.indexUrl=value.url;
  });
 }
});
