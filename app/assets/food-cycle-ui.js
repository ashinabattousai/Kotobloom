'use strict';

const cycleLabels={draft:'草稿',active:'进行中',paused:'暂停',ended:'已结束'};

function saveCyclePlan(plan){
  const cyclePlans=state.foodDiary.cyclePlans||[];
  const clean=CyclePlans.clean({...plan,updatedAt:Date.now()});
  if(!clean)return false;
  const next=cyclePlans.some(item=>item.id===clean.id)?cyclePlans.map(item=>item.id===clean.id?clean:item):[...cyclePlans,clean];
  return updateFoodDiary({...state.foodDiary,cyclePlans:next});
}

// Energy totals are independent. Only matching, complete dates contribute to the difference.
function energyRangeTotals(start,end){
  const diary=state.foodDiary;
  const group=items=>{
    const map=new Map();
    for(const item of items){
      if(item.day<start||item.day>end)continue;
      if(!map.has(item.day))map.set(item.day,[]);
      map.get(item.day).push(item);
    }
    return map;
  };
  const meals=group(diary.entries),sessions=group(diary.workouts);
  const marked=new Set((diary.cyclePlans||[]).flatMap(plan=>plan.completedDays));
  const result={days:CyclePlans.daysInclusive(start,end),intake:0,intakeDays:0,burn:0,burnDays:0,comparable:0,difference:0};
  const cursor=calendarDate(start);
  for(let i=0;i<result.days;i++,cursor.setDate(cursor.getDate()+1)){
    const day=Core.day(cursor),entries=meals.get(day)||[];
    const {values,missing}=FoodDiary.totals(entries);
    if(entries.some(entry=>entry.food.kcal!=null)){
      result.intake+=values.kcal;
      result.intakeDays++;
    }
    const energy=fitnessForDay(day,sessions.get(day)||[]);
    if(energy.total==null||(energy.mode!=='tdee'&&energy.sessionBurns.includes(null)))continue;
    result.burn+=energy.total;
    result.burnDays++;
    if(!entries.length||missing.has('kcal'))continue;
    if(!marked.has(day)&&new Set(entries.map(entry=>entry.meal)).size<2)continue;
    result.difference+=energy.total-values.kcal;
    result.comparable++;
  }
  return result;
}

function updateEnergyRange({start,end}){
  const report=$('.energy-range-report');
  const date=$('.energy-range-selection');
  const totals=energyRangeTotals(start,end||start);
  const count=n=>localeText(n+' 天',n+(n===1?' day':' days'),n+' 日');
  date.textContent=end?start+' – '+end+' · '+count(totals.days):
    start+' · '+localeText('再选一天，可跨月','Choose the other date','もう1日選択');
  const metric=(key,label,n,value)=>`<div><dt>${label}<small>${count(n)}</small></dt><dd data-energy="${key}">${n?cal(value):'—'}</dd></div>`;
  const delta=Math.round(totals.difference);
  const balance=!totals.comparable?localeText('热量差','Balance','熱量差'):
    delta<0?localeText('预计热量盈余','Est. surplus','推定余剰量'):
    delta>0?localeText('预计热量缺口','Est. deficit','推定不足量'):localeText('热量平衡','Balanced','均衡');
  report.innerHTML=`<dl>
    ${metric('intake',localeText('已记摄入','Logged intake','記録済み摂取量'),totals.intakeDays,totals.intake)}
    ${metric('burn',localeText('预计消耗','Est. burn','推定消費量'),totals.burnDays,totals.burn)}
    ${metric('difference',balance,totals.comparable,Math.abs(delta))}
    </dl><p class="sub">${localeText('摄入合计只算已知热量。热量差只算能估计消耗、热量无缺项且已记两餐或标记完成的日期。','Intake includes known values. Balance counts days with estimated burn, no missing calories and two logged meals or a completion mark.','摂取量は記録済みの熱量の合計です。差は消費を推定でき、熱量の欠損がなく、2食以上または完了の記録がある日で計算します。')}</p>
    <p class="sub">${localeText('全天消耗按当时的身体档案和运动记录估计。','Daily burn uses the body profile and workouts for each date.','各日の身体情報と運動記録から消費量を推定します。')}</p>`;
}

