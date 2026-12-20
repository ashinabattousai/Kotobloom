'use strict';

let bookShelfTab = 'shelf', bookSearch = '', shelfSearch = '', shelfSort = 'recent', shelfStatus = '', onlineCatalog, catalogRequest, catalogError = false;

let discoverKana = '';
let openingBook = '', bookOpenError = '', bookOpenSequence = 0;
const onlineSourceRequests = new Map();
let catalogSerial = 0, liveCatalogTimer, liveCatalogPending, liveCatalogWanted, liveCatalogResult;

function liveCatalogEnabled() {
  return native && typeof Android.searchOnlineBooks==='function';
}

function queueLiveCatalog(offset=0, immediate=false) {
  if (webMode||!liveCatalogEnabled()) return;
  clearTimeout(liveCatalogTimer);
  const query = bookSearch.trim(),kana=discoverKana;
  if (liveCatalogResult?.query===query && liveCatalogResult.kana===kana && liveCatalogResult.offset===offset && !liveCatalogResult.error) return;
  if (liveCatalogPending?.query===query && liveCatalogPending.kana===kana && liveCatalogPending.offset===offset) {
    liveCatalogWanted=null;
    return;
  }
  liveCatalogWanted = {query,kana,offset};
  liveCatalogTimer=setTimeout(runLiveCatalog,immediate?0:200);
}

function runLiveCatalog() {
  if (!liveCatalogWanted || liveCatalogPending) return;
  const request = {...liveCatalogWanted,token:'catalog-'+(++catalogSerial)};
  liveCatalogWanted = null;
  request.timeout = setTimeout(()=>receiveOnlineBookCatalog({token:request.token,error:'在线书目读取超时，可重试。'}),55000);
  liveCatalogPending = request;
  try {
    if(typeof Android.filterOnlineBooks==='function')Android.filterOnlineBooks(request.query,request.kana,request.offset,request.token);
    else Android.searchOnlineBooks(request.query,request.offset,request.token);
  }
  catch { receiveOnlineBookCatalog({token:request.token,error:'在线书目暂时不可用。'}); }
}

function receiveOnlineBookCatalog(value) {
  const request = liveCatalogPending;
  if (!request || request.token!==value?.token) return;
  clearTimeout(request.timeout);
  liveCatalogPending = null;
  if (request.query===bookSearch.trim()&&request.kana===discoverKana) {
    liveCatalogResult = {...value,query:request.query,kana:request.kana,offset:request.offset};
    if (route==='books') refreshOnlineShelf();
  }
  runLiveCatalog();
}

function refreshSyncedCatalog() {
  const offset=liveCatalogResult?.offset||0;
  liveCatalogResult=null;
  if (route==='books'&&(bookShelfTab==='discover'||shelfSearch)) queueLiveCatalog(offset,true);
}

async function bookAsset(name) {
  const response = await fetch('online-books/' + name + '.json');
  if (!response.ok) throw Error('无法读取本机书源资料。');
  return response.json();
}

function loadOnlineCatalog() {
  if (onlineCatalog || catalogRequest || catalogError) return catalogRequest;
  catalogRequest = bookAsset('catalog').then(items => {
    onlineCatalog = items;
  }, () => {
    catalogError = true;
  }).finally(() => {
    catalogRequest = null;
    if (route === 'books') refreshOnlineShelf();
  });
  return catalogRequest;
}

function onlineShelfIds() {
  return state.onlineBooks || [];
}

function onlineShelfBook(id) {
  return state.localBooks.find(item=>item.id===id)||onlineCatalog?.find(item => item.id === id) || state.onlineBookInfo?.[id] ||
    liveCatalogResult?.books?.find(item=>item.id===id)||shelfSession?.catalog?.find(item=>item.id===id);
}

