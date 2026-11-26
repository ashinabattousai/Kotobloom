'use strict';
let workModule='docs',workTab='phrase',workQuery='',workLanguage='ja';
function workLesson(){return WORK_MODULES.find(m=>m.id===workModule)||WORK_MODULES[0];}
function workPairs(){const m=workLesson();return (workTab==='reading'?[m.readingId]:workTab==='dialogue'?m.dialogueIds:m.phraseIds).map(id=>sentenceMap.get(id));}
function workCards(){return workLesson().wordIds.map(id=>studyWordMap.get(id)).filter(w=>w.lang===workLanguage);}
function renderWork(){
 const m=workLesson(),done=m.phraseIds.concat(m.dialogueIds,m.readingId).filter(id=>state.completed['read-'+id]).length;
 $('#main').innerHTML=`<button class="small-link" data-action="nav" data-value="home">${icon('back',18)} 回到今天</button><div class="work-heading"><h1 class="page-title">工作日语手册</h1></div><button class="training-entry" data-action="nav" data-value="training"><span class="tile-icon">${icon('graduation',22)}</span><div><strong>我的培训路线</strong><span>课程、作业和学习笔记</span></div>${icon('arrow',20)}</button><div class="work-module-header"><div class="work-module-picker"><label for="work-module">今天会用到什么</label><select id="work-module">${WORK_MODULES.map(x=>`<option value="${x.id}" ${x.id===m.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></div><section class="work-brief"><h2>${esc(m.name)}</h2><p>${esc(m.goal)}</p><small>本场景已读 ${done} / 11 条 · 16 个词 / 6 句 / 1 篇精读 / 1 段对话</small></section></div><div class="catalog-tabs work-tabs" role="group" aria-label="工作学习内容">${[['phrase','常用句'],['word','词汇'],['dialogue','对话'],['reading','长句拆解'],['task','试着说']].map(([id,name])=>`<button data-action="work-tab" data-value="${id}" aria-pressed="${workTab===id}" class="${workTab===id?'active':''}">${name}</button>`).join('')}</div><div id="work-tools"></div><div id="work-content"></div><details class="work-about"><summary>这份手册包含什么</summary><p>已按内定任务总览和可读设计书补充培训主题；视频正文和部分链接尚未读取，具体范围见培训路线。</p></details>`;
 $('#work-module').onchange=e=>{workModule=e.target.value;workQuery='';renderWork();};
 if(workTab==='task'){
  $('#work-content').innerHTML=`<section class="work-task"><h2>把这件事说清楚</h2><p>${esc(m.task)}</p><ul>${m.checklist.map(s=>`<li>${esc(s)}</li>`).join('')}</ul><label for="work-draft">先用日语组织一段话，也可以补一版英语</label><textarea id="work-draft" rows="5" maxlength="4000" placeholder="不用背范文，换成你当前遇到的情况…">${esc(workDrafts[m.id]||'')}</textarea><button class="btn secondary" data-action="work-reference">看看本场景的表达</button></section>`;
  $('#work-draft').oninput=e=>workDrafts[m.id]=e.target.value;return;
 }
 $('#work-tools').innerHTML=`<label class="sr-only" for="work-search">搜索本场景</label><input id="work-search" value="${esc(workQuery)}" placeholder="在本场景查日语、假名、英语或中文…"><div class="row wrap work-actions">${workTab==='word'?`<div class="lookup-filters">${[['ja','日语'],['en','英语']].map(([id,name])=>`<button data-action="work-language" data-value="${id}" aria-pressed="${id===workLanguage}">${name}</button>`).join('')}</div><button class="btn secondary" data-action="work-review">复习本场景词汇</button><button class="btn ghost" data-action="work-typing">打字练词</button>`:`<button class="btn secondary" data-action="work-review">英日互译练习</button>`}</div>`;
 $('#work-search').oninput=e=>{workQuery=e.target.value;updateWorkContent();};updateWorkContent();
}
const workDrafts={};
function updateWorkContent(){
 const q=workQuery.trim().toLowerCase(),items=(workTab==='word'?workCards():workPairs()).filter(p=>[p.word,p.reading,p.meaning,p.ja,p.en,p.zh,p.title].join(' ').toLowerCase().includes(q));
 const list=items.map(p=>workTab==='word'?compactWord(p):`<article class="work-expression ${p.kind==='dialogue'?'work-turn':''}"><div class="row between">${p.speaker?`<span class="pill">${esc(p.speaker)}</span>`:`<span class="work-caption">${esc(p.kind==='reading'?p.title:p.zh)}</span>`}${savedButton(p.id)}</div><button class="work-open" data-action="work-read" data-value="${p.id}"><strong lang="ja">${esc(p.ja)}</strong><span lang="en">${esc(p.en)}</span><small>${p.kind==='reading'?'展开长句、假名和结构讲解':p.reading?'展开假名、用法与跟读':'展开中文含义与跟读'}</small></button><button class="small-link" data-action="work-play" data-value="${p.id}">${icon('sound',16)} 听日语</button></article>`).join('');
 $('#work-content').innerHTML=`<p class="status" role="status">${items.length} ${workTab==='word'?'个词':'条表达'}${q?'符合搜索':''}</p>`+(list||'<p class="empty">这里没找到。试试其他关键词，或到全局查词中搜索。</p>');
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-action]');if(!el||el.disabled)return;const a=el.dataset.action,v=el.dataset.value;
 if(a==='work-tab'){stopAudio();workTab=v;workQuery='';renderWork();}
 if(a==='work-language'){stopAudio();workLanguage=v;renderWork();}
 if(a==='work-reference'){workTab='phrase';renderWork();}
 if(a==='work-play'){const p=sentenceMap.get(v);if(p)playStudyAudio(p.ja,'ja',state.playbackSpeed);}
 if(a==='work-read'){const list=workPairs();openReader('sentence',v,list.map(p=>p.id));}
 if(a==='work-review'){
  const cards=workTab==='word'?workCards():workPairs().map(p=>sentenceCard(p,state.pairDirection));
  cards.sort((a,b)=>(state.progress[a.id]?.due||0)-(state.progress[b.id]?.due||0));
  review={ids:cards.slice(0,state.goal).map(w=>w.id),cards,index:0,revealed:false,returnRoute:'work'};nav('words');
 }
 if(a==='work-typing'){library().book='work-'+workLanguage;typingKind='word';typingSession=null;save();nav('typing');}
});
