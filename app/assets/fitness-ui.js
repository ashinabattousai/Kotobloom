'use strict';

const fitnessFields={
  distance:['距离 km','Distance (km)','距離 (km)'],pace:['配速 分:秒/km','Pace (min:sec/km)','ペース (分:秒/km)'],
  elevation:['累计爬升 m','Elevation gain (m)','獲得標高 (m)'],grade:['坡度 %','Incline (%)','傾斜 (%)'],
  floors:['楼层','Floors','階数'],steps:['步数','Steps','歩数'],level:['器材档位','Machine level','マシンレベル'],
  movement:['动作','Exercise name','種目'],load:['显示配重 kg','Indicated load (kg)','表示重量 (kg)'],
  sets:['组数','Sets','セット数'],reps:['每组次数','Reps per set','1セットの回数'],
  swimMetres:['距离 m','Distance (m)','距離 (m)'],jumpCount:['总跳数','Total jumps','合計回数'],
  targetPart:['训练部位','Training area','トレーニング部位'],stroke:['泳姿','Stroke','泳法'],
  rest:['组间休息秒数','Rest between sets (s)','セット間の休憩 (秒)'],watts:['平均功率 W','Average power (W)','平均出力 (W)']
};
const fitnessEffort={
  light:['轻松','Easy','楽'],moderate:['中等','Moderate','中程度'],vigorous:['高强度','Vigorous','高強度']
};
const fitnessMacro={
  protein:['蛋白质','Protein','たんぱく質'],fat:['脂肪','Fat','脂質'],carbs:['碳水','Carbs','炭水化物']
};
const fl=labels=>localeText(...labels);
const fdate=()=>foodDate();
const dateWorkouts=day=>state.foodDiary.workouts.filter(workout=>workout.day===day);
const fitnessForDay=(day,sessions=dateWorkouts(day))=>Fitness.summary(Fitness.effective(state.foodDiary.profiles,day),sessions);
const cal=value=>formatFood(Math.round(value))+' kcal';
const foption=(key,caption,active)=>'<option value="'+key+'"'+(String(active)===String(key)?' selected':'')+'>'+esc(caption)+'</option>';
const fnumber=(key,label,value,min,max,step='any',required=false)=>
  '<label class="fitness-field"><span>'+esc(label)+'</span><input name="'+key+'" type="number" inputmode="decimal" min="'+min+'" max="'+max+'" step="'+step+'" value="'+(value??'')+'" '+(required?'required':'')+'></label>';
const fselect=(key,label,items,value)=>'<label class="fitness-field"><span>'+esc(label)+'</span><select name="'+key+'" aria-label="'+esc(label)+'">'+items.map(([id,caption])=>foption(id,caption,value)).join('')+'</select></label>';
const byLabel=items=>Object.entries(items).map(([key,labels])=>[key,fl(labels)]);
const fbutton=(name,caption,value='',style='secondary')=>
  '<button type="button" class="btn '+style+'" data-action="'+name+'" data-value="'+esc(value)+'">'+esc(caption)+'</button>';
const fitnessGoals={
  cut_mild:['温和减脂','Gentle cut','緩やかな減量'],cut:['减脂','Cut','減量'],
  maintain:['维持','Maintain','維持'],bulk:['增肌','Gain','増量']
};
const workoutLabel=e=>e.planMet!=null&&e.targetPart?fl(Fitness.parts[e.targetPart]):fl(Fitness.kinds[e.kind].label);
const minutesLabel=minutes=>formatFood(minutes)+' min';
const chooseLabel=()=>localeText('可不填','Optional','任意');