function updateOnlineShelf(id, added) {
  const item = onlineShelfBook(id);
  if (!item) return;
  const previous = onlineShelfIds();
  if (added && !previous.includes(id) && previous.length>=100) return toast('书架已添加 100 本在线作品。');
  const onlineBooks = added ? [...new Set([...previous, id])] : previous.filter(key => key !== id);
  const onlineBookInfo = {...state.onlineBookInfo};
  if (added) onlineBookInfo[id]=item;
  if (!added) delete onlineBookInfo[id];
  if (!updateLearning({onlineBooks,onlineBookInfo})) return;
  if(!added&&item.web)clearWebResume(id);
  bookOpenError = '';
  refreshOnlineShelf();
  const action = added ? 'open-online-book' : 'add-online-book';
  $('#main').querySelector(`[data-action="${action}"][data-value="${id}"]`)?.focus({preventScroll:true});
  toast(added ? '已加入书架' : '已移出书架');
}

function onlineCover(book) {
  return `<span class="online-cover" data-binding="${esc(book.cover)}" aria-hidden="true">
    <span class="online-cover-title" lang="ja">${esc(book.title)}</span>
    <span class="online-cover-author" lang="ja">${esc(book.author)}</span>
  </span>`;
}

function onlineShelfRow(book) {
  const record = state.books?.[book.id];
  const page = record?.updatedAt ? Math.min(book.pages||Infinity, record.page + 1) : 0;
  return `<article class="online-shelf-item">
    <button class="book-shelf-row online-shelf-open" data-action="open-online-book" data-value="${book.id}" ${openingBook===book.id?'disabled aria-busy="true"':''}>
      ${book.web?editionJacket(book):onlineCover(book)}<span><strong lang="ja">${esc(book.title)}</strong>
      <small lang="ja">${esc(book.author)}</small>
      <small>${openingBook===book.id?'正在读取正文…':page?`已读至第 ${page}${book.pages?` / ${book.pages}`:''} ${book.id.startsWith('ln-')?'章':'页'}`:esc(book.source)}</small>
      ${page&&book.pages?`<progress class="book-progress" value="${page}" max="${book.pages}" aria-label="阅读进度"></progress>`:''}</span>
    </button>
    <details class="online-shelf-menu"><summary aria-label="${esc(book.title)}的书架选项">···</summary>
      ${book.id.startsWith('ln-')?`<button data-action="novel-shelf-detail" data-value="${book.id}">章节与缓存</button>`:''}
      <button data-action="remove-online-book" data-value="${book.id}">移出书架</button>
    </details>
  </article>`;
}

function discoverBookRow(book) {
  const added = onlineShelfIds().includes(book.id);
  return `<article class="discover-book">
    ${editionJacket(book)}<div class="discover-book-details">
      <h2 lang="ja">${esc(book.title)}</h2>
      <p class="discover-book-meta"><span lang="ja">${esc(book.author)}</span> · ${esc(book.kind)}</p>
      ${book.summary?`<p class="discover-book-summary">${esc(book.summary)}</p>`:''}
      <div class="discover-book-actions">
        <button class="btn ${added?'secondary':''}" data-action="${added?'open-online-book':'add-online-book'}" data-value="${book.id}" ${openingBook===book.id?'disabled aria-busy="true"':''}>
          ${openingBook===book.id?'正在读取…':added?'开始阅读':'加入书架'}</button>
        <button class="small-link" data-action="online-book-source" data-value="${book.id}">青空文庫原页</button>
      </div>
    </div>
  </article>`;
}

