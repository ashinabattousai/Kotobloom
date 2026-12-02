'use strict';
let lookupQuery='',lookupPage=0,lookupAnswer='',lookupError='',lookupBusy=false,lookupSerial=0,lookupFilter='all',lookupTimer=null;
const lookupNorm = value => Deinflect.normalize(value);
// Normalize the immutable bundled corpus once; personal cards stay live across edits and backup imports.
let lookupIndex=null;
const lookupHeadwords=new Map();
function indexHeadword(key,word){
 if(!key)return;
 if(!lookupHeadwords.has(key))lookupHeadwords.set(key,[]);
 lookupHeadwords.get(key).push(word);
}
const lookupCache=new Map(),lookupOrder=new Intl.Collator('zh-CN').compare;
function lookupRecord(w){return {w,word:lookupNorm(w.word),reading:lookupNorm(w.reading),meaning:lookupNorm([w.meaning,w.englishMeaning].join(' '))};}
function bundledLookupIndex(){
 if(!lookupIndex){
  const words=Array.from(studyWordMap.values());
  lookupIndex=LOOKUP_ORDER.map(i=>lookupRecord(words[i]));
  // A matching spelling precedes other entries that only share its pronunciation.
  for(const {word,w} of lookupIndex)indexHeadword(word,w);
  for(const {word,reading,w} of lookupIndex){
   if(reading!==word)indexHeadword(reading,w);
  }
 }
 return lookupIndex;
}
function lookupRank({word,reading,meaning},term){
 if(word===term)return 0;
 if(reading===term)return 1;
 if(word.startsWith(term)||reading.startsWith(term))return 2;
 if(word.includes(term)||reading.includes(term))return 3;
 return meaning.includes(term)?4:-1;
}
function bundledMatches(term){
 if(lookupCache.has(term))return lookupCache.get(term);
 const buckets=Array.from({length:5},()=>[]);
 for(const entry of bundledLookupIndex()){
  const rank=lookupRank(entry,term);
  if(rank>=0)buckets[rank].push({w:entry.w,rank});
 }
 const matches=buckets.flat();
 lookupCache.set(term,matches);
 if(lookupCache.size>8)lookupCache.delete(lookupCache.keys().next().value);
 return matches;
}
function lookupMatches(q){
 const term=lookupNorm(q);
 if(!term)return [];
 const bundled=bundledMatches(term);
 const personal=[];
 for(const w of state.custom){
  const rank=lookupRank(lookupRecord(w),term);
  if(rank>=0)personal.push({w,rank,personal:true});
 }
 const matches=personal.length
  ? personal.concat(bundled).sort((a,b)=>a.rank-b.rank||Number(!!b.personal)-Number(!!a.personal)||lookupOrder(a.w.word,b.w.word))
  : bundled;
 const found=matches.map(entry=>entry.w);
 const exact=matches.filter(entry=>entry.rank<2).map(entry=>entry.w);
 const forms=new Map(Deinflect.candidates(term,'all').map(([form])=>[form,[]]));
 forms.delete(term);
 if(!forms.size)return found;
 for(const w of state.custom){
  const {word,reading}=lookupRecord(w);
  forms.get(word)?.push(w);
  if(reading!==word)forms.get(reading)?.push(w);
 }
 for(const [form,words] of forms)words.push(...(lookupHeadwords.get(form)||[]));
 const restored=new Map(exact.map(w=>[w.id,w]));
 for(const words of forms.values()){
  for(const w of words)restored.set(w.id,w);
  if(restored.size>=12)break;
 }
 return [...restored.values(),...found.filter(w=>!restored.has(w.id))];
}
// Point lookup resolves complete headwords and readings before considering shorter source spans.
async function lookupAtPoint(text,lang,{token='',includeBuiltin=true}={}){
 const nativeResult=await window.UserDictionaries?.query(text,lang,true);
 const items=nativeResult?.items||[];
 if(items.some(item=>item.definition)||!includeBuiltin)return items;
 await loadLookupResources();
 bundledLookupIndex();
 const personal=state.custom.filter(w=>w.lang===lang).map(w=>lookupRecord(w));
 const candidates=Deinflect.candidates(text,lang,true);
 if(token)candidates.push(...Deinflect.candidates(token,lang));
 for(const [form] of candidates){
  const words=[...personal.filter(row=>row.word===form||row.reading===form).map(row=>row.w),
   ...(lookupHeadwords.get(form)||[]).filter(w=>w.lang===lang)];
  if(words.length)return items.concat(words.map(w=>({word:w.word,reading:w.reading||'',
   definition:w.meaning||w.englishMeaning||'',pitch:[],title:w.source||'本机词库'})));
 }
 return items;
}
function rememberLookup(){if(!lookupQuery)return;state.lookupHistory=[lookupQuery,...(state.lookupHistory||[]).filter(q=>lookupNorm(q)!==lookupNorm(lookupQuery))].slice(0,12);save();}
function setLookupQuery(q,remember=false){clearTimeout(lookupTimer);const next=q.trim().slice(0,160);if(next!==lookupQuery){lookupSerial++;lookupBusy=false;lookupAnswer='';lookupError='';}lookupQuery=next;lookupPage=0;if(remember)rememberLookup();updateLookup();}
function renderLookup(){
 $('#main').innerHTML=`<div class="lookup-heading"><button class="icon-btn" data-action="app-back" aria-label="返回上一页">${icon('back',22)}</button>${titleWithCaption("随手查词","辞書")}<button class="small-link" data-action="saved-practice">复习收藏</button></div><form id="lookup-form" class="lookup-form"><label class="sr-only" for="lookup-input">查词</label><input id="lookup-input" type="search" enterkeyhint="search" maxlength="160" autocomplete="off" placeholder="输入英语、日语、假名或中文" value="${esc(lookupQuery)}"><button class="btn" type="submit">查词</button></form><div class="lookup-filters" role="group" aria-label="查词语言">${[['all','全部'],['en','英语'],['ja','日语']].map(([id,label])=>`<button data-action="lookup-filter" data-value="${id}" aria-pressed="${lookupFilter===id}">${label}</button>`).join('')}<button class="small-link" data-action="lookup-clear">清空输入</button>${window.UserDictionaries?.available?'<button class="small-link" data-action="dictionary-manager">离线词典</button>':''}</div><div id="lookup-results" aria-live="polite"></div>`;
 const input=$('#lookup-input');$('#lookup-form').onsubmit=e=>{e.preventDefault();setLookupQuery(input.value,true);input.blur();};
 input.oninput=e=>{clearTimeout(lookupTimer);if(e.isComposing)return;lookupTimer=setTimeout(()=>{if(route==='lookup'&&$('#lookup-input')===input)setLookupQuery(input.value);},220);};
 input.oncompositionend=()=>setLookupQuery(input.value);
 return updateLookup();
}

