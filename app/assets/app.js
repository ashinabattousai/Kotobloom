'use strict';
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
 tape:'M3 5h18v14H3z M6 14l2-3h8l2 3 M8 8h8 M7 16h.01 M17 16h.01',
 gamepad:'M8 7h8a4 4 0 0 1 4 3l1 5a2.5 2.5 0 0 1-4 2l-2-2H9l-2 2a2.5 2.5 0 0 1-4-2l1-5a4 4 0 0 1 4-3z M7 11h4 M9 9v4 M15 11h.01 M17 13h.01',
 utensils:'M5 3v6a3 3 0 0 0 6 0V3 M8 3v18 M19 21V3c-3 2-4 5-4 9h4',
 dumbbell:'M6 8V5H3v14h3v-3 M6 10h12v4H6z M18 8V5h3v14h-3v-3',
 graduation:'M2 9l10-5 10 5-10 5z M6 11v5c4 3 8 3 12 0v-5 M22 9v6',
 grammar:'M3 5h18v13H9l-6 3z M7 9h4 M7 13h10 M14 9h3',
 calendar:'M5 6h14v14H5z M5 10h14 M8 3v5 M16 3v5 M8 14h2 M14 14h2 M8 17h2',lines:'M4 6h16 M4 12h16 M4 18h11',wave:'M3 13h3l3-6 4 11 4-8 2 3h2',star:'M12 3l2.8 5.7 6.3.9-4.5 4.4 1.1 6.2-5.7-3-5.7 3 1.1-6.2L3 9.6l6.2-.9z',search:'M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',home:'M3 10l9-7 9 7v10H3z M9 20v-7h6v7',book:'M12 5C8 2 4 3 2 4v15c4-2 7-1 10 1 3-2 6-3 10-1V4c-4-2-7-1-10 1z M12 5v15',chat:'M4 3h16v14H9l-5 4z M8 8h8 M8 12h5',headphones:'M3 14v-3a9 9 0 0 1 18 0v3 M3 12h4v9H3z M17 12h4v9h-4z',settings:'M10 3h4l.4 2.3 1.7 1 2.2-.8 2 3.5-1.8 1.6v2l1.8 1.7-2 3.4-2.2-.7-1.7 1-.4 2.5h-4l-.4-2.5-1.7-1-2.2.7-2-3.4 1.8-1.7v-2L3.7 9l2-3.5 2.2.8 1.7-1L10 3z M15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0',arrow:'M5 12h14 M13 6l6 6-6 6',back:'M19 12H5 M11 6l-6 6 6 6',play:'M7 4l14 8-14 8z',sound:'M4 9v6h4l5 4V5L8 9z M17 8q5 4 0 8 M20 5q7 7 0 14',mic:'M9 4a3 3 0 0 1 6 0v8a3 3 0 0 1-6 0z M5 10v2a7 7 0 0 0 14 0v-2 M12 19v3 M8 22h8',plus:'M12 5v14 M5 12h14',check:'M4 12l5 5L20 6',spark:'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z',leaf:'M12 21V10 M12 15C4 15 3 9 4 4c7 0 10 5 8 11z M12 11C11 4 16 2 21 3c0 6-4 10-9 8z',close:'M6 6l12 12 M6 18L18 6',download:'M12 3v12 M7 10l5 5 5-5 M4 16v5h16v-5',stop:'M6 6h12v12H6z'};