function refreshOnlineShelf() {
  const notice = $('#online-books-status');
  if (notice) notice.textContent = bookOpenError;
  const list = $('#book-shelf-list');
  const added = onlineShelfIds().map(onlineShelfBook).filter(Boolean);
  let works=webMode?added.filter(b=>b.web&&b.bid):[...readingBooks,...state.localBooks,...added.filter(b=>!b.web)];
  const query=shelfSearch.trim();
  const matches=$('#discover-matches');
  if(matches){
    $('#discover-browse').hidden=!!query;
    matches.hidden=!query;
    if(query){
      renderShelfMatches(matches,works,query);
      return;
    }
    matches.onclick=null;
    matches.replaceChildren();
    if(webMode){
      $('#discover-browse').innerHTML=webExplore(true);
      return;
    }
  }
  if (list) {
    list.onclick=null;
    const byRead = (a,b) => (state.books?.[b.id]?.updatedAt||0) - (state.books?.[a.id]?.updatedAt||0);
    $('.archive-section-head').hidden=false;
    const total=works.length;
    const countLabel=document.querySelector('.archive-section-head h2');
    if(countLabel)countLabel.textContent='全部书籍 · '+total;
    const filters=document.querySelector('.shelf-library-filters');
    filters.hidden=!!query||total<2&&!shelfStatus;
    list.closest('.reading-library').dataset.shelfCount=String(total);
    const recent=$('#recent-shelf'),head=$('.archive-section-head');
    if(webMode&&total===1&&!query&&archiveMode()==='archive'){
      recent.before(head);
      countLabel.textContent='我的书架';
    }else if(head.nextElementSibling===recent)recent.after(head);
    if(query){
      if(activeArchive)stopArchiveAnimation(activeArchive);
      archiveResize.disconnect();activeArchive=null;
      const featured=$('#recent-shelf');
      featured.hidden=true;featured.replaceChildren();
      $('#book-shelf-resume').hidden=true;
      $('.archive-view-controls').hidden=true;
      countLabel.textContent='搜索结果';
      renderShelfMatches(list,works,query);
      return;
    }
    if(shelfSort==='unread')works=works.filter(book=>!state.books?.[book.id]?.updatedAt);
    if(shelfStatus)works=works.filter(book=>{
      const record=state.books[book.id], count=bookPageCount(book);
      const finished=record?.updatedAt&&count>0&&record.page>=count-1;
      if(shelfStatus==='favorites')return record?.favorite===true;
      if(shelfStatus==='finished')return finished;
      return record?.updatedAt&&!finished;
    });
    works.sort(shelfSort==='title'?(a,b)=>a.title.localeCompare(b.title):byRead);
    const resume=$('#book-shelf-resume');
    if(resume){
      const next=works.filter(item=>state.books[item.id]?.updatedAt).sort(byRead)[0];
      resume.innerHTML=total>1&&next?`<button type="button" class="small-link" data-action="${findReadingBook(next.id)?'book-open':'open-online-book'}" data-value="${next.id}">${localeText('继续阅读','Continue reading','読書を続ける')} · <span data-user-copy>${esc(next.title)}</span></button>`:'';
    }
    const featured=$('#recent-shelf');
    const showcase=archiveMode()==='archive'&&works.length>0;
    featured.hidden=!showcase;
    if(showcase){
      const recent=[...works].sort(byRead).slice(0,10);
      renderArchiveCollection(featured,recent,false);
      list.innerHTML=webMode&&total===1?webNext(works[0]):'<div class="shelf-grid">'+works.map(coverTile).join('')+'</div>';
    }else{
      if(activeArchive?.container===featured) stopArchiveAnimation(activeArchive);
      featured.replaceChildren();
      renderArchiveCollection(list,works,false);
    }
    if(resume)resume.hidden=showcase;
    if(webMode&&!total){
      list.innerHTML=webExplore();
      $('.archive-section-head').hidden=true;
      filters.hidden=true;
    }else if(!works.length)list.innerHTML=total?'<p class="sub">没有符合条件的读物。</p>':`<div class="shelf-empty"><i aria-hidden="true">▯ ▯ ▯</i><h3>书架还是空的</h3><button class="btn" data-action="book-shelf-tab" data-value="discover">发现读物</button>${typeof window.Android?.pickLocalBook==='function'?'<button class="small-link" data-action="import-local-book">从设备导入</button>':''}</div>`;
  }
  const modes = $('.archive-view-controls');
  if (modes) {
    modes.hidden = !!(bookShelfTab==='discover'?bookSearch:shelfSearch).trim();
    for (const option of modes.querySelectorAll('button')) {
      option.setAttribute('aria-pressed',String(option.dataset.value===archiveMode()));
    }
  }
  const results = $('#discover-book-results');
  if(webMode)return;
  if (!results) return;
  const live = liveCatalogResult?.query===bookSearch.trim()&&liveCatalogResult.kana===discoverKana?liveCatalogResult:null;
  const status = $('#discover-book-status');
  if (status && liveCatalogEnabled()) {
    status.innerHTML = live?.error ? `${esc(live.error)} <button class="small-link" data-action="retry-book-catalog">重试</button>` :
      live ? `青空文庫 · ${Number(bookSearch.trim()||discoverKana?live.count:live.total).toLocaleString('zh-CN')} 本${live.cached?' · 已缓存书目':''}` :
      '正在读取青空文庫在线书目…';
  }
  if (catalogError && !live?.books) {
    results.innerHTML = '<p class="sub" role="status">无法载入书目。</p><button class="btn secondary" data-action="retry-book-catalog">重新读取</button>';
    return;
  }
  if (!onlineCatalog && !live?.books) {
    results.innerHTML = '<p class="sub" role="status">正在读取书目…</p>';
    return;
  }
  const key = value => bookHira(value).toLowerCase().replace(/\s+/g,'');
  const q = key(bookSearch);
  const featured = (onlineCatalog||[]).filter(book =>
    !q || [book.title,book.author,book.authorReading,book.kind].some(value => key(value).includes(q))
  );
  const first = live?.offset ? [] : featured;
  const ids = new Set(first.map(book=>book.id));
  const books = [...first,...(live?.books||[]).filter(book=>!ids.has(book.id))]
    .filter(book=>!discoverKana||book.kind?.includes(discoverKana));
  const feature=featured.find(book=>book.id==='aozora-456');
  const lead=$('#discover-lead');
  lead.innerHTML=feature&&!live?.offset?discoveryBanner(feature):'';
  if (books.length&&archiveMode()==='grid'){
    if(activeArchive)stopArchiveAnimation(activeArchive);
    archiveResize.disconnect();activeArchive=null;
    results.innerHTML=discoveryGrid(books.length>1?books.filter(b=>b!==feature):books);
  }else if (books.length) renderArchiveCollection(results,books,true);
  else results.innerHTML = `<p class="sub" role="status">${!live&&liveCatalogEnabled()?'正在搜索…':'没有搜到作品。试试书名或作者。'}</p>`;
  const pagination = $('#discover-book-pages');
  if (pagination) pagination.innerHTML = live && !live.error ?
    `${live.offset>0?`<button class="small-link" data-action="book-catalog-page" data-value="${Math.max(0,live.offset-18)}">上一批</button>`:''}
     ${live.offset+18<live.count?`<button class="small-link" data-action="book-catalog-page" data-value="${live.offset+18}">更多作品</button>`:''}` : '';
}