let fitnessLogOpen=false,fitnessPlanRequest=0;
function fitnessMarkup(day,energy,intake,goal,sessions){
  const p=Fitness.effective(state.foodDiary.profiles,day);
  const remaining=goal===null?0:goal-intake;
  const percent=goal?Math.min(100,Math.max(0,intake/goal*100)):0;
  const goalButtons=Object.entries(fitnessGoals).map(([id,labels])=>
    `<button type="button" class="fitness-chip" data-action="fitness-goal" data-value="${id}" aria-pressed="${id===energy.goalMode}">${fl(labels)}</button>`).join('');
  const metric=(label,value)=>`<div><span>${label}</span><strong>${value}</strong></div>`;
  const loggedMinutes=sessions.reduce((sum,e)=>sum+e.minutes,0);
  const hasRecent=state.foodDiary.workouts.some(e=>e.day<=day);
  return `<section class="card fitness-card" aria-labelledby="fitness-title">
    <div class="fitness-head">
      <h2 id="fitness-title"><span class="fitness-title-icon">${icon('dumbbell',20)}</span>${localeText('能量与训练','Energy & training','エネルギーと運動')}</h2>
      <div class="fitness-utility">
        ${fbutton('fitness-profile',localeText('身体档案','Body profile','身体情報'),'','ghost')}
        ${fbutton('fitness-week',localeText('近 7 日','Last 7 days','直近7日'),'','ghost')}
      </div>
    </div>
    <div class="fitness-dashboard">
      <div class="fitness-balance" data-has-goal="${goal!==null}">
        <div class="fitness-energy-lead">
          <div class="fitness-budget">
            <span>${goal===null?localeText('已记摄入','Logged intake','記録済み摂取量'):localeText('当日摄入目标','Daily intake target','1日の摂取目標')}</span>
            <strong class="fitness-target">${formatFood(goal??intake)} <small>kcal</small></strong>
            ${goal===null?`<p class="sub">${localeText('添加身体档案，查看当天热量目标。','Add a body profile to see your daily calorie target.','身体情報を追加すると、摂取目標が表示されます。')}</p>`:
              `<span class="fitness-remaining">${remaining<0?localeText('超出目标','Above target','目標超過'):localeText('距目标还差','Remaining to target','目標まで')} <strong>${formatFood(Math.abs(remaining))} kcal</strong></span>`}
          </div>
          ${goal===null?`<div class="fitness-energy-ring" aria-hidden="true"><span>${icon('utensils',26)}</span></div>`:
            `<div class="fitness-energy-ring" style="--fitness-progress:${percent}%" role="progressbar" aria-valuemin="0" aria-valuemax="100"
              aria-valuenow="${Math.round(percent)}" aria-label="${localeText('摄入目标进度','Intake target progress','摂取目標の進捗')}"><span>${Math.round(percent)}<small>%</small></span></div>`}
        </div>
        ${goal!==null?`<div class="fitness-budget-detail"><span>${localeText('已记摄入','Logged intake','記録済み摂取量')} <b>${formatFood(intake)} kcal</b></span>
          ${p?`<span>${localeText('全天预计消耗','Estimated daily burn','1日の推定消費量')} <b>${cal(energy.total)}</b></span>`:''}</div>`:''}
        ${p?`<div class="fitness-goals" role="group" aria-label="${localeText('目标模式','Goal mode','目標モード')}">${goalButtons}</div>
          ${FoodDiary.goalOn(state.foodDiary,day)!=null?`<small>${localeText('当前使用手动摄入目标','Using your custom intake target','手動で設定した摂取目標を使用中')}</small>`:''}`:''}
      </div>
      <div class="fitness-metrics" aria-label="${localeText('身体与活动指标','Body and activity metrics','身体と活動の指標')}">
        ${metric(localeText('静息代谢','Resting energy','安静時消費量'),p?cal(energy.resting):'—')}
        ${metric(localeText('日常活动基线','Daily baseline','日常活動込み'),p?cal(energy.routine):'—')}
        ${metric(localeText('净运动消耗','Net exercise','運動の追加分'),'+'+cal(energy.training))}
        ${metric('BMI',p?formatFood(energy.bmi):'—')}
      </div>
    </div>
    <div class="fitness-training">
      <div class="fitness-training-head">
        <h3>${localeText('按部位开练','Train by area','部位から選ぶ')}</h3>
        <div class="fitness-actions">
          ${fbutton('fitness-plan',localeText('训练计划','Training plan','運動プラン'))}
          ${fbutton('fitness-add',localeText('＋ 记运动','＋ Log workout','＋ 運動を記録'),'','fitness-primary')}
        </div>
      </div>
      <div class="fitness-parts">${Object.entries(Fitness.parts).map(([id,label])=>`<button type="button" data-action="fitness-plan" data-value="${id}"><span>${fl(label)}</span>${icon('arrow',14)}</button>`).join('')}</div>
      ${hasRecent?`<button type="button" class="small-link fitness-repeat" data-action="fitness-recent">${localeText('复用最近运动','Repeat recent','最近の運動を再記録')} ${icon('arrow',14)}</button>`:''}
    </div>
    ${sessions.length?'':`<div class="fitness-log-empty"><strong>${localeText('当天运动','Workouts for this day','この日の運動')}</strong><span>${localeText('还没有运动记录','No workouts logged','運動記録なし')}</span></div>`}
    ${sessions.length?`<details class="fitness-log"${fitnessLogOpen?' open':''}><summary>${localeText('当天运动','Workouts for this day','この日の運動')} · ${sessions.length} · ${minutesLabel(loggedMinutes)} · +${cal(energy.training)}</summary>
     <ul>${sessions.map((e,index)=>`<li><button type="button" data-action="fitness-edit" data-value="${e.id}"><span><strong>${workoutLabel(e)}</strong>
     <small>${esc(workoutDetails(e))}</small></span><b>+${cal(energy.sessionBurns[index])}</b></button></li>`).join('')}</ul></details>`:''}
    ${p?`<details class="fitness-method"><summary>${localeText('消耗怎么算','How burn is estimated','消費量の計算方法')}</summary>
      <p class="sub">${localeText('全天预计消耗 = 静息代谢 × 日常活动系数 + 净运动消耗。公式和运动参数给出估算值。设备记录的活动热量直接计入，同一段运动只需记录一次。','Estimated burn adds routine activity and net exercise. Equations and activity details provide estimates. Device active calories count directly. Log each session once.','推定消費量は日常活動込みの消費量と運動追加分の合計です。計算式と運動情報による推定値です。機器の活動カロリーはそのまま加算します。同じ運動は1回記録してください。')}</p></details>`:''}
  </section>`;
}

