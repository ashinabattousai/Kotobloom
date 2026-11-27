'use strict';
let typingSession=null,typingDraft='',typingMode='recall',typingKind='sentence',typingSize=10,typingShow=false,typingResult='',typingSentenceSet='daily';
let recentTyping = false;
let typingSetupOpen = false;
let typingSetupVersion = 0;
const typingModeNames = {recall:'复原参考表达',copy:'跟打',dictation:'听写',open:'开放翻译'};

function applyTypingPreferences() {
  typingSetupVersion++;
  const prefs = state.typingPrefs;
  typingKind = prefs?.kind || 'sentence';
  typingMode = prefs?.mode || 'recall';
  typingSize = prefs?.size || 10;
  typingSentenceSet = prefs?.sentenceSet || 'daily';
  typingSetupOpen = false;
}

function saveTypingPreferences() {
  typingSetupVersion++;
  state.typingPrefs = {kind:typingKind,mode:typingMode,size:typingSize,sentenceSet:typingSentenceSet};
  save();
}

function typingSetupSummary() {
  const label = typingKind==='sentence'
    ? (typingSentenceSet==='daily'?'日常短句':'长句精读')+' · '+langName()
    : typingKind==='word'
      ? libraryBooks().find(book=>book.id===library().book)?.name || (library().book==='custom'?'我的自建词卡':'原版精选词卡')
      : typingKind==='saved'?'收藏词':'错词重练';
  return label+' · '+typingModeNames[typingMode]+' · '+typingSize+' 项';
}
function quickTypingLanguage() {
  return pairMode() ? (state.pairDirection === 'ja-en' ? 'en' : 'ja') : state.lang;
}
function quickTypingItems() {
  return DAILY_PHRASES.map(phrase => {
    const item = typingSentenceItem(phrase,quickTypingLanguage());
    if (pairMode()) { item.meaning = item.promptSource.alternate; item.meaningLanguage=item.lang==='ja'?'en':'ja'; }
    return item;
  });
}
function leastPracticedFirst(a,b) {
  return (state.typingStats[typingKey(a)]?.attempts||0)-(state.typingStats[typingKey(b)]?.attempts||0);
}
function typingKey(w){return 'type-'+w.id;}
function typingSentenceSource(id){return sentenceMap.get(id)||DAILY_PHRASES.find(p=>p.id===id);}
function typingSentenceItem(s,lang=state.lang){
 const alternate=s[lang==='en'?'ja':'en'];
 return {id:'sentence-'+lang+'-'+s.id,lang,word:s[lang],meaning:state.showChinese&&s.zh?s.zh:alternate,
  promptSource:{zh:s.zh||alternate,alternate},reading:lang==='ja'?s.reading||'':''};
}
function typingWorkDeck(){
 return typingKind==='word'&&['work-ja','work-en'].includes(library().book);
}
function typingItems(){
 if(typingKind==='sentence')return (typingSentenceSet==='daily'?DAILY_PHRASES:SENTENCES.filter(s=>s.annotated)).map(s=>typingSentenceItem(s));
 if(typingKind==='mistakes')return Object.entries(state.typingStats).filter(([,s])=>s.wrong).map(([id])=>{id=id.replace(/^type-/,'');if(id.startsWith('sentence-')){const m=id.match(/^sentence-(en|ja)-(.+)$/),s=m&&typingSentenceSource(m[2]);return s?typingSentenceItem(s,m[1]):null;}return studyWordMap.get(id)||state.custom.find(w=>w.id===id);}).filter(Boolean);
 if(typingKind==='saved')return Object.keys(state.saved).filter(id=>state.saved[id]).map(id=>studyWordMap.get(id)||state.custom.find(w=>w.id===id)).filter(Boolean);
 if(library().book==='custom')return state.custom.filter(w=>w.lang===state.lang);
 if(typingWorkDeck())return WORK_WORDS.filter(w=>w.lang===library().book.slice(-2));
 if(library().book==='core')return WORDS.filter(w=>w.lang===state.lang);
 const b=BOOKS.find(b=>b.id===library().book)||BOOKS[0];return b.ids.map(id=>studyWordMap.get(id));
}
function typingNormalize(s){return String(s).normalize('NFKC').trim().replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/\s+/g,' ').toLocaleLowerCase();}
function startTyping(source=null,quick=false){const selfAssessed=typingKind==='sentence'&&typingMode==='open';const items=(source||typingItems()).sort(leastPracticedFirst).slice(0,typingSize);if(!items.length)return toast('这里还没有词，先收藏词条或完成一组练习。');recentTyping=true;typingSession={items,quick,selfAssessed,index:0,correct:0,errors:0,started:Date.now(),checked:false,assisted:false,results:[],feedbackFresh:false,finishFresh:false};typingDraft='';typingShow=false;typingResult='';renderTyping();window.scrollTo(0,0);}
function focusTypingInput(){(document.querySelector('[data-slot]')||$('#typing-input'))?.focus({preventScroll:true});}
function syncTypingContext(){
 const tools=$('.header-tools'),switcher=$('#header .switch');if(!tools||!switcher)return;
 const w=route==='typing'&&typingSession?.items[typingSession.index];let label=tools.querySelector('.practice-context');
 if(!label){label=document.createElement('span');label.className='practice-context';tools.append(label);}
 switcher.hidden=!!w;label.hidden=!w;if(w)label.textContent=(w.lang==='en'?'英语':'日语')+' · '+typingModeNames[typingMode];
}
function renderTyping(){
 syncTypingContext();const session=typingSession;
 if(!session){if(typingKind!=='sentence'&&typingMode==='open')typingMode='recall';const mistakes=Object.values(state.typingStats).filter(s=>s.wrong).length;
 $('#main').innerHTML=`<div class="practice-heading"><button class="icon-btn" data-action="app-back" aria-label="返回上一页">${icon('back',22)}</button><div><h1 class="page-title">拼写与翻译</h1></div></div><section class="card typing-setup"><div class="typing-preview tape-washi"><span class="sticker">練習</span><p lang="${state.lang}">${esc(DAILY_PHRASES[0][state.lang])}</p><span aria-hidden="true">＿＿　＿＿　＿＿</span>${cassetteArt()}</div><div class="typing-launch"><p id="typing-setup-summary">${esc(typingSetupSummary())}</p>
 <button class="btn" data-action="typing-start">开始练习 ${icon('arrow',18)}</button></div>
 <details class="typing-config" ${typingSetupOpen?'open':''}><summary>更改练习设置</summary><div class="typing-setup-grid"><div class="typing-field wide"><label for="typing-kind">练什么</label><select id="typing-kind">${[['sentence','句子翻译'],['word','当前词库'],['saved','收藏词'],['mistakes',`错词重练（${mistakes}）`]].map(([v,l])=>`<option value="${v}" ${typingKind===v?'selected':''}>${l}</option>`).join('')}</select></div>${typingKind==='sentence'?`<div class="typing-field wide"><label for="typing-sentence-set">句子内容</label><select id="typing-sentence-set"><option value="daily" ${typingSentenceSet==='daily'?'selected':''}>日常短句 · ${DAILY_PHRASES.length} 句</option><option value="annotated" ${typingSentenceSet==='annotated'?'selected':''}>长句精读 · ${STUDY_RESOURCES_PREVIEW.library.annotatedPairs} 句</option></select></div><div class="typing-field"><label for="typing-language">练习语言</label><select id="typing-language"><option value="en" ${state.lang==='en'?'selected':''}>英语</option><option value="ja" ${state.lang==='ja'?'selected':''}>日语</option></select></div>`:typingKind==='word'?`<div class="typing-field wide"><label for="typing-book">选择词库</label><select id="typing-book">${libraryBooks().map(b=>`<option value="${b.id}" ${library().book===b.id?'selected':''}>${esc(b.name)} · ${b.ids?.length??b.count} 词</option>`).join('')}<option value="core" ${library().book==='core'?'selected':''}>原版精选词卡 · ${langName()}</option><option value="custom" ${library().book==='custom'?'selected':''}>我的自建词卡 · ${langName()}</option></select></div>`:''}<div class="typing-field ${typingKind==='sentence'?'':'wide'}"><label for="typing-size">每组数量</label><select id="typing-size">${[5,10,20].map(n=>`<option value="${n}" ${typingSize===n?'selected':''}>${n} 项</option>`).join('')}</select></div><div class="typing-field wide"><label for="typing-mode">怎么练</label><select id="typing-mode"><option value="recall" ${typingMode==='recall'?'selected':''}>复原参考表达 · 按参考答案核对</option>
 ${typingKind==='sentence'?`<option value="open" ${typingMode==='open'?'selected':''}>开放翻译 · 对照后自行评估</option>`:''}<option value="copy" ${typingMode==='copy'?'selected':''}>跟打 · 看着原文输入</option><option value="dictation" ${typingMode==='dictation'?'selected':''}>听写 · 听发音后输入</option></select></div></div></details></section>`;
 const config = $('.typing-config');
 config.ontoggle = ()=>{if(config.isConnected)typingSetupOpen=config.open;};
 const refreshSummary = ()=>{$('#typing-setup-summary').textContent=typingSetupSummary();saveTypingPreferences();};
 $('#typing-kind').onchange=e=>{typingSetupOpen=config.open;typingKind=e.target.value;if(typingKind!=='sentence'&&typingMode==='open')typingMode='recall';saveTypingPreferences();renderTyping();};
 if($('#typing-sentence-set'))$('#typing-sentence-set').onchange=e=>{typingSentenceSet=e.target.value;refreshSummary();};
 if($('#typing-book'))$('#typing-book').onchange=e=>{typingSetupOpen=config.open;library().book=e.target.value;const book=libraryBooks().find(b=>b.id===e.target.value);if(book){state.lang=book.lang;state.studyMode='single';}saveTypingPreferences();render();};
 if($('#typing-language'))$('#typing-language').onchange=e=>{typingSetupOpen=config.open;state.lang=e.target.value;state.studyMode='single';saveTypingPreferences();render();};
 $('#typing-mode').onchange=e=>{typingMode=e.target.value;refreshSummary();};
 $('#typing-size').onchange=e=>{typingSize=Number(e.target.value);refreshSummary();};return;
 }
 const w=session.items[session.index];if(!w)return renderTypingFinish(session);
 if(session.selfAssessed)return renderOpenTranslation(session,w);
 const fresh=session.feedbackFresh===true;session.feedbackFresh=false;
 const slots=typingUsesSlots(w),revealed=typingMode==='copy'||typingShow||session.checked;
 const prompt=slots?(typingMode==='dictation'&&!revealed?'':`<h1 class="translation-prompt">${esc(w.meaning)}</h1>${revealed&&!session.checked?`<p class="typing-reference" lang="en">${esc(w.word)}</p>`:''}`):(revealed?`<h1 lang="${w.lang}">${esc(w.word)}</h1>${w.reading?`<p class="sub">${esc(w.reading)}</p>`:''}`:typingMode==='dictation'?'':`<h1 class="translation-prompt">${esc(w.meaning)}</h1>`);
 $('#main').innerHTML=`<div class="row between"><button class="small-link" data-action="typing-exit">结束这组</button><span>${session.index+1} / ${session.items.length}</span></div><div class="progress typing-progress" role="progressbar" aria-label="本组完成进度" aria-valuemin="0" aria-valuemax="${session.items.length}" aria-valuenow="${session.index+(session.checked?1:0)}"><i style="width:${(session.index+(session.checked?1:0))/session.items.length*100}%"></i></div><section class="card typing-card ${slots?'sentence-stage':''} ${fresh&&typingResult!=='答对了。'?'is-feedback-fresh':''}">${prompt}${!slots&&(typingMode!=='dictation'&&(typingMode!=='recall'||revealed)||typingShow||session.checked)?`<p class="typing-meaning">${esc(w.meaning)}</p>`:''}<form id="typing-form">${slots?typingSlotHTML(w):`<label for="typing-input">${session.checked?'这次输入':'输入表达'}</label><textarea id="typing-input" rows="3" maxlength="2000" lang="${w.lang}" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" ${session.checked?'readonly':''}>${esc(typingDraft)}</textarea>`}<div class="row wrap typing-tools"><button class="btn secondary" type="button" data-action="typing-play">${icon('sound',18)} 听发音</button><button class="btn ghost" type="button" data-action="typing-hint" ${session.checked?'hidden':''}>${typingShow?'收起提示':'看答案提示'}</button></div>${typingResult?typingFeedbackHTML(w,fresh):''}<button class="btn full" type="submit">${session.checked?(session.index===session.items.length-1?'查看本组结果':'下一项'):'核对答案'}${session.checked?icon('arrow',18):''}</button>${slots&&session.checked?typingExplanation(w):''}</form></section>`;
 const input=$('#typing-input');if(input)input.oninput=e=>typingDraft=e.target.value;else bindTypingSlots(w);
 $('#typing-form').onsubmit=e=>{e.preventDefault();if(!session.checked){if(!typingDraft.trim())return toast('先输入答案。');const correct=typingAnswer(typingDraft,w)===typingAnswer(w.word,w)&&!session.assisted;session.checked=true;session.feedbackFresh=true;session.results.push({id:w.id,correct,assisted:session.assisted});const key=typingKey(w),old=state.typingStats[key]||{attempts:0,errors:0};state.typingStats[key]={attempts:old.attempts+1,errors:old.errors+(correct?0:1),wrong:!correct};if(correct)session.correct++;else session.errors++;typingResult=correct?'答对了。':session.assisted?'已看提示 · 待重练':'与参考表达不同 · 待重练';activity();save();renderTyping();$('#typing-form > button[type=submit]')?.focus({preventScroll:true});}else{session.index++;session.finishFresh=session.index===session.items.length;if(session.finishFresh)session.finishedAt=Date.now();session.slots=null;session.checked=false;session.assisted=false;typingDraft='';typingShow=false;typingResult='';stopAudio();renderTyping();window.scrollTo(0,0);focusTypingInput();}};
 $('#typing-form > button[type=submit]').onkeydown=e=>{if(e.key==='Enter'&&e.repeat)e.preventDefault();};
 if(input)input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();if(!e.repeat)$('#typing-form').requestSubmit();}};
}
document.addEventListener('click',e=>{const el=e.target.closest('[data-action]');if(!el||el.disabled)return;const a=el.dataset.action;
 if(a==='typing-quick-start'){
   recentTyping=true;
   if(typingSession?.items[typingSession.index]){nav('typing');focusTypingInput();return;}
   typingSession=null;typingKind='sentence';typingSentenceSet='daily';typingMode='recall';
   nav('typing');startTyping(quickTypingItems(),true);focusTypingInput();
 }
 if(a==='typing-start'){
  typingSetupOpen=false;
  const version=++typingSetupVersion;
  const begin=()=>{if(version===typingSetupVersion){startTyping();focusTypingInput();}};
  if(studyResourcesReady||typingKind==='sentence'&&typingSentenceSet==='daily'||typingWorkDeck()&&workResourcesReady||
    typingKind==='word'&&vocabularyReady)return begin();
  if(typingWorkDeck())return afterResources(loadWorkResources,begin,'工作词库读取失败，请重试。');
  el.disabled=true;
  const load=typingKind==='word'?loadStudyVocabulary:loadStudyResources;
  return afterResources(load,begin,'练习资料读取失败，请重试。').finally(()=>{if(el.isConnected)el.disabled=false;});
 }
 if(a==='typing-exit'){stopAudio();if(typingSession?.quick)applyTypingPreferences();typingSession=null;recentTyping=false;renderTyping();}
 if(a==='typing-retry'){const items=typingMissed(typingSession);if(!items.length)return;stopAudio();if(!typingSession.selfAssessed)typingKind='mistakes';startTyping(items);focusTypingInput();}
 if(a==='typing-again'){
   stopAudio();
   const previous=typingSession;
   const remaining=previous?.selfAssessed?typingItems().filter(item=>!previous.items.some(old=>old.id===item.id)):null;
   startTyping(previous?.quick?quickTypingItems():remaining?.length?remaining:null,previous?.quick);
   focusTypingInput();
 }
 if(a==='typing-play'){const w=typingSession?.items[typingSession.index];if(w)playStudyAudio(w.word,w.lang,state.playbackSpeed);}
 if(a==='typing-hint'){if($('#typing-input'))typingDraft=$('#typing-input').value;typingShow=!typingShow;if(typingShow)typingSession.assisted=true;renderTyping();}
});
function typingUsesSlots(w){return w.lang==='en'&&w.id.startsWith('sentence-');}
function typingTokens(text){return String(text).trim().split(/\s+/).filter(Boolean);}
function typingLexemes(text){return typingTokens(text).map(token=>{const before=token.match(/^[“"(\[]*/)[0],after=token.slice(before.length).match(/[.,!?;:”")\]]*$/)[0];const word=token.slice(before.length,after?token.length-after.length:undefined);return {before,word:/[a-z0-9]/i.test(word)?word:'',after:/[a-z0-9]/i.test(word)?after:word+after};});}
function typingSlotWords(w){return typingLexemes(w.word).filter(x=>x.word).map(x=>x.word);}
function typingAnswer(text,w){const value=typingNormalize(text);return typingUsesSlots(w)?typingLexemes(value).filter(x=>x.word).map(x=>x.word).join(' '):value;}
function typingSlotState(value,word,w){const actual=typingAnswer(value,w),expected=typingAnswer(word,w);return actual===expected?'correct':!typingSession.checked&&(!actual||expected.startsWith(actual))?'pending':'wrong';}
function typingSlotHTML(w){
 const words=typingSlotWords(w),draft=typingSession.slots||typingTokens(typingDraft);let i=0;
 return `<p class="slot-instruction" id="slot-instruction">${words.length} 个单词 · 空格换词 · 回车核对</p><div class="word-slots" role="group" aria-label="逐词翻译" aria-describedby="slot-instruction">${typingLexemes(w.word).map(({before,word,after})=>{if(!word)return `<span class="slot-punctuation" aria-hidden="true">${esc(before+after)}</span>`;const index=i++,value=draft[index]||'',checked=typingSession.checked,status=typingSlotState(value,word,w),match=status==='correct';return `<div class="slot-unit">${before?`<span class="slot-punctuation" aria-hidden="true">${esc(before)}</span>`:''}<div class="word-slot slot-${status}"><input lang="en" data-slot="${index}" aria-label="第 ${index+1} 个单词${status==='wrong'?'，与参考不同':match?'，已匹配':''}" aria-invalid="${status==='wrong'}" ${checked?'readonly':''} value="${esc(value)}" style="width:${Math.min(18,Math.max(3,word.length+.8))}ch" maxlength="100" lang="en" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" enterkeyhint="${index===words.length-1?'done':'next'}">${checked&&!match?`<span class="slot-reference">参考：${esc(word)}</span>`:''}</div>${after?`<span class="slot-punctuation" aria-hidden="true">${esc(after)}</span>`:''}</div>`;}).join('')}</div><p id="slot-feedback" class="slot-feedback" role="status" aria-live="polite" aria-atomic="true"></p>`;
}
function bindTypingSlots(w){
 const inputs=[...document.querySelectorAll('[data-slot]')],words=typingSlotWords(w);
 const sync=(acknowledge=true)=>{const newlyCorrect=[];let matched=0,wrong=0;inputs.forEach((input,i)=>{const lexeme=typingLexemes(input.value);if(lexeme.length===1&&lexeme[0].word&&(lexeme[0].before||lexeme[0].after))input.value=lexeme[0].word;const status=typingSlotState(input.value,words[i],w);if(status==='correct'&&!input.parentElement.classList.contains('slot-correct'))newlyCorrect.push(input.parentElement);if(status!=='correct')input.parentElement.classList.remove('slot-ack');input.style.width=Math.min(18,Math.max(3,words[i].length+.8,input.value.length+.8))+'ch';input.parentElement.classList.remove('slot-correct','slot-wrong','slot-pending');input.parentElement.classList.add('slot-'+status);input.setAttribute('aria-invalid',String(status==='wrong'));input.setAttribute('aria-label',`第 ${i+1} 个单词${status==='wrong'?'，与参考不同':status==='correct'?'，已匹配':''}`);if(status==='correct')matched++;if(status==='wrong')wrong++;});typingSession.slots=inputs.map(x=>x.value);typingDraft=typingSession.slots.join(' ');const ready=matched===words.length&&!typingSession.checked;$('#typing-form').dataset.ready=String(ready);$('#slot-feedback').textContent=ready?'单词已齐 · 回车核对整句':`已匹配 ${matched} / ${words.length} 词${wrong?` · ${wrong} 词与参考不同`:''}`;if(acknowledge&&newlyCorrect.length===1&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&!typingSession.checked){const slot=newlyCorrect[0];slot.classList.add('slot-ack');slot.addEventListener('animationend',()=>slot.classList.remove('slot-ack'),{once:true});}};
 const focus=i=>inputs[i]?.focus();
 function distribute(i,text){const parts=typingLexemes(text).filter(x=>x.word).map(x=>x.word);if(!parts.length){toast('这段文字没有可填写的英文单词。');return;}if(parts.length>inputs.length-i){toast('这段文字超过剩余词格数量，请分段填写。');return;}parts.forEach((v,n)=>inputs[i+n].value=v);sync();focus(Math.min(inputs.length-1,i+parts.length));}
 inputs.forEach((input,i)=>{
  input.oninput=e=>{if(e.isComposing)return;if(/\s/.test(input.value)){const value=input.value;if(value.trim().split(/\s+/).length>1)distribute(i,value);else{input.value=value.trim();sync();focus(i+1);}}else sync();};
  input.oncompositionend=()=>{if(/\s/.test(input.value))distribute(i,input.value);else sync();};
  input.onpaste=e=>{if(typingSession.checked)return;const text=e.clipboardData.getData('text');if(!text)return;e.preventDefault();distribute(i,text);};
  input.onkeydown=e=>{if(e.isComposing||e.keyCode===229)return;if(e.key==='Enter'){e.preventDefault();if(e.repeat)return;sync();$('#typing-form').requestSubmit();return;}if(typingSession.checked)return;if(e.key===' '){e.preventDefault();if(input.value.trim())focus(i+1);}if(e.key==='Backspace'&&!input.value&&i>0){e.preventDefault();focus(i-1);}if(e.key==='ArrowLeft'&&input.selectionStart===0&&input.selectionEnd===0&&i>0){e.preventDefault();focus(i-1);}if(e.key==='ArrowRight'&&input.selectionStart===input.value.length&&i<inputs.length-1){e.preventDefault();focus(i+1);}};
 });sync(false);
}
let typingPronunciations=null, pronunciationCorpusReady=false;
function typingExplanation(w){
 const source=typingSentenceSource(w.id.replace(/^sentence-(en|ja)-/,''));
 if(!typingPronunciations||pronunciationCorpusReady!==vocabularyReady){pronunciationCorpusReady=vocabularyReady;typingPronunciations=new Map();for(const entry of studyWordMap.values()){const key=typingNormalize(entry.word);if(entry.lang==='en'&&entry.reading&&!typingPronunciations.has(key))typingPronunciations.set(key,entry.reading);}}
 const phonetics=typingSlotWords(w).map(word=>{
  const key=typingNormalize(word);
  return {word,reading:typingPronunciations.get(key)||STUDY_RESOURCES_PREVIEW.dailyEnglishReadings[key]||''};
 });
 const note=source?.enNote||source?.note||'';
 return `<section class="typing-explanation" aria-label="参考表达与讲解"><h2>参考表达</h2><p class="typing-reference" lang="en">${esc(w.word)}</p>${phonetics.some(x=>x.reading)?`<details class="typing-phonetics"><summary>单词音标</summary><div class="phonetic-words">${phonetics.filter(x=>x.reading).map(x=>`<span><small>${esc(x.reading)}</small><strong lang="en">${esc(x.word)}</strong></span>`).join('')}</div></details>`:''}${source?.enParts?.length?`<h2>句子怎么拆</h2><div class="typing-chunks">${source.enParts.map((part,i)=>`<span class="sentence-chunk"><sup>${i+1}</sup>${esc(part)}</span>`).join('')}</div>`:''}${note?`<p class="typing-note">${esc(note)}</p>`:''}</section>`;
}