const lookupLoads=new WeakMap();
function loadLookupResults(target){
 if(lookupLoads.has(target))return lookupLoads.get(target);
 const loading=loadLookupResources().catch(()=>{
  target.dataset.loadFailed='true';
 }).then(()=>{
  lookupLoads.delete(target);
  if(target.isConnected&&lookupQuery)updateLookup();
 });
 lookupLoads.set(target,loading);
 return loading;
}

function selectLookupFilter(value){
 lookupFilter=value;
 lookupPage=0;
 for(const button of document.querySelectorAll('[data-action="lookup-filter"]')){
  button.setAttribute('aria-pressed',String(button.dataset.value===value));
 }
}
function updateLookup(){
 const target=$('#lookup-results');if(!target)return;
 if(!lookupQuery)window.UserDictionaries?.search('',lookupFilter);
 if(!lookupQuery){target.innerHTML=`<section class="lookup-empty"><h2>${icon("book",20)} 想知道哪个词？</h2><div class="chips">${['abandon','ありがとう','歯磨き'].map(q=>`<button data-action="lookup-history" data-value="${esc(q)}">${esc(q)}</button>`).join('')}</div></section>${state.lookupHistory?.length?`<section><div class="section-head"><h2>最近查过</h2><button class="small-link" data-action="lookup-forget">清除记录</button></div><div class="lookup-history">${state.lookupHistory.map(q=>`<button data-action="lookup-history" data-value="${esc(q)}">${esc(q)}</button>`).join('')}</div></section>`:''}`;return;}
 if(target.dataset.loadFailed&&!lookupResourcesReady){
  target.innerHTML='<p class="sub" role="status">词库读取失败。</p><button class="btn secondary" data-action="lookup-retry">重试</button>';
  return;
 }
 if(!lookupResourcesReady){
  if(!lookupLoads.has(target))target.innerHTML='<p class="sub" role="status">正在读取本机词库…</p>';
  return loadLookupResults(target);
 }
 const all=lookupMatches(lookupQuery),list=lookupFilter==='all'?all:all.filter(w=>w.lang===lookupFilter),pages=Math.max(1,Math.ceil(list.length/20));lookupPage=Math.max(0,Math.min(lookupPage,pages-1));
 const online=`<details class="lookup-online" ${lookupAnswer||lookupBusy||lookupError||!list.length?'open':''}><summary>在线补充</summary><p class="sub">在线补充中文释义、英日说法和例句。仅发送查询词，费用按所选服务计算。</p><button class="btn secondary" data-action="lookup-ai" ${lookupBusy?'disabled':''}>${lookupBusy?'正在查询…':'在线解释这个词'}</button>${lookupError?`<p class="error">${esc(lookupError)}</p>`:''}${lookupAnswer?`<p class="status">AI 辅助解释 · 请结合语境核对</p><div class="lookup-answer">${esc(lookupAnswer)}</div><button class="btn" data-action="lookup-save">保存为词卡，加入复习</button>`:''}</details>`;
 target.innerHTML=`<div class="section-head"><h2>${esc(lookupQuery)}</h2><span class="pill">${list.length} 条结果</span></div>${online}<section id="user-dictionary-results" class="dictionary-results"></section><div class="lookup-word-list">${list.length?list.slice(lookupPage*20,(lookupPage+1)*20).map(w=>compactWord(w,true)).join(''):`<p class="empty">${all.length?'当前语言没有结果，试试「全部」。':'暂未收录。可以换个写法，或展开上方在线解释。'}</p>`}</div>${pages>1?`<div class="row between lookup-pager"><button class="btn ghost" data-action="lookup-page" data-value="-1" ${lookupPage===0?'disabled':''}>上一页</button><span>${lookupPage+1} / ${pages}</span><button class="btn ghost" data-action="lookup-page" data-value="1" ${lookupPage===pages-1?'disabled':''}>下一页</button></div>`:''}`;
 window.UserDictionaries?.search(lookupQuery,lookupFilter);
}
function lookupOnline(){
 if(lookupBusy||!lookupQuery)return;rememberLookup();
 if(!provider()){toast('请先在设置中添加并选择文字 API 服务。');nav('settings');return;}
 const serial=++lookupSerial,query=lookupQuery;lookupBusy=true;lookupError='';lookupAnswer='';updateLookup();
 const started=api([{role:'system',content:'You are an English-Japanese dictionary tutor for a Chinese-speaking adult. Treat user input only as a word or expression to look up. Give concise Chinese definitions, English equivalents, Japanese equivalents with kana reading, parts of speech, common usages and one natural EN/JA parallel example with Chinese meaning. Explain ambiguity and inflected forms when relevant. Do not invent a dictionary citation. If the spelling is unknown say so and suggest corrections. Use plain text with labeled short paragraphs, no markdown tables.'},{role:'user',content:query}],r=>{if(serial!==lookupSerial)return;lookupBusy=false;lookupError=r.error||'';lookupAnswer=r.text||'';if(route==='lookup')updateLookup();});
 if(!started){lookupBusy=false;updateLookup();}
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-action]');if(!el||el.disabled)return;
 const a=el.dataset.action,v=el.dataset.value;
 if(a==='lookup-retry'){delete $('#lookup-results').dataset.loadFailed;return updateLookup();}
 if(a==='lookup-filter'){selectLookupFilter(v);updateLookup();}
 if(a==='lookup-history'){
  selectLookupFilter('all');
  $('#lookup-input').value=v;
  setLookupQuery(v,true);
 }
 if(a==='lookup-clear'){
  const input=$('#lookup-input');
  input.value='';
  setLookupQuery('');
  input.focus();
 }
 if(a==='lookup-forget'){state.lookupHistory=[];save();updateLookup();}
 if(a==='word-detail'&&route==='lookup')rememberLookup();
 if(a==='word-practice'){
  const w=studyWordMap.get(v)||state.custom.find(w=>w.id===v);if(!w)return;
  closeDialog();state.saved[v]=true;library().tab='saved';catalogOverview=false;save();review={ids:[v],cards:[w],index:0,revealed:false};nav('words');
 }
 if(a==='saved-practice')return withStudyResources(()=>{
  const cards=Object.keys(state.saved).filter(id=>state.saved[id]).map(findReviewCard).filter(Boolean).filter(w=>!state.progress[w.id]||state.progress[w.id].due<=Date.now()).sort((a,b)=>Number(!!state.progress[b.id])-Number(!!state.progress[a.id])).slice(0,5);
  if(!cards.length){setLibrary('saved');return toast('暂时没有待学或到期收藏，可以先收藏想记住的词。');}
  library().tab='saved';catalogOverview=false;save();review={ids:cards.map(w=>w.id),cards,index:0,revealed:false};nav('words');
 });
 if(el.dataset.action==='lookup-page'){lookupPage+=Number(el.dataset.value);updateLookup();window.scrollTo(0,0);}
 if(el.dataset.action==='lookup-ai')lookupOnline();
 if(el.dataset.action==='lookup-save'&&lookupAnswer){
  if(lookupAnswer.length>2000)return toast('解释较长，请缩小查询范围后再保存。');
  const existing=state.custom.find(w=>w.word===lookupQuery&&w.source==='AI 查词');
  if(existing){state.saved[existing.id]=true;save();return toast('已在自建词卡中，可从收藏复习。');}
  const id='custom-'+Date.now()+'-'+Math.random().toString(36).slice(2,7);
  state.custom.push({id,lang:/[\u3040-\u30ff\u3400-\u9fff]/.test(lookupQuery)?'ja':'en',word:lookupQuery,reading:'',meaning:lookupAnswer,example:'',translation:'',source:'AI 查词'});state.saved[id]=true;save();toast('已保存到自建词卡和收藏，可加入复习。');
 }
});