function workoutDetails(e){
  const distance=Fitness.distanceOf(e);
  const paceText=Fitness.kinds[e.kind].fields.includes('pace')?displayPace(Fitness.paceOf(e)):'';
  const extra=Fitness.kinds[e.kind].fields.filter(key=>e[key]!=null&&typeof e[key]==='number'&&!['distance','pace'].includes(key))
    .map(key=>fl(fitnessFields[key])+' '+formatFood(e[key]));
  const format=Fitness.formats[e.kind]?.[e.movement];
  const movements=e.planItems?localeText(e.planItems+' 个动作',e.planItems+' movements',e.planItems+' 種目'):format?fl(format):e.movement;
  return [movements,minutesLabel(e.minutes),distance?formatFood(distance)+' km':'',paceText,fl(fitnessEffort[e.effort]),...extra].filter(Boolean).join(' · ');
}
function displayPace(pace){
  if(!pace)return '';
  const seconds=Math.round(pace*60);
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+' /km';
}
function readFitnessForm(form){
  return Object.fromEntries([...form.elements].filter(el=>el.name).map(el=>[el.name,el.type==='number'?(el.value===''?null:el.valueAsNumber):el.value]));
}

function showFitnessProfile(){
  const day=fdate();
  const current=Fitness.effective(state.foodDiary.profiles,day);
  const p=current||{activity:0,split:[20,30,50]};
  const preferred=Object.keys(fitnessMacro);
  dialog(`<h2>${localeText('身体档案','Body profile','身体情報')}</h2>
   <p class="sub">${esc(day)} · ${localeText('从这一天起生效，保留此前档案。','Applies from this date forward. Earlier profiles stay in place.','この日から適用され、それ以前の記録は保持されます。')}</p>
   <form id="fitness-profile" class="fitness-form">
    <div class="fitness-fields fitness-fields-three">
    ${fnumber('age',localeText('年龄 岁','Age (years)','年齢 (歳)'),p.age,19,78,1,true)}
    ${fnumber('cm',localeText('身高 cm','Height (cm)','身長 (cm)'),p.cm,100,250,0.1,true)}
    ${fnumber('kg',localeText('体重 kg','Weight (kg)','体重 (kg)'),p.kg,30,400,0.1,true)}
    ${fselect('sex',localeText('公式使用的生理性别','Sex for equation','計算式で用いる性別'),[['',localeText('请选择','Select','選択してください')],['male',localeText('男性','Male','男性')],['female',localeText('女性','Female','女性')]],p.sex)}
    ${fnumber('bodyFat',localeText('体脂率 %（选填）','Body fat % (optional)','体脂肪率 %（任意）'),p.bodyFat,4,60,0.1)}
    ${fselect('activity',localeText('日常活动，不含训练','Daily routine, excluding workouts','日常活動（運動を除く）'),[
      [0,localeText('久坐 · ×1.20','Mostly seated · ×1.20','座りがち · ×1.20')],
      [1,localeText('常走动 · ×1.35','Regular walking · ×1.35','歩くことが多い · ×1.35')],
      [2,localeText('日常工作活动多 · ×1.50','Active daily work · ×1.50','身体を動かす仕事 · ×1.50')],
      [3,localeText('高体力日常活动 · ×1.65','Very active daily work · ×1.65','身体をよく動かす仕事 · ×1.65')]],p.activity)}
    </div><div class="fitness-fields">
    ${fnumber('restHr',localeText('静息心率 bpm（选填）','Resting heart rate (optional bpm)','安静時心拍数 bpm（任意）'),p.restHr,35,120,1)}
    ${fselect('goalMode',localeText('能量目标','Energy goal','エネルギー目標'),byLabel(fitnessGoals),p.goalMode||'maintain')}
    </div><fieldset><legend>${localeText('三大营养素热量占比','Macro energy split','栄養素のエネルギー比率')}</legend>
    <div class="fitness-fields fitness-fields-three">${preferred.map((key,i)=>fnumber(key,fl(fitnessMacro[key])+' %',p.split[i],[10,20,45][i],[35,35,65][i],1,true)).join('')}</div></fieldset>
    <p class="sub">${localeText('选填体脂率可用去脂体重估算静息代谢。比例合计需为 100%。','An optional body fat value uses lean mass to estimate resting energy. Percentages must total 100%.','体脂肪率を入力すると除脂肪体重から安静時消費量を推定します。比率の合計は100%です。')}</p>
    <p class="sub">${localeText('档案和运动记录保存在本机，并随学习备份导出。','Profiles and workouts stay on this device and are included in study backups.','身体情報と運動記録は端末内に保存され、学習バックアップに含まれます。')}</p>
    <output class="fitness-validation" role="status"></output><button type="submit" class="btn">${localeText('保存档案','Save profile','保存')}</button>
    ${current?fbutton('fitness-clear-profile',localeText('从当天停止使用','Stop using from this date','この日から使用を停止')):''}
   </form>`);
  const form=$('#fitness-profile');
  form.onsubmit=e=>{
    e.preventDefault();
    const data=readFitnessForm(form);
    const next=Fitness.profile({...data,activity:Number(data.activity),split:preferred.map(k=>data[k])});
    if(!next){form.querySelector('output').textContent=localeText('请选择生理性别，并检查三项占比是否合计 100%。','Select a sex for the formula and check that the percentages total 100%.','性別を選択し、比率の合計が100%になるように入力してください。');return;}
    finishFoodSave({...state.foodDiary,profiles:{...state.foodDiary.profiles,[day]:next}},localeText('已保存档案','Profile saved','身体情報を保存しました'));
  };
}