function typingCheckIcon(size=22){return icon('check',size).replace('<path ','<path pathLength="1" ');}
function typingFeedbackHTML(w,fresh){
 const correct=typingResult==='答对了。';
 return `<div class="typing-feedback ${correct?'is-correct':'needs-review'} ${fresh?'is-fresh':''}" role="status"><span class="feedback-mark" aria-hidden="true">${correct?typingCheckIcon():icon('book',22)}</span><div><p class="${correct?'typing-correct':'typing-error'}">${esc(typingResult)}</p></div></div>`;
}
function typingMissed(session){return session?session.items.filter(w=>session.results.some(result=>result.id===w.id&&!result.correct)):[];}
function renderTypingFinish(session){
 const total=session.items.length,seconds=Math.max(1,Math.round(((session.finishedAt||Date.now())-session.started)/1000)),duration=seconds<60?seconds+' 秒':Math.floor(seconds/60)+' 分 '+seconds%60+' 秒',missed=typingMissed(session),fresh=session.finishFresh;session.finishFresh=false;
 const action=missed.length?`<button class="btn" data-action="typing-retry">重练本组 ${missed.length} 项 ${icon('arrow',18)}</button>`:typingKind==='mistakes'?'<button class="btn" data-action="typing-exit">返回练习设置</button>':`<button class="btn" data-action="typing-again">再练一组 ${icon('arrow',18)}</button>`;
 $('#main').innerHTML=`<section class="typing-finish ${fresh?'is-fresh':''}" aria-labelledby="typing-finish-title"><div class="finish-mark" aria-hidden="true">${typingCheckIcon(34)}</div><h1 id="typing-finish-title" tabindex="-1">这一组，完成了。</h1><dl class="finish-summary"><div><dt>完成练习</dt><dd>${total}<span> 项</span></dd></div><div><dt>${session.selfAssessed?'自评能表达':'首次答对'}</dt><dd>${session.correct}<span> / ${total}</span></dd></div><div><dt>本组用时</dt><dd class="finish-duration">${duration}</dd></div></dl>${missed.length?`<details class="finish-review"><summary>看看这组待巩固的 ${missed.length} 项</summary><ul>${missed.map(w=>`<li><strong lang="${w.lang}">${esc(w.word)}</strong><span>${esc(w.meaning)}</span></li>`).join('')}</ul></details>`:''}<div class="finish-actions">${action}<button class="btn secondary" data-action="nav" data-value="home">回到今天</button></div>${missed.length||typingKind!=='mistakes'?'<button class="small-link finish-settings" data-action="typing-exit">调整练习内容</button>':''}</section>`;
 if(fresh)$('#typing-finish-title').focus({preventScroll:true});
}