function bookArchiveDock(){
 return `<nav class="archive-dock" aria-label="小说导航">
  <button data-action="book-shelf-tab" data-value="discover" aria-pressed="${bookShelfTab==='discover'}">${icon('home',21)}<span>发现</span></button>
  <button data-action="book-shelf-tab" data-value="shelf" aria-pressed="${bookShelfTab==='shelf'}">${icon('book',21)}<span>书架</span></button>
  ${novelAvailable()?`<button data-action="book-shelf-tab" data-value="sources" aria-pressed="${bookShelfTab==='sources'}">${icon('settings',21)}<span>书源</span></button>`:''}
 </nav>`;
}

const localBookFormats=()=>window.Android?.supportsLocalPdf?.()?'TXT / EPUB / PDF':'TXT / EPUB';

function renderBooks() {
  if(bookShelfTab==='sources')return webMode?renderWebSources():renderBookSources();
  const discovering = bookShelfTab === 'discover';
  $('#main').innerHTML = `<div class="reading-library ${webMode?'web-library':''}">
    <header class="archive-header">
      <button class="archive-icon" data-action="app-back" aria-label="返回">${icon('back',21)}</button>
      <h1>小说书库</h1>${channelPicker()}
      <div class="archive-header-actions">
        ${!webMode&&!discovering&&typeof window.Android?.pickLocalBook==='function'?`<button class="archive-icon" data-action="import-local-book" aria-label="导入 ${localBookFormats()}" title="导入 ${localBookFormats()}">${icon('plus',21)}</button>`:''}
      </div>
    </header>
    <div class="shelf-query">${icon('search',20)}
      <input id="book-shelf-search" type="search" placeholder="${webMode?'搜索网文书名或作者':'搜索书名、作者或关键词'}" aria-label="${webMode?'搜索网文':'搜索全部书籍'}" maxlength="100" enterkeyhint="search" value="${esc(shelfSearch)}">
    </div>
    <p class="error online-books-status" id="online-books-status" role="status"></p>
    ${discovering?`<div id="discover-matches" hidden></div><section id="discover-browse"><div id="discover-lead"></div>`:
      '<section id="recent-shelf" aria-label="立体书架"></section>'}
    <div class="archive-section-head">
      <h2>${discovering?'文库选读':'我的书架'}</h2>
      <div class="archive-view-controls" aria-label="书籍显示方式">
        <button class="archive-icon" data-action="book-view" data-value="grid" aria-label="封面网格" title="封面网格"><svg viewBox="0 0 24 24" width="19" fill="currentColor" aria-hidden="true"><path d="M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z"/></svg></button>
        <button class="archive-icon" data-action="book-view" data-value="archive" aria-label="立体书架" title="立体书架">${icon('book',19)}</button>
        <button class="archive-icon" data-action="book-view" data-value="list" aria-label="列表" title="列表">${icon('lines',19)}</button>
      </div>
    </div>
    ${!discovering?`<div class="shelf-filters shelf-library-filters">
      <select id="book-shelf-sort" aria-label="${localeText('书架排序与筛选','Shelf sort and filter','本棚の並べ替え・絞り込み')}">
      <optgroup label="${localeText('排序','Sort','並べ替え')}">${[['recent','最近阅读'],['title','书名'],['unread','未读']].map(([key,label])=>
        `<option value="${key}" ${!shelfStatus&&key===shelfSort?'selected':''}>${label}</option>`).join('')}</optgroup>
      <optgroup label="${localeText('阅读状态','Reading status','読書の状態')}">${[
        ['reading',localeText('阅读中','Reading','読書中')],['favorites',localeText('已收藏','Favorites','お気に入り')],
        ['finished',localeText('已读完','Finished','読了')]
      ].map(([key,label])=>`<option value="status-${key}" ${key===shelfStatus?'selected':''}>${label}</option>`).join('')}</optgroup></select>
    </div><div id="book-shelf-resume"></div>`:''}
    ${discovering?`<p class="discover-book-status sub" id="discover-book-status" role="status"></p>

      <div class="discover-book-results" id="discover-book-results"></div>
      <div class="discover-book-actions" id="discover-book-pages"></div></section>`:
      '<section class="bookshelf" id="book-shelf-list" aria-label="按最近阅读排序"></section>'}
    ${bookArchiveDock()}
  </div>`;
  if(webMode&&!webSources&&novelAvailable()){
    const library=$('.reading-library');
    webCatalog().then(()=>{if(library.isConnected&&!shelfSearch)refreshOnlineShelf();}).catch(()=>{});
  }
  if(shelfSearch.trim())return requestShelfSearch();
  refreshOnlineShelf();
  if (!webMode&&(discovering || onlineShelfIds().length)) loadOnlineCatalog();
  if(discovering)queueLiveCatalog(0,true);
}

