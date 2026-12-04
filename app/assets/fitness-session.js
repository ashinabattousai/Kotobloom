'use strict';

const tFit=(zh,en,ja)=>localeText(zh,en,ja);
const moveName=m=>movementById.has(m.id)?fl(movementById.get(m.id).label):m.name;
function priorMoveSets(id,day){
  const recent=state.foodDiary.workouts.filter(e=>e.day<=day&&e.setLog?.some(r=>r.moveId===id)).sort((a,b)=>b.day.localeCompare(a.day)||state.foodDiary.workouts.indexOf(b)-state.foodDiary.workouts.indexOf(a))[0];
  return recent?.setLog.filter(r=>r.moveId===id)||[];
}
function sessionMove(item,sets=3,count=item.count,rest=60,met=3.5,day=fdate(),keepCount=false){
  const previous=priorMoveSets(item.id,day);
  let defaultMode=item.equipment==='bodyweight'?'body':'total';
  if(/machine|cable|pulldown|leg press|pec deck/i.test(item.label[1]))defaultMode='machine';
  if(item.equipment==='dumbbell'||/dumbbell/i.test(item.label[1]))defaultMode=/single|alternating|goblet|suitcase|pullover/i.test(item.label[1])?'single':'pair';
  if(item.loadMode)defaultMode=item.loadMode;
  const rows=Array.from({length:sets},(_,i)=>{
    const last=previous[i]||previous.at(-1);
    return {moveId:item.id,name:item.label[0],unit:item.unit,mode:defaultMode,kg:null,count,warm:false,side:null,...last,...(keepCount?{count,unit:item.unit}:{}),seconds:null,rir:null,done:false};
  });
  return {id:item.id,name:item.label[0],part:item.part,equipment:item.equipment,rest,met,rows};
}
function populatePlan(d){
  const p=buildFitnessPlan(d.area,d.equipment,d.duration,d.effort,d.variation,d);
  d.moves=p.moves.map(m=>sessionMove(fitnessMoves.find(x=>x.label[0]===m.label[0]),m.sets,m.count,m.rest,m.met,d.day,true));
  d.phases=p.phases;
  d.phasesDone={};
  d.part=p.part;d.kind=p.kind;d.planMet=p.planMet;
}
function newFitnessSession(area){
  const day=fdate(),id=newFoodId('workout');
  return {schema:2,id,day,area:Object.hasOwn(Fitness.parts,area)||Object.hasOwn(fitnessPlanPatterns,area)?area:'fullbody',
    duration:25,equipment:'bodyweight',effort:'moderate',variation:0,weight:Fitness.effective(state.foodDiary.profiles,day)?.kg??null,
    started:0,pausedAt:0,pausedMs:0,deadline:0,phasesDone:{},expanded:-1,moves:[]};
}
function repeatFitnessRecord(record){
  if(readFitnessDraft()){showFitnessPlan();return;}
  const d=newFitnessSession(record.targetPart);
  d.part=d.area;d.kind=record.kind;d.effort=record.effort;d.custom=true;d.phases={};
  for(const row of record.setLog){
    let m=d.moves.find(x=>x.id===row.moveId);
    if(!m){m={id:row.moveId,name:row.name,part:d.part,rest:60,met:3.5,rows:[]};d.moves.push(m);}
    m.rows.push({...row,seconds:null,rir:null,done:false});
  }
  showFitnessPlan('',null,d);
}
function rowSummary(r){
  const weight=r.kg!=null&&r.mode!=='body'&&r.mode!=='band'?r.kg+' kg'+(r.mode==='pair'?' × 2':'')+' · ':'';
  return weight+r.count+' '+fl(rowUnits[r.unit]);
}
function setEditor(r,i,j){
  const selects=(key,labels,val)=>fselect(key,fl(labels),byLabel(val),r[key]);
  return `<div class="fitness-set-row" data-row="${j}" data-owner="${i}" data-load="${!['body','band'].includes(r.mode)}">
    <button type="button" class="fitness-chip fitness-mark" data-move="${i}" data-set="${j}" aria-pressed="${!!r.done}" aria-label="${esc(r.name+' · '+(j+1)+' · '+rowSummary(r))}">${r.done?'✓ ':''}${j+1}</button>
    ${fnumber('count',fl(rowUnits[r.unit]),r.count,r.unit==='reps'?1:0.1,9000,r.unit==='reps'?1:'any',!!r.done)}
    ${['body','band'].includes(r.mode)?'':fnumber('kg',fl(loadLabels[r.mode]),r.kg,0,1000)}
    <details class="fitness-set-options"><summary>${tFit('组设置','Set options','セット設定')}</summary><div class="fitness-set-meta">
      ${selects('mode',['负荷方式','Load convention','負荷の種類'],loadLabels)}
      ${selects('unit',['计量','Measure','単位'],rowUnits)}
      ${fselect('side',tFit('侧别','Side','左右'),[['','—'],['left',tFit('左','Left','左')],['right',tFit('右','Right','右')]],r.side)}
      ${fnumber('seconds',tFit('实测用时 s','Measured work (s)','実測時間（秒）'),r.seconds,0.1,7200)}
      ${fnumber('rir',tFit('还能做几次（RIR）','Reps in reserve','余力（回）'),r.rir,0,10,1)}
      <label class="fitness-field"><span>${tFit('器械编号或弹力带','Machine ID or band','器具番号・バンド')}</span><input name="equipmentNote" maxlength="60" value="${esc(r.equipmentNote||'')}"></label>
      <label><input type="checkbox" name="warm" ${r.warm?' checked':''}> ${tFit('热身组','Warm-up set','ウォームアップセット')}</label>
      <button type="button" class="fitness-chip" data-copy="${j}" data-owner="${i}" ${j?'':'disabled'}>${tFit('复制上一组','Copy previous set','前のセットをコピー')}</button>
    </div></details></div>`;
}
const setSeconds=r=>r.seconds??(r.unit==='seconds'?r.count:r.unit==='reps'?r.count*3.5:0);
function completedRows(d){return d.moves.flatMap(m=>m.rows.filter(r=>r.done));}
function sessionSeconds(d){
  if(!d.started)return 0;
  return Math.max(0,((d.pausedAt||Date.now())-d.started-d.pausedMs)/1000);
}
const phaseMet={warm:3.3,finish:4.8,cool:2.3};
function recordedWork(rows,phases){
  const phasesSeconds=Object.values(phases).reduce((sum,minutes)=>sum+minutes*60,0);
  const measuredSeconds=rows.reduce((sum,row)=>sum+(row.seconds??(row.unit==='seconds'?row.count:0)),0);
  return phasesSeconds+measuredSeconds;
}
const trainingTimeError=()=>tFit('实测分段已经超过总时长。','Recorded work exceeds the session duration.','実測した運動時間が合計時間を超えています。');
const phaseLabels={warm:['热身','Warm-up','ウォームアップ'],finish:['有氧收尾','Cardio finish','有酸素の仕上げ'],cool:['放松','Cool-down','クールダウン']};
function workoutFromSession(d){
  let work=0,weighted=0;
  for(const m of d.moves){
    for(const r of m.rows.filter(row=>row.done)){
      const secs=setSeconds(r);
      work+=secs;weighted+=secs*m.met;
    }
  }
  const phases=Object.fromEntries(Object.entries(d.phases||{}).filter(([key])=>d.phasesDone[key]));
  for(const [key,minutes] of Object.entries(phases)){
    work+=minutes*60;weighted+=minutes*60*phaseMet[key];
  }
  const setLog=completedRows(d);
  if(!setLog.length||!Fitness.cleanSets(setLog))return null;
  const actual=d.actualMinutes;
  if(actual!=null&&(!Number.isFinite(actual)||actual<=0||actual>720))return null;
  // An explicitly timed session takes precedence over suggested rep tempo.
  const minutes=actual??Math.ceil(Math.max(work,sessionSeconds(d),6)/6)/10;
  if(recordedWork(setLog,phases)>minutes*60+0.01)return null;
  const active=Math.min(work,minutes*60),recovery=minutes*60-active;
  const planMet=((work?weighted/work:2.2)*active+2.2*recovery)/(minutes*60);
  return Fitness.exercise({version:2,kind:d.kind,effort:d.effort,minutes,weight:d.weight,targetPart:d.part,
    planItems:d.moves.filter(m=>m.rows.some(r=>r.done)).length,planMet,setLog,workSeconds:active,
    phases,
    pausedSeconds:(d.pausedMs+(d.pausedAt?Date.now()-d.pausedAt:0))/1000});
}
function showFitnessPlan(area,item,supplied){
  const existing=readFitnessDraft();
  const d=supplied||existing||newFitnessSession(area);
  if(item){
    if(d.moves.length>=30){toast(tFit('本次最多 30 个动作','Up to 30 movements','最大30種目'));return;}
    if(!fitsSessionConstraints(item.label[1],d)){toast(tFit('该动作不符合本次器材或低噪条件','This movement conflicts with session preferences','今回の器具・静音条件に合いません'));return;}
    if(!d.moves.length){d.part=item.part;d.kind=item.equipment==='gym'?'weights':item.equipment;d.phases={};d.equipment=item.equipment;}
    d.custom=true;delete d.planMet;
    d.moves.push(sessionMove(item,3,item.count,60,3.5,d.day));d.expanded=d.moves.length-1;
  }
  if(!d.moves.length)populatePlan(d);
  const parts={...Fitness.parts,...Object.fromEntries(Object.entries(fitnessPlanPatterns).map(([id,p])=>[id,p.label]))};
  dialog(`<h2>${tFit('训练计划','Training plan','トレーニングプラン')}</h2><p class="sub">${esc(d.day)}</p>
    <form id="fitness-plan-form" class="fitness-form">
    <div class="fitness-session-layout">
    <aside class="fitness-plan-settings" aria-labelledby="fitness-plan-settings-title">
    <h3 id="fitness-plan-settings-title">${tFit('训练设置','Session settings','トレーニング設定')}</h3>
    <p class="sub" data-budget></p>
    <div class="fitness-fields" ${d.custom?'hidden':''}>
    ${fselect('area',tFit('训练重点','Focus','重点部位'),byLabel(parts),d.area)}
    ${fselect('equipment',tFit('可用器材','Equipment','器具'),byLabel(fitnessEquipment),d.equipment)}
    ${fselect('duration',tFit('时间预算','Time budget','予定時間'),[10,20,25,30,45,60].map(v=>[v,v+' min']),d.duration)}
    ${fselect('effort',tFit('计划强度','Plan effort','運動強度'),byLabel(fitnessEffort),d.effort)}
    <div class="fitness-constraints"><label><input type="checkbox" name="quiet" ${d.quiet?'checked':''}> ${tFit('低噪无跳跃','Quiet, no jumps','低騒音・ジャンプなし')}</label>
    <label><input type="checkbox" name="noBench" ${d.noBench?'checked':''}> ${tFit('没有训练凳','No bench','ベンチなし')}</label></div></div>
    ${fnumber('weight',tFit('运动时体重 kg','Body weight (kg)','体重 kg'),d.weight,30,400,0.1)}
    <div class="fitness-chips"><button type="button" class="fitness-chip" data-session="vary" ${d.custom?'hidden':''}>${tFit('换一套搭配','Another combination','別の組み合わせ')}</button>
    <button type="button" class="fitness-chip" data-session="add">${tFit('添加动作','Add movement','種目を追加')}</button></div>
    </aside>
    <section class="fitness-plan-sequence" aria-labelledby="fitness-plan-sequence-title">
      <div class="fitness-plan-sequence-head"><h3 id="fitness-plan-sequence-title">${tFit('动作顺序','Movement order','種目の順番')}</h3><span data-move-count></span></div>
      <div class="fitness-phases" aria-label="${tFit('训练阶段','Session phases','トレーニング段階')}"></div>
      <ol class="fitness-plan-moves"></ol>
    </section></div>
    <div class="fitness-form-footer fitness-session-footer"><div class="fitness-rest" hidden><span>${tFit('组间休息','Rest','休憩')} <b data-rest-time></b></span>
    <button type="button" class="fitness-chip" data-rest-action="extend">+15 s</button><button type="button" class="fitness-chip" data-rest-action="skip">${tFit('跳过','Skip','スキップ')}</button></div>
    <div class="fitness-session-controls">
      <div class="fitness-session-time">
        <div class="fitness-actions"><button type="button" class="fitness-chip" data-session="clock"></button><span data-elapsed></span></div>
        ${fnumber('actualMinutes',tFit('实练分钟（可校正）','Session minutes (override)','運動時間の訂正（分）'),d.actualMinutes,0.1,720,0.1)}
      </div>
      <div><output class="fitness-estimate" role="status"></output><div class="fitness-actions fitness-session-save">
        <button type="button" class="btn secondary" data-session="next"></button>
        <button class="btn" type="submit">${tFit('完成并记录','Finish and save','完了して記録')}</button>
        <button class="btn ghost" type="button" data-session="discard">${tFit('放弃草稿','Discard draft','下書きを破棄')}</button>
      </div></div>
    </div></div></form>`);
  const form=$('#fitness-plan-form'),controls=form.elements,moves=form.querySelector('ol'),status=form.querySelector('output');
  const clock=form.querySelector('[data-session=clock]'),modal=$('#modal');
  let timer,saveError=false;
  const lifecycle=new AbortController();
  function persist(){
    try{localStorage.setItem(fitnessDraftKey,JSON.stringify(d));saveError=false;}
    catch{saveError=true;toast(tFit('草稿保存失败，请检查存储空间','Draft could not be saved. Check storage.','下書きの保存に失敗しました'));}
  }
  function tick(){
    clearTimeout(timer);if(!form.isConnected||!modal.open)return;
    const elapsed=form.querySelector('[data-elapsed]');
    if(elapsed)elapsed.textContent=Math.floor(sessionSeconds(d)/60)+' min';
    const secs=Math.max(0,Math.ceil((d.deadline-Date.now())/1000));
    form.querySelector('.fitness-rest').hidden=!secs;
    if(secs){form.querySelector('[data-rest-time]').textContent=secs+' s';}
    if(secs||d.started&&!d.pausedAt)timer=setTimeout(tick,1000);
  }
  function progress(){
    const rows=completedRows(d),entry=workoutFromSession(d),weight=d.weight,locked=!!d.started||!!rows.length||!!d.editedSets;
    for(const k of ['area','duration','equipment','effort','quiet','noBench'])controls[k].disabled=locked;
    form.querySelector('[data-session=vary]').disabled=locked;
    clock.textContent=!d.started?tFit('开始计时','Start timer','計測開始'):d.pausedAt?tFit('继续计时','Resume timer','計測再開'):tFit('暂停计时','Pause timer','一時停止');
    const next=d.moves.flatMap((m,i)=>m.rows.map((r,j)=>({r,i,j}))).find(x=>!x.r.done);
    const nextBtn=form.querySelector('[data-session=next]');
    nextBtn.hidden=!next;
    if(next){
      nextBtn.dataset.nextMove=next.i;nextBtn.dataset.nextSet=next.j;
      nextBtn.textContent=tFit('完成下一组','Complete next set','次のセットを完了')+' · '+moveName(d.moves[next.i])+' '+(next.j+1);
    }
    const net=entry?Fitness.burn(entry,Fitness.effective(state.foodDiary.profiles,d.day)):null;
    const expected=!entry&&weight&&d.planMet?Fitness.burn({weight,minutes:d.duration,planMet:d.planMet,kind:d.kind,effort:d.effort},Fitness.effective(state.foodDiary.profiles,d.day)):null;
    status.textContent=rows.length+' / '+d.moves.reduce((n,m)=>n+m.rows.length,0)+' '+tFit('组','sets','セット')+' · '+(entry?tFit('完成分估算','Completed estimate','完了分の推定')+' '+cal(net):expected!=null?tFit('计划估算','Plan estimate','プランの推定')+' '+cal(expected):tFit('可先记录，再补体重','Log now, add body weight later','体重は後から入力できます'));
    const actual=controls.actualMinutes;
    const phases=Object.fromEntries(Object.entries(d.phases||{}).filter(([key])=>d.phasesDone[key]));
    const conflictingTime=d.actualMinutes!=null&&recordedWork(rows,phases)>d.actualMinutes*60+0.01;
    actual.setAttribute('aria-invalid',String(conflictingTime));
    if(conflictingTime)status.textContent=trainingTimeError();
    form.querySelector('[type=submit]').disabled=!entry;
    tick();
  }
  function display(){
    form.querySelector('[data-budget]').textContent=d.custom?tFit('自选动作','Custom session','選んだ種目'):[fl(parts[d.area]),fl(fitnessEquipment[d.equipment]),d.duration+' min',fl(fitnessEffort[d.effort])].join(' · ');
    form.querySelector('.fitness-phases').innerHTML=Object.entries(d.phases||{}).filter(([,n])=>n>0).map(([key,n])=>
      `<label><input type="checkbox" data-phase="${key}" ${d.phasesDone[key]?'checked':''}>${fl(phaseLabels[key])} · ${n} min</label>`).join('');
    form.querySelector('[data-move-count]').textContent=tFit(d.moves.length+' 个动作',d.moves.length+' movements',d.moves.length+' 種目');
    moves.innerHTML=d.moves.map((m,i)=>{
      const previous=priorMoveSets(m.id,d.day);
      const working=previous.filter(row=>!row.warm);
      const prior=working.length?working:previous;
      const name=moveName(m);
      return `<li><details ${i===d.expanded?'open':''} data-expand="${i}"><summary><div><strong>${esc(name)}</strong><small>${tFit('组间休息','Rest','休憩')} ${m.rest} s</small></div><span>${m.rows.filter(r=>r.done).length}/${m.rows.length}</span></summary>
      <p class="sub">${esc(prior.length?tFit('上次','Last time','前回')+' · '+prior.map(rowSummary).join(' / '):movementById.get(m.id)?.cue?fl(movementById.get(m.id).cue):fl(Fitness.parts[m.part]||Fitness.parts.fullbody))}</p>
      ${m.rows.map((r,j)=>setEditor(r,i,j)).join('')}
      <div class="fitness-chips"><button type="button" class="fitness-chip" data-extra="${i}">${tFit('加一组','Add a set','セット追加')}</button>
      <button type="button" class="fitness-chip" data-swap="${i}" ${m.rows.some(r=>r.done)?'disabled':''}>${tFit('替换动作','Swap movement','種目を交換')}</button></div></details></li>`;
    }).join('');
    progress();
  }
  function start(){if(!d.started)d.started=Date.now();}
  function pause(){
    if(!d.started||d.pausedAt)return;
    d.pausedAt=Date.now();d.deadline=0;
    persist();
    if(form.isConnected)progress();
  }
  function suspend(){
    if(form.isConnected)pause();
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();},{signal:lifecycle.signal});
  window.addEventListener('pagehide',suspend,{signal:lifecycle.signal});
  form.addEventListener('input',e=>{
    const field=e.target,owner=field.closest('[data-row]');
    if(owner){
      d.editedSets=true;
      const row=d.moves[+owner.dataset.owner].rows[+owner.dataset.row];
      if(field.name==='warm')row.warm=field.checked;
      else if(['count','kg','seconds','rir'].includes(field.name))row[field.name]=field.value===''?null:field.valueAsNumber;
      else row[field.name]=field.value||null;
      const mark=owner.querySelector('[data-set]');if(mark)mark.setAttribute('aria-label',row.name+' · '+(Number(owner.dataset.row)+1)+' · '+rowSummary(row));
      if(['unit','mode'].includes(field.name)){d.expanded=+owner.dataset.owner;display();}
    }else if(['weight','actualMinutes'].includes(field.name))d[field.name]=field.value===''?null:field.valueAsNumber;
    else if(field.dataset.phase)d.phasesDone[field.dataset.phase]=field.checked;
    else return;
    persist();progress();
  });
  form.addEventListener('change',e=>{
    if(!['area','duration','equipment','effort','quiet','noBench'].includes(e.target.name))return;
    d[e.target.name]=e.target.type==='checkbox'?e.target.checked:e.target.name==='duration'?Number(e.target.value):e.target.value;
    d.variation=0;d.expanded=-1;populatePlan(d);persist();display();
  });
  form.addEventListener('click',e=>{
    const summary=e.target.closest('[data-expand]>summary');
    if(summary)d.expanded=Number(summary.parentElement.dataset.expand);
    const b=e.target.closest('button');if(!b||b.type==='submit')return;
    const {session,restAction,move,set,copy,owner,extra,swap}=b.dataset;
    if(session==='next'){
      const i=Number(b.dataset.nextMove),j=Number(b.dataset.nextSet);d.expanded=i;
      const group=moves.querySelector('[data-expand="'+i+'"]');group.open=true;
      group.querySelector('[data-set="'+j+'"]').click();group.scrollIntoView({block:'nearest'});return;
    }
    if(session==='discard'){
      pause();lifecycle.abort();
      confirmDialog(tFit('放弃这次训练？','Discard this session?','今回の下書きを破棄しますか？'),tFit('已勾选的组将一并移除。','The checked sets will be removed.','チェックしたセットも削除します。'),()=>{localStorage.removeItem(fitnessDraftKey);closeDialog();renderFoodDiary();});return;
    }
    if(session==='add'){pause();persist();if(!saveError){lifecycle.abort();showFitnessCatalog('',d.equipment,false,true);}return;}
    if(session==='vary'){d.variation=(d.variation+1)%5;populatePlan(d);display();}
    if(session==='clock'){if(!d.started)start();else if(d.pausedAt){d.pausedMs+=Date.now()-d.pausedAt;d.pausedAt=0;}else pause();}
    if(move!==undefined){
      const m=d.moves[+move],r=m.rows[+set];
      if(!r.done&&!Fitness.cleanSets([r])){toast(tFit('请先补全本组次数或时长','Enter a valid count or duration','回数または時間を入力してください'));return;}
      if(!r.done&&d.pausedAt){toast(tFit('请先继续计时','Resume the session first','先に計測を再開してください'));return;}
      start();r.done=!r.done;b.setAttribute('aria-pressed',r.done);b.textContent=(r.done?'✓ ':'')+(Number(set)+1);
      b.closest('details[data-expand]').querySelector('summary span').textContent=m.rows.filter(r=>r.done).length+'/'+m.rows.length;
      d.deadline=r.done&&m.rows.some(x=>!x.done)?Date.now()+m.rest*1000:0;
    }
    if(restAction==='skip')d.deadline=0;
    if(restAction==='extend'&&d.deadline>Date.now())d.deadline+=15000;
    if(extra!==undefined){
      d.editedSets=true;
      const m=d.moves[+extra];if(m.rows.length>=50)return;m.rows.push({...m.rows.at(-1),done:false});d.expanded=+extra;display();
    }
    if(copy!==undefined&&+copy>0){d.editedSets=true;const m=d.moves[+owner];m.rows[+copy]={...m.rows[+copy-1],done:m.rows[+copy].done};d.expanded=+owner;display();}
    if(swap!==undefined){
      const m=d.moves[+swap],items=fitnessMoves.filter(x=>x.part===m.part&&x.equipment===m.equipment&&fitsSessionConstraints(x.label[1],d)&&!d.moves.some(y=>y.id===x.id));
      if(!items.length){toast(tFit('当前条件下没有其他动作','No alternative for this equipment','条件に合う別の種目がありません'));return;}
      d.editedSets=true;
      const current=movementById.get(m.id);
      const next=items.find(item=>item.pattern===current?.pattern)||items[0];
      const budget=m.rows.reduce((seconds,row)=>seconds+setSeconds(row),0);
      const unitSeconds=next.unit==='reps'?3.5:1;
      const count=Math.min(next.count,Math.floor(budget/m.rows.length/unitSeconds));
      if(count<1){toast(tFit('该替换超出当前时段','This swap exceeds the time budget','交換すると予定時間を超えます'));return;}
      d.moves[+swap]=sessionMove(next,m.rows.length,count,m.rest,m.met,d.day,true);
      d.expanded=+swap;display();
    }
    persist();progress();
  });
  form.onsubmit=e=>{
    e.preventDefault();
    const record=workoutFromSession(d);
    if(record&&saveFitnessWorkout(d.day,record,d.id)){lifecycle.abort();localStorage.removeItem(fitnessDraftKey);renderFoodDiary();}
  };
  modal.addEventListener('close',()=>{
    if(!lifecycle.signal.aborted&&form.isConnected)pause();
    lifecycle.abort();
    clearTimeout(timer);
    if(route==='food-diary')renderFoodDiary();
  },{once:true});
  if(item||supplied)persist();
  display();
}

