'use strict';

let catalogOverview=true;

function rememberLibraryItem(kind,id,position={}){
 const recent=library().recent||[];
 const updated={kind,id,updatedAt:Date.now(),...position};
 const onePerCategory=kind==='sentence'||kind==='daily';
 library().recent=[updated,...recent.filter(item=>item.kind!==kind||(!onePerCategory&&item.id!==id))].slice(0,8);
}

function libraryBooks(){
 return vocabularyReady?BOOKS:STUDY_RESOURCES_PREVIEW.books;
}
function catalogBookName(id=library().book){
 if(id==='custom')return '我的自建词卡';
 if(id==='core')return '原版精选词卡';
 const books=libraryBooks();
 return (books.find(book=>book.id===id)||books[0]).name;
}

function catalogBookOptions(selected){
 return ['en','ja'].map(lang=>`<optgroup label="${lang==='en'?'英语':'日语'}">
   ${libraryBooks().filter(book=>book.lang===lang).map(book=>`<option value="${book.id}" ${selected===book.id?'selected':''}>${esc(book.name)} · ${(book.ids?.length??book.count).toLocaleString()} 词</option>`).join('')}
 </optgroup>`).join('')+['core','custom'].map(id=>`<option value="${id}" ${selected===id?'selected':''}>${catalogBookName(id)}</option>`).join('');
}

function openCatalogBook(id){
 if(!vocabularyReady)return afterResources(loadStudyVocabulary,()=>openCatalogBook(id),'词库读取失败，请重试。');
 const book=BOOKS.find(item=>item.id===id);
 if(!book&&id!=='core'&&id!=='custom')return;
 if(book&&(state.lang!==book.lang||pairMode())){
   if(busy||generating){
     const select=$('#book-select')||$('#library-book-picker');
     if(select)select.value=catalogOverview?'':library().book;
     return toast('请等待当前 AI 请求完成后再切换语言。');
   }
   state.lang=book.lang;
   state.studyMode='single';
   scenario=state.scenarios[chatKey()];
 }
 const fromOverview=catalogOverview;
 rememberLibraryItem('words',id);
 setLibrary('words',id);
 if(fromOverview)requestAnimationFrame(()=>$('.library-detail h1')?.focus({preventScroll:true}));
}

function showLibraryOverview(){
 tapeLibraryOpen=false;
 catalogOverview=true;
 catalogQuery='';
 catalogPage=0;
 review=null;
 nav('words');
}

function recentLibraryEntries(){
 const recent=[...(library().recent||[])];
 const last=state.lastStudy;
 if(last&&!recent.some(item=>item.kind===last.kind&&item.id===last.id)){
   recent.push({...last,updatedAt:0});
 }
 for(const [id,record] of Object.entries(state.books||{})){
   recent.push({kind:'book',id,updatedAt:record.updatedAt||0});
 }
 const seen=new Set();
 return recent.sort((a,b)=>b.updatedAt-a.updatedAt).flatMap(item=>{
   const key=item.kind+'/'+item.id;
   if(seen.has(key))return [];
   const result=recentLibraryEntry(item);
   if(result)seen.add(key);
   return result?[result]:[];
 }).slice(0,4);
}

function recentLibraryEntry(item){
 const {kind,id}=item;
 if(kind==='words'){
   if(id!=='core'&&id!=='custom'&&!libraryBooks().some(book=>book.id===id))return null;
   return {title:catalogBookName(id),meta:'词库',iconName:'book',action:'catalog-book',value:id};
 }
 if(kind==='book'){
   const savedBook=onlineShelfIds().includes(id)||state.localBooks.some(book=>book.id===id);
   const builtIn=findReadingBook(id),book=builtIn||(savedBook?onlineShelfBook(id):null),record=state.books[id];
   if(!record||(!book&&!savedBook))return null;
   const count=book?bookPageCount(book):0;
   const page=count?Math.min(count,record.page+1):record.page+1;
   const label=book?.title||item.title||localeText('继续阅读','Continue reading','読書を続ける');
   return {title:label,lang:book?.local?'':book?'ja':'',meta:`书架 · 第 ${page}${count?' / '+count:''} 页`,
     iconName:'book',action:builtIn?'book-open':'open-online-book',value:id};
 }
 if(kind==='lesson'){
   const lesson=LESSONS.find(lesson=>lesson.id===id);
   if(!lesson)return null;
   const mode=item.mode==='shadow'?`跟读 · 第 ${Math.min(item.line+1,lessonLines(lesson).length)} 句`:'听力';
   return {title:lesson.title,meta:mode,iconName:'headphones',action:'catalog-lesson',value:id};
 }
 const phrase=kind==='daily'?DAILY_PHRASES.find(p=>p.id===id):sentenceMap.get(id);
 if(!phrase&&(kind!=='sentence'||studyResourcesReady))return null;
 return {title:phrase?.title||phrase?.zh||phrase?.en||item.title||(state.lastStudy?.id===id&&state.lastStudy.title)||'继续阅读', meta:kind==='daily'?'日常表达':'英日阅读',iconName:'chat',action:'catalog-reading',value:id};
}