// Switching sections starts at the shelf. Returning from a book preserves
// the current search, discovery view and scroll anchor instead.
function enterReadingSection(){
  resetShelfQuery();
  bookShelfTab='shelf';
  sourceRoomHome();
  nav('books');
}

function selectBookShelf(tab) {
  if (tab === bookShelfTab) return;
  resetShelfQuery();
  bookShelfTab = tab;
  cancelBookSelection();
  renderBooks();
  scrollTo(0,0);
  $('#main').querySelector(`[data-action="book-shelf-tab"][data-value="${tab}"]`)?.focus({preventScroll:true});
}

function resetShelfQuery(){
  shelfSearch=bookSearch=discoverKana='';
  clearTimeout(liveCatalogTimer);
  liveCatalogWanted=null;
  endShelfSearch();
}
function clearShelfSearch(){
  resetShelfQuery();
  const input=$('#book-shelf-search');
  if(input)input.value='';
  if(bookShelfTab==='discover'&&!webMode)queueLiveCatalog(0,true);
  refreshOnlineShelf();
}

function cancelBookSelection() {
  bookOpenSequence++;
  openingBook = '';
  bookOpenError = '';
}

function receiveOnlineBook(value) {
  const pending = onlineSourceRequests.get(value?.token);
  if (!pending) return;
  clearTimeout(pending.timeout);
  onlineSourceRequests.delete(value.token);
  if (typeof value.body === 'string') pending.resolve({source:value.body,prepared:true});
  else if (/^online-book-cache\/aozora-\d{1,8}$/.test(value.cacheUrl||'')) pending.resolve(value);
  else pending.reject(Error(value.error || '无法打开书源，请重试。'));
}