function recentFitnessWorkouts(day){
  const unique=new Map();
  const candidates=state.foodDiary.workouts.filter(e=>e.day<=day).reverse().sort((a,b)=>b.day.localeCompare(a.day));
  for(const item of candidates){
    const key=JSON.stringify([item.kind,item.targetPart||'',item.movement?.toLowerCase()||'']);
    if(!unique.has(key))unique.set(key,item);
    if(unique.size===5)break;
  }
  return [...unique.values()];
}

function showFitnessWorkout(seed,editing=false){
  const day=fdate(), profile=Fitness.effective(state.foodDiary.profiles,day);
  const e=seed?(editing?seed:{...seed,manual:null,manualType:'active'})
    :{kind:'run',effort:'moderate',weight:profile?.kg};
  const recent=editing?[]:recentFitnessWorkouts(day);
  const presets=[['run',30],['walk',30],['weights',45],['outdoor_bike',30]];
  const chip=(key,label,value)=>`<button type="button" class="fitness-chip" data-${key}="${esc(value)}">${esc(label)}</button>`;
  const groups=category=>Object.entries(Fitness.categories).filter(([id])=>!category||id===category).map(([id,label])=>
    `<optgroup label="${esc(fl(label))}">${Object.entries(Fitness.kinds).filter(([,kind])=>kind.category===id)
      .map(([key,kind])=>foption(key,fl(kind.label),e.kind)).join('')}</optgroup>`).join('');
  dialog(`<h2>${editing?localeText('编辑运动','Edit workout','運動を編集'):localeText('记运动','Log workout','運動を記録')}</h2>
    <p class="sub">${esc(day)}</p>
    <form id="fitness-workout" class="fitness-form">
      ${editing?'':`<div class="fitness-chips fitness-presets" aria-label="${localeText('常用运动','Workout presets','よく使う種目')}">
        ${presets.map(([kind,mins])=>chip('preset',fl(Fitness.kinds[kind].label)+' · '+minutesLabel(mins),kind)).join('')}
      </div>`}
      ${recent.length?`<details class="fitness-recent"${seed?' open':''}><summary>${localeText('最近运动','Recent workouts','最近の運動')}</summary>
        <div class="fitness-chips">${recent.map(item=>chip('repeat',workoutLabel(item)+' · '+minutesLabel(item.minutes),item.id)).join('')}</div>
      </details>`:''}
      <div class="fitness-chips" role="group" aria-label="${localeText('运动分类','Activity category','運動の分類')}">
        ${[['',localeText('全部','All','すべて')],...byLabel(Fitness.categories)].map(([id,label])=>
          `<button type="button" class="fitness-chip" data-category="${id}" aria-pressed="${!id}">${label}</button>`).join('')}
      </div>
      <div class="fitness-fields">
        <label class="fitness-field"><span>${localeText('运动项目','Activity','運動種目')}</span><select name="kind" aria-label="${localeText('运动项目','Activity','運動種目')}">${groups('')}</select></label>
        ${fnumber('minutes',localeText('总时长 分钟','Total duration (min)','合計時間 (分)'),e.minutes,0.1,720,0.1,true)}
        ${fnumber('weight',localeText('运动时体重 kg','Weight during exercise (kg)','運動時体重 (kg)'),e.weight,30,400,0.1,true)}
        ${fselect('effort',localeText('整体强度','Overall effort','全体の強度'),byLabel(fitnessEffort),e.effort)}
      </div>
      <div class="fitness-fields" id="workout-details"></div>
      <details class="fitness-device"${e.manual!=null||e.avgHr!=null?' open':''}>
        <summary>${localeText('设备热量与心率','Device calories & heart rate','機器の消費量と心拍数')}</summary>
        <div class="fitness-fields">
          ${fnumber('manual',localeText('设备显示 kcal','Device reading (kcal)','機器の表示 (kcal)'),e.manual,0,6000)}
          ${fselect('manualType',localeText('读数类型','Reading type','表示の種類'),[
            ['active',localeText('活动热量','Active calories','活動カロリー')],
            ['total',localeText('总热量（含静息）','Total (incl. resting)','総消費（安静時を含む）')]],e.manualType)}
          ${fnumber('avgHr',localeText('平均心率 bpm','Average heart rate (bpm)','平均心拍数 (bpm)'),e.avgHr,...Fitness.ranges.avgHr,1)}
        </div>
      </details>
      <p class="sub workout-method"></p>
      <div class="fitness-form-footer"><output class="fitness-validation fitness-estimate" role="status"></output>
      <div class="fitness-actions">
        <button class="btn" type="submit">${localeText('保存运动','Save workout','運動を保存')}</button>
        ${editing?fbutton('fitness-remove',localeText('删除运动','Delete workout','運動を削除'),e.id):''}
      </div></div>
    </form>`);

  const form=$('#fitness-workout'), controls=form.elements;
  const fields=$('#workout-details'), output=form.querySelector('output');
  const detailsByKind=new Map();
  let kind=e.kind, current=e;
  const setValue=(key,value)=>{controls[key].value=value??'';};
  function workoutValues(){
    const data=readFitnessForm(form);
    if('pace' in data)data.pace=Fitness.parsePace(data.pace);
    if(data.swimUnit==='km'&&data.swimMetres!=null)data.swimMetres*=1000;
    if(current.kind===kind&&current.planMet!=null){
      data.planMet=current.planMet;
      data.planItems=current.planItems;
      if(!controls.targetPart)data.targetPart=current.targetPart;
    }
    return data;
  }
  let swimUnit='m';
  function updateFields(data){
    swimUnit=data.swimUnit||'m';
    fields.innerHTML=Fitness.kinds[kind].fields.map(key=>{
      const label=fl(fitnessFields[key]);
      if(key==='targetPart'||key==='stroke')return fselect(key,label,[['',chooseLabel()],...byLabel(key==='stroke'?Fitness.strokes:Fitness.parts)],data[key]);
      if(key==='swimMetres'){
        const unitSelect=fselect('swimUnit',localeText('距离单位','Distance unit','距離の単位'),[['m','m'],['km','km']],data.swimUnit||'m');
        const valueInput=fnumber(key,localeText('游泳距离','Swim distance','水泳距離'),data[key],...(data.swimUnit==='km'?[0.001,30]:Fitness.ranges[key]));
        return valueInput+unitSelect;
      }
      if(key==='movement'&&Fitness.formats[kind]&&(!data.movement||Object.hasOwn(Fitness.formats[kind],data.movement))){
        return fselect(key,localeText('运动形式','Format','形式'),[['',chooseLabel()],...byLabel(Fitness.formats[kind])],data.movement);
      }
      if(key==='movement')return `<label class="fitness-field"><span>${label}</span><input name="movement" maxlength="80" value="${esc(data.movement||'')}"></label>`;
      if(key==='pace')return `<label class="fitness-field"><span>${label}</span><input name="pace" inputmode="text" maxlength="8" placeholder="6:30" value="${esc(typeof data.pace==='number'?displayPace(data.pace).split(' ')[0]:data.pace||'')}"></label>`;
      return fnumber(key,label,data[key],...Fitness.ranges[key]);
    }).join('');
    form.querySelector('.workout-method').textContent=Fitness.kinds[kind].fields.includes('pace')
      ?localeText('填写距离或配速即可，估算值随输入更新。','Enter distance or pace to update the estimate.','距離かペースを入力すると推定値が更新されます。')
      :Fitness.kinds[kind].category==='strength'
        ?localeText('总时长包含组间休息。','Include rests in the total duration.','合計時間にはセット間の休憩を含めます。'):'';
  }
  function preview(){
    const data=Fitness.exercise(workoutValues());
    if(!data){
      output.textContent=localeText('输入有效时长和体重后显示估算','Enter a valid duration and weight for an estimate','有効な時間と体重を入力すると推定値を表示');
      return;
    }
    const {net,gross,intensity}=Fitness.estimate(data,profile);
    output.innerHTML=`<span>${localeText('预计净消耗','Estimated net burn','推定追加消費量')} <strong>+${cal(net)}</strong></span>
      <small>${localeText('估算总消耗','Estimated total','推定総消費量')} ${cal(gross)}
      ${data.manual==null?' · '+formatFood(intensity)+' MET':''}</small>`;
  }
  function selectKind(next){
    detailsByKind.set(kind,readFitnessForm(form));
    kind=next;
    updateFields(detailsByKind.get(kind)||{});
    preview();
  }
  function applyTemplate(item){
    current=item;
    controls.kind.innerHTML=groups('');
    form.querySelectorAll('[data-category]').forEach(button=>button.setAttribute('aria-pressed',String(!button.dataset.category)));
    kind=item.kind;
    setValue('kind',kind);
    setValue('minutes',item.minutes);
    setValue('weight',item.weight??profile?.kg);
    setValue('effort',item.effort);
    setValue('avgHr',item.avgHr);
    setValue('manual',null);
    setValue('manualType','active');
    detailsByKind.clear();
    updateFields(item);
    preview();
  }

  updateFields(e);
  controls.kind.addEventListener('change',()=>{if(kind!==controls.kind.value)selectKind(controls.kind.value);});
  form.addEventListener('change',event=>{
    if(event.target!==controls.swimUnit)return;
    const next=controls.swimUnit.value;
    if(next===swimUnit)return;
    const input=controls.swimMetres;
    if(input.value)input.value=next==='km'?input.valueAsNumber/1000:input.valueAsNumber*1000;
    const [min,max]=next==='km'?[0.001,30]:Fitness.ranges.swimMetres;
    input.min=min;
    input.max=max;
    swimUnit=next;
    preview();
  });
  form.addEventListener('input',event=>{if(event.target!==controls.kind&&event.target!==controls.swimUnit)preview();});
  form.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(button.hasAttribute('data-category')){
      const category=button.dataset.category;
      const previous=kind;
      controls.kind.innerHTML=groups(category);
      if([...controls.kind.options].some(option=>option.value===previous))setValue('kind',previous);
      else selectKind(controls.kind.value);
      form.querySelectorAll('[data-category]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
    }else if(button.dataset.preset){
      applyTemplate({kind:button.dataset.preset,minutes:presets.find(([id])=>id===button.dataset.preset)[1],effort:'moderate'});
    }else if(button.dataset.repeat){
      applyTemplate(recent.find(item=>item.id===button.dataset.repeat));
    }
  });
  preview();
  form.onsubmit=event=>{
    event.preventDefault();
    const data=Fitness.exercise(workoutValues());
    if(!data){
      output.textContent=localeText('检查输入范围。距离、配速和时长需相符。','Check the input ranges and make sure distance, pace and duration agree.','入力範囲と距離・ペース・時間の組み合わせを確認してください。');
      return;
    }
    saveFitnessWorkout(day,data,editing?e.id:null);
  };
}