function libraryRow({title,meta,iconName,action,value='',lang}){
 return `<button class="library-row" data-action="${action}" data-value="${esc(value)}">
   ${icon(iconName,21)}<span><strong ${lang?'lang="'+lang+'"':''}>${esc(title)}</strong>${meta?`<small>${esc(meta)}</small>`:''}</span>${icon('arrow',17)}
 </button>`;
}

function renderLibraryOverview(){
 const recent=recentLibraryEntries();
 const collections=[
   {title:'英日阅读',meta:'例句与长句精读',iconName:'chat',action:'library-tab',value:'sentences'},
   {title:'日语语法',meta:'N5–N1',iconName:'grammar',action:'library-tab',value:'grammar'},
   {title:'日常表达',meta:`${DAILY_PHRASES.length} 组`,iconName:'chat',action:'library-tab',value:'daily'},
   {title:'书架',meta:`${readingBooks.length+state.localBooks.length+onlineShelfIds().length} 本读物`,iconName:'book',action:'nav',value:'books'},
   {title:'听说资料包',iconName:'headphones',action:'practice-materials'},
   {title:'私人培训资料',meta:`${STUDY_RESOURCES_PREVIEW.trainingCount} 项`,iconName:'graduation',action:'training-library'},
   {title:'磁带词卡',meta:'原句与原声',iconName:'headphones',action:'tape-library',value:''},
   {title:'收藏',meta:`${Object.values(state.saved).filter(Boolean).length} 项`,iconName:'star',action:'library-tab',value:'saved'}
 ];
 $('#main').innerHTML=`<div class="library-heading">${titleWithCaption("资料库","ライブラリー")}<button class="btn secondary" data-action="catalog-add">${icon('plus',18)} 添加</button></div>
 <div class="library-overview">
   ${recent.length?`<section aria-labelledby="library-recent-heading"><h2 id="library-recent-heading">继续上次</h2><div class="library-rows">${recent.map(libraryRow).join('')}</div></section>`:''}
   <section aria-labelledby="library-collections-heading"><h2 id="library-collections-heading">学习资料</h2>
     <div class="library-rows">
       <div class="library-picker">${icon('book',21)}<select id="library-book-picker" aria-label="选择词库"><option value="" disabled selected>选择词库</option>${catalogBookOptions('')}</select></div>
       ${collections.map(libraryRow).join('')}
     </div>
   </section>
 </div>`;
 $('#library-book-picker').onchange=e=>openCatalogBook(e.target.value);
}

function openCatalogTyping(){
 const start=()=>{
   typingSession=null;
   recentTyping=false;
   typingKind='word';
   nav('typing');
 };
 if(typingSession?.items[typingSession.index]){
   return confirmDialog('开始本词库的练习？','当前这组练习将结束，已核对的结果会保留。',start);
 }
 start();
}

document.addEventListener('click',event=>{
 const button=event.target.closest('[data-action]');
 if(!button||button.disabled)return;
 const {action,value}=button.dataset;
 if(action==='catalog-book')return openCatalogBook(value);
 if(action==='catalog-lesson')return openLesson(value,true);
 if(action==='catalog-reading')return withStudyResources(()=>resumeCatalogReading(value));
 if(action==='catalog-typing')return openCatalogTyping();
 if(action==='catalog-add'){
   dialog(`<h2>添加词卡</h2><div class="library-add-options">
     <button class="btn secondary" data-action="add-word">手动添加</button>
     <button class="btn secondary" data-action="generate">AI 主题词卡</button>
   </div><button class="btn ghost full" data-action="close">返回</button>`);
 }
});