function requestOnlineBook(id, token) {
  if (!native || typeof Android.openOnlineBook !== 'function') {
    return Promise.reject(Error('请在安卓 App 中打开在线书籍。'));
  }
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => receiveOnlineBook({token,error:'正文读取超时，请检查网络后重试。'}), 30000);
    onlineSourceRequests.set(token, {resolve,reject,timeout});
    try { Android.openOnlineBook(id, token); }
    catch { receiveOnlineBook({token,error:'无法启动书源下载，请重试。'}); }
  });
}

function buildOnlineReadingBook(meta, pack, source) {
  if (pack.version !== 1 || pack.pages.length !== meta.pages) throw Error('正文与点词资料版本不匹配。');
  return {
    id:meta.id, title:meta.title, author:meta.author, sourceUrl:meta.sourceUrl,
    online:{source,analyses:pack.analyses,dictionary:pack.dictionary,gaiji:pack.gaiji||{}}, startPage:0,
    pages:pack.pages, chapters:pack.chapters, glosses:{}
  };
}

function onlineBookParagraph(book, paragraph) {
  const [from,to,lengths,ruby] = paragraph;
  const markup = book.online.source.slice(from,to)
    .replace(/<img\b[^>]*>/g, tag => book.online.gaiji[tag] || '');
  const decoder = document.createElement('textarea');
  decoder.innerHTML = markup.replace(/<(?:rt|rp)>[\s\S]*?<\/(?:rt|rp)>/g,'').replace(/<[^>]+>/g,'');
  const text = decoder.value.trim();
  const tokens = [];
  let at = 0;
  for (let i=0; i<lengths.length; i+=2) {
    const end = at + lengths[i];
    const surface = text.slice(at,end);
    const [lemma,reading,base,pos,form] = book.online.analyses[lengths[i+1]];
    tokens.push([surface,lemma||surface,reading,base,pos,form]);
    at = end;
  }
  if (at !== text.length) throw Error('正文与点词资料版本不匹配。');
  return {tokens,ruby};
}

