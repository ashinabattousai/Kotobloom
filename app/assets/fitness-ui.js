'use strict';

const fitnessFields={
  distance:['距离 km','Distance (km)','距離 (km)'],pace:['配速 分:秒/km','Pace (min:sec/km)','ペース (分:秒/km)'],
  elevation:['累计爬升 m','Elevation gain (m)','獲得標高 (m)'],grade:['坡度 %','Incline (%)','傾斜 (%)'],
  floors:['楼层','Floors','階数'],steps:['步数','Steps','歩数'],level:['器材档位','Machine level','マシンレベル'],
  movement:['动作','Exercise name','種目'],load:['显示配重 kg','Indicated load (kg)','表示重量 (kg)'],
  sets:['组数','Sets','セット数'],reps:['每组次数','Reps per set','1セットの回数'],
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
const fitnessForDay=day=>Fitness.summary(Fitness.effective(state.foodDiary.profiles,day),dateWorkouts(day));
const cal=value=>formatFood(Math.round(value))+' kcal';
const foption=(key,caption,active)=>'<option value="'+key+'"'+(String(active)===String(key)?' selected':'')+'>'+esc(caption)+'</option>';
const fnumber=(key,label,value,min,max,step='any',required=false)=>
  '<label class="fitness-field"><span>'+esc(label)+'</span><input name="'+key+'" type="number" inputmode="decimal" min="'+min+'" max="'+max+'" step="'+step+'" value="'+(value??'')+'" '+(required?'required':'')+'></label>';
const fselect=(key,label,items,value)=>'<label class="fitness-field"><span>'+esc(label)+'</span><select name="'+key+'">'+items.map(([id,caption])=>foption(id,caption,value)).join('')+'</select></label>';
const byLabel=items=>Object.entries(items).map(([key,labels])=>[key,fl(labels)]);
const fbutton=(name,caption,value='')=>'<button type="button" class="btn secondary" data-action="'+name+'" data-value="'+value+'">'+esc(caption)+'</button>';

function fitnessMarkup(day,energy,intake){
  const budget=energy.total===undefined?'':`<div class="fitness-metrics">
    <div><span>${localeText('BMI','BMI','BMI')}</span><strong>${formatFood(energy.bmi)}</strong></div>
    <div><span>${localeText('静息代谢','Resting energy','安静時消費量')}</span><strong>${cal(energy.resting)}</strong></div>
    <div><span>${localeText('日常活动基线','Daily baseline','日常活動込み')}</span><strong>${cal(energy.routine)}</strong></div>
    <div><span>${localeText('净运动消耗','Net exercise','運動の追加分')}</span><strong>+${cal(energy.training)}</strong></div>
  </div><div class="fitness-balance">
    <div><span>${localeText('全天预计消耗','Estimated daily burn','1日の推定消費量')}</span><strong>${cal(energy.total)}</strong></div>
    <div><span>${localeText('已记摄入','Logged intake','記録済み摂取量')}</span><strong>${cal(intake)}</strong></div>
    <div><span>${localeText('预计消耗 − 已记摄入','Burn − logged intake','消費量 − 記録済み摂取量')}</span><strong>${cal(energy.total-intake)}</strong></div>
  </div>
  <p class="fitness-macros">${localeText('维持热量下的每日宏量目标','Daily macros at maintenance','維持カロリーの栄養素目安')} · ${Object.entries(fitnessMacro).map(([k,labels])=>fl(labels)+' '+formatFood(energy.macro[k])+' g').join(' · ')}</p>`;
  const sessions=dateWorkouts(day);
  return `<section class="card fitness-card" aria-labelledby="fitness-title">
    <div class="fitness-head"><h2 id="fitness-title">${icon("dumbbell",19)}${localeText('能量收支','Energy balance','エネルギー収支')}</h2><div class="fitness-actions">
    ${fbutton('fitness-profile',energy.total===undefined?localeText('设置身体档案','Set body profile','身体情報を設定'):localeText('身体档案','Body profile','身体情報'))}
    ${fbutton('fitness-add',localeText('记运动','Log workout','運動を記録'))}</div></div>
    ${budget||'<p class="sub">'+localeText('填写身体档案后，两类消耗会在同一天合计。','Add a body profile to combine daily and exercise energy.','身体情報を入力すると日常活動と運動の消費量を合計できます。')+(sessions.length?' '+localeText('已记净运动消耗','Logged net exercise','記録済みの運動追加分')+' '+cal(energy.training):'')+'</p>'}
    ${budget?`<details class="fitness-method"><summary>${localeText('消耗怎么算','How burn is estimated','消費量の計算方法')}</summary><p class="sub">${localeText('全天预计消耗＝静息代谢 × 日常活动系数＋净运动消耗。净消耗扣掉运动时段的静息热量。设备活动热量直接计入，同一段训练记一次。','Estimated daily burn = resting energy × daily activity factor + net exercise. Net exercise removes resting energy for that time. Device active calories count directly. Log each session once.','推定消費量＝安静時消費量×日常活動係数＋運動の追加分。運動中の安静時消費は差し引きます。機器の活動カロリーはそのまま加算します。同じ運動は1回記録してください。')}</p></details>`:''}
    ${sessions.length?`<details class="fitness-log"${fitnessLogOpen?' open':''}><summary>${localeText('当天运动','Workouts for this day','この日の運動')} · ${sessions.length}</summary>
     <ul>${sessions.map(e=>`<li><button data-action="fitness-edit" data-value="${e.id}"><span><strong>${fl(Fitness.kinds[e.kind].label)}</strong>
     <small>${esc(workoutDetails(e))}</small></span><b>${cal(Fitness.burn(e))}</b></button></li>`).join('')}</ul></details>`:''}
  </section>`;
}

let fitnessLogOpen=false;
function workoutDetails(e){
  const time=formatFood(e.minutes)+' min';
  const distance=Fitness.distanceOf(e), pace=Fitness.paceOf(e);
  const paceText=e.kind==='run'||e.kind==='treadmill'||e.kind==='walk'?displayPace(pace):'';
  const extra=Fitness.kinds[e.kind].fields.filter(k=>!['movement','distance','pace'].includes(k)&&e[k]!=null)
    .map(k=>fl(fitnessFields[k])+' '+formatFood(e[k]));
  return [e.movement,time,distance?formatFood(distance)+' km':'',paceText,fl(fitnessEffort[e.effort]),...extra].filter(Boolean).join(' · ');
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
    <div class="fitness-fields">
    ${fnumber('age',localeText('年龄 岁','Age (years)','年齢 (歳)'),p.age,19,78,1,true)}
    ${fnumber('cm',localeText('身高 cm','Height (cm)','身長 (cm)'),p.cm,100,250,0.1,true)}
    ${fnumber('kg',localeText('体重 kg','Weight (kg)','体重 (kg)'),p.kg,30,400,0.1,true)}
    ${fselect('sex',localeText('公式使用的生理性别','Sex for equation','計算式で用いる性別'),[['',localeText('请选择','Select','選択してください')],['male',localeText('男性','Male','男性')],['female',localeText('女性','Female','女性')]],p.sex)}
    ${fselect('activity',localeText('日常活动，不含训练','Daily routine, excluding workouts','日常活動（運動を除く）'),[
      [0,localeText('久坐 · ×1.20','Mostly seated · ×1.20','座りがち · ×1.20')],
      [1,localeText('常走动 · ×1.35','Regular walking · ×1.35','歩くことが多い · ×1.35')],
      [2,localeText('日常工作活动多 · ×1.50','Active daily work · ×1.50','身体を動かす仕事 · ×1.50')]],p.activity)}
    </div><fieldset><legend>${localeText('三大营养素热量占比','Macro energy split','栄養素のエネルギー比率')}</legend>
    <div class="fitness-fields">${preferred.map((key,i)=>fnumber(key,fl(fitnessMacro[key])+' %',p.split[i],[10,20,45][i],[35,35,65][i],1,true)).join('')}</div></fieldset>
    <p class="sub">${localeText('静息消耗使用 Mifflin–St Jeor 成人公式。比例合计需为 100%。','Resting energy uses the Mifflin–St Jeor adult equation. Percentages must total 100%.','安静時消費量は成人向け Mifflin–St Jeor 式を使用します。比率の合計は100%です。')}</p>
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

function showFitnessWorkout(record){
  const day=fdate(), p=Fitness.effective(state.foodDiary.profiles,day);
  const e=record||{kind:'run',effort:'moderate',weight:p?.kg};
  dialog(`<h2>${record?localeText('编辑运动','Edit workout','運動を編集'):localeText('记运动','Log workout','運動を記録')}</h2><p class="sub">${esc(day)}</p>
   <form id="fitness-workout" class="fitness-form"><div class="fitness-fields">
   ${fselect('kind',localeText('运动项目','Activity','運動種目'),Object.entries(Fitness.kinds).map(([k,v])=>[k,fl(v.label)]),e.kind)}
   ${fnumber('minutes',localeText('总时长 分钟','Total duration (min)','合計時間 (分)'),e.minutes,0.1,720,0.1,true)}
   ${fnumber('weight',localeText('运动时体重 kg','Body weight (kg)','運動時体重 (kg)'),e.weight,30,400,0.1,true)}
   ${fselect('effort',localeText('整体强度','Overall effort','全体の強度'),byLabel(fitnessEffort),e.effort)}
   </div><div class="fitness-fields" id="workout-details"></div>
   <details${e.manual!=null?' open':''}><summary>${localeText('使用设备的热量读数','Use a device calorie reading','機器の消費量を使う')}</summary><div class="fitness-fields">
   ${fnumber('manual',localeText('设备显示 kcal','Device reading (kcal)','機器の表示 (kcal)'),e.manual,0,6000)}
   ${fselect('manualType',localeText('读数类型','Reading type','表示の種類'),[['active',localeText('活动热量','Active calories','活動カロリー')],['total',localeText('总热量（含静息）','Total (incl. resting)','総消費（安静時を含む）')]],e.manualType)}
   </div></details><p class="sub workout-method"></p><output class="fitness-validation" role="status"></output>
   <div class="fitness-actions"><button class="btn" type="submit">${localeText('保存运动','Save workout','運動を保存')}</button>
   ${record?fbutton('fitness-remove',localeText('删除运动','Delete workout','運動を削除'),e.id):''}</div></form>`);
  const form=$('#fitness-workout');
  const fields=$('#workout-details');
  const detailsByKind=new Map();
  let kind=e.kind;
  function workoutValues(){
    const data=readFitnessForm(form);
    if('pace' in data)data.pace=Fitness.parsePace(data.pace);
    return data;
  }
  function updateFields(data){
    fields.innerHTML=Fitness.kinds[kind].fields.map(key=>key==='movement'
       ?'<label class="fitness-field"><span>'+fl(fitnessFields[key])+'</span><input name="movement" maxlength="80" value="'+esc(data.movement||'')+'"></label>'
       :key==='pace'
       ?'<label class="fitness-field"><span>'+fl(fitnessFields.pace)+'</span><input name="pace" inputmode="text" maxlength="8" placeholder="6:30" value="'+esc(typeof data.pace==='number'?displayPace(data.pace).split(' ')[0]:data.pace||'')+'"></label>'
       :fnumber(key,fl(fitnessFields[key]),data[key],...Fitness.ranges[key])).join('');
    form.querySelector('.workout-method').textContent=localeText(
      '跑步可填距离或配速。跑步机在适用速度下计入坡度。楼层、档位和配重用于记录。力量训练总时长包含组间休息。',
      'Enter distance or pace for running. Treadmill estimates include incline at supported speeds. Floors, machine level and load are log details. Include rests in strength sessions.',
      'ランニングは距離またはペースを入力できます。適用速度内ではトレッドミルの傾斜を計算に含めます。階数、レベル、重量は記録用です。筋トレの時間には休憩を含めてください。');
  }
  function preview(){
    const data=Fitness.exercise(workoutValues());
    form.querySelector('output').textContent=data?cal(Fitness.burn(data))+' · '+localeText('预计净消耗','Estimated net burn','推定追加消費量')+(data.pace||data.distance&&['run','treadmill','walk'].includes(data.kind)?' · '+displayPace(Fitness.paceOf(data)):''):'';
  }
  updateFields(e);
  form.elements.kind.onchange=()=>{
    detailsByKind.set(kind,readFitnessForm(form));
    kind=form.elements.kind.value;
    updateFields(detailsByKind.get(kind)||{});
    preview();
  };
  form.addEventListener('input',preview);
  preview();
  form.onsubmit=event=>{
    event.preventDefault();
    const data=Fitness.exercise(workoutValues());
    if(!data){form.querySelector('output').textContent=localeText('请检查时长、距离和配速是否相符，或只填写距离与配速中的一项。','Check that duration, distance and pace agree, or enter just distance or pace.','時間・距離・ペースが一致するか確認するか、距離かペースの一方だけを入力してください。');return;}
    const workout={id:e.id||newFoodId('workout'),day,...data};
    const workouts=record?state.foodDiary.workouts.map(w=>w.id===e.id?workout:w):[...state.foodDiary.workouts,workout];
    fitnessLogOpen=true;
    finishFoodSave({...state.foodDiary,workouts},localeText('运动已计入当天消耗','Workout added to the daily burn','この日の消費量に追加しました'));
  };
}

document.addEventListener('click',event=>{
  const button=event.target.closest('[data-action^="fitness-"]');
  if(!button||route!=='food-diary')return;
  const {action,value}=button.dataset, day=fdate();
  if(action==='fitness-profile')return showFitnessProfile();
  if(action==='fitness-add')return showFitnessWorkout();
  if(action==='fitness-edit'){
    const workout=dateWorkouts(day).find(e=>e.id===value);
    if(workout)showFitnessWorkout(workout);
  }
  if(action==='fitness-clear-profile')return confirmDialog(localeText('停止使用身体档案？','Stop using this body profile?','身体情報の使用を停止しますか？'),
    localeText('此前日期和已记录的运动会保留。','Earlier dates and logged workouts will be kept.','過去の日付と運動記録は保持されます。'),
    ()=>finishFoodSave({...state.foodDiary,profiles:{...state.foodDiary.profiles,[day]:null}},localeText('已停止使用','Profile disabled','使用を停止しました')));
  if(action==='fitness-remove')return confirmDialog(localeText('删除此运动？','Delete this workout?','この運動を削除しますか？'),
    localeText('这项运动将从当天消耗中移除。','This workout will be removed from the daily total.','この運動は当日の消費量から除かれます。'),
    ()=>finishFoodSave({...state.foodDiary,workouts:state.foodDiary.workouts.filter(e=>e.id!==value)},localeText('已删除运动','Workout deleted','運動を削除しました')));
});