function showFitnessRecord(record,draft={}){
  const rows=draft.rows||record.setLog.map(r=>({...r,done:true}));
  const moveKey=row=>row.moveId||row.name;
  const label=rows.every(r=>moveKey(r)===moveKey(rows[0]))?moveName({id:rows[0].moveId,name:rows[0].name}):workoutLabel(record),profile=Fitness.effective(state.foodDiary.profiles,record.day);
  dialog(`<h2>${esc(label)}</h2><p class="sub">${esc(record.day)}</p><form class="fitness-form" id="fitness-history">
    <div class="fitness-fields">${fnumber('minutes',tFit('实际分钟','Session minutes','運動時間（分）'),record.minutes,0.1,720,0.1,true)}
    ${fnumber('weight',tFit('运动时体重 kg','Body weight (kg)','運動時体重 kg'),record.weight,30,400,0.1)}
    ${fselect('effort',tFit('记录强度','Logged effort','記録強度'),byLabel(fitnessEffort),record.effort)}</div>
    <p class="sub">${tFit('估算活动','Estimated work','推定運動')} ${minutesLabel((record.workSeconds||0)/60)} · ${tFit('恢复','Recovery','回復')} ${minutesLabel(Math.max(0,record.minutes-(record.workSeconds||0)/60))} · ${tFit('暂停','Paused','一時停止')} ${minutesLabel((record.pausedSeconds||0)/60)} ${Object.entries(record.phases||{}).map(([k,v])=>' · '+fl(phaseLabels[k])+' '+minutesLabel(v)).join('')}</p><div data-history-rows></div><output class="fitness-estimate" role="status"></output>
    <label><input type="checkbox" name="includeWarm"> ${tFit('训练量含热身组','Include warm-ups in volume','ウォームアップを総負荷に含む')}</label>
    <label class="fitness-field"><span>${tFit('模板名称','Template name','テンプレート名')}</span><input name="templateName" maxlength="60" value="${esc(label)}"></label><button class="fitness-chip" type="button" data-template-save>${tFit('存为我的模板','Save as my template','マイテンプレートに保存')}</button>
    <div class="fitness-actions"><button class="btn" type="submit">${tFit('保存修改','Save changes','変更を保存')}</button>
    ${fbutton('fitness-remove',tFit('删除记录','Delete workout','記録を削除'),record.id)}</div></form>`);
  const form=$('#fitness-history'),container=form.querySelector('[data-history-rows]'),status=form.querySelector('output');
  for(const [key,value] of Object.entries(draft.fields||{}))form.elements[key].value=value;
  form.elements.includeWarm.checked=!!draft.includeWarm;
  function show(){
    const seen=new Set();
    container.innerHTML=rows.map((r,j)=>{
      const key=moveKey(r),first=!seen.has(key);
      seen.add(key);
      return `<div class="fitness-history-set"><strong>${esc(moveName({id:r.moveId,name:r.name}))}</strong>${first?`<button type="button" class="small-link" data-history-move="${j}">${tFit('更换动作','Change movement','種目を変更')}</button>`:''}${setEditor(r,0,j)}</div>`;
    }).join('');
    container.querySelectorAll('[data-set],[data-copy]').forEach(b=>b.disabled=true);
  }
  function values(){
    const minutes=form.elements.minutes.valueAsNumber,weight=form.elements.weight.value===''?null:form.elements.weight.valueAsNumber;
    const effort=form.elements.effort.value;
    const {snapshot,...source}=record;
    const setLog=Fitness.cleanSets(rows);
    if(!setLog||recordedWork(setLog,record.phases||{})>minutes*60+0.01)return null;
    if(effort===record.effort&&minutes===record.minutes&&weight===record.weight&&setLog.every((row,i)=>setSeconds(row)===setSeconds(record.setLog[i]))){
      return Fitness.exercise({...record,setLog});
    }
    const workTime=items=>items.reduce((sum,r)=>sum+setSeconds(r),0);
    const oldWork=record.workSeconds??Math.min(record.minutes*60,workTime(record.setLog));
    const workSeconds=Math.min(minutes*60,Math.max(0,oldWork+workTime(rows)-workTime(record.setLog)));
    const activeMet=oldWork>0&&Number.isFinite(record.planMet)
      ?(record.planMet*record.minutes*60-(record.minutes*60-oldWork)*2.2)/oldWork:3.5;
    const effortMet={light:2.8,moderate:3.5,vigorous:6};
    const adjusted=activeMet*effortMet[effort]/effortMet[record.effort];
    const planMet=Math.max(1.2,Math.min(15,(workSeconds*adjusted+(minutes*60-workSeconds)*2.2)/(minutes*60)));
    return Fitness.exercise({...source,minutes,weight,effort,workSeconds,planMet,setLog:rows});
  }
  function preview(){
    const data=values(),energy=data&&Fitness.estimate(data,profile);
    const conflictingTime=recordedWork(rows,record.phases||{})>form.elements.minutes.valueAsNumber*60+0.01;
    form.elements.minutes.setAttribute('aria-invalid',String(conflictingTime));
    status.textContent=conflictingTime?trainingTimeError():data?(form.elements.includeWarm.checked?tFit('总训练量','Total volume','総負荷'):
      tFit('工作组训练量','Working-set volume','ワークセット総負荷'))+' '+formatFood(Fitness.volume(rows,form.elements.includeWarm.checked))+' kg·'+fl(rowUnits.reps)+' · '+cal(energy.net)+' · '+fl(Fitness.methods[energy.method]):
      tFit('请检查时长及组记录','Check duration and set details','運動時間とセットを確認してください');
  }
  form.oninput=e=>{
    const field=e.target,row=field.closest('[data-row]');
    if(row){
      const r=rows[+row.dataset.row];
      if(field.name==='warm')r.warm=field.checked;
      else if(['count','kg','seconds','rir'].includes(field.name))r[field.name]=field.value===''?null:field.valueAsNumber;
      else r[field.name]=field.value||null;
      if(['mode','unit'].includes(field.name))show();
    }
    preview();
  };
  container.onclick=event=>{
    const button=event.target.closest('[data-history-move]');
    if(!button)return;
    const original=moveKey(rows[Number(button.dataset.historyMove)]);
    const fields=Object.fromEntries(['minutes','weight','effort','templateName'].map(key=>[key,form.elements[key].value]));
    const includeWarm=form.elements.includeWarm.checked;
    showFitnessCatalog('','',false,true,item=>{
      const selected=item?rows.map(row=>moveKey(row)===original?{...row,moveId:item.id,name:item.label[0]}:row):rows;
      showFitnessRecord(record,{rows:selected,fields,includeWarm});
    });
  };
  form.querySelector('[data-template-save]').onclick=()=>{
    const name=form.elements.templateName.value.trim(),data=values();
    if(!name||!data){toast(tFit('请填写名称并检查组记录','Check the name and sets','名前とセットを確認してください'));return;}
    const templates=state.foodDiary.workoutTemplates||[];
    if(templates.length>=50){toast(tFit('已保存 50 个模板，请先移除一个。','You have 50 templates. Remove one first.','テンプレートが50件あります。先に1件削除してください。'));return;}
    const id=newFoodId('template');
    if(updateFoodDiary({...state.foodDiary,workoutTemplates:[{id,name,record:data},...templates]}))
      toast(tFit('模板已保存','Template saved','テンプレートを保存しました'));
  };
  form.onsubmit=e=>{e.preventDefault();const data=values();if(data)saveFitnessWorkout(record.day,data,record.id);};
  show();preview();
}