function saveFitnessWorkout(day,data,id){
  const workout={id:id||newFoodId('workout'),day,...data};
  const existing=state.foodDiary.workouts;
  const workouts=id?existing.map(item=>item.id===id?workout:item):[...existing,workout];
  fitnessLogOpen=true;
  finishFoodSave({...state.foodDiary,workouts},localeText('运动已计入当天消耗','Workout added to the daily burn','この日の消費量に追加しました'));
}

function selectFitnessGoal(day,mode){
  const profile=Fitness.effective(state.foodDiary.profiles,day);
  if(!profile||!Object.hasOwn(Fitness.goals,mode)||(profile.goalMode||'maintain')===mode)return;
  const profiles={...state.foodDiary.profiles,[day]:{...profile,goalMode:mode}};
  if(!updateFoodDiary({...state.foodDiary,profiles}))return;
  renderFoodDiary();
  document.querySelector('[data-action="fitness-goal"][data-value="'+mode+'"]')?.focus({preventScroll:true});
}

function showFitnessWeeklySummary(){
  const selected=calendarDate(fdate());
  const days=Array.from({length:7},(_,index)=>{
    const date=new Date(selected);
    date.setDate(date.getDate()+index-6);
    return {day:Core.day(date),date,entries:[],workouts:[]};
  });
  const byDate=new Map(days.map(item=>[item.day,item]));
  const diary=state.foodDiary;
  for(const entry of diary.entries)byDate.get(entry.day)?.entries.push(entry);
  for(const workout of diary.workouts)byDate.get(workout.day)?.workouts.push(workout);
  const parts=new Map();
  let minutes=0, net=0, comparable=0, difference=0;
  for(const item of days){
    const {entries,workouts}=item;
    const energy=fitnessForDay(item.day,workouts);
    const {values,missing}=FoodDiary.totals(entries);
    item.intake=entries.some(entry=>entry.food.kcal!=null)?values.kcal:null;
    item.burn=energy.total;
    item.partial=missing.has('kcal');
    net+=energy.training;
    if(item.intake!=null&&!item.partial&&item.burn!=null){
      comparable++;
      difference+=item.burn-item.intake;
    }
    for(const workout of workouts){
      minutes+=workout.minutes;
      const part=workout.targetPart||(workout.kind==='core'?'core':Fitness.kinds[workout.kind].category==='cardio'?'cardio_mobility':'other');
      const value=parts.get(part)||{count:0,minutes:0};
      value.count++;
      value.minutes+=workout.minutes;
      parts.set(part,value);
    }
  }
  const max=Math.max(1,...days.flatMap(item=>[item.intake||0,item.burn||0]));
  const intakeLabel=localeText('已记摄入','Logged intake','記録済み摂取量');
  const burnLabel=localeText('预计总消耗','Estimated burn','推定消費量');
  const dayFormat=new Intl.DateTimeFormat(document.documentElement.lang,{month:'numeric',day:'numeric'});
  const chartBar=(value,type)=>`<span class="fitness-week-bar is-${type}" style="--bar:${value==null?0:value/max*100}%"></span>`;
  const stat=(label,value)=>`<div><span>${label}</span><strong>${value}</strong></div>`;
  dialog(`<h2>${localeText('近 7 日能量与训练','7-day energy & training','直近7日のエネルギーと運動')}</h2>
    <p class="sub">${days[0].day} – ${days.at(-1).day}</p>
    <div class="fitness-week-stats fitness-metrics">
      ${stat(localeText('训练时长','Training time','運動時間'),minutesLabel(minutes))}
      ${stat(localeText('净运动消耗','Net exercise','運動の追加分'),cal(net))}
      ${stat(localeText('平均消耗 − 已记摄入','Avg. burn − logged intake','平均消費量 − 記録済み摂取量'),comparable?cal(difference/comparable):'—')}
    </div>
    <p class="sub">${localeText('平均差额仅统计有预计消耗和完整热量记录的日期。','The average includes days with a burn estimate and calorie values for all logged foods.','平均は消費量の推定があり、記録した食品すべてにカロリー値がある日を集計します。')}</p>
    <div class="fitness-week-legend" aria-hidden="true"><span>${intakeLabel}</span><span>${burnLabel}</span></div>
    <ol class="fitness-week-chart">${days.map(item=>{
      const caption=dayFormat.format(item.date);
      const intake=item.intake==null?'—':cal(item.intake)+(item.partial?'*':'');
      const burn=item.burn==null?'—':cal(item.burn);
      return `<li title="${caption} · ${intakeLabel} ${intake} · ${burnLabel} ${burn}">
        <span class="sr-only">${caption}, ${intakeLabel} ${intake}, ${burnLabel} ${burn}</span>
        <div class="fitness-week-bars" aria-hidden="true">${chartBar(item.intake,'intake')}${chartBar(item.burn,'burn')}</div>
        <small aria-hidden="true">${caption}</small></li>`;
    }).join('')}</ol>
    <details class="fitness-week-data"><summary>${localeText('查看每日数值','View daily values','日ごとの数値を見る')}</summary>
      <table><thead><tr><th scope="col">${localeText('日期','Date','日付')}</th><th scope="col">${intakeLabel}</th><th scope="col">${burnLabel}</th></tr></thead>
      <tbody>${days.map(item=>`<tr><th scope="row">${dayFormat.format(item.date)}</th><td>${item.intake==null?'—':cal(item.intake)+(item.partial?'*':'')}</td><td>${item.burn==null?'—':cal(item.burn)}</td></tr>`).join('')}</tbody></table>
      ${days.some(item=>item.partial)?`<p class="sub">* ${localeText('当日部分食物缺少热量。','Some foods for this day have missing calories.','この日の一部食品にはカロリー値がありません。')}</p>`:''}
    </details>
    <h3>${localeText('训练部位','Training areas','トレーニング部位')}</h3>
    ${parts.size?`<ul class="fitness-week-parts">${[...parts].map(([part,value])=>
      `<li><strong>${part==='other'?localeText('其他或未选部位','Other or unspecified','その他・未指定'):fl(Fitness.parts[part])}</strong><span>×${value.count} · ${minutesLabel(value.minutes)}</span></li>`).join('')}</ul>`
      :`<p class="sub">${localeText('这 7 天还没有运动记录。','No workouts in these 7 days.','この7日間に運動記録はありません。')}</p>`}`);
}