function showEnergyRange(){
  const today=Core.day(),selected=foodDate();
  calendarFocus=selected>today?today:selected;
  const first=calendarDate(calendarFocus);
  first.setDate(first.getDate()-6);
  const range={start:Core.day(first),end:calendarFocus};
  const history=state.foodDiary.cyclePlans?.length;
  dialog(`<div class="food-calendar energy-range">
    <div class="energy-range-head">
      <h2>${localeText('区间统计','Date range','期間集計')}</h2>
      <p class="energy-range-selection" aria-live="polite"></p>
    </div>
    <div class="food-calendar-body"></div>
    <div class="energy-range-summary">
      <div class="energy-range-report" aria-live="polite"></div>
      <p class="sub">${localeText('依次点选两个日期，点同一天两次可看单日。','Choose two dates or tap one twice for a single day.','2つの日付を選択。同じ日を2回タップすると1日分を表示します。')}</p>
      ${history?'<button type="button" class="small-link" data-energy-history>'+localeText('历史周期计划','Previous plans','過去のプラン')+'</button>':''}
    </div>
  </div>`);
  if(history)$('[data-energy-history]').onclick=showCyclePlans;
  updateEnergyRange(range);
  bindFoodCalendar(range);
}

function showCyclePlans(){
  const plans=[...state.foodDiary.cyclePlans].sort((a,b)=>b.updatedAt-a.updatedAt);
  dialog(`<h2>历史周期计划</h2><ul class="food-meal-entries">${plans.map(plan=>`<li><button type="button" class="food-row" data-cycle-open="${esc(plan.id)}"><span><strong>${esc(plan.title)}</strong><small>${plan.startDate} 至 ${plan.endDate}</small></span><span>${cycleLabels[plan.status]}</span></button></li>`).join('')}</ul>
    <button type="button" class="btn secondary" id="energy-range-back">返回区间统计</button>`);
  $('#energy-range-back').onclick=showEnergyRange;
  for(const button of $('#modal').querySelectorAll('[data-cycle-open]'))button.onclick=()=>showCyclePlan(plans.find(plan=>plan.id===button.dataset.cycleOpen));
}

function editCyclePlan(plan){
  const weekdays=['日','一','二','三','四','五','六'];
  dialog(`<h2>编辑周期</h2><form id="cycle-plan-form" class="fitness-form">
    <label>名称 <input name="title" maxlength="80" value="${esc(plan.title||'')}" required></label>
    <div class="fitness-fields"><label>开始日期 <input type="date" name="startDate" value="${plan.startDate}" required></label>
    <label>结束日期 <input type="date" name="endDate" value="${plan.endDate}" required></label>
    <label>全天消耗 <select name="energyMode"><option value="routine-plus-training">日常活动 + 训练</option>
    <option value="tdee" ${plan.energyMode==='tdee'?'selected':''}>活动系数已含训练（TDEE）</option></select></label></div>
    <fieldset><legend>每周目标</legend>${weekdays.map((name,i)=>
       `<fieldset class="fitness-fields fitness-fields-three"><legend>周${name}</legend>
       <label>摄入（kcal）<input type="number" name="kcal-${i}" min="1" max="20000" step="any" value="${plan.targetsByWeekday?.[i]?.kcal??''}"></label>
       <label>蛋白质（g）<input type="number" name="protein-${i}" min="0" max="2000" step="any" value="${plan.targetsByWeekday?.[i]?.protein??''}"></label>
       <label>训练 <select name="training-${i}"><option value="">未设</option>
       <option value="yes" ${plan.targetsByWeekday?.[i]?.training===true?'selected':''}>训练</option>
       <option value="no" ${plan.targetsByWeekday?.[i]?.training===false?'selected':''}>休息</option></select></label></fieldset>`).join('')}</fieldset>
    <p class="sub">时区 ${esc(plan.timeZone)}。起止日期均计入周期，最多 366 天。</p>
    <output role="status"></output><button class="btn" type="submit">保存周期</button>
  </form>`);
  const form=$('#cycle-plan-form');
  form.onsubmit=event=>{
    event.preventDefault();
    const data=new FormData(form);
    const targetsByWeekday=Object.fromEntries(weekdays.map((_,i)=>[i,{
      kcal:form.elements.namedItem('kcal-'+i).valueAsNumber,protein:form.elements.namedItem('protein-'+i).valueAsNumber,
      training:data.get('training-'+i)===''?undefined:data.get('training-'+i)==='yes'
    }]));
    const next={...plan,targetsByWeekday,...Object.fromEntries(['title','startDate','endDate','energyMode'].map(key=>[key,data.get(key)]))};
    if(!saveCyclePlan(next)){form.querySelector('output').textContent='请检查日期范围、名称和存储空间。';return;}
    showCyclePlan(state.foodDiary.cyclePlans.find(item=>item.id===plan.id));
  };
}

