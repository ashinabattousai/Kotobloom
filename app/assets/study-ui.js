'use strict';
const studyWordMap=new Map(WORDS.map(w=>[w.id,w]));
const sentenceMap=new Map();
const grammarMap=new Map();
let catalogQuery='',catalogPage=0,catalogResultIds=[],reader=null,readerTranslation=true,readerAnalysis=false,readerShadow=false;
let activeAudioToken='',audioSerial=0,audioAfter=null,audioMessage='点播放，开始听一句',audioLanguage='',audioTimer=null;
function library(){return state.library;}
function sentenceSelection(){const l=library();return SENTENCES.filter(s=>(l.sentenceSet==='all'||l.sentenceSet==='annotated'&&s.annotated||l.sentenceSet==='long'&&s.long)&&(l.level==='all'||s.levels.includes(l.level)));}
function sentenceCard(p,direction=state.pairDirection){const from=direction==='ja-en'?'ja':'en',to=from==='en'?'ja':'en';return {id:'pair-'+direction+'-'+p.id,lang:from,from,to,word:p[from],reading:from==='ja'?p.reading||'':'',meaning:p[to],example:p[to],translation:p.zh||'',pair:p};}
function selectedSentenceCards(){return library().tab==='sentences'?sentenceSelection().map(p=>sentenceCard(p)):[];}
function studyCards(){
 const l=library();if(l.tab==='sentences')return selectedSentenceCards();
 if(l.tab==='daily')return pairMode()?pairedCards():DAILY_CARDS.filter(w=>w.lang===state.lang);
 if(l.tab==='saved')return Object.keys(state.saved).filter(id=>state.saved[id]).map(id=>studyWordMap.get(id)||state.custom.find(w=>w.id===id)||sourceReviewCard(id)||(savedPhrase(id)?sentenceCard(savedPhrase(id)):null)).filter(Boolean);
 if(l.book==='custom')return state.custom.filter(w=>w.lang===state.lang);
 if(l.book==='core')return WORDS.filter(w=>w.lang===state.lang);
 const b=BOOKS.find(b=>b.id===l.book)||BOOKS[0];return b.ids.map(id=>studyWordMap.get(id));
}
function findReviewCard(id){
 const direct=studyWordMap.get(id)||state.custom.find(w=>w.id===id)||DAILY_CARDS.find(w=>w.id===id);if(direct)return direct;
 const source=state.saved[id]&&sourceReviewCard(id);if(source)return source;
 const match=id.match(/^pair-(en-ja|ja-en)-(.+)$/);if(!match)return null;
 const p=sentenceMap.get(match[2])||DAILY_PHRASES.find(p=>p.id===match[2]);return p?sentenceCard(p,match[1]):null;
}
function overdueCards(){return Object.entries(state.progress).filter(([,p])=>p.due<=Date.now()).sort((a,b)=>a[1].due-b[1].due).map(([id])=>findReviewCard(id)).filter(Boolean);}
function setLibrary(tab,book){tapeLibraryOpen=false;catalogOverview=false;library().tab=tab;if(book)library().book=book;catalogQuery='';catalogPage=0;review=null;save();return nav('words');}
function savedPhrase(id){return sentenceMap.get(id)||DAILY_PHRASES.find(p=>p.id===id);}
function savedButton(id){return `<button class="icon-btn save-btn" data-action="save-item" data-value="${esc(id)}" aria-label="${state.saved[id]?'取消收藏':'收藏'}" aria-pressed="${!!state.saved[id]}">${icon('star',20)}</button>`;}
let resumeCatalogLoading=false;
function latestShelfReading(){
  if(route==='home'&&!onlineCatalog&&!resumeCatalogLoading&&
     onlineShelfIds().some(id=>state.books[id]&&!state.onlineBookInfo[id])){
    const request=loadOnlineCatalog();
    if(request){
      resumeCatalogLoading=true;
      const version=navigationVersion;
      request.then(()=>{
        resumeCatalogLoading=false;
        if(onlineCatalog&&version===navigationVersion)render();
      });
    }
  }
  const available=[...readingBooks,...state.localBooks,...onlineShelfIds().map(onlineShelfBook).filter(Boolean)];
  return available.reduce((latest,book)=>{
    const time=state.books?.[book.id]?.updatedAt;
    return time&&(!latest||time>state.books[latest.id].updatedAt)?book:latest;
  },null);
}
function homeReadingShortcut(book){
  if(!book)return `<button class="study-shortcut home-shelf" data-action="nav" data-value="books">${icon('book',21)}<span><strong>小说书架</strong><small>阅读与书源</small></span>${icon('arrow',17)}</button>`;
  const num=Math.min(bookPageCount(book)||Infinity,(state.books[book.id].page||0)+1);
  const chapter=novelIdPattern.test(book.id);
  const position=chapter?localeText(`第 ${num} 章`,`Ch. ${num}`,`第${num}章`):localeText(`第 ${num} 页`,`p. ${num}`,`${num}ページ`);
  const action=findReadingBook(book.id)?'book-open':'open-online-book';
  return `<button class="study-shortcut home-shelf" data-action="${action}" data-value="${esc(book.id)}">
    ${icon('book',21)}<span><strong>继续阅读</strong><small data-user-copy><bdi>${esc(book.title)}</bdi> · ${position}</small></span>${icon('arrow',17)}
  </button>`;
}
function personalStudyLinks(locationClass,resume){
  const novel=resume||readingBooks[0];
  const reading=state.books?.[novel.id], count=bookPageCount(novel);
  const readingLabel=reading?(count?`第 ${Math.min(reading.page+1,count)} / ${count} 页`:`第 ${reading.page+1} 页`):`共 ${count} 页`;
  const action=findReadingBook(novel.id)?'book-open':'open-online-book';
  return `<section class="personal-study-links ${locationClass}" aria-label="我的阅读与培训">
    <button type="button" class="personal-study-link" data-action="${action}" data-value="${esc(novel.id)}">
      ${icon('book',20)}<span><strong>${reading?'继续阅读':'日语读物'}</strong><span lang="ja">${esc(novel.title)}</span><small>${readingLabel}</small></span>${icon('arrow',16)}
    </button>
    <button type="button" class="personal-study-link" data-action="nav" data-value="books">
      ${icon('book',20)}<span><strong>书架</strong><small>${readingBooks.length+state.localBooks.length+onlineShelfIds().length} 本读物</small></span>${icon('arrow',16)}
    </button>
    <button type="button" class="personal-study-link" data-action="training-library">
      ${icon('leaf',20)}<span><strong>私人培训资料</strong><small>${STUDY_RESOURCES_PREVIEW.trainingCount} 项</small></span>${icon('arrow',16)}
    </button>
  </section>`;
}
function renderStudyHome(){
 if(dailyScene)return renderDailyScene();
 const recentReading=latestShelfReading();
 const hasDue=Object.values(state.progress).some(progress=>progress.due<=Date.now());
 const pendingBookReview=!bookWordsReady&&Object.entries(state.progress)
   .some(([id,p])=>p.due<=Date.now()&&requiresBookWords(id));
 const due=studyResourcesReady&&!pendingBookReview?overdueCards().length:hasDue?null:0;
 const last=state.lastStudy;
 const books=STUDY_RESOURCES_PREVIEW.books;
 const b=books.find(b=>b.id===library().book)||books[0];
 const continuing=typingSession?.items[typingSession.index];
 const preview=continuing||quickTypingItems().sort(leastPracticedFirst)[0];
 const words=typingUsesSlots(preview)?typingSlotWords(preview):[];
 const target=preview.lang==='en'?'英语':'日语';
 const source=pairMode()||!state.showChinese?(preview.lang==='en'?'日语':'英语'):'中文';
 const listening=recentLesson();
 const coverTheme=activeCoverTheme();
 const resume=last && !(continuing&&recentTyping) && (last.kind!=='lesson'||listening);
 const resumeLabel=listening?(last.mode==='shadow'?'继续跟读':'继续听力'):'继续上次阅读';
 const lettering=PersonaUI.lettering(coverTheme);
 const lotm=coverTheme==='lotm';
 const actionLabel=label=>lotm?MysteryUI.startLabel(label):icon(listening&&resume?'play':'arrow',22);
 const quickCard=`<button class="typing-entry practice-feature" data-action="typing-quick-start"><div class="practice-head"><strong>${continuing?'继续上组练习':'句子翻译'}</strong><span>${continuing?target:source+' → '+target}</span></div><p class="practice-prompt" lang="${source==='英语'?'en':source==='日语'?'ja':'zh-CN'}">${esc(preview.meaning)}</p>${words.length?`<div class="practice-lines" aria-hidden="true">${words.map(word=>`<i style="flex:${Math.min(9,Math.max(3,word.length))}"></i>`).join('')}</div>`:''}${lettering}<div class="practice-foot"><span>${continuing?'第 '+(typingSession.index+1)+' / '+typingSession.items.length+' 题':words.length?words.length+' 个单词':'整句输入'}</span>${actionLabel(continuing?'继续练习':'开始练习')}</div></button>`;
 const resumeCard=resume?`<button class="typing-entry practice-feature" data-action="${listening?'resume-lesson':'resume-study'}"><div class="practice-head"><strong>${resumeLabel}</strong><span>${listening?(listening.lang==='ja'?'日语':'英语'):'英日阅读'}</span></div><p class="practice-prompt" ${lotm?'data-user-copy':''} ${listening&&last.mode==='shadow'?`lang="${listening.lang}"`:''}>${esc(listening&&last.mode==='shadow'?lessonLines(listening)[Math.min(last.line??0,lessonLines(listening).length-1)]:last.title)}</p>${lettering}<div class="practice-foot">${lotm&&!(listening&&last.mode==='shadow')?'':`<span>${esc(listening&&last.mode==='shadow'?last.title+' · 第 '+(Math.min(last.line??0,lessonLines(listening).length-1)+1)+' 句':last.title)}</span>`}${actionLabel(listening?'继续播放':'继续阅读')}</div></button>`:'';
 const welcome=lotm?'':`<section class="welcome-strip">
   ${PersonaUI.date(coverTheme)}
   <h1>${state.nickname?esc(state.nickname)+'，':''}今天 <small class="kana" lang="ja">きょう</small></h1>
 </section>`;
 const practice=resume?resumeCard:quickCard;
 $('#main').innerHTML=`${welcome}<div class="home-dashboard study-home-layout">
   ${lotm?MysteryUI.mast(practice):`<section class="home-study glass-hero tape-washi" aria-label="继续学习">${practice}${PersonaUI.enabled(coverTheme)?PersonaUI.poster():cassetteArt()}</section>`}
   ${studyLogMarkup()}
   <section class="study-home-links" aria-label="常用入口">
     <div class="tape-trio">${(PersonaUI.enabled(coverTheme)?[coverTheme,'clubroom','after-school']:[...new Set([coverTheme,'studio','clubroom','after-school'])].slice(0,3)).map(t=>themeCoverMarkup(t)).join('')}</div>
     <div class="home-tools">
       ${homeReadingShortcut(recentReading)}
       ${homeFoodDiary()}
       ${resume?`<button class="study-shortcut" data-action="typing-quick-start">${icon('book',21)}<span><strong>${continuing?'继续翻译练习':'练句子翻译'}</strong><small>${continuing?target:source+' → '+target}</small></span>${icon('arrow',17)}</button>`:''}
       ${coverTheme==='studio'||PersonaUI.enabled(coverTheme)?'':`<button class="study-shortcut" data-action="nav" data-value="listen">${icon('headphones',21)}<span><strong>听力库</strong></span>${icon('arrow',17)}</button>`}
       ${coverTheme==='original'?'':`<button class="study-shortcut" data-action="nav" data-value="work">${icon('chat',21)}<span><strong>工作日语</strong></span>${icon('arrow',17)}</button>`}
     </div>
   </section>
 <section class="today-plans"><div class="section-head"><h2>${coverTheme==='lotm'?'今日委托':'今日のテープ <small class="kana">TRACK LIST</small>'}</h2><div class="row wrap home-section-actions"><button class="small-link" data-action="nav" data-value="skill-review">听读说复习</button></div></div><div class="plan-grid"><button class="plan-step" data-cleared="${due===0}" data-action="due-review"><div><h3>复习到期内容</h3><p>${due===null?'查看待复习内容':due?due+' 项等你回忆':'已清空'}</p></div>${icon('arrow',19)}</button><button class="plan-step" data-action="today-words"><div><h3>学习 ${state.goal} 个词</h3><p>${esc(b.name)}</p></div>${icon('arrow',19)}</button><button class="plan-step" data-action="today-reading"><div><h3>拆解一组长句</h3><p>英日长句精读</p></div>${icon('arrow',19)}</button></div></section>
 </div><details class="home-more"><summary>更多学习入口</summary><div class="section-head"><h2>资料库</h2><div class="saved-practice-row"><button class="small-link" data-action="library-tab" data-value="saved">收藏 ${Object.values(state.saved).filter(Boolean).length}</button><button class="small-link" data-action="saved-practice">练收藏词</button></div></div><div class="library-shortcuts"><button data-action="library-tab" data-value="words">${icon('book',24)}<div><strong>词汇</strong><span>${books.length} 本词库</span></div>${icon('arrow',17)}</button><button data-action="library-tab" data-value="sentences">${icon('chat',24)}<div><strong>英日阅读</strong><span>例句与长句精读</span></div>${icon('arrow',17)}</button><button data-action="library-tab" data-value="grammar">${icon('leaf',24)}<div><strong>日语语法</strong><span>N5—N1</span></div>${icon('arrow',17)}</button></div>
 <div class="section-head"><h2>我的阅读与培训</h2></div>
 ${personalStudyLinks("home-book",recentReading)}
 <div class="section-head"><h2>日常表达</h2><button class="small-link" data-action="library-tab" data-value="daily">全部 120 组</button></div><div class="scene-grid">${DAILY_SCENES.map((s,i)=>`<button class="scene-tile" data-action="daily-scene" data-value="${s.id}"><span class="scene-icon">${icon(['spark','leaf','chat','chat','sound','home','leaf','book','arrow','home','chat','headphones'][i],20)}</span><strong>${s.name}</strong></button>`).join('')}</div></details>`;
 hydrateHomeCover();
}