function onlineBookDefinition(book, form, reading, dictionary=book.online?.dictionary) {
  if (!dictionary || !reading || !Object.hasOwn(dictionary,form)) return null;
  const readings = dictionary[form];
  const key = bookHira(reading);
  return Object.hasOwn(readings,key) ? readings[key] : null;
}

function receiveLocalBook(value){
  if(value.error)return toast(value.error);
  const {id,title,author,kind,relinked}=value;
  if(!/^local-[a-f0-9-]{36}$/.test(id))return;
  const prior=state.localBooks.find(item=>item.id===id);
  if(relinked){
    if(!prior)Android.removeLocalBook(id);
    else{
      if(route==='books'){archiveSelection.shelf=id;bookOpenError='';refreshOnlineShelf();}
      toast('正文已重新关联，保留原有阅读进度和书签。');
    }
    return;
  }
  const meta={id,title,author,kind,local:true,source:'本地读物',cover:'indigo'};
  if(state.localBooks.length>=40||!updateLearning({localBooks:[...state.localBooks,meta]})){
    if(!prior)Android.removeLocalBook(id);
    return;
  }
  if(route==='books'){archiveSelection.shelf=id;refreshOnlineShelf();}
  toast('已导入书架。');
}

async function openOnlineShelfBook(id,open=book=>openBook(null,book)) {
  if(novelIdPattern.test(id))return openNovelReader(id,null,open);
  const sourceRoute=route;
  if(!onlineShelfBook(id)&&onlineShelfIds().includes(id)){
    const version=navigationVersion;
    await loadOnlineCatalog();
    if(version!==navigationVersion)return;
  }
  const meta = onlineShelfBook(id);
  if(!meta||!meta.local&&!onlineShelfIds().includes(id))return toast('请先将此读物加入书架。');
  if(openingBook)return;
  if (currentBook?.id===id&&currentBook.online) { open(currentBook); return; }
  const request = ++bookOpenSequence;
  openingBook = id;
  bookOpenError = '';
  refreshOnlineShelf();
  try {
    if(meta.local){
      const response=await fetch('/local-book-cache/'+encodeURIComponent(id));
      if(!response.ok){
        if(request!==bookOpenSequence||route!==sourceRoute)return;
        if(typeof window.Android?.relinkLocalBook==='function'){
          return confirmDialog('重新关联正文？','请选择原来的 '+meta.kind+' 文件，保留已有的阅读位置和书签。',()=>Android.relinkLocalBook(id));
        }
        throw Error('本机正文已找不到。');
      }
      const book=await parseLocalBook(meta,await response.json());
      if(request!==bookOpenSequence||route!==sourceRoute)return;
      if(meta.pages!==book.pages.length)updateLearning({localBooks:state.localBooks.map(item=>
        item.id===id?{...item,pages:book.pages.length}:item)});
      open(book);
      return;
    }
    const requested = await requestOnlineBook(id,'book-'+request);
    const source = requested.source ?? await cachedBookText(requested.cacheUrl);
    if (request !== bookOpenSequence || route !== sourceRoute) return;
    const prepared = requested.prepared && !meta.dynamic;
    const book = prepared ? buildOnlineReadingBook(meta,await bookAsset(id),source) :
      await parseLiveAozora(meta,source);
    if (request !== bookOpenSequence || route !== sourceRoute) return;
    if (book.online.dynamic && meta.dynamic && meta.pages!==book.pages.length) {
      const onlineBookInfo = {...state.onlineBookInfo,[id]:{...meta,pages:book.pages.length}};
      updateLearning({onlineBookInfo});
    }
    if (prepared) bookPageSegments(bookRecord(book).page < book.pages.length ? bookRecord(book).page : 0,book);
    open(book);
  } catch (error) {
    if (request === bookOpenSequence) {
      bookOpenError = meta.title + ' · ' + error.message;
      if(sourceRoute!=='books')toast(bookOpenError);
    }
  } finally {
    if (request === bookOpenSequence) {
      openingBook = '';
      if (route === 'books') refreshOnlineShelf();
    }
  }
}

