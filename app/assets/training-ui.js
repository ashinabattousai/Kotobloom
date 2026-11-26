'use strict';
let trainingQuery='',trainingCategory='all',trainingLevel='all',trainingPage=0,trainingSelected='',trainingListScroll=0;
let trainingReturnRoute='work', trainingNoteTimer;
function openTrainingLibrary(){
 trainingReturnRoute=route;
 trainingQuery='';trainingCategory='all';trainingLevel='all';trainingPage=0;trainingSelected='';
 nav('training');
}
function closeTrainingDetail(){if(!saveTrainingNote())return;trainingSelected='';renderTraining();requestAnimationFrame(()=>window.scrollTo(0,trainingListScroll));}
const trainingLevelNames={beginner:'初级',intermediate:'中级',advanced:'高级'};
function trainingItems(){const q=trainingQuery.trim().toLowerCase();return TRAINING.courses.filter(c=>(trainingCategory==='all'||trainingCategory==='exercise'&&c.kind==='exercise'||c.category===trainingCategory)&&(trainingLevel==='all'||c.levels.includes(trainingLevel))&&[c.title,c.jaTitle,c.group,c.requirement].join(' ').toLowerCase().includes(q));}
function trainingGuide(c){
 const g=c.guide;
 const directory=c.directoryEntries?.length?`<details><summary>已核对的网盘目录名称</summary><ul>${c.directoryEntries.map(n=>`<li>${esc(n)}</li>`).join('')}</ul><p class="status">只核对目录名称，未读取视频正文。</p></details>`:'';
 if(!g)return directory;
 return `<section class="training-guide"><h2>${esc(g.title)}</h2><p class="status">根据已读材料改写的练习 · ${esc(g.source)}</p><ol>${g.steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol><p>${esc(g.prompt)}</p>${(g.cases||[]).map(x=>`<article class="training-case"><p>${esc(x.zh)}</p><p lang="ja">${esc(x.ja)}</p><p lang="en">${esc(x.en)}</p></article>`).join('')}<details><summary>展开日英表达提纲</summary><pre lang="ja">${esc(g.ja)}</pre><pre lang="en">${esc(g.en)}</pre></details></section>${directory}`;
}
function trainingDetail(c){
 const m=STUDY_RESOURCES_PREVIEW.workModules.find(m=>m.id===c.module),key='course-'+c.id;
 $('#main').innerHTML=`<button class="small-link" data-action="training-back">${icon('back',18)} 返回培训路线</button><h1 class="reader-title">${esc(c.title)}</h1><p class="sub" lang="ja">${esc(c.jaTitle)}</p><p class="status">${esc(c.group)} · ${esc(c.format)} · ${esc(c.levels.map(l=>trainingLevelNames[l]).join(' / '))}</p><section class="training-requirement"><h2>原表学习要求</h2><p lang="ja">${esc(c.requirement)}</p><small>来源：${esc(c.sourceCell)}。保留原表级别标记，具体安排以培训方为准。</small></section><section class="training-source"><h2>原课与资料</h2><p class="status">${esc(c.statusText)}</p>${c.url?`<button class="btn secondary" data-action="training-open" data-value="${c.id}">在浏览器打开${c.status==='form'?'原测试表单':'原课 / 资料'}</button>`:''}${c.code?`<label for="training-code">网盘提取码</label><input id="training-code" value="${esc(c.code)}" readonly aria-label="网盘提取码">`:''}${c.internalSheet?`<p>表内工作表：${esc(c.internalSheet)}</p>`:''}<p class="status">原课在浏览器或对应应用中学习，不预装视频。语言练习由言芽独立编写；未读取的课程正文不会标作已导入。</p></section>${trainingGuide(c)}<section class="training-practice"><h2>这项任务怎么练</h2><p>${esc(m?.task||'先明确任务目标，再用日语说明完成内容和不明点。')}</p><ul>${(m?.checklist||[]).map(s=>`<li>${esc(s)}</li>`).join('')}</ul><button class="btn" data-action="training-practice" data-value="${esc(c.module)}">练「${esc(m?.name||'工作表达')}」</button><label for="training-note">我的课程笔记 / 作业草稿</label><textarea id="training-note" rows="7" maxlength="4000" placeholder="记录要点、自己的练习答案，以及需要问培训老师的问题…">${esc(state.trainingNotes?.[c.id]||'')}</textarea><button class="btn secondary" data-action="training-save-note">保存笔记</button><p id="training-note-status" class="status">笔记只保存在本机，随学习备份导出；不会自动发给 AI 或培训方。</p></section><label class="training-check"><input type="checkbox" id="training-done" ${state.completed[key]?'checked':''}><span>原课 / 作业已完成（个人记录）</span></label><p class="status">这里的勾选与语言练习记录分开，不代表正式测验通过或作业已提交。</p>`;
 $('#training-done').onchange=e=>{const old=!!state.completed[key];if(e.target.checked)state.completed[key]=true;else delete state.completed[key];if(!save()){if(old)state.completed[key]=true;else delete state.completed[key];e.target.checked=old;}};
 const note=$('#training-note');
 note.oninput=()=>{
  clearTimeout(trainingNoteTimer);
  trainingNoteTimer=setTimeout(saveTrainingNote,250);
 };
 note.onblur=saveTrainingNote;
}
function renderTraining(){
 if(trainingSelected){const c=TRAINING.courses.find(c=>c.id===trainingSelected);if(c)return trainingDetail(c);trainingSelected='';}
 $('#main').innerHTML=`<button class="small-link" data-action="app-back">${icon('back',18)} ${trainingReturnRoute==='work'?'工作日语手册':trainingReturnRoute==='words'?'资料库':'今天'}</button><div class="work-heading"><h1 class="page-title">私人培训资料</h1></div><div class="filter-grid"><div><label for="training-category">学习内容</label><select id="training-category">${[['all','全部任务'],['business','职场与商务'],['technical','技术培训'],['exercise','作业与测验']].map(([id,n])=>`<option value="${id}" ${id===trainingCategory?'selected':''}>${n}</option>`).join('')}</select></div><div><label for="training-level">原表适用级别</label><select id="training-level">${[['all','全部级别'],...Object.entries(trainingLevelNames)].map(([id,n])=>`<option value="${id}" ${id===trainingLevel?'selected':''}>${n}</option>`).join('')}</select></div></div><label class="sr-only" for="training-search">搜索培训任务</label><input id="training-search" value="${esc(trainingQuery)}" placeholder="搜索 Java、Spring、邮件、设计书…"><div id="training-summary" class="status" role="status"></div><div id="training-list"></div><div id="training-pager"></div>`;
 for(const [id,key] of [['training-category','category'],['training-level','level']])$('#'+id).onchange=e=>{if(key==='category')trainingCategory=e.target.value;else trainingLevel=e.target.value;trainingPage=0;updateTraining();};
 $('#training-search').oninput=e=>{trainingQuery=e.target.value;trainingPage=0;updateTraining();};updateTraining();
}
function updateTraining(){
 const items=trainingItems(),pages=Math.max(1,Math.ceil(items.length/12));trainingPage=Math.max(0,Math.min(trainingPage,pages-1));
 $('#training-summary').textContent=`${items.length} 项 · 原课 / 作业已完成 ${items.filter(c=>state.completed['course-'+c.id]).length} 项（个人记录）`;
 $('#training-list').innerHTML=items.slice(trainingPage*12,(trainingPage+1)*12).map(c=>`<button class="training-row" data-action="training-detail" data-value="${c.id}"><span class="training-row-state">${state.completed['course-'+c.id]?'已记完成':c.kind==='exercise'?'作业 / 测验':'课程'}</span><strong>${esc(c.title)}</strong><span lang="ja">${esc(c.jaTitle)}</span><small>${esc(c.statusText)}</small></button>`).join('')||'<p class="empty">没有匹配任务。试试其他关键词或级别。</p>';
 $('#training-pager').innerHTML=`<div class="row between"><button class="btn ghost" data-action="training-page" data-value="-1" ${trainingPage===0?'disabled':''}>上一页</button><span>${trainingPage+1} / ${pages}</span><button class="btn ghost" data-action="training-page" data-value="1" ${trainingPage===pages-1?'disabled':''}>下一页</button></div>`;
}
function saveTrainingNote(){
 clearTimeout(trainingNoteTimer);
 const field=route==='training'&&$('#training-note');
 if(!field||!trainingSelected)return true;
 const notes=state.trainingNotes, value=field.value.slice(0,4000);
 if((notes[trainingSelected]||'')===value)return true;
 if(!updateLearning({trainingNotes:{...notes,[trainingSelected]:value}}))return false;
 $('#training-note-status').textContent='笔记已保存在本机。';
 return true;
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveTrainingNote();});
window.addEventListener('pagehide',saveTrainingNote);
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-action]');if(!el||el.disabled)return;const a=el.dataset.action,v=el.dataset.value;
 if(a==='training-library')openTrainingLibrary();
 if(a==='training-detail'){trainingListScroll=window.scrollY;trainingSelected=v;renderTraining();window.scrollTo(0,0);}
 if(a==='training-back')closeTrainingDetail();
 if(a==='training-page'){trainingPage+=Number(v);updateTraining();window.scrollTo(0,0);}
 if(a==='training-save-note')saveTrainingNote();
 if(a==='training-practice'){if(!saveTrainingNote())return;workModule=v;workTab='phrase';workQuery='';nav('work');}
 if(a==='training-open'){
  const c=TRAINING.courses.find(c=>c.id===v);if(!c?.url)return;
  const u=new URL(c.url);if(u.protocol!=='https:'||u.username||u.password||!['fw-robot.feishu.cn','pan.baidu.com','mastergo.com'].includes(u.hostname))return toast('资料链接无效。');
  stopAudio();if(native&&typeof Android.openExternal==='function')Android.openExternal(c.url);else window.open(c.url,'_blank','noopener,noreferrer');
 }
});