document.addEventListener('click',event=>{
  const button=event.target.closest('[data-action^="fitness-"]');
  if(!button||route!=='food-diary')return;
  const {action,value}=button.dataset, day=fdate();
  if(action==='fitness-profile')return showFitnessProfile();
  if(action==='fitness-add')return showFitnessWorkout();
  if(action==='fitness-goal')return selectFitnessGoal(day,value);
  if(action==='fitness-week')return showFitnessWeeklySummary();
  if(action==='fitness-recent')return showFitnessWorkout(recentFitnessWorkouts(day)[0]);
  if(action==='fitness-plan'){
    const serial=++fitnessPlanRequest;
    return afterResources(()=>loadAssetScript('fitness-plans'),()=>{
      if(serial===fitnessPlanRequest&&!$('#modal').open&&day===fdate())showFitnessPlan(value);
    },localeText('训练计划读取失败，请重试。','Could not load the training plan. Try again.','プランを読み込めませんでした。もう一度お試しください。'));
  }
  if(action==='fitness-edit'){
    const workout=dateWorkouts(day).find(e=>e.id===value);
    if(workout)showFitnessWorkout(workout,true);
  }
  if(action==='fitness-clear-profile')return confirmDialog(localeText('停止使用身体档案？','Stop using this body profile?','身体情報の使用を停止しますか？'),
    localeText('此前日期和已记录的运动会保留。','Earlier dates and logged workouts will be kept.','過去の日付と運動記録は保持されます。'),
    ()=>finishFoodSave({...state.foodDiary,profiles:{...state.foodDiary.profiles,[day]:null}},localeText('已停止使用','Profile disabled','使用を停止しました')));
  if(action==='fitness-remove')return confirmDialog(localeText('删除此运动？','Delete this workout?','この運動を削除しますか？'),
    localeText('这项运动将从当天消耗中移除。','This workout will be removed from the daily total.','この運動は当日の消費量から除かれます。'),
    ()=>finishFoodSave({...state.foodDiary,workouts:state.foodDiary.workouts.filter(e=>e.id!==value)},localeText('已删除运动','Workout deleted','運動を削除しました')));
});