async function cachedBookText(url) {
  const response=await fetch(url);
  if (!response.ok) throw Error('无法读取已下载正文。');
  const raw=await response.arrayBuffer();
  const header=new TextDecoder('windows-1252').decode(raw.slice(0,2048));
  const encoding=/charset=["']?\s*(?:utf-8|utf8)/i.test(header) ? 'utf-8' : 'shift_jis';
  return new TextDecoder(encoding).decode(raw);
}

function onShelfInput(event){
  if(event.target.id!=='book-shelf-search'||event.isComposing)return;
  if(!event.target.value.trim())return clearShelfSearch();
  shelfSearch=event.target.value;
  requestShelfSearch();
}
document.addEventListener('input',onShelfInput);
document.addEventListener('compositionend',onShelfInput);
document.addEventListener('change',event=>{
  if(event.target.id==='book-shelf-sort'){
    const value=event.target.value;
    shelfStatus=value.startsWith('status-')?value.slice(7):'';
    shelfSort=shelfStatus?'recent':value;
    refreshOnlineShelf();
  }
  if(event.target.id==='book-discover-kana'){discoverKana=event.target.value;queueLiveCatalog(0,true);refreshOnlineShelf();}
});
document.addEventListener('keydown', event => {
  if (event.target.id === 'book-shelf-search' && event.key === 'Enter' && !event.isComposing) {
    event.preventDefault();
    event.target.blur();
  }
});
document.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled) return;
  const {action,value} = button.dataset;
  if (button.closest('.archive-book-detail')&&['add-online-book','open-online-book'].includes(action)) closeDialog();
  if (action === 'book-shelf-tab') selectBookShelf(value);
  else if (action === 'book-view') {
    archiveModes[bookShelfTab]=value;
    if(bookShelfTab==='shelf'){
      try{localStorage.setItem('kotobloom.shelf.view',value);}catch{}
    }
    refreshOnlineShelf();
  }
  else if(action==='book-discover-author'){
    selectBookShelf('shelf');
    $('#book-shelf-search').value=shelfSearch=value;
    requestShelfSearch();
  }
  else if (action === 'book-archive-step') moveArchive(Number(value),`[data-action="book-archive-step"][data-value="${value}"]`);
  else if (action === 'discover-detail') {
    const book=onlineShelfBook(value);
    if(book)showDiscoverDetail(book);
  }
  else if (action === 'book-archive-cover') openArchiveSelection(event);
  else if (action === 'add-online-book') updateOnlineShelf(value,true);
  else if(action==='import-local-book'){
    if(state.localBooks.length>=40)return toast('本地书架已满。');
    Android.pickLocalBook();
  }
  else if (action === 'remove-online-book') {
    if(state.localBooks.some(book=>book.id===value)){
      return confirmDialog('移除本地读物？','将从书架移除本机正文副本，原始文件仍在原位置。',()=>{
        if(updateLearning({localBooks:state.localBooks.filter(book=>book.id!==value)})){
          window.Android?.removeLocalBook?.(value);
          refreshOnlineShelf();
        }
      });
    }else updateOnlineShelf(value,false);
  }
  else if (action === 'novel-shelf-detail') openNovelDetail(value);
  else if (action === 'open-online-book') openOnlineShelfBook(value);
  else if (action === 'book-catalog-page') queueLiveCatalog(Number(value),true);
  else if (action === 'retry-book-catalog') {
    catalogError = false;
    loadOnlineCatalog();
    queueLiveCatalog(0,true);
    refreshOnlineShelf();
  } else if (action === 'online-book-source') {
    const book = onlineShelfBook(value);
    if (book && native) Android.openExternal(book.sourceUrl);
    else if (book) window.open(book.sourceUrl,'_blank','noopener');
  }
});