function cycleChart(rows){
  const actual=rows.map(row=>row.intake), target=rows.map(row=>row.target.kcal);
  const max=Math.max(...actual.filter(Number.isFinite),...target.filter(Number.isFinite),1);
  const segments=(values,offset=0)=>{
    let writing=false;
    return values.map((value,i)=>{
      if(!Number.isFinite(value)){writing=false;return '';}
      const x=6+(i+offset)*288/Math.max(rows.length-1,1), y=96-value*90/max;
      const command=writing?'L':'M';
      writing=true;
      return command+x.toFixed(2)+' '+y.toFixed(2);
    }).join(' ');
  };
  const future=rows.findIndex(row=>row.future);
  const cut=future<0?rows.length:future;
  const dots=actual.map((value,i)=>Number.isFinite(value)?
    `<circle cx="${6+i*288/Math.max(rows.length-1,1)}" cy="${96-value*90/max}" r="1.8"></circle>`:'').join('');
  return `<figure class="cycle-chart"><figcaption>每日摄入 · 实际与计划（kcal）</figcaption>
    <svg role="img" aria-label="每日摄入与目标。缺失的实际记录留空，未来目标使用虚线。" viewBox="0 0 300 103">
      <path class="cycle-axis" d="M6 96H294"></path>
      <path class="cycle-target" d="${segments(target.slice(0,cut))}"></path>
      ${future>=0?`<path class="cycle-target" stroke-dasharray="4 3" d="${segments(target.slice(Math.max(cut-1,0)),Math.max(cut-1,0))}"></path>`:''}
      <path class="cycle-actual" d="${segments(actual)}"></path><g class="cycle-dots">${dots}</g>
    </svg><p class="sub">实际（实线与圆点） · 计划（未来为虚线） · 范围 0–${formatFood(max)} kcal</p></figure>`;
}

function editCycleOverride(plan,row){
  const previous=plan.overrides[row.day]||{};
  dialog(`<h2>${row.day} · 单日目标</h2><form id="cycle-override" class="fitness-form">
    <label>摄入（kcal）<input type="number" name="kcal" min="1" max="20000" step="any" value="${previous.kcal??''}"></label>
    <label>蛋白质（g）<input type="number" name="protein" min="0" max="2000" step="any" value="${previous.protein??''}"></label>
    <label>训练 <select name="training"><option value="">沿用周计划</option>
    <option value="yes" ${previous.training===true?'selected':''}>训练</option><option value="no" ${previous.training===false?'selected':''}>休息</option></select></label>
    <p class="sub">留空的目标沿用对应星期的设置。</p>
    <div class="actions"><button class="btn">保存单日目标</button><button type="button" class="btn secondary" id="cycle-override-back">返回</button></div></form>`);
  $('#cycle-override-back').onclick=()=>showCyclePlan(plan);
  $('#cycle-override').onsubmit=event=>{
    event.preventDefault();
    const {kcal,protein,training}=event.currentTarget.elements;
    const overrides={...plan.overrides};
    const next={...(Number.isFinite(kcal.valueAsNumber)?{kcal:kcal.valueAsNumber}:{}),
      ...(Number.isFinite(protein.valueAsNumber)?{protein:protein.valueAsNumber}:{}),
      ...(training.value?{training:training.value==='yes'}:{})};
    if(Object.keys(next).length)overrides[row.day]=next;
    else delete overrides[row.day];
    if(saveCyclePlan({...plan,overrides}))showCyclePlan(state.foodDiary.cyclePlans.find(item=>item.id===plan.id));
  };
}

