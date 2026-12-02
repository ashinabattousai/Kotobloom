'use strict';
let directEnglishKnowledge = new Set();
let wordCardDefaults;
function applyWordCardDefaults(words) {
 if(!wordCardDefaults){
  wordCardDefaults=window.WORD_CARD_DEFAULTS;
  directEnglishKnowledge=new Set(window.WORD_KNOWLEDGE_DIRECT_EN);
  delete window.WORD_CARD_DEFAULTS;
  delete window.WORD_KNOWLEDGE_DIRECT_EN;
 }
 for(const word of words){
  const defaults = wordCardDefaults[word.id];
  if(defaults)Object.assign(word,defaults);
  const checked=n2Reviewed[word.id];
  if(checked)Object.assign(word,checked,{meaningLang:'zh'},checked.example?{translationLang:'zh',exampleAudio:''}:{});
 }
}

function releaseWordCardDefaults(){wordCardDefaults=null;}

function wordKnowledgeKey(w) {
 return w.lang==='en'&&!directEnglishKnowledge.has(w.id)?'en|'+w.word.toLowerCase():w.id;
}
function wordKnowledge(w) {
 return WordKnowledgeStore.get(wordKnowledgeKey(w))||{};
}
function wordKnowledgePending(w) {
 return !WordKnowledgeStore.ready(wordKnowledgeKey(w));
}
function hydrateWordKnowledge(container,w) {
 if(!container||!wordKnowledgePending(w))return;
 const slot=container.querySelector('.word-knowledge');
 if(!slot)return;
 const pending=slot.querySelector('.word-knowledge-status');
 if(!pending)return;
 const retryFocused=pending.contains(document.activeElement);
 pending.innerHTML='<p role="status">正在读取本机的更多词义和例句…</p>';
 if(retryFocused){
  pending.tabIndex=-1;
  pending.focus({preventScroll:true});
 }
 WordKnowledgeStore.load(WordKnowledgeStore.partitionFor(wordKnowledgeKey(w))).then(loaded=>{
  const dialog=slot.closest('dialog');
  if(!slot.isConnected||(dialog&&!dialog.open))return;
  if(!loaded){
   pending.innerHTML=`<p role="status">更多词义暂时无法读取。</p><button class="small-link" data-action="knowledge-retry" data-value="${esc(w.id)}">重试</button>`;
   if(document.activeElement===pending)pending.querySelector('button').focus({preventScroll:true});
   return;
  }
  const focused=slot.contains(document.activeElement)?document.activeElement:null;
  const opened=[...slot.querySelectorAll('details[open]')].map(element=>element.className);
  const example=focused?.dataset?.example;
  const bilingual=focused?.dataset?.bilingual;
  slot.outerHTML=wordKnowledgeHTML(w);
  const updated=container.querySelector('.word-knowledge');
  for(const group of updated.querySelectorAll('details')){
   if(opened.includes(group.className))group.open=true;
  }
  if(focused){
   const preserved=[...updated.querySelectorAll('[data-example]')].find(button=>button.dataset.example===example&&button.dataset.bilingual===bilingual);
   const summary=focused.tagName==='SUMMARY'?[...updated.querySelectorAll('summary')].find(element=>element.parentElement.className===focused.parentElement.className):null;
   (preserved||summary||updated.querySelector('summary,button')||container.querySelector('[data-action="close"],[data-action="end-review"]'))?.focus({preventScroll:true});
  }
 });
}

function wordExamples(w){
 const k=wordKnowledge(w),result=[],seen=new Set();
 for(const e of [...(w.example?[{text:w.example,translation:w.translation||'',source:w.exampleSource||w.source||'',lang:w.exampleLang||w.lang,translationLang:w.translationLang}]:[]),...(k.examples||[])]){
  if(!seen.has(e.text)&&!w.excludedExamples?.includes(e.text)){seen.add(e.text);result.push(e);}
 }
 return result;
}
function knowledgeLanguage(tag,fallback='und'){
 return typeof tag==='string'&&/^(?:en|ja|zh|und)(?:-[a-z0-9]{2,8})*$/i.test(tag)?tag:fallback;
}

function wordDefinition(w) {
 const language=knowledgeLanguage(w.meaningLang);
 const translated=(!state.showChinese&&(language==='und'||language.toLowerCase().startsWith('zh')));
 const text=translated?w.englishMeaning:w.meaning;
 return text?`<p class="meaning" lang="${esc(translated?'en':language)}">${esc(text)}</p>`:'';
}

