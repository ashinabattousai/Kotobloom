'use strict';

const fitnessFields={
  activeMinutes:['实际运动分钟','Active minutes (rest excluded)','実働時間（分）'],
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
const cal=value=>value==null?'—':formatFood(Math.round(value))+' kcal';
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
const workoutLabel=e=>{
  const move=e.movementId&&typeof movementById!=='undefined'&&movementById.get(e.movementId);
  return move?fl(move.label):e.movementId&&e.movement?e.movement:
    e.planMet!=null&&e.targetPart?fl(Fitness.parts[e.targetPart]):fl(Fitness.kinds[e.kind].label);
};
const minutesLabel=minutes=>minutes==null?localeText('时长未填','Duration unspecified','時間未入力'):formatFood(minutes)+' min';
const workoutDurationLabel=workout=>workout.durationEstimate?
  fl(['约 ','About ','約 '])+minutesLabel(workout.minutes):minutesLabel(workout.minutes);
const durationEstimateDetail=source=>({
  sets:fl(['按每次 3.5 秒和组间休息估算。未填休息时，每组之间按 60 秒。','Estimated using 3.5 s per rep and rest. Unspecified rests use 60 s.','1回3.5秒とセット間休憩で推定。休憩未入力は60秒。']),
  reps:fl(['没填组数时，按每组最多 10 次、每次 3.5 秒估算。未填休息时，组间按 120 秒。','Without a set count, assume up to 10 reps per set at 3.5 s per rep and 120 s rest unless supplied.','セット数未入力なら1セット最大10回、1回3.5秒、休憩は未入力なら120秒で推定。']),
  distance:fl(['按距离和配速估算时长。','Duration estimated from distance and pace.','距離とペースから時間を推定しました。']),
  default:fl(['使用该运动类别的默认时长。','Using the default duration for this activity category.','この運動分類の既定の時間を使用します。'])
})[source];
const workoutLoadLabel=mode=>mode==='assisted'?fl(['辅助减重 kg','Assistance kg','補助 kg']):
  mode==='added'?fl(['额外负重 kg','Added load kg','追加負荷 kg']):fl(fitnessFields.load);
const workoutRepsLabel=sets=>sets?fl(fitnessFields.reps):fl(['总次数','Total reps','合計回数']);
const chooseLabel=()=>localeText('可不填','Optional','任意');

let fitnessLogOpen=false,fitnessPlanRequest=0;
const fitnessDraftKey='kotobloom.fitness.session.v2';
function loadFitnessStudio(){return Promise.all([loadAssetScript('fitness-plans'),loadAssetScript('fitness-session')]);}
function readFitnessDraft(){
  try{
    const d=JSON.parse(localStorage.getItem(fitnessDraftKey));
    return d&&d.schema===2&&FoodDiary.validDate(d.day)&&Array.isArray(d.moves)&&d.moves.length&&
      !state.foodDiary.workouts.some(e=>e.id===d.id)?d:null;
  }catch{return null;}
}
function fitnessMarkup(day,energy,intake,goal,sessions){
  const p=Fitness.effective(state.foodDiary.profiles,day);
  const remaining=goal===null||intake==null?null:goal-intake;
  const percent=goal&&intake!=null?Math.min(100,Math.max(0,intake/goal*100)):0;
  const goalButtons=Object.entries(fitnessGoals).map(([id,labels])=>
    `<button type="button" class="fitness-chip" data-action="fitness-goal" data-value="${id}" aria-pressed="${id===energy.goalMode}">${fl(labels)}</button>`).join('');
  const metric=(label,value)=>`<div><span>${label}</span><strong>${value}</strong></div>`;
  const loggedMinutes=sessions.reduce((sum,e)=>sum+e.minutes,0);
  const recordedDuration=workoutDurationLabel({minutes:loggedMinutes,durationEstimate:sessions.some(e=>e.durationEstimate)});
  const draft=readFitnessDraft();
  let energyView=false;
  try{energyView=localStorage.getItem('kotobloom.fitness.view')==='energy';}catch{}
  const missingCount=energy.sessionBurns.filter(v=>v==null).length;
  const hasRecent=state.foodDiary.workouts.some(e=>e.day<=day);
  return `<section class="card fitness-card" aria-labelledby="fitness-title">
    <div class="fitness-head">
      <h2 id="fitness-title"><span class="fitness-title-icon">${icon('dumbbell',20)}</span>${localeText('能量与训练','Energy & training','エネルギーと運動')}</h2>
      <div class="fitness-utility">
        ${fitnessCaptureButton()}
        ${fbutton('fitness-profile',localeText('身体档案','Body profile','身体情報'),'','ghost')}
        ${fbutton('fitness-week',localeText('近 7 日','Last 7 days','直近7日'),'','ghost')}
      </div>
    </div>
    <div class="fitness-views" role="group" aria-label="${fl(['显示内容','View','表示内容'])}">${[['training',fl(['训练','Training','トレーニング'])],['energy',fl(['能量','Energy','エネルギー'])]].map(([key,title])=>
      `<button class="fitness-chip" data-action="fitness-view" data-value="${key}" aria-pressed="${energyView===(key==='energy')}">${title}</button>`).join('')}</div>
    <div class="fitness-training" ${energyView?'hidden':''}>
      <div class="fitness-training-head">
        <div><h3>${localeText('今天怎么练','Today’s training','今日のトレーニング')}</h3><span class="sub">${recordedDuration} · ${localeText('净运动消耗','Active energy','運動追加分')} ${cal(energy.training)}${missingCount?' · '+fl(['待估算','Unestimated','推定なし'])+' '+missingCount:''}</span></div>
        <div class="fitness-actions">
          ${fbutton('fitness-plan',draft?localeText('继续训练','Resume session','運動を再開'):localeText('开始训练','Start training','運動を開始'),'','fitness-primary')}
          ${fbutton('fitness-add',localeText('快速记运动','Quick log','運動を記録'),'','secondary')}
        </div>
      </div>
      ${draft?`<p class="fitness-draft-note">${esc(draft.day)} · ${fl(Fitness.parts[draft.part]||Fitness.parts.fullbody)} · ${draft.moves.reduce((n,m)=>n+(m.rows||[]).filter(r=>r.done).length,0)} ${fl(['组已完成','sets complete','セット完了'])}</p>`:''}
      <button class="fitness-search-entry"  data-action="fitness-catalog">${icon('search',18)} ${localeText('搜运动或动作','Search activities and movements','運動・種目を検索')}</button><details class="fitness-area-list"><summary>${localeText('按部位选计划','Browse plans by area','部位からプランを選ぶ')}</summary><div class="fitness-parts">${Object.entries(Fitness.parts).map(([id,label])=>`<button type="button" data-action="fitness-plan" data-value="${id}"><span>${fl(label)}</span>${icon('arrow',14)}</button>`).join('')}</div></details>
      ${state.foodDiary.workoutTemplates?.length?`<details class="fitness-area-list"><summary>${fl(['我的模板','My templates','マイテンプレート'])}</summary>${state.foodDiary.workoutTemplates.map(t=>
        '<div class="fitness-template-row">'+fbutton('fitness-template',t.name,t.id)+
        fbutton('fitness-template-remove',fl(['移除','Remove','削除']),t.id,'ghost')+'</div>').join('')}</details>`:''}
      ${hasRecent?`<button type="button" class="small-link fitness-repeat" data-action="fitness-recent">${localeText('复用最近运动','Repeat recent','最近の運動を再記録')} ${icon('arrow',14)}</button>`:''}
    </div>
    <div class="fitness-dashboard" ${energyView?'':'hidden'}>
      <div class="fitness-balance" data-has-goal="${goal!==null}">
        <div class="fitness-energy-lead">
          <div class="fitness-budget">
            <span>${goal===null?localeText('已记摄入','Logged intake','記録済み摂取量'):localeText('当日摄入目标','Daily intake target','1日の摂取目標')}</span>
            <strong class="fitness-target">${goal==null&&intake==null?'—':formatFood(goal??intake)+' <small>kcal</small>'}</strong>
            ${goal===null?`<p class="sub">${localeText('添加身体档案，查看当天热量目标。','Add a body profile to see your daily calorie target.','身体情報を追加すると、摂取目標が表示されます。')}</p>`:
              remaining==null?`<p class="sub">${localeText('当天有记录缺少热量。','Some entries have no energy value.','熱量が未記入の項目があります。')}</p>`:
              `<span class="fitness-remaining">${remaining<0?localeText('超出目标','Above target','目標超過'):localeText('距目标还差','Remaining to target','目標まで')} <strong>${formatFood(Math.abs(remaining))} kcal</strong></span>`}
          </div>
          ${goal===null||intake==null?`<div class="fitness-energy-ring" aria-hidden="true"><span>${icon('utensils',26)}</span></div>`:
            `<div class="fitness-energy-ring" style="--fitness-progress:${percent}%" role="progressbar" aria-valuemin="0" aria-valuemax="100"
              aria-valuenow="${Math.round(percent)}" aria-label="${localeText('摄入目标进度','Intake target progress','摂取目標の進捗')}"><span>${Math.round(percent)}<small>%</small></span></div>`}
        </div>
        ${goal!==null?`<div class="fitness-budget-detail"><span>${localeText('已记摄入','Logged intake','記録済み摂取量')} <b>${intake==null?'—':formatFood(intake)+' kcal'}</b></span>
          ${p?`<span>${localeText('全天预计消耗','Estimated daily burn','1日の推定消費量')} <b>${cal(energy.total)}</b></span>`:''}</div>`:''}
        ${p?`<div class="fitness-goals" role="group" aria-label="${localeText('目标模式','Goal mode','目標モード')}">${goalButtons}</div>
          ${FoodDiary.goalOn(state.foodDiary,day)!=null?`<small>${localeText('当前使用手动摄入目标','Using your custom intake target','手動で設定した摂取目標を使用中')}</small>`:''}`:''}
      </div>
      <div class="fitness-metrics" aria-label="${localeText('身体与活动指标','Body and activity metrics','身体と活動の指標')}">
        ${metric(localeText('静息代谢','Resting energy','安静時消費量'),p?cal(energy.resting):'—')}
        ${metric(energy.mode==='tdee'?'TDEE':localeText('日常活动基线','Daily baseline','日常活動込み'),p?cal(energy.routine):'—')}
        ${metric(localeText('净运动消耗','Net exercise','運動の追加分'),'+'+cal(energy.training))}
        ${metric('BMI',p?formatFood(energy.bmi):'—')}
      </div>
    </div>
    ${sessions.length?'':`<div class="fitness-log-empty"><strong>${localeText('当天运动','Workouts for this day','この日の運動')}</strong><span>${localeText('还没有运动记录','No workouts logged','運動記録なし')}</span></div>`}
    ${sessions.length?`<details class="fitness-log"${fitnessLogOpen?' open':''}><summary>${localeText('当天运动','Workouts for this day','この日の運動')} · ${sessions.length} · ${minutesLabel(loggedMinutes)} · +${cal(energy.training)}</summary>
     <ul>${sessions.map((e,index)=>`<li><button type="button" data-action="fitness-edit" data-value="${e.id}"><span><strong>${esc(workoutLabel(e))}</strong>
     <small>${esc(workoutDetails(e))}</small></span><b>${energy.sessionBurns[index]==null?'—':'+'+cal(energy.sessionBurns[index])}</b></button></li>`).join('')}</ul></details>`:''}
    ${p?`<details class="fitness-method"><summary>${localeText('消耗怎么算','How burn is estimated','消費量の計算方法')}</summary>
      <p class="sub">${energy.mode==='tdee'?localeText('全天预计消耗 = 静息代谢 × 活动系数。训练消耗单独展示。','Estimated daily burn equals resting energy times the activity factor. Workouts are displayed separately.','1日の推定消費量は安静時消費量と活動係数の積です。運動消費量は別に表示します。'):localeText('全天预计消耗 = 静息代谢 × 日常活动系数 + 净运动消耗。公式和运动参数给出估算值。设备记录的活动热量直接计入，同一段运动只需记录一次。','Estimated burn adds routine activity and net exercise. Equations and activity details provide estimates. Device active calories count directly. Log each session once.','推定消費量は日常活動込みの消費量と運動追加分の合計です。計算式と運動情報による推定値です。機器の活動カロリーはそのまま加算します。同じ運動は1回記録してください。')}</p></details>`:''}
  </section>`;
}

function workoutDetails(e){
  const distance=Fitness.distanceOf(e);
  const paceText=Fitness.kinds[e.kind].fields.includes('pace')?displayPace(Fitness.paceOf(e)):'';
  const extra=Fitness.kinds[e.kind].fields.filter(key=>e[key]!=null&&typeof e[key]==='number'&&!['distance','pace'].includes(key))
    .map(key=>(key==='load'?workoutLoadLabel(e.loadMode):key==='reps'?workoutRepsLabel(e.sets):fl(fitnessFields[key]))+' '+formatFood(e[key]));
  const format=Fitness.formats[e.kind]?.[e.movement];
  const movements=e.planItems?localeText(e.planItems+' 个动作',e.planItems+' movements',e.planItems+' 種目'):format?fl(format):e.movementId?'':e.movement;
  return [e.time,movements,workoutDurationLabel(e),distance?formatFood(distance)+' km':'',paceText,fl(fitnessEffort[e.effort]),fl(Fitness.methods[Fitness.estimate(e,null).method]),...extra].filter(Boolean).join(' · ');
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
    ${fselect('energyMode',localeText('全天消耗计算方式','Daily burn calculation','1日の消費量の計算方式'),[
      ['routine-plus-training',localeText('日常活动系数不含训练','Activity factor excludes workouts','活動係数に運動を含めない')],
      ['tdee',localeText('活动系数已含训练（TDEE）','Activity factor includes workouts (TDEE)','活動係数に運動を含める（TDEE）')]],p.energyMode||'routine-plus-training')}
    <label class="fitness-field"><span>${localeText('体脂测量方法（选填）','Body fat measurement method (optional)','体脂肪率の計測方法（任意）')}</span><input name="bodyFatMethod" maxlength="60" value="${esc(p.bodyFatMethod||'')}"></label>
    ${fselect('activity',localeText('活动系数','Activity factor','活動係数'),[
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
  if(typeof fitnessCatalogueById==='undefined'){
    const date=fdate();
    return afterResources(()=>loadAssetScript('fitness-plans'),()=>{
      if(route==='food-diary'&&fdate()===date&&!$('#modal').open)showFitnessWorkout(seed,editing);
    },fl(['运动目录读取失败，请重试。','Could not load the activity catalogue.','運動一覧を読み込めませんでした。']));
  }
  const day=editing?seed.day:fdate(), profile=Fitness.effective(state.foodDiary.profiles,day);
  const e=seed?(editing?seed:{...seed,weight:profile?.kg,avgHr:null,manual:null,manualType:'active'})
    :{kind:'run',effort:'moderate',weight:profile?.kg};
  const recent=editing?[]:recentFitnessWorkouts(day);
  const presets=[['run',30],['walk',30],['weights',45],['outdoor_bike',30]];
  const chip=(key,label,value)=>`<button type="button" class="fitness-chip" data-${key}="${esc(value)}">${esc(label)}</button>`;
  const groups=()=>Object.entries(Fitness.categories).map(([id,label])=>
    `<optgroup label="${esc(fl(label))}">${Object.entries(Fitness.kinds).filter(([,kind])=>kind.category===id)
      .map(([key,kind])=>foption(key,fl(kind.label),e.kind)).join('')}</optgroup>`).join('');
  const kindPicker=`<label class="fitness-field"><span>${fl(['运动类别','Activity category','運動の分類'])}</span><select name="kind" aria-label="${fl(['运动项目','Activity','運動種目'])}">${groups()}</select></label>`;
  const weightInput=fnumber('weight',fl(['运动时体重 kg','Weight during exercise (kg)','運動時体重 (kg)']),e.weight,30,400,0.1);
  const searchFields=`<div class="fitness-chips" role="group" aria-label="${fl(['运动分类','Activity category','運動の分類'])}">
        ${[['',fl(['全部','All','すべて'])],...byLabel(Fitness.categories)].map(([id,label])=>
          `<button type="button" class="fitness-chip" data-category="${id}" aria-pressed="${!id}">${label}</button>`).join('')}
      </div>
      <section class="quick-workout-library">
        <label for="quick-workout-search">${fl(['搜索运动或动作','Search activities and movements','運動・種目を検索'])}</label>
        <input id="quick-workout-search" type="search" autocomplete="off" placeholder="${fl(['例如 髋外展、臀推、匹克球','e.g. hip abduction, hip thrust, pickleball','例 ヒップアブダクション、ヒップスラスト'])}">
        <p class="sub" data-quick-workout-count aria-live="polite"></p>
        <div class="quick-workout-grid" role="group" aria-label="${fl(['运动搜索结果','Matching activities','検索結果'])}"></div>
      </section>`;
  dialog(`<h2>${editing?localeText('编辑运动','Edit workout','運動を編集'):localeText('记运动','Log workout','運動を記録')}</h2>
    <p class="sub">${esc(day)}</p>
    <form id="fitness-workout" class="fitness-form${editing?' fitness-workout-editor':''}">
      ${recent.length?`<details class="fitness-recent"${seed?' open':''}><summary>${localeText('最近运动','Recent workouts','最近の運動')}</summary>
        <div class="fitness-chips">${recent.map(item=>chip('repeat',workoutLabel(item)+' · '+minutesLabel(item.minutes),item.id)).join('')}</div>
      </details>`:''}
      ${editing?`<details class="fitness-edit-activity"><summary>
        <strong data-current-activity>${esc(e.movement||workoutLabel(e))}</strong>
        <span>${fl(['更换动作','Change activity','種目を変更'])}</span>
      </summary><div class="fitness-edit-picker">${searchFields}${kindPicker}</div></details>`:searchFields}
      <div class="fitness-fields">
        ${editing?'':kindPicker}
        ${fnumber('minutes',localeText('总时长 分钟（留空自动估算）','Total minutes (blank for estimate)','合計時間（空欄で推定）'),e.durationEstimate?null:e.minutes,0.1,720,0.1)}
        ${editing?'':weightInput}
        ${fselect('effort',localeText('整体强度','Overall effort','全体の強度'),byLabel(fitnessEffort),e.effort)}
      </div>
      ${editing?'':`<div class="fitness-chips fitness-presets" aria-label="${localeText('常用运动','Workout presets','よく使う種目')}">
        ${presets.map(([kind,mins])=>chip('preset',fl(Fitness.kinds[kind].label)+' · '+minutesLabel(mins),kind)).join('')}
      </div>`}
      <div class="fitness-fields" id="workout-details"></div>
      <p class="sub workout-duration-note" hidden></p>
      <p class="sub workout-method"></p>
      <details class="fitness-device"${e.manual!=null||e.avgHr!=null?' open':''}>
        <summary>${editing?fl(['体重、心率与设备热量','Weight, heart rate and device calories','体重・心拍数・機器の消費量']):fl(['设备热量与心率','Device calories & heart rate','機器の消費量と心拍数'])}</summary>
        <div class="fitness-fields">
          ${editing?weightInput:''}
          ${fnumber('manual',localeText('设备显示 kcal','Device reading (kcal)','機器の表示 (kcal)'),e.manual,0,6000)}
          ${fselect('manualType',localeText('读数类型','Reading type','表示の種類'),[
            ['active',localeText('活动热量','Active calories','活動カロリー')],
            ['total',localeText('总热量（含静息）','Total (incl. resting)','総消費（安静時を含む）')]],e.manualType)}
          ${fnumber('avgHr',localeText('平均心率 bpm','Average heart rate (bpm)','平均心拍数 (bpm)'),e.avgHr,...Fitness.ranges.avgHr,1)}
        </div>
      </details>
      <div class="fitness-form-footer">
      <output class="fitness-validation fitness-estimate" role="status"></output>
      ${editing&&e.snapshot?`<label><input type="checkbox" id="fitness-recalculate"> ${localeText('按当前模型重新估算','Recalculate with the current model','現在のモデルで再計算')}</label>
      <small>${localeText('原记录净消耗','Previously recorded net burn','記録時の追加消費量')} ${cal(e.snapshot.net)}</small>`:''}
      <div class="fitness-actions">
        <button class="btn" type="submit">${localeText('保存运动','Save workout','運動を保存')}</button>
      </div></div>
      ${editing?`<details class="fitness-edit-delete"><summary>${fl(['记录管理','Manage record','記録の管理'])}</summary>${fbutton('fitness-remove',fl(['删除运动','Delete workout','運動を削除']),e.id,'ghost')}</details>`:''}
    </form>`);

  const form=$('#fitness-workout'), controls=form.elements;
  const fields=$('#workout-details'), output=form.querySelector('output');
  const detailsByKind=new Map();
  let kind=e.kind, current=e, activeCategory='', selectedMove=e.movementId||'', resultLimit=12;
  const search=form.querySelector('#quick-workout-search');
  const results=form.querySelector('.quick-workout-grid');
  const editPicker=form.querySelector('.fitness-edit-activity');
  const activityTitle=form.querySelector('[data-current-activity]');
  function drawQuickWorkouts(){
    const matches=searchFitnessCatalogue(search.value,{category:activeCategory,favorites:fitnessFavorites()});
    form.querySelector('[data-quick-workout-count]').textContent=matches.length
      ?localeText(matches.length+' 项运动',matches.length+' activities',matches.length+'種目')
      :localeText('没有匹配的项目。可选「其他运动」手填名称。','No matches. Choose Other and enter a name.','一致なし。「その他」で種目名を入力できます。');
    if(!matches.length){
      results.innerHTML=`<button type="button" data-workout-kind="other"><strong>${fl(Fitness.kinds.other.label)}</strong><small>${esc(search.value.trim())}</small></button>`;
      return;
    }
    results.innerHTML=matches.slice(0,resultLimit).map(item=>`<button type="button" data-workout-kind="${item.id}" aria-pressed="${item.id===(selectedMove||kind)}"><strong>${esc(fl(item.label))}</strong><small>${esc(fitnessCatalogueLabel(item))}</small></button>`).join('');
    if(matches.length>resultLimit)results.insertAdjacentHTML('beforeend',`<button type="button" data-quick-more>${fl(['更多结果','More results','さらに表示'])}</button>`);
  }
  search.addEventListener('input',()=>{resultLimit=12;drawQuickWorkouts();});
  const setValue=(key,value)=>{controls[key].value=value??'';};
  function workoutValues(){
    const data=readFitnessForm(form);
    if('pace' in data)data.pace=Fitness.parsePace(data.pace);
    if(data.swimUnit==='km'&&data.swimMetres!=null)data.swimMetres*=1000;
    data.version=2;
    if(selectedMove)data.movementId=selectedMove;
    const loadMode=fitnessCatalogueById.get(selectedMove)?.loadMode||
      (data.kind===current.kind&&data.movement===current.movement?current.loadMode:null);
    if(['assisted','added'].includes(loadMode))data.loadMode=loadMode;
    const sameDetails=Fitness.kinds[kind].fields.every(k=>(data[k]??null)===(current[k]??null));
    if(current.activityReference&&current.kind===kind&&data.movement===current.movement&&data.effort===current.effort)
      data.activityReference=current.activityReference;
    if(editing&&current.kind===kind&&current.planMet!=null&&data.effort===current.effort&&sameDetails){
      data.planMet=current.planMet;
      data.planItems=current.planItems;
      if(!controls.targetPart)data.targetPart=current.targetPart;
    }
    return Fitness.withDefaultDuration(data);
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
        ?localeText('总时长包含组间休息。','Include rests in the total duration.','合計時間にはセット間の休憩を含めます。'):
        kind==='outdoor_bike'?fl(['填实际骑行分钟可扣除停车时间。有功率或设备热量时优先填实测值。','Moving minutes exclude stops. Use power or device calories when available.','実走行時間で停車を除外できます。計測したパワーや消費量があれば入力してください。']):'';
  }
  function currentRecord(){
    const data=Fitness.exercise(workoutValues());
    if(!editing||!data||form.querySelector('#fitness-recalculate')?.checked)return data;
    // Preserve the historical calculation and frozen estimate on a no-op save.
    const comparable=r=>Object.fromEntries(Object.entries(r).filter(([k])=>!['id','day','version','snapshot'].includes(k)));
    const before=comparable(e),after=comparable(data);
    return Object.keys({...before,...after}).every(k=>k==='activityReference'
      ?JSON.stringify(before[k])===JSON.stringify(after[k]):before[k]===after[k])?e:data;
  }
  function preview(){
    const values=workoutValues(),issue=Fitness.inputIssue(values),check=Fitness.validity(values);
    if(activityTitle)activityTitle.textContent=values.movement||workoutLabel(values);
    if(controls.load)controls.load.closest('label').querySelector('span').textContent=workoutLoadLabel(values.loadMode);
    if(controls.reps)controls.reps.closest('label').querySelector('span').textContent=workoutRepsLabel(values.sets);
    const durationNote=form.querySelector('.workout-duration-note');
    durationNote.hidden=!values.durationEstimate;
    durationNote.textContent=values.durationEstimate?
      workoutDurationLabel(values)+' · '+durationEstimateDetail(values.durationEstimate):'';
    form.querySelector('[type="submit"]').disabled=check.status==='implausible';
    for(const field of form.querySelectorAll('[aria-invalid]'))field.removeAttribute('aria-invalid');
    const data=currentRecord();
    if(issue){
      controls[issue]?.setAttribute('aria-invalid','true');
      if(check.status==='implausible'){
        output.textContent=fl(fitnessFields[check.field])+' · '+localeText('数值与时长不相符，请检查单位和输入。','The value is inconsistent with the duration. Check the units and inputs.','数値と時間が合いません。単位と入力値を確認してください。');
        return;
      }
      output.textContent=issue==='activeMinutes'?fl(['实打时间超过总时长','Active time exceeds session duration','実働時間が合計時間を超えています']):issue==='rest'?localeText('组间休息已超过总时长，请检查休息秒数。','Rest exceeds session duration. Check rest seconds.','休憩時間が合計時間を超えています。'):
        fl(fitnessFields[issue])+' · '+localeText('请输入整数','Enter a whole number','整数を入力してください');
      return;
    }
    if(!data){
      output.textContent=localeText('请检查时长、距离、配速和输入范围','Check duration, distance, pace and input ranges','時間・距離・ペースと入力範囲を確認してください');
      return;
    }
    const {net,gross,intensity,method}=Fitness.estimate(data,profile);
    const info=fl(Fitness.methods[method]);
    const notes=[info];
    if(data.weight==null&&profile?.kg!=null&&method!=='missing'&&data.manual==null)
      notes.push(fl(['采用当天身体档案体重','Uses body weight from your profile for that date','当日の身体情報の体重を使用']));
    if(method==='speed-interp')notes.push('2024 Compendium · 01010–01060');
    if(data.activityReference)notes.push('2024 Compendium · '+data.activityReference.code+' · '+data.activityReference.title);
    if(['speed','speed-interp','power','device','total','fixed','form','count','level'].includes(method))
      notes.push(localeText('强度仅记录体感','Effort records how it felt','強度は体感の記録'));
    if(Fitness.referenceActivities[kind]&&method!=='missing'&&data.manual==null)notes.push('2024 Compendium · '+Fitness.referenceActivities[kind][0]);
    if(profile?.age>=60&&data.manual==null&&method!=='missing')notes.push(localeText('成人参考值 · 个体差异较大','Adult reference estimate','成人の参考推定値'));
    if(['row','bike'].includes(kind)&&data.level!=null)notes.push(localeText('档位仅供同台器械比较','Level is for same-machine comparisons','レベルは同一機器内で比較'));
    if(current.planMet!=null&&!data.planMet)notes.push(localeText('将按修改后的参数估算','Recalculating from your changes','変更した値で再推定'));
    if(method==='missing'){
      const reason=check.status==='out-of-model'?localeText('速度超出估算范围，可填写设备热量。','Speed is outside the model range. Device energy can be entered.','推定範囲外の速度です。機器の消費量を入力できます。'):info;
      output.textContent=reason+' · '+localeText('仍可保存运动','You can still save the workout','運動は記録できます');return;
    }
    output.innerHTML=`<span>${localeText('预计净消耗','Estimated net burn','推定追加消費量')} <strong>+${cal(net)}</strong></span>
      <small>${localeText('估算总消耗','Estimated total','推定総消費量')} ${cal(gross)}
      ${data.manual==null?' · '+formatFood(intensity)+' MET':''}</small><small>${esc(notes.join(' · '))}</small>`;
  }
  function selectKind(next){
    detailsByKind.set(kind,readFitnessForm(form));
    kind=next;
    selectedMove='';
    updateFields(detailsByKind.get(kind)||{});
    drawQuickWorkouts();
    preview();
  }
  function applyTemplate(item){
    current=item;
    controls.kind.innerHTML=groups();
    form.querySelectorAll('[data-category]').forEach(button=>button.setAttribute('aria-pressed',String(!button.dataset.category)));
    kind=item.kind;
    selectedMove=item.movementId||'';
    setValue('kind',kind);
    setValue('minutes',item.durationEstimate?null:item.minutes);
    setValue('weight',profile?.kg);
    setValue('effort',item.effort);
    setValue('avgHr',null);
    setValue('manual',null);
    setValue('manualType','active');
    detailsByKind.clear();
    activeCategory='';
    if(search)search.value='';
    drawQuickWorkouts();
    updateFields(item);
    preview();
  }

  updateFields(e);
  controls.kind.addEventListener('change',()=>{if(kind!==controls.kind.value)selectKind(controls.kind.value);});
  form.addEventListener('change',event=>{
    if(event.target!==controls.swimUnit){preview();return;}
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
  form.addEventListener('input',event=>{
    if(event.target===controls.movement&&selectedMove){selectedMove='';drawQuickWorkouts();}
    if(event.target!==controls.kind&&event.target!==controls.swimUnit&&event.target!==search)preview();
  });
  form.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(button.hasAttribute('data-quick-more')){
      resultLimit+=24;
      drawQuickWorkouts();
    }else if(button.hasAttribute('data-category')){
      const category=button.dataset.category;
      activeCategory=category;
      resultLimit=12;
      form.querySelectorAll('[data-category]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
      drawQuickWorkouts();
    }else if(button.dataset.workoutKind){
      const item=fitnessCatalogueById.get(button.dataset.workoutKind);
      const next=item?.kind||'other';
      setValue('kind',next);
      if(next!==kind)selectKind(next);
      selectedMove=item?.type==='move'?item.id:'';
      if(controls.movement)setValue('movement',selectedMove?item.label[0]:next==='other'?search.value.trim().slice(0,80):'');
      if(selectedMove&&controls.targetPart)setValue('targetPart',item.part);
      drawQuickWorkouts();
      preview();
      if(editPicker){
        search.blur();
        editPicker.open=false;
        editPicker.querySelector('summary').focus({preventScroll:true});
      }
    }else if(button.dataset.preset){
      applyTemplate({kind:button.dataset.preset,minutes:presets.find(([id])=>id===button.dataset.preset)[1],effort:'moderate'});
    }else if(button.dataset.repeat){
      applyTemplate(recent.find(item=>item.id===button.dataset.repeat));
    }
  });
  drawQuickWorkouts();
  preview();
  form.onsubmit=event=>{
    event.preventDefault();
    const data=currentRecord();
    if(!data){
      if(Fitness.inputIssue(workoutValues())){preview();return;}
      output.textContent=localeText('检查输入范围。距离、配速和时长需相符。','Check the input ranges and make sure distance, pace and duration agree.','入力範囲と距離・ペース・時間の組み合わせを確認してください。');
      return;
    }
    saveFitnessWorkout(day,data,editing?e.id:null);
  };
}

function saveFitnessWorkout(day,data,id){
  if(data.version===2&&!data.snapshot&&!data.durationUnknown){
    data={...data,snapshot:Fitness.snapshot(data,Fitness.effective(state.foodDiary.profiles,day))};
  }
  const existing=state.foodDiary.workouts;
  const previous=id&&existing.find(item=>item.id===id);
  const workout={id:id||newFoodId('workout'),day,...data,
    ...(previous?.time?{time:previous.time}:{}),...(previous?.captureKey?{captureKey:previous.captureKey}:{})};
  const workouts=id&&existing.some(item=>item.id===id)?existing.map(item=>item.id===id?workout:item):[...existing,workout];
  fitnessLogOpen=true;
  if(!updateFoodDiary({...state.foodDiary,workouts}))return false;
  closeDialog();renderFoodDiary();toast(localeText('运动已保存','Workout saved','運動を保存しました'));return true;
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
  const sessions=days.flatMap(day=>day.workouts),progress=new Map();
  for(const e of sessions){
    for(const r of e.setLog||[]){
      if(r.warm||r.unit!=='reps'||r.kg==null||['assisted','body','band'].includes(r.mode))continue;
      const key=JSON.stringify([r.moveId,r.mode,r.side,r.equipmentNote||'']);
      if(!progress.has(key))progress.set(key,{name:r.name,mode:r.mode,days:new Map()});
      const history=progress.get(key).days;
      history.set(e.day,Math.max(history.get(e.day)??0,r.kg));
    }
  }
  const trends=[...progress.values()].filter(p=>p.days.size>1);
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
    <p class="sub">${localeText('已记工作组','Logged working sets','記録済みワークセット')} · ${days.flatMap(d=>d.workouts).reduce((n,e)=>n+(e.setLog||[]).filter(r=>!r.warm).length,0)} · ${localeText('未估算记录','Without an estimate','推定なし')} · ${days.flatMap(d=>d.workouts).filter(e=>Fitness.estimate(e,Fitness.effective(diary.profiles,e.day)).net==null).length}</p>
    ${trends.length?`<details><summary>${fl(['同动作工作重量趋势','Working loads by movement','同種目の負荷推移'])}</summary>${trends.map(t=>'<p>'+esc(t.name)+' · '+[...t.days].map(([day,kg])=>day.slice(5)+' '+formatFood(kg)+' kg').join(' → ')+'</p>').join('')}</details>`:''}
    ${sessions.length?`<details class="fitness-area-list"><summary>${fl(['查看训练记录','View sessions','運動記録を表示'])}</summary>${sessions.map(e=>fbutton('fitness-week-entry',e.day+' · '+workoutLabel(e),e.id)).join('')}</details>`:''}
    <h3>${localeText('训练部位','Training areas','トレーニング部位')}</h3>
    ${parts.size?`<ul class="fitness-week-parts">${[...parts].map(([part,value])=>
      `<li><strong>${part==='other'?localeText('其他或未选部位','Other or unspecified','その他・未指定'):fl(Fitness.parts[part])}</strong><span>×${value.count} · ${minutesLabel(value.minutes)}</span></li>`).join('')}</ul>`
      :`<p class="sub">${localeText('这 7 天还没有运动记录。','No workouts in these 7 days.','この7日間に運動記録はありません。')}</p>`}`);
}

document.addEventListener('click',event=>{
  const button=event.target.closest('[data-action^="fitness-"]');
  if(!button||route!=='food-diary')return;
  const {action,value}=button.dataset, day=fdate();
  if(action==='fitness-capture')return showFitnessCapture();
  if(action==='fitness-view'){
    const energy=value==='energy',card=button.closest('.fitness-card');
    try{localStorage.setItem('kotobloom.fitness.view',value);}catch{}
    card.querySelector('.fitness-dashboard').hidden=!energy;
    card.querySelector('.fitness-training').hidden=energy;
    card.querySelectorAll('[data-action=fitness-view]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    return;
  }
  if(action==='fitness-template-remove'){
    const templates=state.foodDiary.workoutTemplates||[];
    const template=templates.find(t=>t.id===value);
    if(!template)return;
    return confirmDialog(fl(['移除此训练模板？','Remove this workout template?','運動テンプレートを削除しますか？']),template.name,()=>{
      if(updateFoodDiary({...state.foodDiary,workoutTemplates:templates.filter(t=>t.id!==value)}))renderFoodDiary();
    });
  }
  if(action==='fitness-template'){
    const t=state.foodDiary.workoutTemplates?.find(t=>t.id===value);
    if(t)return afterResources(loadFitnessStudio,()=>repeatFitnessRecord(t.record),fl(['训练读取失败','Could not load workout','読み込みに失敗しました']));
  }
  if(action==='fitness-profile')return showFitnessProfile();
  if(action==='fitness-add')return showFitnessWorkout();
  if(action==='fitness-goal')return selectFitnessGoal(day,value);
  if(action==='fitness-week')return showFitnessWeeklySummary();
  if(action==='fitness-recent'){
    const last=recentFitnessWorkouts(day)[0];
    if(last?.setLog?.length)return afterResources(loadFitnessStudio,()=>repeatFitnessRecord(last),fl(['训练读取失败','Could not load workout','読み込みに失敗しました']));
    return showFitnessWorkout(last);
  }
  if(['fitness-plan','fitness-catalog'].includes(action)){
    const serial=++fitnessPlanRequest;
    return afterResources(loadFitnessStudio,()=>{
      if(serial===fitnessPlanRequest&&!$('#modal').open&&day===fdate())(action==='fitness-catalog'?showFitnessCatalog():showFitnessPlan(value));
    },localeText('训练计划读取失败，请重试。','Could not load the training plan. Try again.','プランを読み込めませんでした。もう一度お試しください。'));
  }
  if(action==='fitness-week-entry'){
    const e=state.foodDiary.workouts.find(x=>x.id===value);
    if(!e)return;
    foodDay=e.day;fitnessLogOpen=true;closeDialog();renderFoodDiary();
    if(e.setLog?.length)return afterResources(loadFitnessStudio,()=>showFitnessRecord(e),fl(['训练读取失败','Could not load workout','読み込みに失敗しました']));
    return showFitnessWorkout(e,true);
  }
  if(action==='fitness-edit'){
    const workout=dateWorkouts(day).find(e=>e.id===value);
    if(workout?.setLog?.length)return afterResources(loadFitnessStudio,()=>showFitnessRecord(workout),fl(['训练读取失败','Could not load workout','読み込みに失敗しました']));
    if(workout)showFitnessWorkout(workout,true);
  }
  if(action==='fitness-clear-profile')return confirmDialog(localeText('停止使用身体档案？','Stop using this body profile?','身体情報の使用を停止しますか？'),
    localeText('此前日期和已记录的运动会保留。','Earlier dates and logged workouts will be kept.','過去の日付と運動記録は保持されます。'),
    ()=>finishFoodSave({...state.foodDiary,profiles:{...state.foodDiary.profiles,[day]:null}},localeText('已停止使用','Profile disabled','使用を停止しました')));
  if(action==='fitness-remove')return confirmDialog(localeText('删除此运动？','Delete this workout?','この運動を削除しますか？'),
    localeText('这项运动将从当天消耗中移除。','This workout will be removed from the daily total.','この運動は当日の消費量から除かれます。'),
    ()=>finishFoodSave({...state.foodDiary,workouts:state.foodDiary.workouts.filter(e=>e.id!==value)},localeText('已删除运动','Workout deleted','運動を削除しました')));
});