function showCyclePlan(plan){
  const today=CyclePlans.today(plan.timeZone);
  const rows=CyclePlans.report(plan,state.foodDiary,FoodDiary.totals,Fitness,today);
  for(const row of rows)row.future=row.day>today;
  const complete=rows.filter(row=>row.complete);
  const trend=CyclePlans.trends(plan,state.foodDiary.profiles,today);
  const incomplete=rows.filter(row=>!row.deferred&&!row.complete).length;
  const total=field=>{
    const measured=complete.map(row=>row[field]).filter(Number.isFinite);
    return measured.length?foodEnergyLabel(measured.reduce((sum,value)=>sum+value,0))+' · '+measured.length+' 天':'—';
  };
  const day=foodDate();
  const current=rows.find(row=>row.day===day);
  const canPause=plan.status==='active'&&today>=plan.startDate&&today<=plan.endDate;
  const canResume=plan.status==='paused'&&today<=plan.endDate;
  dialog(`<h2>${esc(plan.title)}</h2><p>${plan.startDate} 至 ${plan.endDate} · ${cycleLabels[plan.status]}</p>
    <p>${complete.length} 天已记完 · ${incomplete} 天数据不完整</p>
    <p>累计能量差 ${total('difference')}<br>累计摄入目标偏差 ${total('deviation')}</p>
    <p class="sub">记录至少两餐或手动标为已记完。缺少热量的日期不计入累计。</p>
    ${current&&!current.deferred?`<button type="button" class="btn secondary" id="cycle-mark">${plan.completedDays.includes(day)?'撤销':'标记'} ${day} 已记完</button>`:''}
    ${cycleChart(rows)}
    ${trend.weights.length?`<p>7 日体重均值 ${formatFood(trend.weights[0].average)} → ${formatFood(trend.weights.at(-1).average)} kg</p><p class="sub">短期测量会随水分和糖原等因素波动。</p>`:''}
    ${trend.composition.length?`<p>同一方法测量（${esc(trend.method)}）</p><ul>${trend.composition.map(x=>`<li>${x.day} · 估算脂肪量 ${formatFood(x.fatKg)} kg · 去脂体重 ${formatFood(x.leanKg)} kg</li>`).join('')}</ul>`:''}
    <details><summary>每日实际与目标</summary><ul class="food-meal-entries">${rows.map(row=>`<li><strong>${row.day}</strong> · ${row.target.kcal!=null?'计划 '+foodEnergyLabel(row.target.kcal):'未设摄入目标'} · ${row.deferred?'暂不统计':row.complete?'实际 '+foodEnergyLabel(row.intake):'记录不完整'}${row.target.protein!=null?` · 蛋白质 ${row.protein==null?'—':formatFood(row.protein)} / ${formatFood(row.target.protein)} g`:''}
    ${typeof row.target.training==='boolean'?` · ${row.target.training?'训练':'休息'}${row.deferred?'':` · 已记 ${formatFood(row.trainingMinutes)} 分钟`}`:''}
    <button type="button" class="small-link" data-cycle-override="${row.day}">编辑日目标</button></li>`).join('')}</ul></details>
    <div class="actions"><button type="button" class="btn secondary" id="cycle-list">所有周期</button>
    <button type="button" class="btn secondary" id="cycle-edit">编辑</button>
    ${canPause||canResume?`<button type="button" class="btn secondary" id="cycle-pause">${canPause?'暂停':'继续'}</button>`:''}</div>`);
  const update=next=>{
    if(saveCyclePlan(next))showCyclePlan(state.foodDiary.cyclePlans.find(item=>item.id===plan.id));
  };
  for(const button of $('#modal').querySelectorAll('[data-cycle-override]'))
    button.onclick=()=>editCycleOverride(plan,rows.find(row=>row.day===button.dataset.cycleOverride));
  $('#cycle-list').onclick=showCyclePlans;
  $('#cycle-edit').onclick=()=>editCyclePlan(plan);
  if($('#cycle-mark'))$('#cycle-mark').onclick=()=>update({...plan,completedDays:plan.completedDays.includes(day)
    ?plan.completedDays.filter(item=>item!==day):[...plan.completedDays,day]});
  if($('#cycle-pause'))$('#cycle-pause').onclick=()=>{
    if(canPause)return update({...plan,status:'paused',pauses:[...plan.pauses,{from:today,to:null}]});
    const yesterday=new Date(Date.parse(today+'T00:00:00Z')-86400000).toISOString().slice(0,10);
    const pauses=plan.pauses.flatMap(item=>item.to!=null?[item]:item.from<today?[{...item,to:yesterday}]:[]);
    update({...plan,status:'active',pauses});
  };
}
