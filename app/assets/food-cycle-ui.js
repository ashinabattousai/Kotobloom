'use strict';

const cycleLabels={draft:'草稿',active:'进行中',paused:'暂停',ended:'已结束'};

function saveCyclePlan(plan){
  const cyclePlans=state.foodDiary.cyclePlans||[];
  const clean=CyclePlans.clean({...plan,updatedAt:Date.now()});
  if(!clean)return false;
  const next=cyclePlans.some(item=>item.id===clean.id)?cyclePlans.map(item=>item.id===clean.id?clean:item):[...cyclePlans,clean];
  return updateFoodDiary({...state.foodDiary,cyclePlans:next});
}

function showCyclePlans(){
  const plans=[...(state.foodDiary.cyclePlans||[])].sort((a,b)=>b.updatedAt-a.updatedAt);
  dialog(`<h2>周期计划</h2>${plans.length?`<ul class="food-meal-entries">${plans.map(plan=>`<li><button type="button" class="food-row" data-cycle-open="${esc(plan.id)}"><span><strong>${esc(plan.title)}</strong><small>${plan.startDate} 至 ${plan.endDate}</small></span><span>${cycleLabels[plan.status]}</span></button></li>`).join('')}</ul>`:'<p>为一段日期设定每日摄入目标。</p>'}<button type="button" class="btn" id="cycle-new">新建周期</button>`);
  $('#cycle-new').onclick=()=>editCyclePlan();
  for(const button of $('#modal').querySelectorAll('[data-cycle-open]'))button.onclick=()=>showCyclePlan(plans.find(plan=>plan.id===button.dataset.cycleOpen));
}

function editCyclePlan(existing){
  const day=foodDate();
  const plan=existing||{id:newFoodId('cycle'),startDate:day,endDate:day,goal:'custom',status:'active',
    energyMode:Fitness.effective(state.foodDiary.profiles,day)?.energyMode||'routine-plus-training',
    timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone};
  const weekdays=['日','一','二','三','四','五','六'];
  dialog(`<h2>${existing?'编辑周期':'新建周期'}</h2><form id="cycle-plan-form" class="fitness-form">
    <label>名称 <input name="title" maxlength="80" value="${esc(plan.title||'')}" required></label>
    <div class="fitness-fields"><label>开始日期 <input type="date" name="startDate" value="${plan.startDate}" required></label>
    <label>结束日期 <input type="date" name="endDate" value="${plan.endDate}" required></label>
    <label>全天消耗 <select name="energyMode"><option value="routine-plus-training">日常活动 + 训练</option>
    <option value="tdee" ${plan.energyMode==='tdee'?'selected':''}>活动系数已含训练（TDEE）</option></select></label></div>
    <fieldset><legend>每周摄入目标（kcal）</legend><div class="fitness-fields fitness-fields-three">${weekdays.map((name,i)=>
       `<label>周${name} <input type="number" name="kcal-${i}" min="1" max="20000" step="any" value="${plan.targetsByWeekday?.[i]?.kcal??''}"></label>`).join('')}</div></fieldset>
    <p class="sub">时区 ${esc(plan.timeZone)}。起止日期均计入周期，最多 366 天。</p>
    <output role="status"></output><button class="btn" type="submit">保存周期</button>
  </form>`);
  const form=$('#cycle-plan-form');
  form.onsubmit=event=>{
    event.preventDefault();
    const data=new FormData(form);
    const targetsByWeekday=Object.fromEntries(weekdays.map((_,i)=>[i,{
      ...plan.targetsByWeekday?.[i],kcal:form.elements.namedItem('kcal-'+i).valueAsNumber
    }]));
    const next={...plan,targetsByWeekday,...Object.fromEntries(['title','startDate','endDate','energyMode'].map(key=>[key,data.get(key)]))};
    if(!saveCyclePlan(next)){form.querySelector('output').textContent='请检查日期范围、名称和存储空间。';return;}
    showCyclePlan(state.foodDiary.cyclePlans.find(item=>item.id===plan.id));
  };
}

function showCyclePlan(plan){
  const today=CyclePlans.today(plan.timeZone);
  const rows=CyclePlans.report(plan,state.foodDiary,FoodDiary.totals,Fitness,today);
  const complete=rows.filter(row=>row.complete);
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
    <details><summary>每日实际与目标</summary><ul class="food-meal-entries">${rows.map(row=>`<li><strong>${row.day}</strong> · ${row.target.kcal!=null?'计划 '+foodEnergyLabel(row.target.kcal):'未设摄入目标'} · ${row.deferred?'暂不统计':row.complete?'实际 '+foodEnergyLabel(row.intake):'记录不完整'}</li>`).join('')}</ul></details>
    <div class="actions"><button type="button" class="btn secondary" id="cycle-list">所有周期</button>
    <button type="button" class="btn secondary" id="cycle-edit">编辑</button>
    ${canPause||canResume?`<button type="button" class="btn secondary" id="cycle-pause">${canPause?'暂停':'继续'}</button>`:''}</div>`);
  const update=next=>{
    if(saveCyclePlan(next))showCyclePlan(state.foodDiary.cyclePlans.find(item=>item.id===plan.id));
  };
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

document.addEventListener('click',event=>{
  if(event.target.closest('[data-action="food-cycle"]'))showCyclePlans();
});