function knowledgeExample(e,w,index,bilingual=false){
 const lang=knowledgeLanguage(e.lang||e.textLang,w.lang);
 const translationLang=knowledgeLanguage(e.translationLang);
 const parts=(e.translation||'').split('\n');
 // The authored work course stores Chinese, followed by the parallel EN/JA sentence.
 const translations=w.id?.startsWith('work-')&&parts.length===2
  ? [[parts[0],'zh'],[parts[1],w.lang==='en'?'ja':'en']]
  : [[e.translation,translationLang]];
 const translationHTML=translations.filter(([text])=>text).map(([text,language])=>
  `<p class="word-example-translation" lang="${esc(language)}" ${language.toLowerCase().startsWith('zh')?'data-chinese-hint':''}>${esc(text)}</p>`).join('');
 return `<article class="word-example"><div class="word-example-line"><p lang="${esc(lang)}">${esc(e.text)}</p><button class="icon-btn" data-action="knowledge-audio" data-word="${esc(w.id)}" data-example="${index}" ${bilingual?'data-bilingual="true"':''} aria-label="朗读例句 ${index+1}">${icon('sound',18)}</button></div>${translationHTML}</article>`;
}
function wordKnowledgeHTML(w){
 const k=wordKnowledge(w),examples=wordExamples(w),pos=Array.isArray(k.pos)?k.pos.join(' · '):k.pos;
 const senses=n2Reviewed[w.id]?.englishMeaning?[{definition:w.englishMeaning,definitionLang:'en'}]:(k.senses||[]);
 const bilingual=(k.bilingual||[]).filter(e=>!w.excludedExamples?.includes(e.text)&&!examples.some(x=>x.text===e.text));
 const source=[w.source,w.exampleSource,k.senses?.length&&w.lang==='en'?'Wordset / WordNet · CC BY-SA 4.0':'',k.chinese?'lxl66566 · Unlicense':'',examples.length&&w.lang==='ja'&&!w.id.startsWith('work-')?'OpenJLPT / Tatoeba':''].filter(Boolean).join(' · ');
 return `<div class="word-knowledge"><div class="word-definition">${pos?`<p class="word-pos">${esc(pos)}</p>`:''}${wordDefinition(w)}${w.contextMeaning?`<p class="sub" data-chinese-hint>本句中 · ${esc(w.contextMeaning)}</p>`:''}</div>${k.usage?`<section class="word-usage" data-chinese-hint><h3>用法</h3><p>${esc(k.usage)}</p></section>`:''}${examples.length?`<section class="word-examples"><h3>例句</h3>${knowledgeExample(examples[0],w,0)}${examples.length>1?`<details class="word-more"><summary>更多例句 · ${examples.length-1}</summary>${examples.slice(1).map((e,i)=>knowledgeExample(e,w,i+1)).join('')}</details>`:''}</section>`:''}${senses.length?`<details class="word-senses"><summary>${w.lang==='en'?'词义与近义表达':'补充释义'} · ${senses.length}</summary><ol>${senses.map(s=>`<li>${s.pos?`<span class="word-pos">${esc(s.pos)}</span>`:''}<p lang="${esc(knowledgeLanguage(s.definitionLang||s.lang,k.senses?.includes(s)?'en':'und'))}">${esc(s.definition)}</p>${s.synonyms?.length?`<p class="word-synonyms">${s.synonyms.map(esc).join(' · ')}</p>`:''}${s.example?`<p class="sense-example" lang="${esc(knowledgeLanguage(s.exampleLang||s.lang,w.lang==='en'?'en':'und'))}">${esc(s.example)}</p>`:''}</li>`).join('')}</ol></details>`:''}${bilingual.length?`<details class="word-parallel"><summary>双语语境 · ${bilingual.length}</summary>${bilingual.map((e,i)=>knowledgeExample(e,w,i,true)).join('')}</details>`:''}${k.forms?.length?`<div class="word-forms"><span>其他写法</span><p>${k.forms.map(esc).join(' · ')}</p></div>`:''}${source?`<details class="word-provenance"><summary>来源</summary><p>${esc(source)}</p></details>`:''}${wordKnowledgePending(w)?'<div class="word-knowledge-status"></div>':''}</div>`;
}
document.addEventListener('click',e=>{
 const retry=e.target.closest('[data-action="knowledge-retry"]');
 if(retry){
  const word=findReviewCard(retry.dataset.value);
  if(word)hydrateWordKnowledge(retry.closest('dialog,#main'),word);
  return;
 }
 const el=e.target.closest('[data-action="knowledge-audio"]');if(!el)return;
 const w=findReviewCard(el.dataset.word);if(!w)return;
 const list=el.dataset.bilingual? (wordKnowledge(w).bilingual||[]).filter(e=>!w.excludedExamples?.includes(e.text)&&!wordExamples(w).some(x=>x.text===e.text)):wordExamples(w);
 const example=list[Number(el.dataset.example)];if(example)playStudyAudio(example.text,knowledgeLanguage(example.lang||example.textLang,w.lang).split('-')[0]);
});