function renderCatalog(){
 if(review)return renderReview();const l=library();
 if(tapeLibraryOpen)return renderTapeLibrary();
 if(catalogOverview)return renderLibraryOverview();
 const title=l.tab==='words'?catalogBookName():{sentences:'英日阅读',grammar:'日语语法',daily:'日常表达',saved:'收藏'}[l.tab];
 const searchLabel=l.tab==='words'?localeText('在 '+title+' 中查找','Search '+title,title+'を検索'):'搜索'+title;
 $('#main').innerHTML=`<div class="library-detail" data-collection="${l.tab==='saved'}">
   <button class="small-link library-back" data-action="nav" data-value="words">${icon('back',18)} 资料库</button>
   <h1 class="page-title" tabindex="-1">${esc(title)}</h1>
   <div id="catalog-filters"></div>
   <label class="sr-only" for="catalog-search">${esc(searchLabel)}</label>
   <input type="search" id="catalog-search" placeholder="${esc(searchLabel)}" value="${esc(catalogQuery)}">
   <div id="catalog-summary" class="section-head"></div><div id="catalog-list"></div><div id="catalog-pager"></div>
 </div>`;
 if(l.tab==='words')$('#catalog-filters').innerHTML=`<div class="library-word-tools">
   <div class="row wrap catalog-actions">
     <button class="btn" data-action="start-review">学习 / 复习</button>
     <button class="btn secondary" data-action="catalog-typing">练本词库</button>
   </div><div class="library-book-switch">
     <label class="sr-only" for="book-select">切换词库</label><select id="book-select">${catalogBookOptions(l.book)}</select>
   </div>
 </div>`;
 if(l.tab==='sentences')$('#catalog-filters').innerHTML=`<div class="filter-grid"><div><label for="sentence-set">学习内容</label><select id="sentence-set"><option value="annotated" ${l.sentenceSet==='annotated'?'selected':''}>中文拆解精读 · ${LIBRARY_META.annotatedPairs} 组</option><option value="long" ${l.sentenceSet==='long'?'selected':''}>较长句 · ${LIBRARY_META.longSentencePairs} 组</option><option value="all" ${l.sentenceSet==='all'?'selected':''}>全部英日例句 · ${LIBRARY_META.sentencePairs} 组</option></select></div><div><label for="level-select">日语来源级别</label><select id="level-select">${['all','N5','N4','N3','N2','N1'].map(v=>`<option value="${v}" ${l.level===v?'selected':''}>${v==='all'?'全部级别':v}</option>`).join('')}</select></div></div>${directionChips()}<button class="btn" data-action="start-review">互译复习</button>`;
 if(l.tab==='grammar')$('#catalog-filters').innerHTML=`<label for="grammar-level">选择日语级别</label><select id="grammar-level">${['all','N5','N4','N3','N2','N1'].map(v=>`<option value="${v}" ${l.grammarLevel===v?'selected':''}>${v==='all'?'全部级别':v}</option>`).join('')}</select>`;
 if(l.tab==='daily')$('#catalog-filters').innerHTML=directionChips()+`<button class="btn" data-action="start-review">复习日常表达</button>`;
 if(l.tab==='saved')$('#catalog-filters').innerHTML='<button class="btn secondary" data-action="start-review">复习收藏</button>';
 const bind=(selector,key)=>{const el=$(selector);if(el)el.onchange=e=>{l[key]=e.target.value;if(key==='sentenceSet'&&l[key]==='annotated')l.level='all';catalogPage=0;save();renderCatalog();};};
 const bookSelect=$('#book-select');if(bookSelect)bookSelect.onchange=e=>openCatalogBook(e.target.value);bind('#sentence-set','sentenceSet');bind('#level-select','level');bind('#grammar-level','grammarLevel');
 $('#catalog-search').oninput=e=>{catalogQuery=e.target.value;catalogPage=0;updateCatalog();};updateCatalog();
}
function catalogItems(){const l=library();return l.tab==='sentences'?sentenceSelection():l.tab==='grammar'?GRAMMAR.filter(g=>l.grammarLevel==='all'||g.level===l.grammarLevel):l.tab==='daily'?DAILY_PHRASES:l.tab==='saved'?Object.keys(state.saved).filter(k=>state.saved[k]).map(k=>studyWordMap.get(k)||state.custom.find(w=>w.id===k)||sourceReviewCard(k)||savedPhrase(k)).filter(Boolean):studyCards();}
function compactSentence(p){return `<article class="compact-pair"><button class="compact-open" data-action="open-sentence" data-value="${p.id}">${p.title&&state.showChinese?`<span class="pair-label">${esc(p.title)}</span>`:''}<strong lang="en">${esc(p.en)}</strong><p lang="ja">${esc(p.ja)}</p><small>${p.annotated?'中文拆解精读':esc((p.levels||[]).join(' / '))}</small></button><div class="compact-tools">${savedButton(p.id)}<button class="icon-btn" data-action="sentence-quick-play" data-value="${p.id}" aria-label="播放英语和日语">${icon('play',18)}</button></div></article>`;}
function compactWord(w,showLanguage=false){return `<article class="compact-word"><button class="compact-open" data-action="word-detail" data-value="${esc(w.id)}">${showLanguage?`<span class="word-language">${w.lang==='en'?'英语':'日语'}</span>`:''}<strong lang="${w.lang}">${esc(w.word)}</strong><small lang="${w.lang}">${esc(w.reading)}</small>${wordDefinition(w)}</button><div class="compact-tools">${savedButton(w.id)}<button class="icon-btn" data-action="speak-word" data-value="${esc(w.id)}" aria-label="朗读 ${esc(w.word)}">${icon('sound',18)}</button></div></article>`;}
function updateCatalog(){
 const q=catalogQuery.trim().toLowerCase(),l=library(),list=catalogItems().filter(p=>[p.word,p.reading,p.meaning,p.en,p.ja,p.zh,p.title,p.sentence,p.pattern,p.formation].join(' ').toLowerCase().includes(q)),pages=Math.max(1,Math.ceil(list.length/30));catalogPage=Math.max(0,Math.min(catalogPage,pages-1));
 catalogResultIds=list.map(p=>p.id);$('#catalog-summary').innerHTML=`<h2>${l.tab==='words'?'词条':'学习列表'}</h2><span class="pill">${list.length.toLocaleString()} 条${q?'匹配结果':''}</span>`;
 $('#catalog-list').innerHTML=list.length?list.slice(catalogPage*30,(catalogPage+1)*30).map(p=>l.tab==='grammar'?`<button class="grammar-row" data-action="grammar-detail" data-value="${p.id}"><span class="pill">${p.level}</span><strong>${esc(p.pattern)}</strong><p>${esc(p.meaning)}</p>${icon('arrow',16)}</button>`:(p.bookSource||p.workSource)?compactReadingContext(p):p.lessonSource?compactLessonSentence(p):l.tab==='daily'?compactSentence({...p,title:p.zh}):p.en&&p.ja?compactSentence(p):compactWord(p)).join(''):`<section class="empty catalog-empty">${icon(l.tab==='saved'?'star':'search',30)}<h3>${q?'没有找到匹配内容':l.tab==='saved'?'收藏还空着':l.book==='custom'?'留住你的第一个表达':'这个级别暂时没有内容'}</h3><p>${q?'换个关键词，或清除搜索再看看。':l.tab==='saved'?'在词条和句子旁点星标，随时回来复习。':l.book==='custom'?'添加常用词、工作术语或想记住的一句话。':'试试其他级别或学习内容。'}</p>${q?'<button class="btn secondary" data-action="catalog-reset">清除搜索</button>':l.tab==='saved'?'<button class="btn secondary" data-action="nav" data-value="words">浏览资料库</button>':l.book==='custom'?'<button class="btn secondary" data-action="add-word">添加表达</button>':''}</section>`;
 for(const button of document.querySelectorAll('#catalog-filters [data-action=start-review]'))button.disabled=!studyCards().length;
 $('#catalog-pager').hidden=pages<=1;$('#catalog-pager').innerHTML=`<div class="row between"><button class="btn ghost" data-action="catalog-page" data-value="-1" ${catalogPage===0?'disabled':''}>上一页</button><span>${catalogPage+1} / ${pages}</span><button class="btn ghost" data-action="catalog-page" data-value="1" ${catalogPage===pages-1?'disabled':''}>下一页</button></div>`;
}
function openReader(kind,id,ids){
 const p=kind==='daily'?DAILY_PHRASES.find(p=>p.id===id):sentenceMap.get(id);if(!p)return;
 const previous=reader;reader={kind,drafts:{en:'',ja:''},ids:(ids||[id]).filter(key=>kind==='daily'?DAILY_PHRASES.some(p=>p.id===key):sentenceMap.has(key)),index:0,returnRoute:route==='reader'?(previous?.returnRoute||'words'):route,returnScroll:route==='reader'?(previous?.returnScroll||0):scrollY};
 reader.index=Math.max(0,reader.ids.indexOf(id));readerTranslation=pairMode()||state.showChinese;readerAnalysis=false;readerShadow=false;rememberReading(p);nav('reader');updateAudioStatus('点播放，开始听一句');
}
function rememberReading(p){
 recentTyping=false;state.lastStudy={kind:reader.kind,id:p.id,title:p.title||p.en};
 rememberLibraryItem(reader.kind,p.id);
 save();
}
function resumeCatalogReading(id){
 const daily=DAILY_PHRASES.some(p=>p.id===id);
 const phrase=sentenceMap.get(id);
 if(!daily&&!phrase)return;
 const list=daily?DAILY_PHRASES:SENTENCES.filter(s=>s.annotated===phrase.annotated);
 openReader(daily?'daily':'sentence',id,list.map(p=>p.id));
}
function currentReading(){if(!reader)return null;const id=reader.ids[reader.index];return reader.kind==='daily'?DAILY_PHRASES.find(p=>p.id===id):sentenceMap.get(id);}
function closeReader(){const back=reader?.returnRoute||'words',position=reader?.returnScroll||0;reader=null;nav(back);requestAnimationFrame(()=>window.scrollTo(0,position));}
function moveReader(delta){const n=reader.index+delta;if(n<0||n>=reader.ids.length)return;stopAudio();reader.index=n;reader.drafts={en:'',ja:''};readerAnalysis=false;readerShadow=false;rememberReading(currentReading());renderReader();window.scrollTo(0,0);}
function playReading(p,sequence=false,lang=state.shadowLang,speed=state.playbackSpeed){
 const firstLanguage=sequence?'en':lang;
 const next=sequence?()=>playStudyAudio(p.ja,'ja',speed):null;
 playStudyAudio(p[firstLanguage],firstLanguage,speed,next);
}
function renderReader(){
 const p=currentReading();if(!p)return closeReader();const g=grammarMap.get(p.grammarId),primary=p.module?'ja':pairMode()?(state.pairDirection==='ja-en'?'ja':'en'):state.lang,secondary=primary==='en'?'ja':'en';
 $('#main').innerHTML=`<div class="reader-top"><button class="small-link" data-action="reader-back">${icon('back',18)} 返回列表</button><span>${reader.index+1} / ${reader.ids.length}</span>${savedButton(p.id)}</div><h1 class="reader-title">${esc(state.showChinese?(p.title||(reader.kind==='daily'?p.zh:'英日逐句阅读')):(primary==='ja'?'精読':'Close reading'))}</h1>
 <div class="reader-options"><button class="btn ghost" data-action="reader-translation">${readerTranslation?'隐藏':'显示'}对照</button>${p.annotated||g?`<button class="btn ghost" data-action="reader-analysis" aria-pressed="${readerAnalysis}">${readerAnalysis?'收起':'查看'}结构讲解</button>`:''}<button class="btn ghost" data-action="reader-shadow">${readerShadow?'收起':'开始'}跟读</button></div>
 <div class="reading-columns ${readerTranslation?'':'single-column'}">${[primary,...(readerTranslation?[secondary]:[])].map(lang=>`<section class="reading-panel" data-reading-lang="${lang}"><div class="row between"><span class="pair-label">${lang==='en'?'ENGLISH':'日本語'}</span><button class="small-link" data-action="reader-play" data-value="${lang}">${icon('sound',18)} 听${lang==='en'?'英语':'日语'}</button></div><p class="reading-text" lang="${lang}">${readerAnalysis&&p[lang+'Parts']?p[lang+'Parts'].map((text,i)=>`<span class="sentence-chunk"><sup>${i+1}</sup>${esc(text)}</span>`).join(lang==='en'?' ':''):esc(p[lang])}</p>${lang==='ja'&&p.reading?`<details class="reading-kana"><summary>假名</summary><p>${esc(p.reading)}</p></details>`:''}</section>`).join('')}</div>
 ${p.module?renderWorkContextTerms(p):''}
 ${readerAnalysis&&p.annotated?`<section class="analysis-panel" data-chinese-hint><h2>英语怎么拆</h2><p>${esc(p.enNote)}</p><h2>日语怎么理解</h2><p>${esc(p.jaNote)}</p></section>`:''}
 ${readerAnalysis&&g?`<section class="analysis-panel"><h2>${esc(g.pattern)} · ${g.level}</h2><div data-chinese-hint><p>${esc(g.meaning)}</p><h3>接续</h3><p>${esc(g.formation)}</p><p>${esc(g.notes||'')}</p></div></section>`:''}
 ${p.zh?`<details class="zh-hint" ${state.showChinese&&!pairMode()?'open':''}><summary>中文含义${p.note?'与用法':''}</summary><p>${esc(p.zh)}</p><p>${esc(p.note||'')}</p></details>`:''}
 ${readerShadow?`<section class="shadow-panel"><label for="reader-shadow-language">跟读语言</label><select id="reader-shadow-language"><option value="en" ${state.shadowLang==='en'?'selected':''}>英语 English</option><option value="ja" ${state.shadowLang==='ja'?'selected':''}>日语 日本語</option></select><textarea id="reader-shadow-text" maxlength="4000" placeholder="听一遍再说一遍，识别后可以修改文字">${esc(reader.drafts[state.shadowLang]||'')}</textarea><div class="row wrap"><button class="btn secondary" data-action="reader-record">${icon('mic',18)} 语音识别</button><button class="btn ghost" data-action="reader-compare">比较文字</button></div><p id="reader-shadow-result" class="status">文本比较用于检查漏词，不是发音评分。</p></section>`:''}
 ${p.sourceUrl||p.source&&!['言芽原创学习材料','言芽日常表达'].includes(p.source)?`<p class="source-note">${esc(p.source||'')}${p.sourceUrl?' · '+esc(p.sourceUrl):''}</p>`:''}
 <div class="reader-player"><div class="row wrap player-main"><button class="btn" data-action="reader-sequence">${icon('play',18)} 英 → 日连听</button><button class="icon-btn" data-action="stop" aria-label="停止播放">${icon('stop',18)}</button><select id="reader-speed" aria-label="播放速度">${[.8,1,1.2].map(s=>`<option value="${s}" ${state.playbackSpeed===s?'selected':''}>${s}×</option>`).join('')}</select><span data-audio-status role="status">${esc(audioMessage)}</span></div><div class="row between reader-navigation"><button class="btn ghost" data-action="reader-move" data-value="-1" ${reader.index===0?'disabled':''}>上一条</button><button class="btn secondary" data-action="reader-done">${state.completed['read-'+p.id]?'记下这次阅读':'这句学会了'}</button><button class="btn ghost" data-action="reader-move" data-value="1" ${reader.index===reader.ids.length-1?'disabled':''}>下一条</button></div></div>`;
 $('#reader-speed').onchange=e=>{stopAudio();state.playbackSpeed=Number(e.target.value);save();};if($('#reader-shadow-text'))$('#reader-shadow-text').oninput=e=>reader.drafts[state.shadowLang]=e.target.value;if($('#reader-shadow-language'))$('#reader-shadow-language').onchange=e=>{stopAudio();state.shadowLang=e.target.value;$('#reader-shadow-text').value=reader.drafts[state.shadowLang]||'';save();};
}
function grammarDialog(id){const g=grammarMap.get(id);if(!g)return;dialog(`<span class="pill">${g.level}</span><h2 lang="ja">${esc(g.pattern)}</h2><div data-chinese-hint><p>${esc(g.meaning)}</p><h3>接续</h3><p>${esc(g.formation)}</p></div>${g.examples.map(ex=>`<section class="grammar-example"><p lang="ja">${esc(ex.ja)}</p><p lang="en">${esc(ex.en)}</p></section>`).join('')}<p class="notice" data-chinese-hint>${esc(g.notes||'')}</p><button class="btn full" data-action="close">返回</button>`);}
function updateAudioStatus(message){audioMessage=message;document.getElementById('global-player')?.toggleAttribute('data-playing',!!activeAudioToken&&!lessonPlayback);document.body.classList.toggle('playing-audio',!!activeAudioToken);document.querySelectorAll('[data-audio-status]').forEach(el=>el.textContent=message);syncLessonPlayer();}
function stopStudyAudio(message='已停止',replacingLesson=false){if(typeof stopTapeAudio==='function')stopTapeAudio();if(!replacingLesson)lessonPlayerExpanded=false;setLessonPlayback(null);clearTimeout(audioTimer);audioTimer=null;audioAfter=null;activeAudioToken='';if(browserAudio){browserAudio.pause();browserAudio=null;}if(native)Android.stopSpeech();if(window.speechSynthesis)speechSynthesis.cancel();if(!replacingLesson)updateAudioStatus(message);}
function playStudyAudio(text,lang,speed=1,onEnd=null,lessonTrack=null,systemOnly=false){
 if(personalSession?.playing)pausePersonal();
 stopStudyAudio('已停止',!!lessonTrack&&lessonPlayback?.lessonId===lessonTrack.lessonId);if(!text)return;
 if(lang!=='en'&&lang!=='ja')return toast('这段文字的朗读语言未标明。');
 const locale=lang==='ja'?'ja-JP':'en-US', online=!systemOnly&&settings.speech?.mode==='api'&&onlineSpeechSupportsLanguage(settings.speech,lang);
 const token='speech-'+(++audioSerial);setLessonPlayback(lessonTrack,token);activeAudioToken=token;audioLanguage=lang==='en'?'英语':'日语';audioAfter=onEnd;updateAudioStatus('正在准备'+audioLanguage+'…');
 audioTimer=setTimeout(()=>{if(activeAudioToken===token)handleAudioEvent('audioError',{token,error:online?'在线朗读超时，请检查语音 API。':'系统朗读超时，请检查设备的语音包。'});},70000);
 if(native){
  if(online)Android.speakOnline(JSON.stringify({token,text,lang,speed}));
  else if(Android.speakTracked)Android.speakTracked(text,locale,speed,token);
  else if(Android.speak){Android.speak(text,locale,speed);updateAudioStatus('系统朗读中');}
  else handleAudioEvent('audioError',{token,error:'此版本暂不支持系统朗读。'});
  return;
 }
 if(!window.speechSynthesis){stopStudyAudio('浏览器没有语音引擎');return;}
 const voices=speechSynthesis.getVoices().filter(voice=>voice.lang?.toLowerCase().split(/[-_]/)[0]===lang);
 const voice=voices.find(row=>row.lang.toLowerCase()===locale.toLowerCase())||voices[0];
 if(!voice)return handleAudioEvent('audioError',{token,error:'浏览器缺少可用的'+audioLanguage+'音色。'});
 const u=new SpeechSynthesisUtterance(text);u.voice=voice;u.lang=voice.lang;u.rate=speed;u.onstart=()=>handleAudioEvent('audioStarted',token);u.onend=()=>handleAudioEvent('audioEnded',token);u.onerror=()=>handleAudioEvent('audioError',{token,error:'浏览器语音不可用，请在安卓中设置语音服务。'});speechSynthesis.speak(u);
}
function handleAudioEvent(name,value){
 const token=typeof value==='string'?value:value?.token;if(token!==activeAudioToken)return;
 if(name==='audioStarted'){clearTimeout(audioTimer);updateAudioStatus(audioLanguage==='我的录音'?'正在播放录音':audioLanguage==='内置合成音频'?'正在播放内置合成音频':'正在朗读'+audioLanguage);}
 if(name==='audioEnded'){
   const track=lessonPlayback;
   if(track?.token===token&&Number.isInteger(track.line)&&!track.recording&&track.countPractice!==false)
     recordSkillPractice('listen',lessonSentenceId(track.lessonId,track.line));
   clearTimeout(audioTimer);activeAudioToken='';
   const next=audioAfter;audioAfter=null;
   updateAudioStatus('播放完成');next?.();
 }
 if(name==='audioError'){
   const failedTrack=lessonPlayback;
   stopStudyAudio(failedTrack?'未能播放':'朗读未成功',!!failedTrack);
   if(failedTrack)lessonPlayback=failedTrack;
   updateAudioStatus(failedTrack?'未能播放':'朗读未成功');
   toast(value.error);
 }
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-action]');if(!el||el.disabled)return;const a=el.dataset.action,v=el.dataset.value;
 if(a==='library-tab')return setLibrary(v);
 if(a==='catalog-reset'){catalogQuery='';catalogPage=0;$('#catalog-search').value='';updateCatalog();$('#catalog-search').focus();}
 if(a==='catalog-page'){catalogPage+=Number(v);stopAudio();updateCatalog();window.scrollTo(0,0);}
 if(a==='save-item'){state.saved[v]=!state.saved[v];save();el.innerHTML=icon('star',20);el.setAttribute('aria-pressed',String(state.saved[v]));el.setAttribute('aria-label',state.saved[v]?'取消收藏':'收藏');if(route==='words'&&!review&&!catalogOverview&&library().tab==='saved')updateCatalog();}
 if(a==='open-sentence'){const kind=v.startsWith('daily-')?'daily':'sentence';openReader(kind,v,catalogResultIds);}
 if(a==='sentence-quick-play'){const p=sentenceMap.get(v)||DAILY_PHRASES.find(p=>p.id===v);if(p)playReading(p,true);}
 if(a==='grammar-detail')return grammarDialog(v);
 if(a==='today-words'){library().tab='words';save();startReview();}
 if(a==='due-review'){
  const dueBook=Object.entries(state.progress).some(([id,p])=>p.due<=Date.now()&&requiresBookWords(id));
  const begin=()=>{const cards=overdueCards().slice(0,state.goal);if(!cards.length)return toast('暂时没有到期内容，可以先学习新词或长句。');review={ids:cards.map(w=>w.id),cards,index:0,revealed:false};nav('words');};
  if(dueBook&&!bookWordsReady)return afterResources(
   ()=>Promise.all([loadBookWords(),loadStudyResources()]),begin,'复习资料读取失败，请重试。');
  return withStudyResources(begin);
 }
 if(a==='today-reading')return withStudyResources(()=>{const list=SENTENCES.filter(s=>s.annotated),p=list.find(s=>!state.completed['read-'+s.id])||list[0];openReader('sentence',p.id,list.map(s=>s.id));});
 if(a==='resume-study'&&state.lastStudy)return withStudyResources(()=>resumeCatalogReading(state.lastStudy.id));
 if(a==='reader-back')return closeReader();
 if(a==='reader-move')return moveReader(Number(v));
 if(a==='reader-translation'){readerTranslation=!readerTranslation;renderReader();}
 if(a==='reader-analysis'){readerAnalysis=!readerAnalysis;renderReader();}
 if(a==='reader-shadow'){stopAudio();readerShadow=!readerShadow;renderReader();}
 if(a==='reader-play')playReading(currentReading(),false,v);
 if(a==='reader-sequence')playReading(currentReading(),true);
 if(a==='reader-record'){stopAudio();if(native)Android.listen(state.shadowLang==='en'?'en-US':'ja-JP','reader');else toast('请在安卓中使用语音识别。');}
 if(a==='reader-compare'){const score=Core.compare(currentReading()[state.shadowLang],$('#reader-shadow-text').value.slice(0,4000));$('#reader-shadow-result').textContent=score===null?'请先说一句或输入文字。':`文本相似度 ${score}%，用于检查漏词，不是发音评分。`;}
 if(a==='reader-done'){
   const phrase=currentReading();
   if(!phrase)return;
   const id='read-'+phrase.id;
   if(!state.completed[id]){state.completed[id]=true;activity();}
   recordSkillPractice('read',phrase.id);
   el.textContent='记下这次阅读';
   toast('已加入阅读记录。');
 }

});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopStudyAudio();});
