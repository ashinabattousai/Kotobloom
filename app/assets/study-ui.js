'use strict';
const studyWordMap=new Map(WORDS.concat(LEXICON,EXT_WORDS,TYPEWORDS_WORDS,WORK_WORDS,BOOK_WORDS).map(w=>[w.id,w]));
const sentenceMap=new Map(SENTENCES.map(s=>[s.id,s]));
const grammarMap=new Map(GRAMMAR.map(g=>[g.id,g]));
let catalogQuery='',catalogPage=0,catalogResultIds=[],reader=null,readerTranslation=true,readerAnalysis=false,readerShadow=false;
let activeAudioToken='',audioSerial=0,audioMessage='点播放，开始听一句',audioLanguage='',audioTimer=null;
function library(){return state.library;}
function allStudyWords(){return [...studyWordMap.values(),...state.custom,...DAILY_CARDS,...pairedCards(),...selectedSentenceCards()];}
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
function setLibrary(tab,book){library().tab=tab;if(book)library().book=book;catalogQuery='';catalogPage=0;review=null;save();nav('words');}
function savedPhrase(id){return sentenceMap.get(id)||DAILY_PHRASES.find(p=>p.id===id);}
function savedButton(id){return `<button class="icon-btn save-btn" data-action="save-item" data-value="${esc(id)}" aria-label="${state.saved[id]?'取消收藏':'收藏'}" aria-pressed="${!!state.saved[id]}">${icon('star',20)}</button>`;}
function personalStudyLinks(locationClass){
  const reading=state.books?.[BOOK_DATA.id];
  const readingLabel=reading?`第 ${Math.min(reading.page+1,BOOK_DATA.pages.length)} / ${BOOK_DATA.pages.length} 页`:`共 ${BOOK_DATA.pages.length} 页`;
  return `<section class="personal-study-links ${locationClass}" aria-label="我的阅读与培训">
    <button type="button" class="personal-study-link" data-action="book-open">
      ${icon('book',20)}<span><strong>日语小说</strong><span lang="ja">${esc(BOOK_DATA.title)}</span><small>${readingLabel}</small></span>${icon('arrow',16)}
    </button>
    <button type="button" class="personal-study-link" data-action="nav" data-value="books">
      ${icon('book',20)}<span><strong>书架</strong><small>${readingBooks.length} 本读物</small></span>${icon('arrow',16)}
    </button>
    <button type="button" class="personal-study-link" data-action="training-library">
      ${icon('leaf',20)}<span><strong>私人培训资料</strong><span>课程、作业和学习笔记</span><small>${TRAINING.courses.length} 项</small></span>${icon('arrow',16)}
    </button>
  </section>`;
}
function renderStudyHome(){
 if(dailyScene)return renderDailyScene();
 const done=state.daily[Core.day()]||0,due=overdueCards().length,last=state.lastStudy,b=BOOKS.find(b=>b.id===library().book)||BOOKS[0];
 const continuing=typingSession?.items[typingSession.index];
 const preview=continuing||quickTypingItems().sort(leastPracticedFirst)[0];
 const words=typingUsesSlots(preview)?typingSlotWords(preview):[];
 const target=preview.lang==='en'?'英语':'日语';
 const source=pairMode()?(preview.lang==='en'?'日语':'英语'):'中文';
 const listening=recentLesson();
 const resume=last && !(continuing&&recentTyping) && (last.kind!=='lesson'||listening);
 const resumeLabel=listening?(last.mode==='shadow'?'继续跟读':'继续听力'):'继续上次阅读';
 const quickCard=`<button class="typing-entry practice-feature" data-action="typing-quick-start"><div class="practice-head"><strong>${continuing?'继续上组练习':'句子翻译'}</strong><span>${continuing?target:source+' → '+target}</span></div><p class="practice-prompt">${esc(preview.meaning)}</p>${words.length?`<div class="practice-lines" aria-hidden="true">${words.map(word=>`<i style="flex:${Math.min(9,Math.max(3,word.length))}"></i>`).join('')}</div>`:''}<div class="practice-foot"><span>${continuing?'第 '+(typingSession.index+1)+' / '+typingSession.items.length+' 题':words.length?words.length+' 个单词':'整句输入'}</span>${icon('arrow',22)}</div></button>`;
 const resumeCard=resume?`<button class="typing-entry practice-feature" data-action="${listening?'resume-lesson':'resume-study'}"><div class="practice-head"><strong>${resumeLabel}</strong><span>${listening?(listening.lang==='ja'?'日语':'英语'):'英日阅读'}</span></div><p class="practice-prompt">${esc(listening&&last.mode==='shadow'?lessonLines(listening)[Math.min(last.line??0,lessonLines(listening).length-1)]:last.title)}</p><div class="practice-foot"><span>${esc(listening&&last.mode==='shadow'?last.title+' · 第 '+(Math.min(last.line??0,lessonLines(listening).length-1)+1)+' 句':last.title)}</span>${icon(listening?'play':'arrow',22)}</div></button>`:'';
 $('#main').innerHTML=`<section class="welcome-strip"><div><h1>${state.nickname?esc(state.nickname)+'，':''}今天</h1><p>已练 ${done} / ${state.goal} 项</p><div class="daily-progress" role="progressbar" aria-label="今日学习进度" aria-valuemin="0" aria-valuemax="${state.goal}" aria-valuenow="${Math.min(done,state.goal)}"><i style="width:${Math.min(100,done/state.goal*100)}%"></i></div></div></section>
 ${personalStudyLinks("home-book")}
 <div class="home-dashboard study-home-layout"><section class="home-study" aria-label="继续学习">${resume?resumeCard:quickCard}</section>
 <section class="study-home-links" aria-label="常用入口">
   <button class="study-shortcut" data-action="nav" data-value="listen">${icon('headphones',21)}<span><strong>听力与跟读</strong><small>选一段，逐句练</small></span>${icon('arrow',17)}</button>
   ${resume?`<button class="study-shortcut" data-action="typing-quick-start">${icon('book',21)}<span><strong>${continuing?'继续翻译练习':'练句子翻译'}</strong><small>${continuing?target:source+' → '+target}</small></span>${icon('arrow',17)}</button>`:''}
   <button class="study-shortcut work-entry" data-action="nav" data-value="work">${icon('chat',21)}<span><strong>工作日语</strong><small>培训与工作表达</small></span><img src="${companion(done?'happy':'smile')}" alt=""></button>
 </section></div>
 <section class="today-plans"><div class="section-head"><h2>接着练一点</h2><button class="small-link" data-action="nav" data-value="lookup">${icon('search',17)} 查词</button></div><div class="plan-grid"><button class="plan-step" data-action="due-review"><div><h3>复习到期内容</h3><p>${due?due+' 项等你回忆':'暂时没有到期内容'}</p></div>${icon('arrow',19)}</button><button class="plan-step" data-action="today-words"><div><h3>学习 ${state.goal} 个词</h3><p>${esc(b.name)}</p></div>${icon('arrow',19)}</button><button class="plan-step" data-action="today-reading"><div><h3>拆解一组长句</h3><p>英日长句精读</p></div>${icon('arrow',19)}</button></div></section>
 <div class="section-head"><h2>资料库</h2><div class="saved-practice-row"><button class="small-link" data-action="library-tab" data-value="saved">收藏 ${Object.values(state.saved).filter(Boolean).length}</button><button class="small-link" data-action="saved-practice">练收藏词</button></div></div><div class="library-shortcuts"><button data-action="library-tab" data-value="words">${icon('book',24)}<div><strong>词汇</strong><span>${BOOKS.length} 本词库</span></div>${icon('arrow',17)}</button><button data-action="library-tab" data-value="sentences">${icon('chat',24)}<div><strong>英日阅读</strong><span>例句与长句精读</span></div>${icon('arrow',17)}</button><button data-action="library-tab" data-value="grammar">${icon('leaf',24)}<div><strong>日语语法</strong><span>N5—N1</span></div>${icon('arrow',17)}</button></div>
 <div class="section-head"><h2>日常表达</h2><button class="small-link" data-action="library-tab" data-value="daily">全部 120 组</button></div><div class="scene-grid">${DAILY_SCENES.map((s,i)=>`<button class="scene-tile" data-action="daily-scene" data-value="${s.id}"><span class="scene-icon">${icon(['spark','leaf','chat','chat','sound','home','leaf','book','arrow','home','chat','headphones'][i],20)}</span><strong>${s.name}</strong></button>`).join('')}</div>`;
}