const icon=(name,size=22)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]||paths.spark}"/></svg>`;
const native=typeof Android!=='undefined';
const learningKey=activeCloudUid?cloudLearningKey(activeCloudUid):activePreviewAccount?previewStorageKey(activePreviewAccount):guestLearningKey;
const damagedLearningMessage='学习记录无法读取。导入有效备份后才能保存新记录。';
let state, learningReadFailed=false, storageWarning='';
let unreadableLearning=null, pendingMigration=null;
try {
 const raw=localStorage.getItem(learningKey);
 if(raw===null)state=Core.emptyLearning();
 else {
  unreadableLearning=raw;
  const stored=JSON.parse(raw);
  state=Core.validateImport(stored);
  if(stored.foodDiary?.goals===undefined&&Object.keys(state.foodDiary.goals).length>0)
   pendingMigration={raw,before:stored,after:state};
  unreadableLearning=null;
 }
} catch {
 state=Core.emptyLearning();
 learningReadFailed=true;
 storageWarning=damagedLearningMessage;
}
applyTypingPreferences();
let appSettings;
Object.defineProperty(window,'settings',{
 get(){
  if(appSettings)return appSettings;
  appSettings={providers:[],active:''};
  if(!native)return appSettings;
  try{
   const loaded=JSON.parse(Android.loadSettings());
   if(!loaded||!Array.isArray(loaded.providers))throw new Error('Invalid saved settings');
   appSettings=loaded;
   if(loaded.error)toast(loaded.error);
  }catch{toast('API 配置读取失败，请在设置中重新填写。');}
  return appSettings;
 },
 set(value){appSettings=value;}
});
let route='home',navigationVersion=0,renderVersion=0,review=null,scenario=state.scenarios[chatKey()],chatError='',busy=false,generating=false,requestCount=0;
const aiRequests=requestQueue(85000);
let toastTimer;
const chatDrafts={en:'',ja:'',pair:''};
const toastObstacles='.glass-dock,#lesson-player,#global-player,#record-mini,#music-mini,.reader-player,.book-toolbar';
const toastResize=new ResizeObserver(positionToast);
function positionToast(){
 const notice=$('#toast');
 const {left,right,height}=notice.getBoundingClientRect();
 const bodyStyle=getComputedStyle(document.body);
 const safeTop=parseFloat(bodyStyle.getPropertyValue('--safe-top'))||0;
 const safeBottom=parseFloat(bodyStyle.getPropertyValue('--safe-bottom'))||0;
 let bottom=safeBottom+16;
 for(const player of document.querySelectorAll(toastObstacles)){
  if(getComputedStyle(player).position!=='fixed')continue;
  const box=player.getBoundingClientRect();
  if(box.height&&box.bottom>0&&box.left<right&&box.right>left){
   bottom=Math.max(bottom,innerHeight-box.top+12);
  }
 }
 notice.style.setProperty('--toast-bottom',Math.max(0,Math.min(bottom,innerHeight-safeTop-height-8))+'px');
}
function toast(message,kind=''){
 const notice=$('#toast');
 if(kind==='checkin')notice.dataset.kind='checkin';else delete notice.dataset.kind;
 notice.textContent=message;
 notice.classList.add('show');
 positionToast();
 toastResize.disconnect();
 for(const player of document.querySelectorAll(toastObstacles))toastResize.observe(player);
 clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>{
  notice.classList.remove('show');
  toastResize.disconnect();
 },kind==='checkin'&&PersonaUI.enabled(document.body.dataset.tapeTheme)?2400:5500);
}
function writeLearning(next) {
 try {
  localStorage.setItem(learningKey,JSON.stringify(next));
  return true;
 } catch {
  toast('保存失败，请检查设备存储后重试。');
  return false;
 }
}
function save(next=state) {
 if(learningReadFailed){
  toast(damagedLearningMessage);
  return false;
 }
 if(!writeLearning(next))return false;
 state=next;
 schedulePreviewBackup();
 scheduleCloudAccountSync();
 return true;
}
function updateLearning(fields) {
 return save({...state,...fields});
}
function saveSettings(){if(native){const error=Android.saveSettings(JSON.stringify(settings));if(error){toast(error);return false;}}return true;}
const langCode=()=>state.lang==='en'?'en-US':'ja-JP';
const langName=()=>state.lang==='en'?'英语':'日语';
const dueWords=()=>studyCards().filter(w=>!state.progress[w.id]||state.progress[w.id].due<=Date.now()).sort((a,b)=>Number(!!state.progress[b.id])-Number(!!state.progress[a.id]));
const provider=()=>settings.providers.find(p=>p.id===settings.active);
function activity(){const d=Core.day();state.daily[d]=(state.daily[d]||0)+1;save();}
function speak(text,speed=1){playStudyAudio(text,state.lang,speed);}
function listen(target){stopAudio();const lang=target.startsWith('shadow:')?(LESSONS.find(l=>l.id===lessonId)?.lang||state.lang):pairMode()?(target==='chat'?$('#chat-language')?.value||state.shadowLang:state.shadowLang):state.lang;if(native)Android.listen(lang==='en'?'en-US':'ja-JP',target);else toast('语音输入请在安卓 APK 中使用。');}
let settingsOrigin='home', settingsScroll=0;
const returnRoutes={lookup:'home',typing:'words','skill-review':'listen',accent:'listen'},returnScrolls={lookup:0,typing:0};
function closePracticeDetail(){
 const back=returnRoutes[route]||'listen',position=returnScrolls[route]||0;
 if(back==='listen'){lessonId=null;lessonReturn='';}
 nav(back);
 requestAnimationFrame(()=>window.scrollTo(0,position));
}
function nav(to, restoring=false, studyTrack=false){
 const from=route, previousSection=document.body.dataset.section;
 if(from==='training'&&to!==from&&!saveTrainingNote())return;
 if(to==='music'&&!studyTrack&&native&&Android.hasEmbeddedRhine?.())to='rhine';
 const quickTools=$('.quick-tools');if(quickTools&&from!==to)quickTools.open=false;
 if(from==='games'&&to!==from)window.maskGameAccounts?.();
 if(from!=='book'&&to!==from&&openingBook)cancelBookSelection();
 if(!restoring&&to==='settings'&&from!=='settings'&&from!=='cover'){
  settingsOrigin=from;
  settingsScroll=scrollY;
 }
 if(from==='theater'&&to!=='theater')leaveTheater();
 if(to==='music'||to==='rhine'||to==='theater')try{localStorage.setItem('kotobloom.media.stage',to==='rhine'?'music':to);}catch{}
 if(to==='music-practice'||to==='music'&&!recordsAvailable()){
  audioFromMusic=true;
  to='personal-listening';
 }else if(to==='personal-listening'&&from!==to)audioFromMusic=false;
 leavePersonalListening(to);
 if(from==='cover'&&to!=='cover')coverEditor=null;
 leaveLessonRecording();
 window.BookReader?.leave(to);
 const searchOrigin=to==='lookup'&&from!=='lookup'?$('.header-search')?.getBoundingClientRect():null;
 if(!restoring&&(to==='lookup'||to==='typing')&&from!==to){
  returnRoutes[to]=from;
  returnScrolls[to]=scrollY;
 }
 if(!canKeepLessonPlayback(from,to))stopAudio();else collapseLessonPlayer();
 if(to!=='reader'&&to!=='settings'&&to!=='cover')reader=null;
 navigationVersion++;
 route=to;
 const resetScroll=scrollY!==0||scrollX!==0;
 try{
  const rendered=render();
  if(resetScroll)window.scrollTo(0,0);
  if(to==='lookup')window.LiquidGlass?.morphSearch(searchOrigin);
  window.AppMotion?.navigate(from,to,previousSection!==document.body.dataset.section);
  syncLessonPlayer();
  return rendered;
 }finally{
  // Queue the native handoff after the destination and its transition exist.
  // Do not wait for an async data source or a complete animation.
  if(from==='rhine'&&route!=='rhine')leaveRhineRoom();
 }
}
function brandIcon(tape){
 const occult=tape==='lotm';
 return `<span class="brand-icon${occult?' lm-mark':''}" aria-hidden="true">${occult?MysteryUI.monogram:cassetteMark(27)}</span>`;
}
function applyAppearance(){
 applyStudyFonts();
 const tape=state.tapeTheme||'studio';
 if(document.body.dataset.tapeTheme!==tape){
  document.body.dataset.tapeTheme=tape;
  const brand=$('#header .brand-icon');
  if(brand)brand.outerHTML=brandIcon(tape);
 }
 PersonaUI.scene(tape);
 MysteryUI.sync(tape);
 window.applyTheme?.();
 const solid=state.appearance==='solid';
 if(document.body.dataset.glass!==state.appearance){
  document.body.dataset.glass=state.appearance||'glass';
  window.LiquidGlass?.refresh(true);
 }
 if(document.body.classList.contains('reduce-transparency')!==solid){
  document.body.classList.toggle('reduce-transparency',solid);
  window.LiquidGlass?.refresh(true);
 }
}
const routeViews = {
 home:renderStudyHome, words:renderCatalog, listen:renderListen, chat:renderChat,
 lookup:renderLookup, settings:renderSettings, reader:renderReader, typing:renderTyping,
 work:renderWork, training:renderTraining, books:renderBooks, book:renderBook,
 cover:renderCoverEditor, music:renderRecordRoom, rhine:renderRhineRoom, theater:renderTheater, 'personal-listening':renderPersonalListening, 'skill-review':renderSkillReview,
 accent:renderAccentSearch, 'food-diary':()=>renderFoodDiary(), games:()=>renderGames()
};
const narrowHeader=matchMedia('(max-width:359px)');
function placeLanguageControl(){
 const control=document.querySelector('#header .switch[aria-label="学习语言"]');
 const host=document.querySelector(narrowHeader.matches?'#header .quick-panel':'#header .header-tools');
 if(control&&host&&control.parentElement!==host)host.prepend(control);
}
narrowHeader.addEventListener('change',placeLanguageControl);
function render(){
 const version=++renderVersion;
 applyAppearance();
 syncSections();
 document.body.dataset.route=route;document.body.classList.toggle('in-reader',(route==='reader'||route==='book'));
 const activeRoute=({'food-diary':'home','personal-listening':'listen','skill-review':'listen',accent:'listen',work:'words',training:'words',lookup:'words',typing:(returnRoutes.typing==='listen'?'listen':'words'),book:'words',books:'words'})[route]||route;
 $('#nav').style.setProperty('--nav-index',Math.max(0,['home','words','listen','chat'].indexOf(activeRoute)));
 if(!$('#header').firstElementChild)$('#header').innerHTML=`<div class="brand">${brandIcon(state.tapeTheme)}<strong class="brand-wordmark" lang="ja">放課後テープ</strong></div><div class="header-actions"><div class="header-tools"><div class="switch" aria-label="学习语言"><button data-action="pair-mode" class="${pairMode()?'active':''}" aria-pressed="${pairMode()}">英 ↔ 日</button><button data-action="lang" data-value="en" class="${!pairMode()&&state.lang==='en'?'active':''}" aria-pressed="${!pairMode()&&state.lang==='en'}">EN</button><button data-action="lang" data-value="ja" class="${!pairMode()&&state.lang==='ja'?'active':''}" aria-pressed="${!pairMode()&&state.lang==='ja'}">JP</button></div></div><details class="quick-tools"><summary aria-label="快捷设置">${icon('settings',22)}</summary><div class="quick-panel">${headerChineseSwitch()}${headerThemeSwitch()}<button class="icon-btn header-settings" data-action="nav" data-value="settings" aria-label="设置">${icon('settings',20)}<span>全部设置</span></button></div></details></div>`;
 placeLanguageControl();
 syncMediaHeader();
 syncChineseSwitch();
 syncInterfaceLocale();
 syncPlayerStyle();
 const search=$('.header-search');if(route==='lookup')search.setAttribute('aria-current','page');else search.removeAttribute('aria-current');
 for(const b of $('#header').querySelectorAll('.switch button')){const selected=b.dataset.action==='pair-mode'?pairMode():!pairMode()&&state.lang===b.dataset.value;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected));}
 if(!$('#nav').querySelector('button'))$('#nav').innerHTML=[['home','home','今天'],['words','book','资料库'],['listen','headphones','练习'],['chat','chat','对话']].map(([r,i,n])=>`<button data-action="nav" data-value="${r}" class="${activeRoute===r?'active':''}" ${activeRoute===r?'aria-current="page"':''}>${icon(i)}<span>${n}</span></button>`).join('');
 for(const b of $('#nav').querySelectorAll('button')){const active=b.dataset.value===activeRoute;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
 const resources=prepareStudyRoute();
 if(resources){
  syncRoomNavigation();
  $('#main').innerHTML=`<p class="sub" role="status">${resources.message}</p>`;
  syncTypingContext();
  syncStudyClock();
  return resources.load().then(()=>{
   if(version===renderVersion)return render();
  },()=>{
   if(version===renderVersion)$('#main').innerHTML='<p class="sub" role="status">资料读取失败。</p><button class="btn secondary" data-action="study-resources-retry">重试</button>';
  });
 }
 const ready=(routeViews[route]||renderStudyHome)();
 syncRoomNavigation();musicMini();syncRecordMini();syncTypingContext();syncStudyClock();window.LiquidGlass?.schedule();
 return ready;
}
function heading(title){return `<h1 class="page-title">${esc(title)}</h1>`;}
function titleWithCaption(title,caption){
 return `<div class="title-with-caption">${heading(title)}<span class="kana" lang="ja" aria-hidden="true">${esc(caption)}</span></div>`;
}
function startReview(){
 const tab=library().tab;
 if(tab==='words'&&!vocabularyReady)return afterResources(loadStudyVocabulary,startReview,'词库读取失败，请重试。');
 if((tab==='saved'||tab==='sentences'||tab==='grammar')&&!studyResourcesReady)return withStudyResources(startReview);
 const list=dueWords().slice(0,state.goal);
 review={ids:list.map(w=>w.id),cards:list,index:0,revealed:false};
 return nav('words');
}
function renderReview(){
 const w=(review.cards||studyCards()).find(w=>w.id===review.ids[review.index]);
 if(!w){$('#main').innerHTML=heading('这一轮，完成了。')+`<section class="card empty" style="margin-top:25px">${icon('check')}<h2>${review.ids.length?`已完成 ${review.ids.length} 个词条`:'暂时没有到期词条'}</h2><button class="btn full" data-action="end-review">${review.returnRoute==='work'?'返回工作手册':'返回词库'}</button><button class="btn secondary full" style="margin-top:10px" data-action="nav" data-value="chat">去对话里用一用</button></section>`;return;}
 const now=Date.now(), options=review.revealed?Core.reviewOptions(state.progress[w.id],now):null;
 const labels=options?[
  ['again','未记住'],['hard','有点难'],['good','记住了'],['easy','很熟练']
 ].map(([value,label])=>[value,label,Core.reviewIntervalText(options[value].due-now)]):[];
 if(w.sourceRef)return renderTapeReview(w,labels);
 if(w.bookSource||w.workSource)return renderReadingContextReview(w,labels);
 if(w.lessonSource)return renderLessonSentenceReview(w,labels);
 if(w.pair)return renderPairReview(w,labels);
 $('#main').innerHTML=`<div class="row between"><button class="small-link" data-action="end-review">${icon('back',16)} 结束本轮</button><span class="pill">${review.index+1} / ${review.ids.length}</span></div><div class="progress"><i style="width:${review.index/review.ids.length*100}%"></i></div><section class="card review"><span class="word-language">${w.lang==='en'?'英语':'日语'}</span><h1 class="word" lang="${w.lang}" style="margin-top:22px">${esc(w.word)}</h1><div class="reading" lang="${w.lang}">${esc(w.reading)}</div><button class="icon-btn" data-action="speak-word" data-value="${esc(w.id)}" aria-label="朗读单词">${icon('sound')}</button>${review.revealed?`${wordAccent(w)}${wordKnowledgeHTML(w)}`:''}</section>${review.revealed?`<div class="ratings">${labels.map(([v,n,t])=>`<button data-action="rate" data-value="${v}">${n}<small>${t}</small></button>`).join('')}</div>`:'<button class="btn full" data-action="reveal">查看释义与例句</button>'}`;
 if(review.revealed){hydrateWordKnowledge($('#main'),w);hydrateWordAccent($('#main'),w);}
}
function dialog(html){
 const modal=$('#modal');
 modal.dataset.route=route;
 modal.innerHTML=`<div class="dialog-audio"><span data-audio-status></span><button class="small-link" data-action="stop">停止</button></div><button class="modal-close" data-action="close" aria-label="关闭弹窗">${icon('close',20)}</button>`+html;
 const title=modal.querySelector('h2,h1');
 if(title){title.id='modal-title';modal.setAttribute('aria-labelledby',title.id);}
 else modal.removeAttribute('aria-labelledby');
 modal.showModal();
 document.body.classList.add('modal-open');
}
function closeDialog(){if(!lessonPlayback)stopAudio();$('#modal').close();document.body.classList.remove('modal-open');syncRecordMini();}
function wordDialog(id){const w=findReviewCard(id);if(!w)return;if(w.sourceRef)return showTapeCard(w);dialog(`<span class="word-language">${w.lang==='en'?'英语':'日语'}</span><h2 lang="${w.lang}" style="font-size:30px;margin-top:10px">${esc(w.word)}</h2><p class="sub" lang="${w.lang}">${esc(w.reading)}</p>${wordAccent(w)}${wordKnowledgeHTML(w)}<div class="actions"><button class="btn secondary" data-action="speak-word" data-value="${esc(w.id)}">${icon('sound',18)} 听表达</button>${w.example?`<button class="btn ghost" data-action="speak-example" data-value="${esc(w.id)}">听例句</button>`:''}${savedButton(w.id)}<button class="btn" data-action="word-practice" data-value="${esc(w.id)}">练这个词</button><button class="btn ghost" data-action="close">关闭</button></div>${id.startsWith('custom-')?`<button class="small-link" data-action="delete-word" data-value="${esc(id)}" style="margin-top:16px;color:var(--red)">删除自建词条</button>`:''}`);hydrateWordKnowledge($('#modal'),w);hydrateWordAccent($('#modal'),w);}
function addWordDialog(){dialog(`<h2>添加词卡</h2><p class="sub">${localeText('添加到'+langName()+'词库，并加入待学队列。','Add to your '+(state.lang==='ja'?'Japanese':'English')+' word list and study queue.','単語帳と学習待ちリストに追加します。')}</p><form id="word-form"><label for="new-word">单词 / 表达 *</label><input id="new-word" required maxlength="120"><label for="new-reading">读音 / 假名</label><input id="new-reading" maxlength="200"><label for="new-meaning">中文释义 *</label><input id="new-meaning" required maxlength="500"><label for="new-example">例句 *</label><textarea id="new-example" required maxlength="2000"></textarea><label for="new-translation">例句翻译 *</label><textarea id="new-translation" required maxlength="2000"></textarea><div class="actions"><button type="button" class="btn ghost" data-action="close">取消</button><button type="submit" class="btn">保存词条</button></div></form>`);$('#word-form').onsubmit=e=>{e.preventDefault();const get=id=>$(id).value.trim();if(!['#new-word','#new-meaning','#new-example','#new-translation'].every(id=>get(id)))return toast('请填写必填内容。');const card={id:'custom-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),lang:state.lang,word:get('#new-word'),reading:get('#new-reading'),meaning:get('#new-meaning'),example:get('#new-example'),translation:get('#new-translation')};if(!updateLearning({library:{...state.library,tab:'words',book:'custom'},custom:[...state.custom,card]}))return;closeDialog();if(route==='words')openCatalogBook('custom');else render();toast('新表达已加入词库。');};}
function api(messages,onResult,service=provider()){
 if(!service){toast('请先在设置中添加并选择 API 服务。');return false;}
 if(!native){toast('请在安卓 APK 中使用 AI 接口。');return false;}
 const id='req-'+(++requestCount);
 const sent=aiRequests.send(id,onResult,{error:'请求超时，请稍后重试。'},
  ()=>Android.chat(JSON.stringify({id,provider:service.id,messages})));
 if(!sent)toast('无法发送 AI 请求，请重试。');
 return sent;
}
function cassetteMark(size=24) {
 return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">
   <rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M7.5 19l1.8-3h5.4l1.8 3M8 10h8"/>
   <circle cx="8" cy="10" r="1.65" fill="var(--bg)"/><circle cx="16" cy="10" r="1.65" fill="var(--bg)"/>
 </svg>`;
}
function confirmDialog(title,detail,onConfirm){dialog(`<h2>${esc(title)}</h2><p class="sub">${esc(detail)}</p><div class="actions"><button class="btn ghost" data-action="close">取消</button><button class="btn" id="confirm-action">确认</button></div>`);$('#confirm-action').onclick=()=>{closeDialog();onConfirm();};}
function generateDialog(){if(generating)return toast('主题词卡正在生成。');dialog(`<h2>把兴趣变成词卡</h2><p class="sub">用当前 API 为${langName()}生成 8 个表达。生成后先预览，再加入词库。</p><label for="topic">你想学习什么话题？</label><input id="topic" maxlength="100" placeholder="例如：健身、旅行、工作会议"><div class="actions"><button class="btn ghost" data-action="close">取消</button><button class="btn" id="generate-go">生成词卡</button></div>`);$('#generate-go').onclick=()=>{const topic=$('#topic').value.trim();if(!topic)return toast('先填写一个话题。');const lang=state.lang;const ok=api([{role:'system',content:`Create 8 accurate ${lang==='en'?'English':'Japanese'} learning cards for a Chinese speaker at ${state.levels[lang]}. Return ONLY a JSON array of objects with string fields word, reading (${lang==='ja'?'hiragana':'IPA, or empty if unsure'}), meaning (Chinese), example (target language), translation (Chinese). Use natural, correct examples. No markdown.`},{role:'user',content:'Topic: '+topic}],res=>{generating=false;if(res.error)return toast(res.error);try{const start=res.text.indexOf('['),end=res.text.lastIndexOf(']');const arr=JSON.parse(res.text.slice(start,end+1));if(!Array.isArray(arr)||arr.length<1||arr.length>20||!arr.every(w=>w&&['word','meaning','example','translation'].every(k=>typeof w[k]==='string'&&w[k].trim()&&w[k].length<=2000)))throw Error();dialog(`<h2>预览 AI 词卡 · ${arr.length} 个</h2><p class="notice">这是 AI 生成内容，请确认释义和例句后保存。</p>${arr.map(w=>`<div class="card"><h3>${esc(w.word)}</h3><p class="sub">${esc(w.reading||'')}</p><p style="margin-top:8px">${esc(w.meaning)}</p><p class="sub">${esc(w.example)}<br>${esc(w.translation)}</p></div>`).join('')}<div class="actions"><button class="btn ghost" data-action="close">放弃</button><button class="btn" id="save-generated">全部加入词库</button></div>`);$('#save-generated').onclick=()=>{const custom=[...state.custom];let count=0;for(const [i,w] of arr.entries()){if(WORDS.concat(custom).some(x=>x.lang===lang&&x.word.toLowerCase()===w.word.trim().toLowerCase()))continue;custom.push({id:'custom-'+Date.now()+'-'+i,lang,word:w.word.trim(),reading:String(w.reading||'').slice(0,200),meaning:w.meaning,example:w.example,translation:w.translation});count++;}if(count&&!updateLearning({custom}))return;closeDialog();if(route==='words')renderCatalog();toast(`已加入 ${count} 个新词条，重复词条已跳过。`);};}catch(e){toast('AI 返回的词卡格式不正确，请重试或换一个模型。');}});if(ok){generating=true;closeDialog();toast('正在生成 8 个主题词卡…');}};}
document.addEventListener('click',e=>{const el=e.target.closest('[data-action]');if(!el||el.disabled)return;const a=el.dataset.action,v=el.dataset.value;
 if(a==='study-resources-retry')return render();
 if(a==='practice-detail-back')return closePracticeDetail();
 if(a==='rhine-manage-local'&&route==='rhine')return manageRhineLocal();
 if(a==='rhine-remove-local'&&route==='rhine')return removeRhineLocal(v);
 if(a==='rhine-import-audio'&&route==='rhine'){
  closeDialog();
  return recordCommand('import');
 }
 if(a==='nav'&&v==='books'&&route==='home')return enterReadingSection();
 if(a==='nav'){if(v==='skill-review'||v==='accent'){returnRoutes[v]=route==='home'?'home':'listen';returnScrolls[v]=scrollY;}if(v==='words')return showLibraryOverview();if(v==='home')dailyScene=null;if(v==='chat')localDialoguePack='';if(v==='training')trainingReturnRoute='work';if(v==='listen'){lessonId=null;lessonReturn='';lessonHubFromLibrary=false;}return nav(v);}if(a==='app-back')return window.appBack();
 if(a==='lang'){if(!pairMode()&&state.lang===v)return;if(busy||generating)return toast('请等待当前 AI 请求完成后再切换语言。');state.studyMode='single';state.lang=v;if(state.library.tab==='words'&&STUDY_RESOURCES_PREVIEW.books.find(b=>b.id===state.library.book)?.lang!==v)state.library.book=v==='en'?'cet4':'n2';scenario=state.scenarios[v];review=null;lessonId=null;chatError='';save();nav(route);return;}
 if(a==='start-review')return startReview();if(a==='end-review'){const back=review?.returnRoute;review=null;return back?nav(back):renderCatalog();}if(a==='reveal'){review.revealed=true;return renderReview();}
 if(a==='rate'){
  const id=review.ids[review.index];
  const day=Core.day();
  const progress={...state.progress,[id]:Core.schedule(state.progress[id],v)};
  const daily={...state.daily,[day]:(state.daily[day]||0)+1};
  if(!updateLearning({progress,daily}))return;
  stopAudio();
  review.index++;
  review.revealed=false;
  return renderReview();
 }
 if(a==='speak-word'||a==='speak-example'){const w=findReviewCard(v);if(w){const ex=a==='speak-example';playStudyAudio(ex?w.example:w.word,ex&&w.pair?w.to:w.lang);}return;}
 if(a==='word-detail')return wordDialog(v);if(a==='add-word')return addWordDialog();if(a==='close')return closeDialog();
 if(a==='delete-word')return confirmDialog('删除这个词条？','对应的复习进度也将删除。',()=>{
  if(tapeSaving||backupBusy)return toast('请等词卡或备份操作完成。');
  const media=TapeCards.mediaRefs({custom:state.custom.filter(w=>w.id===v)});
  const custom=state.custom.filter(w=>w.id!==v);
  const progress={...state.progress},saved={...state.saved},typingStats={...state.typingStats};
  delete progress[v];
  delete saved[v];
  delete typingStats['type-'+v];
  if(!updateLearning({custom,progress,saved,typingStats,syncDeleted:{...state.syncDeleted,[v]:Date.now()}}))return;
  if(media.length)releaseTapeMedia(media);
  review=null;
  render();
 });
 if(a==='generate')return generateDialog();
 if(a==='scenario'){if(v===scenario)return;const change=()=>{const lang=chatKey();if(!updateLearning({scenarios:{...state.scenarios,[lang]:v},chats:{...state.chats,[lang]:[]}}))return;scenario=v;chatError='';renderChat();};if(state.chats[chatKey()].length)return confirmDialog('开始新的情景？','当前语言的对话记录将清空；如需保留，可先到设置导出备份。',change);return change();}
 if(a==='start-chat')return sendChat(pairMode()?'Let’s practice this situation in English and Japanese.':state.lang==='en'?"Hi! Let's start this conversation.":'こんにちは。この場面で会話の練習をお願いします。');
 if(a==='retry-chat')return sendChat('',true);if(a==='record-chat')return listen('chat');if(a==='speak-message'){const m=state.chats[chatKey()][Number(v)];if(m)speak(m.content.split(/\n(?:提示|纠错|表現|修正)/)[0]);return;}
 if(a==='clear-chat')return confirmDialog('清空当前语言的对话？','另一种语言的对话和词卡进度会保留。',()=>{if(!updateLearning({chats:{...state.chats,[chatKey()]:[]}}))return;chatError='';renderChat();});
 if(a==='stop'){stopAudio();return;}
 if(a==='provider-add')return providerDialog();if(a==='provider-edit')return providerDialog(v);
 if(a==='provider-use'){const old=settings.active;settings.active=v;if(!saveSettings())settings.active=old;return renderSettings();}
 if(a==='provider-delete')return confirmDialog('删除这家 API 服务？','本机保存的此服务密钥也将删除。',()=>{const old=JSON.parse(JSON.stringify(settings));settings.providers=settings.providers.filter(p=>p.id!==v);if(settings.active===v)settings.active=settings.providers[0]?.id||'';if(!saveSettings())settings=old;renderSettings();});
 if(a==='provider-test'){
  const service=settings.providers.find(p=>p.id===v);
  if(!service)return;
  el.disabled=true;
  const sent=api([{role:'user',content:'Reply with only OK.'}],res=>{
   el.disabled=false;
   const target=$('#connection-status');
   const text=res.error?'连接失败：'+res.error:service.name+' 连接成功。';
   if(target)target.textContent=text;
   toast(text);
  },service);
  if(!sent)el.disabled=false;
  return;
 }
 if(a==='tts-settings'){if(native)Android.ttsSettings();else toast('请在安卓设备上配置语音。');return;}
 if(a==='export'||a==='export-json')return exportLearningBackup(a==='export-json');
 if(a==='import'){
  if(backupBusy||busy||generating)return toast('请等待当前操作完成后再导入备份。');
  if(native)Android.importBackup();else toast('请在 APK 中使用文件导入。');
  return;
 }
 if(a==='undo-learning-restore')return undoLearningRestore();
});
function useRestoredLearning(imported) {
 state=imported;
 unreadableLearning=null;
 learningReadFailed=false;
 resetStudyClock();
 stopAudio();
 applyTypingPreferences();
 scenario=state.scenarios[chatKey()];
 chatError='';
 review=null;
 lessonId=null;
 typingSession=null;
 reader=null;
 dailyScene=null;
 for(const key of Object.keys(chatDrafts))chatDrafts[key]='';
 lessonDrafts.clear();
 localDialogueDrafts.clear();
 leaveLessonRecording();
 recentTyping=false;
 bookSourceVisit=null;
 if(route==='reader')nav('words');
 else render();
}
window.NativeEvent=(name,value)=>{
 if(name==='themeCue'){PersonaUI.cueResult(value);return;}
 if(name==='rhineSearch'&&route==='rhine'&&!$('#modal').open){openMusicSearch();return;}
 if(name==='rhineSources' && route==='rhine' && !$('#modal').open){openRhineImports();return;}
 if(name==='rhineNow'){renderRhineIsland(value);return;}
 if(name==='rhineReturn'){nav('music');return;}
 if(name==='rhineSurfaceReady'){rhineSurfaceReady=true;document.querySelector('#rhine-panel')?.replaceChildren();return;}
 if(name==='rhineIslandHeight'){document.body.style.setProperty('--rhine-height',Number(value)+'px');return;}
 if(name==='rhineIsland'){rhineTrackActive=value==='on';syncRhineIsland();return;}
 if(name==='rhineUnavailable'&&route==='rhine'){
  nav('music',false,true);
  toast('唱片室暂未就绪，已打开本地播放器。');
  return;
 }
 if(['audioStarted','audioEnded','audioError'].includes(name)){handleAudioEvent(name,value);syncStudyClock();}
 if(name==='musicOnline'&&value?.type==='rhineResults')return musicResults(value);
 if(name==='musicOnline')return recordOnlineEvent(value);
 if(name==='phase6Result')return receivePhase6(value);
 if(name==='lanRoom')return receiveLanRoom(value);
 if(name==='lanArt'){recordOnline.art.add(value.id);if(route==='music'&&recordRoom.track===value.id)renderRecordStage();return;}
 if(['musicPlayback','musicCatalog','musicLyrics','musicNotice'].includes(name))return receiveRecordEvent(name,value);
 if(name==='notice')toast(value);
 if(name==='studyForeground')setStudyForeground(value==='true');
 if(name==='audioSuspended')stopStudyAudio();
 if(name==='lessonRecording'){if(!musicRecording(value))handleLessonRecording(value);syncStudyClock();}
 if(name==='coverPickResult'&&!receiveMusicCover(value)&&!readerAcceptCover(value))acceptNativeCover(value);
 if(name==='personalFile')receivePersonalFile(value);
 if(name==='musicTakeInfo')receiveMusicTakeInfo(value);
 if(name==='personalPlayback')receivePersonalPlayback(value);
 if(name==='gameResult')return window.receiveGameResult?.(value);
 if(name==='foodPack')return receiveFoodPack(value);
 if(name==='foodOnline')return window.receiveFoodOnline?.(value);
 if(name==='appUpdate')return receiveAppUpdate(value);
 if(name==='activityReference')return window.receiveActivityReference?.(value);
 if(name==='localBookImported')return receiveLocalBook(value);
 if(name==='onlineBook')return receiveOnlineBook(value);
 if(name==='onlineBookCatalog')return receiveOnlineBookCatalog(value);
 if(name==='onlineBookCatalogRefresh')return refreshSyncedCatalog();
 if(name==='onlineBookWords')return receiveOnlineBookWords(value);
 if(name==='userDictionaryList'||name==='userDictionaryLookup')return window.UserDictionaries.receive(value);
 if(name==='userDictionaryChanged')return window.UserDictionaries.changed(value);
 if(name==='api')return aiRequests.receive(value?.id,value);
 if(name==='recognition'){if(value.target.startsWith('local-chat:'))return acceptLocalRecognition(value.target,value.text);if(value.target.startsWith('shadow:')&&(route!=='listen'||lessonMode!=='shadow'||value.target!=='shadow:'+currentLessonDraftKey()))return toast('识别已结束，当前句已切换。');const el=value.target==='reader'?$('#reader-shadow-text'):value.target==='chat'?$('#chat-input'):$('#shadow-text');if(el){if(el.closest('details'))el.closest('details').open=true;el.value=value.text;el.dispatchEvent(new Event('input',{bubbles:true}));if(value.target==='reader'&&reader)reader.drafts[state.shadowLang]=value.text;el.focus();toast('识别完成，可以编辑文字。');}else toast('识别已结束，请回到对应练习重新输入。');}
 if(name==='novelResult')return receiveNovelResult(value);
 if(name==='theaterState')return receiveTheaterState(value);
 if(name==='theaterResult')return receiveTheaterResult(value);
 if(name==='tapeMedia')return tapeMediaEvent(value);
 if(name==='tapeBackup')return previewLearningBackup(value.raw,value);
 if(name==='import')return previewLearningBackup(value);
};
window.appBack=()=>{
 if(MysteryUI.back())return true;
 if($('#modal').open)return closeDialog();
 if(window.closeRhineTools?.())return true;
 if(route==='books'){
   if(bookShelfTab!=='sources'&&shelfSearch){
     clearShelfSearch();return true;
   }
 }
 if(collapseLessonPlayer())return true;if(window.BookReader?.back())return;if(route==='books'&&bookShelfTab==='sources'){if(!sourceBack())selectBookShelf('shelf');return;}if(route==='reader')return closeReader();if(route==='cover')return closeCoverEditor();if(route==='settings'&&window.backSourceHub?.())return true;if(route==='settings'){nav(settingsOrigin,true);window.scrollTo(0,settingsScroll);return;}if(route==='theater'&&backTheater())return;if(route===personalRoute)return backPersonalListening();if(route==='music'&&recordRoom.mode!=='library')return recordMode(['lyrics','focus','practicePlay'].includes(recordRoom.mode)?'play':'library');if(route==='skill-review'||route==='accent')return closePracticeDetail();if(route==='training'&&trainingSelected)return closeTrainingDetail();if(route==='words'&&review){const back=review.returnRoute||'words';review=null;return nav(back);}if(route==='words'&&!catalogOverview)return showLibraryOverview();if(route==='listen'){if(lessonId)return closeLesson();if(lessonHubFromLibrary)return nav('words');}if(dailyScene&&route==='home'){dailyScene=null;return nav('home');}if(route==='training')return nav(trainingReturnRoute);if(route==='lookup'||route==='typing'){const back=returnRoutes[route],position=returnScrolls[route];nav(back,true);window.scrollTo(0,position);return;}if(route!=='home')return nav('home');if(native)Android.minimize();};
let backdropDown=false;const outsideModal=e=>{const b=$('#modal').getBoundingClientRect();return e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom;};$('#modal').addEventListener('pointerdown',e=>{backdropDown=e.target===$('#modal')&&outsideModal(e);});$('#modal').addEventListener('click',e=>{if(backdropDown&&e.target===$('#modal')&&outsideModal(e))closeDialog();backdropDown=false;});$('#modal').addEventListener('cancel',e=>{e.preventDefault();closeDialog();});
render();initStudyLog();startCloudAccountSync();startAppUpdates();
window.addEventListener('resize',syncLessonPlayer);
window.addEventListener('resize',layoutTheater);
window.addEventListener('scroll',layoutTheater,{passive:true});
if(pendingMigration){
 const migration=pendingMigration;
 pendingMigration=null;
 void Migrations.persist({...migration,read:()=>localStorage.getItem(learningKey),
  backup:saveLearningRecovery,write:()=>save()})
  .catch(()=>toast('未能保留旧版迁移备份。请导出学习数据后再升级。'));
}
if(storageWarning)toast(storageWarning);