function renderCatalog(){
 if(review)return renderReview();const l=library();
 $('#main').innerHTML=heading('YOUR LIBRARY','资料库','词汇、例句和语法，都在这里。')+personalStudyLinks('library-book-entry')+`<button class="small-link library-practice-link" data-action="practice-materials">${icon('headphones',18)} 听说资料包 ${icon('arrow',16)}</button><div class="catalog-tabs" role="group" aria-label="资料类型">${[['words','词库'],['sentences','长句 / 例句'],['grammar','语法'],['daily','日常'],['saved','收藏']].map(([id,name])=>`<button data-action="library-tab" data-value="${id}" aria-pressed="${l.tab===id}" class="${l.tab===id?'active':''}">${name}</button>`).join('')}</div><div id="catalog-filters"></div><label class="sr-only" for="catalog-search">搜索当前资料</label><input id="catalog-search" placeholder="搜索词汇、句子、假名或释义…" value="${esc(catalogQuery)}"><div id="catalog-summary" class="section-head"></div><div id="catalog-list"></div><div id="catalog-pager"></div>`;
 if(l.tab==='words')$('#catalog-filters').innerHTML=`<label for="book-select">选择词库</label><select id="book-select">${['en','ja'].map(lang=>`<optgroup label="${lang==='en'?'英语':'日语'}">${BOOKS.filter(b=>b.lang===lang).map(b=>`<option value="${b.id}" ${l.book===b.id?'selected':''}>${b.name} · ${b.ids.length.toLocaleString()} 词</option>`).join('')}</optgroup>`).join('')}<option value="core" ${l.book==='core'?'selected':''}>原版精选词卡</option><option value="custom" ${l.book==='custom'?'selected':''}>我的自建词卡</option></select><div class="row wrap catalog-actions"><button class="btn" data-action="start-review">开始学习 / 复习</button><button class="btn secondary" data-action="nav" data-value="typing">打字练习</button><button class="btn ghost" data-action="add-word">添加词卡</button><button class="small-link" data-action="generate">AI 主题词卡</button></div>`;
 if(l.tab==='sentences')$('#catalog-filters').innerHTML=`<div class="filter-grid"><div><label for="sentence-set">学习内容</label><select id="sentence-set"><option value="annotated" ${l.sentenceSet==='annotated'?'selected':''}>中文拆解精读 · ${LIBRARY_META.annotatedPairs} 组</option><option value="long" ${l.sentenceSet==='long'?'selected':''}>较长句 · ${LIBRARY_META.longSentencePairs} 组</option><option value="all" ${l.sentenceSet==='all'?'selected':''}>全部英日例句 · ${LIBRARY_META.sentencePairs} 组</option></select></div><div><label for="level-select">日语来源级别</label><select id="level-select">${['all','N5','N4','N3','N2','N1'].map(v=>`<option value="${v}" ${l.level===v?'selected':''}>${v==='all'?'全部级别':v}</option>`).join('')}</select></div></div>${directionChips()}<button class="btn" data-action="start-review">互译复习</button>`;
 if(l.tab==='grammar')$('#catalog-filters').innerHTML=`<label for="grammar-level">选择日语级别</label><select id="grammar-level">${['all','N5','N4','N3','N2','N1'].map(v=>`<option value="${v}" ${l.grammarLevel===v?'selected':''}>${v==='all'?'全部级别':v}</option>`).join('')}</select>`;
 if(l.tab==='daily')$('#catalog-filters').innerHTML=directionChips()+`<button class="btn" data-action="start-review">复习日常表达</button>`;
 if(l.tab==='saved')$('#catalog-filters').innerHTML='<button class="btn secondary" data-action="start-review">复习收藏</button>';
 const bind=(selector,key)=>{const el=$(selector);if(el)el.onchange=e=>{l[key]=e.target.value;if(key==='sentenceSet'&&l[key]==='annotated')l.level='all';catalogPage=0;save();renderCatalog();};};
 const bookSelect=$('#book-select');if(bookSelect)bookSelect.onchange=e=>{l.book=e.target.value;const book=BOOKS.find(b=>b.id===l.book);if(book){state.lang=book.lang;state.studyMode='single';scenario=state.scenarios[chatKey()];}catalogPage=0;save();render();};bind('#sentence-set','sentenceSet');bind('#level-select','level');bind('#grammar-level','grammarLevel');
 $('#catalog-search').oninput=e=>{catalogQuery=e.target.value;catalogPage=0;updateCatalog();};updateCatalog();
}
function catalogItems(){const l=library();return l.tab==='sentences'?sentenceSelection():l.tab==='grammar'?GRAMMAR.filter(g=>l.grammarLevel==='all'||g.level===l.grammarLevel):l.tab==='daily'?DAILY_PHRASES:l.tab==='saved'?Object.keys(state.saved).filter(k=>state.saved[k]).map(k=>studyWordMap.get(k)||state.custom.find(w=>w.id===k)||sourceReviewCard(k)||savedPhrase(k)).filter(Boolean):studyCards();}
function compactSentence(p){return `<article class="compact-pair"><button class="compact-open" data-action="open-sentence" data-value="${p.id}">${p.title?`<span class="pair-label">${esc(p.title)}</span>`:''}<strong lang="en">${esc(p.en)}</strong><p lang="ja">${esc(p.ja)}</p><small>${p.annotated?'中文拆解精读':esc((p.levels||[]).join(' / '))}</small></button><div class="compact-tools">${savedButton(p.id)}<button class="icon-btn" data-action="sentence-quick-play" data-value="${p.id}" aria-label="播放英语和日语">${icon('play',18)}</button></div></article>`;}
function compactWord(w){return `<article class="compact-word"><button class="compact-open" data-action="word-detail" data-value="${esc(w.id)}"><strong>${esc(w.word)}</strong><small>${esc(w.reading)}</small><p>${esc(w.meaning)}</p></button><div class="compact-tools">${savedButton(w.id)}<button class="icon-btn" data-action="speak-word" data-value="${esc(w.id)}" aria-label="朗读 ${esc(w.word)}">${icon('sound',18)}</button></div></article>`;}
function updateCatalog(){
 const q=catalogQuery.trim().toLowerCase(),l=library(),list=catalogItems().filter(p=>[p.word,p.reading,p.meaning,p.en,p.ja,p.zh,p.title,p.sentence,p.pattern,p.formation].join(' ').toLowerCase().includes(q)),pages=Math.max(1,Math.ceil(list.length/30));catalogPage=Math.max(0,Math.min(catalogPage,pages-1));
 catalogResultIds=list.map(p=>p.id);$('#catalog-summary').innerHTML=`<h2>${l.tab==='words'?(BOOKS.find(b=>b.id===l.book)?.name||'我的词卡'):'学习列表'}</h2><span class="pill">${list.length.toLocaleString()} 条${q?'匹配结果':''}</span>`;
 $('#catalog-list').innerHTML=list.length?list.slice(catalogPage*30,(catalogPage+1)*30).map(p=>l.tab==='grammar'?`<button class="grammar-row" data-action="grammar-detail" data-value="${p.id}"><span class="pill">${p.level}</span><strong>${esc(p.pattern)}</strong><p>${esc(p.meaning)}</p>${icon('arrow',16)}</button>`:(p.bookSource||p.workSource)?compactReadingContext(p):p.lessonSource?compactLessonSentence(p):l.tab==='daily'?compactSentence({...p,title:p.zh}):p.en&&p.ja?compactSentence(p):compactWord(p)).join(''):`<section class="empty catalog-empty">${icon(l.tab==='saved'?'star':'search',30)}<h3>${q?'没有找到匹配内容':l.tab==='saved'?'收藏还空着':l.book==='custom'?'留住你的第一个表达':'这个级别暂时没有内容'}</h3><p>${q?'换个关键词，或清除搜索再看看。':l.tab==='saved'?'在词条和句子旁点星标，随时回来复习。':l.book==='custom'?'添加常用词、工作术语或想记住的一句话。':'试试其他级别或学习内容。'}</p>${q?'<button class="btn secondary" data-action="catalog-reset">清除搜索</button>':l.tab==='saved'?'<button class="btn secondary" data-action="library-tab" data-value="words">去词库看看</button>':l.book==='custom'?'<button class="btn secondary" data-action="add-word">添加表达</button>':''}</section>`;
 for(const button of document.querySelectorAll('#catalog-filters [data-action=start-review]'))button.disabled=!studyCards().length;
 $('#catalog-pager').hidden=pages<=1;$('#catalog-pager').innerHTML=`<div class="row between"><button class="btn ghost" data-action="catalog-page" data-value="-1" ${catalogPage===0?'disabled':''}>上一页</button><span>${catalogPage+1} / ${pages}</span><button class="btn ghost" data-action="catalog-page" data-value="1" ${catalogPage===pages-1?'disabled':''}>下一页</button></div>`;
}
function openReader(kind,id,ids){
 const p=kind==='daily'?DAILY_PHRASES.find(p=>p.id===id):sentenceMap.get(id);if(!p)return;
 const previous=reader;reader={kind,drafts:{en:'',ja:''},ids:(ids||[id]).filter(key=>kind==='daily'?DAILY_PHRASES.some(p=>p.id===key):sentenceMap.has(key)),index:0,returnRoute:route==='reader'?(previous?.returnRoute||'words'):route,returnScroll:route==='reader'?(previous?.returnScroll||0):scrollY};
 reader.index=Math.max(0,reader.ids.indexOf(id));readerTranslation=true;readerAnalysis=false;readerShadow=false;rememberReading(p);nav('reader');updateAudioStatus('点播放，开始听一句');
}
function rememberReading(p){recentTyping=false;state.lastStudy={kind:reader.kind,id:p.id,title:p.title||p.en};save();}
function currentReading(){if(!reader)return null;const id=reader.ids[reader.index];return reader.kind==='daily'?DAILY_PHRASES.find(p=>p.id===id):sentenceMap.get(id);}
function closeReader(){const back=reader?.returnRoute||'words',position=reader?.returnScroll||0;reader=null;nav(back);requestAnimationFrame(()=>window.scrollTo(0,position));}
function moveReader(delta){const n=reader.index+delta;if(n<0||n>=reader.ids.length)return;stopAudio();reader.index=n;reader.drafts={en:'',ja:''};readerAnalysis=false;readerShadow=false;rememberReading(currentReading());renderReader();window.scrollTo(0,0);}
function playReading(p,sequence=false,lang=state.shadowLang){
 const speed=state.playbackSpeed;playAsset('',p[sequence?'en':lang],sequence?'en':lang,speed,sequence?()=>playAsset('',p.ja,'ja',speed):null);
}
function renderReader(){
 const p=currentReading();if(!p)return closeReader();const g=grammarMap.get(p.grammarId),primary=p.module?'ja':pairMode()?'en':state.lang,secondary=primary==='en'?'ja':'en';
 $('#main').innerHTML=`<div class="reader-top"><button class="small-link" data-action="reader-back">${icon('back',18)} 返回列表</button><span>${reader.index+1} / ${reader.ids.length}</span>${savedButton(p.id)}</div><h1 class="reader-title">${esc(p.title|| (reader.kind==='daily'?p.zh:'英日逐句阅读'))}</h1>
 <div class="reader-options"><button class="btn ghost" data-action="reader-translation">${readerTranslation?'隐藏':'显示'}对照</button>${p.annotated||g?`<button class="btn ghost" data-action="reader-analysis" aria-pressed="${readerAnalysis}">${readerAnalysis?'收起':'查看'}结构讲解</button>`:''}<button class="btn ghost" data-action="reader-shadow">${readerShadow?'收起':'开始'}跟读</button></div>
 <div class="reading-columns ${readerTranslation?'':'single-column'}">${[primary,...(readerTranslation?[secondary]:[])].map(lang=>`<section class="reading-panel" data-reading-lang="${lang}"><div class="row between"><span class="pair-label">${lang==='en'?'ENGLISH':'日本語'}</span><button class="small-link" data-action="reader-play" data-value="${lang}">${icon('sound',18)} 听${lang==='en'?'英语':'日语'}</button></div><p class="reading-text" lang="${lang}">${readerAnalysis&&p[lang+'Parts']?p[lang+'Parts'].map((text,i)=>`<span class="sentence-chunk"><sup>${i+1}</sup>${esc(text)}</span>`).join(lang==='en'?' ':''):esc(p[lang])}</p>${lang==='ja'&&p.reading?`<details class="reading-kana"><summary>假名</summary><p>${esc(p.reading)}</p></details>`:''}</section>`).join('')}</div>
 ${p.module?renderWorkContextTerms(p):''}
 ${readerAnalysis&&p.annotated?`<section class="analysis-panel"><h2>英语怎么拆</h2><p>${esc(p.enNote)}</p><h2>日语怎么理解</h2><p>${esc(p.jaNote)}</p></section>`:''}
 ${readerAnalysis&&g?`<section class="analysis-panel"><h2>${esc(g.pattern)} · ${g.level}</h2><p>${esc(g.meaning)}</p><h3>接续</h3><p>${esc(g.formation)}</p><p>${esc(g.notes||'')}</p></section>`:''}
 ${p.zh?`<details class="zh-hint"><summary>中文含义${p.note?'与用法':''}</summary><p>${esc(p.zh)}</p><p>${esc(p.note||'')}</p></details>`:''}
 ${readerShadow?`<section class="shadow-panel"><label for="reader-shadow-language">跟读语言</label><select id="reader-shadow-language"><option value="en" ${state.shadowLang==='en'?'selected':''}>英语 English</option><option value="ja" ${state.shadowLang==='ja'?'selected':''}>日语 日本語</option></select><textarea id="reader-shadow-text" maxlength="4000" placeholder="听一遍再说一遍，识别后可以修改文字">${esc(reader.drafts[state.shadowLang]||'')}</textarea><div class="row wrap"><button class="btn secondary" data-action="reader-record">${icon('mic',18)} 语音识别</button><button class="btn ghost" data-action="reader-compare">比较文字</button></div><p id="reader-shadow-result" class="status">文本比较用于检查漏词，不是发音评分。</p></section>`:''}
 <p class="source-note">${esc(p.source||'言芽日常表达')}${p.sourceUrl?' · '+esc(p.sourceUrl):''}</p>
 <div class="reader-player"><div class="row wrap player-main"><button class="btn" data-action="reader-sequence">${icon('play',18)} 英 → 日连听</button><button class="icon-btn" data-action="stop" aria-label="停止播放">${icon('stop',18)}</button><select id="reader-speed" aria-label="播放速度">${[.8,1,1.2].map(s=>`<option value="${s}" ${state.playbackSpeed===s?'selected':''}>${s}×</option>`).join('')}</select><span data-audio-status role="status">${esc(audioMessage)}</span></div><div class="row between reader-navigation"><button class="btn ghost" data-action="reader-move" data-value="-1" ${reader.index===0?'disabled':''}>上一条</button><button class="btn secondary" data-action="reader-done">${state.completed['read-'+p.id]?'已练过 ✓':'这句学会了'}</button><button class="btn ghost" data-action="reader-move" data-value="1" ${reader.index===reader.ids.length-1?'disabled':''}>下一条</button></div></div>`;
 $('#reader-speed').onchange=e=>{stopAudio();state.playbackSpeed=Number(e.target.value);save();};if($('#reader-shadow-text'))$('#reader-shadow-text').oninput=e=>reader.drafts[state.shadowLang]=e.target.value;if($('#reader-shadow-language'))$('#reader-shadow-language').onchange=e=>{stopAudio();state.shadowLang=e.target.value;$('#reader-shadow-text').value=reader.drafts[state.shadowLang]||'';save();};
}
function grammarDialog(id){const g=grammarMap.get(id);if(!g)return;dialog(`<span class="pill">${g.level}</span><h2>${esc(g.pattern)}</h2><p>${esc(g.meaning)}</p><h3>接续</h3><p>${esc(g.formation)}</p>${g.examples.map(ex=>`<section class="grammar-example"><p lang="ja">${esc(ex.ja)}</p><p lang="en">${esc(ex.en)}</p></section>`).join('')}<p class="notice">${esc(g.notes||'')}</p><button class="btn full" data-action="close">返回</button>`);}
function updateAudioStatus(message){audioMessage=message;document.body.classList.toggle('playing-audio',!!activeAudioToken);document.querySelectorAll('[data-audio-status]').forEach(el=>el.textContent=message);syncLessonPlayer();}
function stopStudyAudio(message='已停止',replacingLesson=false){if(!replacingLesson)lessonPlayerExpanded=false;setLessonPlayback(null);clearTimeout(audioTimer);audioTimer=null;audioAfter=null;activeAudioToken='';if(browserAudio){browserAudio.pause();browserAudio=null;}if(native)Android.stopSpeech();if(window.speechSynthesis)speechSynthesis.cancel();if(!replacingLesson)updateAudioStatus(message);}
function playStudyAudio(text,lang,speed=1,onEnd=null,lessonTrack=null){
 stopStudyAudio('已停止',!!lessonTrack&&lessonPlayback?.lessonId===lessonTrack.lessonId);if(!text)return;const token='speech-'+(++audioSerial);setLessonPlayback(lessonTrack,token);activeAudioToken=token;audioLanguage=lang==='en'?'英语':'日语';if(onEnd)audioAfter={path:token,next:onEnd};updateAudioStatus('正在准备'+audioLanguage+'…');
 audioTimer=setTimeout(()=>{if(activeAudioToken===token)handleAudioEvent('audioError',{token,error:'朗读超时，可切换系统朗读或检查语音 API。'});},70000);
 if(native){if(settings.speech?.mode==='api')Android.speakOnline(JSON.stringify({token,text,lang,speed}));else if(Android.speakTracked)Android.speakTracked(text,lang==='en'?'en-US':'ja-JP',speed,token);else{Android.speak(text,lang==='en'?'en-US':'ja-JP',speed);updateAudioStatus('系统朗读中');}return;}
 if(!window.speechSynthesis){stopStudyAudio('浏览器没有语音引擎');return;}
 const u=new SpeechSynthesisUtterance(text);u.lang=lang==='en'?'en-US':'ja-JP';u.rate=speed;u.onstart=()=>handleAudioEvent('audioStarted',token);u.onend=()=>handleAudioEvent('audioEnded',token);u.onerror=()=>handleAudioEvent('audioError',{token,error:'浏览器语音不可用，请在安卓中设置语音服务。'});speechSynthesis.speak(u);
}
function handleAudioEvent(name,value){
 const token=typeof value==='string'?value:value?.token;if(token!==activeAudioToken)return;
 if(name==='audioStarted'){clearTimeout(audioTimer);updateAudioStatus(audioLanguage==='我的录音'?'正在播放录音':audioLanguage==='内置合成音频'?'正在播放内置合成音频':'正在朗读'+audioLanguage);}
 if(name==='audioEnded'){clearTimeout(audioTimer);activeAudioToken='';updateAudioStatus('播放完成');audioFinished(token);}
 if(name==='audioError'){
   const failedTrack=lessonPlayback;
   stopStudyAudio(failedTrack?'未能播放':'朗读未成功',!!failedTrack);
   if(failedTrack)lessonPlayback=failedTrack;
   updateAudioStatus(failedTrack?'未能播放':'朗读未成功');
   toast(value.error);
 }
}
function speechSettings(){const s=settings.speech||{mode:'system',model:'tts-1',voice:'alloy'};return `<div class="section-head"><h2>轻量语音</h2></div><section class="card"><p class="sub">原有短篇含少量离线合成语音。其他材料按需朗读，在线临时音频在播放后删除。</p><label for="speech-mode">朗读方式</label><select id="speech-mode"><option value="system" ${s.mode!=='api'?'selected':''}>系统朗读（优先系统在线音色）</option><option value="api" ${s.mode==='api'?'selected':''}>在线语音 API（OpenAI 兼容）</option></select><label for="speech-provider">语音服务使用的 API 配置</label><select id="speech-provider"><option value="">请选择</option>${settings.providers.map(p=>`<option value="${esc(p.id)}" ${s.provider===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select><label for="speech-endpoint">语音 HTTPS 完整地址（选填）</label><input id="speech-endpoint" value="${esc(s.endpoint||'')}" placeholder="留空使用所选服务的 /audio/speech"><label for="speech-model">语音模型</label><input id="speech-model" value="${esc(s.model||'tts-1')}"><label for="speech-voice">音色名称</label><input id="speech-voice" value="${esc(s.voice||'alloy')}"><p class="status">需要服务支持语音接口；文字模型不一定支持。点播放会将该段文字发送给所选服务，并按其规则计费。</p><div class="row wrap"><button class="btn" data-action="save-speech">保存语音设置</button><button class="btn ghost" data-action="clear-speech-cache">清理临时语音</button></div></section>`;}

document.addEventListener('click',e=>{
 const el=e.target.closest('[data-action]');if(!el||el.disabled)return;const a=el.dataset.action,v=el.dataset.value;
 if(a==='library-tab')return setLibrary(v);
 if(a==='catalog-reset'){catalogQuery='';catalogPage=0;$('#catalog-search').value='';updateCatalog();$('#catalog-search').focus();}
 if(a==='catalog-page'){catalogPage+=Number(v);stopAudio();updateCatalog();window.scrollTo(0,0);}
 if(a==='save-item'){state.saved[v]=!state.saved[v];save();el.innerHTML=icon('star',20);el.setAttribute('aria-pressed',String(state.saved[v]));el.setAttribute('aria-label',state.saved[v]?'取消收藏':'收藏');if(route==='words'&&library().tab==='saved')updateCatalog();}
 if(a==='open-sentence'){const kind=v.startsWith('daily-')?'daily':'sentence';openReader(kind,v,catalogResultIds);}
 if(a==='sentence-quick-play'){const p=sentenceMap.get(v)||DAILY_PHRASES.find(p=>p.id===v);if(p)playReading(p,true);}
 if(a==='grammar-detail')return grammarDialog(v);
 if(a==='today-words'){library().tab='words';save();startReview();}
 if(a==='due-review'){const cards=overdueCards().slice(0,state.goal);if(!cards.length)return toast('暂时没有到期内容，可以先学习新词或长句。');review={ids:cards.map(w=>w.id),cards,index:0,revealed:false};nav('words');}
 if(a==='today-reading'){const list=SENTENCES.filter(s=>s.annotated),p=list.find(s=>!state.completed['read-'+s.id])||list[0];openReader('sentence',p.id,list.map(s=>s.id));}
 if(a==='resume-study'){const last=state.lastStudy;if(!last)return;const list=last.kind==='daily'?DAILY_PHRASES:SENTENCES.filter(s=>s.annotated===sentenceMap.get(last.id)?.annotated);openReader(last.kind,last.id,list.map(p=>p.id));}
 if(a==='reader-back')return closeReader();
 if(a==='reader-move')return moveReader(Number(v));
 if(a==='reader-translation'){readerTranslation=!readerTranslation;renderReader();}
 if(a==='reader-analysis'){readerAnalysis=!readerAnalysis;renderReader();}
 if(a==='reader-shadow'){stopAudio();readerShadow=!readerShadow;renderReader();}
 if(a==='reader-play')playReading(currentReading(),false,v);
 if(a==='reader-sequence')playReading(currentReading(),true);
 if(a==='reader-record'){stopAudio();if(native)Android.listen(state.shadowLang==='en'?'en-US':'ja-JP','reader');else toast('请在安卓中使用语音识别。');}
 if(a==='reader-compare'){const score=Core.compare(currentReading()[state.shadowLang],$('#reader-shadow-text').value.slice(0,4000));$('#reader-shadow-result').textContent=score===null?'请先说一句或输入文字。':`文本相似度 ${score}%，用于检查漏词，不是发音评分。`;}
 if(a==='reader-done'){const id='read-'+currentReading().id;if(!state.completed[id]){state.completed[id]=true;activity();save();}el.textContent='已练过 ✓';}
 if(a==='save-speech'){
  const next={mode:$('#speech-mode').value,provider:$('#speech-provider').value,endpoint:$('#speech-endpoint').value.trim(),model:$('#speech-model').value.trim(),voice:$('#speech-voice').value.trim()};
  if(next.mode==='api'&&(!next.provider||!next.model||!next.voice))return toast('请选择语音服务并填写模型、音色。');
  if(next.endpoint){try{const u=new URL(next.endpoint);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error();}catch{return toast('请填写有效的 HTTPS 语音接口地址。');}}
  const old=settings.speech;settings.speech=next;if(!saveSettings()){settings.speech=old;return;}stopAudio();toast('语音设置已保存。');
 }
 if(a==='clear-speech-cache'){stopAudio();if(native)Android.clearSpeechCache();else toast('浏览器未保存语音文件。');}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopStudyAudio();});
