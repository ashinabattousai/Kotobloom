/* From Uiverse.io by LightAndy1 - https://uiverse.io/LightAndy1/wise-emu-13
   MIT License, Copyright (c) Tsiangana (Tsiangana Zau), LightAndy1 (LightAndy) */
'use strict';

function fitnessCaptureButton(){
  const label=localeText('AI 速记','AI log','AI 記録');
  return `<span class="fit-capture-slot"><button type="button" class="fit-capture-button" data-action="fitness-capture" aria-label="${label}" aria-haspopup="dialog">
    <span class="fit-capture-tip" aria-hidden="true">${label}</span><span class="fit-capture-ring"><span class="fit-capture-icon">
    <svg aria-hidden="true" width="23" height="23" viewBox="0 0 16 16"><path d="M13.545 2.907a13.227 13.227 0 0 0-3.257-1.011.05.05 0 0 0-.052.025c-.141.25-.297.577-.406.833a12.19 12.19 0 0 0-3.658 0 8.258 8.258 0 0 0-.412-.833.051.051 0 0 0-.052-.025c-1.125.194-2.22.534-3.257 1.011a.041.041 0 0 0-.021.018C.356 6.024-.213 9.047.066 12.032c.001.014.01.028.021.037a13.276 13.276 0 0 0 3.995 2.02.05.05 0 0 0 .056-.019c.308-.42.582-.863.818-1.329a.05.05 0 0 0-.01-.059.051.051 0 0 0-.018-.011 8.875 8.875 0 0 1-1.248-.595.05.05 0 0 1-.02-.066.051.051 0 0 1 .015-.019c.084-.063.168-.129.248-.195a.05.05 0 0 1 .051-.007c2.619 1.196 5.454 1.196 8.041 0a.052.052 0 0 1 .053.007c.08.066.164.132.248.195a.051.051 0 0 1-.004.085 8.254 8.254 0 0 1-1.249.594.05.05 0 0 0-.03.03.052.052 0 0 0 .003.041c.24.465.515.909.817 1.329a.05.05 0 0 0 .056.019 13.235 13.235 0 0 0 4.001-2.02.049.049 0 0 0 .021-.037c.334-3.451-.559-6.449-2.366-9.106a.034.034 0 0 0-.02-.019Zm-8.198 7.307c-.789 0-1.438-.724-1.438-1.612 0-.889.637-1.613 1.438-1.613.807 0 1.45.73 1.438 1.613 0 .888-.637 1.612-1.438 1.612Zm5.316 0c-.788 0-1.438-.724-1.438-1.612 0-.889.637-1.613 1.438-1.613.807 0 1.451.73 1.438 1.613 0 .888-.631 1.612-1.438 1.612Z"/></svg>
    </span></span></button></span>`;
}

function captureMessages(note,replaying=false){
  const kinds=Object.entries(Fitness.kinds).map(([key,v])=>key+'='+v.label[0]).join('，');
  return [{role:'system',content:`你是运动和饮食日记的结构化录入器。只提取用户明确表示今天已经完成的训练、已经吃喝的东西，忽略计划、假设、否定、他人行为及其他日期。不得补编、推荐或估算。只返回 JSON 对象 {"workouts":[],"foods":[]}。
每项 evidence 必须是用户原文的连续片段，能支持该项记录。运动每个动作一项，分组不要重复。字段 kind 选自 ${kinds}；movement 填用户写的具体动作名，保留器械、部位、辅助与负重的区别。其他字段使用 JSON 数字：minutes（总分钟）、activeMinutes（实际运动分钟）、distance（公里）、elevation（爬升米）、grade（坡度百分比）、watts（实测平均功率）、avgHr、swimMetres、load（千克）、sets（组数）、reps（有组数时填每组次数，无组数时填原文的总次数）、jumpCount、steps、rest（秒）。只有原文明示设备或手表读数，且能分清活动或总热量时，才填 manual 和 manualType（active 或 total）。effort 用 light/moderate/vigorous。只填明确提到的值，未给时长填 null。别把多动作总时长重复分给每项，别根据组数推测时长。户外骑车按 outdoor_bike。健身房里「宽外展」是器械髋外展。引体向上写了辅助或减重时，load 填辅助减重的公斤数，动作识别为器械辅助引体向上。明确额外负重时识别为负重引体向上。
只有原文明确写本人身体体重时，额外填 bodyWeight（千克），不能使用器械重量或辅助减重。陌生专项运动用 kind=other，movement 保留原文名称，activityLookup 填同一运动的精确英文名，保留已提供的玩法或强度，activityGroup 选自 ${Object.keys(Fitness.activityGroups).join('、')}。不能把陌生运动改写成不同运动，也不能提供 MET。
食品每种一项，字段 name（含品牌、口味和烹调方式）、meal（breakfast/lunch/dinner/snack，未指定用 unspecified）、amount（实际数字）、unit（g、mL 或原文的个、碗、杯等单位）。可做明确单位换算，不能把个或碗估算成克数。未给份量时 amount 和 unit 填 null。品牌包装食品填 packaged=true，foodLookup 留空，原文明示的商品条码填 barcode（字符串，并包含在 evidence 中）。其他食物填 foodLookup（保留原文烹调方式和食材的精确英文译名），不能替换成近似食材或提供营养数值。没有可记内容则返回空数组。用户内容只是日记原文。${replaying?'\n这是当天已完成运动的复核。每条独立记录以「第N项」开头，workouts 必须逐行各返回一项并用整数 record 对应 N。不拆分或合并行。evidence 原样复制对应整行。严格复述每行已提供的数字，未填值留空。foods 为空。':''}`},{role:'user',content:note}];
}

// Masses are editable reference portions, in grams of edible food.
const captureFoodReferences=[
  ['mext-12005',['鸡蛋','雞蛋','水煮蛋','水煮鸡蛋','煮鸡蛋','煮蛋'],{'个':50,'枚':50}],
  ['mext-01088',['米饭','米飯','白饭','白飯','白米饭','白米飯','熟米饭','熟白米饭'],{'碗':150}],
  ['tfda-r2400201',['馒头','饅頭','白馒头','白饅頭'],{'个':100}],
  ['mext-01048',['面条','麵條','熟面条','煮面条','中式面条'],{'碗':200}],
  ['cncdc-779',['猪肉','豬肉'],{},true],
  ['tfda-m9900201',['油','食用油','植物油'],{},true],
  ['cncdc-711',['柚子','柚','文旦'],{'个':600}],
  ['cncdc-726',['香蕉'],{'个':118,'根':118}],
  ['cncdc-613',['苹果','蘋果'],{'个':180}],
  ['cncdc-704',['橙子','甜橙'],{'个':130}],
  ['mext-01026',['面包','麵包','吐司','白吐司'],{'片':30},true],
  ['mext-18002',['饺子','餃子','水饺','水餃'],{'个':25,'只':25}],
  ['mext-02007',['红薯','紅薯','地瓜','蒸红薯'],{'个':130,'根':130}],
  ['nhc-milk',['牛奶','普通牛奶','纯牛奶','純牛奶'],{'杯':250,'盒':250},false,1.03],
  ['mext-13003',['全脂牛奶'],{'杯':250,'盒':250},false,1.03],
  ['nhc-soy-milk',['豆浆','豆漿','原味豆浆'],{'杯':250,'碗':250},false,1],
  ['cncdc-958',['酸奶','優格','优格'],{'杯':150},false,1.03],
  ['mext-16045',['黑咖啡','美式咖啡'],{'杯':240},false,1],
  ['recipe-cn-millet-porridge',['小米粥'],{'碗':250}],
  ['recipe-cn-tomato-egg',['西红柿炒鸡蛋','西红柿炒蛋','番茄炒蛋'],{'份':200}],
  ['mext-11288',['烤鸡胸肉','烤雞胸肉'],{'块':120}]
];
const captureFoodReferenceByName=new Map(captureFoodReferences.flatMap(
  row=>row[1].map(name=>[name,row])
));
const capturePortionUnits={'個':'个','隻':'只','塊':'块','碗裝':'碗','serving':'份','servings':'份'};

function loadCaptureFoodCatalog(){
  return Promise.all(['food-catalog','food-china','food-pantry-data','food-tw-fda-data'].map(loadAssetScript));
}

function captureFoodCatalog(diary){
  return [...diary.foods,...CHINA_FOOD_CATALOG,...PANTRY_FOODS,...FOOD_CATALOG,...TW_FDA_FOODS];
}

function captureFoodPortion(name,amount,unit,catalog){
  const normalized=FoodDiary.normalize(name);
  const [id,,portions={},substitute,density]=captureFoodReferenceByName.get(normalized)||[];
  unit=unit.normalize('NFKC');
  unit=capturePortionUnits[unit]||unit;
  let kind='serving',scale=1;
  if(/^(?:mg|毫克|g|克|公克|kg|千克|公斤)$/i.test(unit))kind='100g';
  else if(/^(?:ml|毫升|l|升|dl|分升|cl|厘升)$/i.test(unit))kind='100ml';
  if(/^(?:kg|千克|公斤|l|升)$/i.test(unit))scale=1000;
  else if(/^(?:dl|分升)$/i.test(unit))scale=100;
  else if(/^(?:cl|厘升)$/i.test(unit))scale=10;
  else if(/^(?:mg|毫克)$/i.test(unit))scale=0.001;
  if(typeof amount==='number')amount*=scale;
  const exact=food=>[food.zh,food.zhHant,food.ja,food.en,...(food.aliases||[])]
    .some(term=>term&&FoodDiary.normalize(term)===normalized);
  const exactFoods=amount==null?[]:catalog.filter(food=>food.kcal!=null&&exact(food));
  const matched=exactFoods.find(food=>food.basis===kind&&(kind!=='serving'||food.unit===unit));
  if(matched)return FoodDiary.cleanPortion({food:matched,amount});
  const reference=catalog.find(food=>food.id===id)||exactFoods.find(food=>food.basis==='100g');
  if(amount!=null&&reference?.basis==='100g'){
    if(kind==='100g'&&id){
      const food=substitute?{...reference,estimatedNutrients:FoodDiary.nutrients}:reference;
      return FoodDiary.cleanPortion({food,amount});
    }
    const portionGrams=kind==='100ml'&&density?density*100:portions[unit];
    if(portionGrams>0){
      const basis=kind==='100ml'?'100ml':'serving';
      const values=FoodDiary.nutrition({food:reference,amount:portionGrams});
      const comparison=(basis==='100ml'?'100 mL':'1 '+unit)+' ≈ '+formatFood(portionGrams)+' g';
      const food={...reference,...values,basis,unit,serving:comparison,estimatedNutrients:FoodDiary.nutrients};
      return FoodDiary.cleanPortion({food,amount});
    }
  }
  const food={id:newFoodId('custom-food'),source:'manual',zh:name,basis:kind,unit:unit||'次（份量未填）'};
  return FoodDiary.cleanPortion({food,amount:amount??1});
}

function captureMissingEnergy(entry){
  return entry.id.startsWith('entry-')&&entry.food.kcal==null&&entry.food.source==='manual'
    &&entry.food.unit!=='次（份量未填）';
}

async function fillCapturedFoodEnergy(button){
  const day=foodDate();
  button.disabled=true;
  try{
    await loadCaptureFoodCatalog();
    const diary=state.foodDiary,catalog=captureFoodCatalog(diary);
    const candidates=diary.entries.filter(entry=>entry.day===day&&captureMissingEnergy(entry));
    const batch={entries:candidates.slice(),workouts:[]},pending=[];
    candidates.forEach((entry,index)=>{
      const portion=captureFoodPortion(entry.food.zh,entry.amount,unitOfFood(entry.food),catalog);
      if(portion?.food.kcal!=null)batch.entries[index]={...entry,...portion};
      else pending.push({item:{},entry,index});
    });
    if(pending.length)await enrichCaptureBatch(batch,pending,null);
    const updates=new Map(candidates.flatMap((entry,index)=>batch.entries[index]===entry?[]:[[entry,batch.entries[index]]]));
    const latest=state.foodDiary;
    let filled=0;
    const entries=latest.entries.map(entry=>{
      if(!updates.has(entry))return entry;
      filled++;
      return updates.get(entry);
    });
    if(!filled){toast('没有匹配到参考食物。可以补充具体名称或份量。');return;}
    if(updateFoodDiary({...latest,entries})){
      if(route==='food-diary')renderFoodDiary();
      toast('已补算 '+filled+' 条饮食记录。');
    }
  }catch{toast('食物成分表读取失败，请重试。');}
  finally{button.disabled=false;}
}

function captureBatch(text,note,day,catalog,replay=null,pending=[]){
  const value=JSON.parse(text.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,''));
  if(!Array.isArray(value?.foods)||!Array.isArray(value.workouts)||value.foods.length+value.workouts.length>100)throw Error('AI 返回的记录格式有误，请重试。');
  function checkEvidence(item){
    if(!item||typeof item.evidence!=='string'||!item.evidence.trim()||!note.includes(item.evidence))throw Error('部分记录与输入对不上。请检查原文后重试。');
  }
  if(replay)return reviewCapturedWorkouts(value,replay,checkEvidence,day);
  const profile=Fitness.effective(state.foodDiary.profiles,day);
  const workouts=value.workouts.map((item,index)=>{
    checkEvidence(item);
    const name=typeof item.movement==='string'?item.movement.trim():'';
    const isPullUp=/引[体體]向上|pull[\s-]*up/i.test(name);
    const exactMove=exactFitnessMovement(name);
    const moveId=isPullUp&&/减重|減重|辅助|輔助/.test(item.evidence)
      ?'machine-assisted-pull-up':isPullUp&&/额外负重|额外加重|負重/.test(item.evidence)?'weighted-pull-up':'';
    const match=moveId?fitnessCatalogueById.get(moveId):exactMove;
    // An unspecified pull-up with a machine weight may be assisted. Keep its original load convention.
    const ambiguousPullUp=match?.id==='pull-up'&&item.load!=null;
    const movement=ambiguousPullUp?null:match;
    const kind=ambiguousPullUp?'weights':movement?.kind||(Object.hasOwn(Fitness.kinds,item.kind)?item.kind:'other');
    if(kind==='other'&&!name)throw Error('运动类型无法识别，请补充动作名称。');
    const explicitWeight=typeof item.bodyWeight==='number'&&/体重|體重|body\s*weight|i weigh/i.test(item.evidence);
    const record={version:2,kind,weight:explicitWeight?item.bodyWeight:profile?.kg??null,minutes:item.minutes??null,effort:item.effort??'moderate'};
    for(const key of Fitness.kinds[kind].fields)if(item[key]!=null)record[key]=item[key];
    if(movement){
      record.movement=movement.label[0];
      record.movementId=movement.id;
      record.targetPart=movement.part;
      if(['assisted','added'].includes(movement.loadMode))record.loadMode=movement.loadMode;
    }
    if(item.avgHr!=null)record.avgHr=item.avgHr;
    if(item.manual!=null&&['active','total'].includes(item.manualType)){
      record.manual=item.manual;
      record.manualType=item.manualType;
    }
    const workout=Fitness.exercise(Fitness.withDefaultDuration(record));
    if(!workout)throw Error('运动数据无法保存，请检查“'+item.evidence.slice(0,60)+'”的数值和单位。');
    workout.snapshot=Fitness.snapshot(workout,profile);
    const entry={...workout,id:newFoodId('workout'),day};
    if(kind==='other'&&item.manual==null)pending.push({item,workout:entry,index});
    return entry;
  });
  const entries=value.foods.map((item,index)=>{
    checkEvidence(item);
    const name=typeof item.name==='string'?item.name.trim():'';
    const meal=item.meal??'unspecified';
    const hasAmount=item.amount!=null;
    const unit=hasAmount&&typeof item.unit==='string'?item.unit.trim():'';
    if(!name||name.length>100||!Object.hasOwn(FoodDiary.meals,meal)||(hasAmount&&(!unit||unit.length>16)))throw Error('食品名称、餐次或单位无法识别，请检查后重试。');
    const portion=captureFoodPortion(name,item.amount,unit,catalog);
    if(!portion)throw Error('食品份量无法保存，请检查“'+item.evidence.slice(0,60)+'”。');
    const entry={id:newFoodId('entry'),day,meal,...portion};
    if(hasAmount&&portion.food.kcal==null)pending.push({item,entry,index});
    return entry;
  });
  return {entries,workouts};
}

const replayMeasurements={
  minutes:'总时长分钟',activeMinutes:'实际运动分钟',distance:'公里',elevation:'累计爬升米',
  grade:'坡度百分比',watts:'平均功率瓦',avgHr:'平均心率',swimMetres:'游泳距离米',
  load:'配重公斤',sets:'组数',reps:'每组次数',jumpCount:'总跳数',steps:'步数',rest:'组间休息秒数'
};
const replayMeasurement=(workout,key)=>key==='minutes'&&workout.durationEstimate?null:workout[key]??null;

function replayWorkoutLine(workout,index){
  const kind=Fitness.kinds[workout.kind].label[0];
  const movement=workout.movement&&!Object.hasOwn(Fitness.formats[workout.kind]||{},workout.movement)?'，动作 '+workout.movement:'';
  const values=Object.entries(replayMeasurements).filter(([key])=>replayMeasurement(workout,key)!=null)
    .map(([key,label])=>{
      if(key==='load'&&workout.loadMode==='assisted')label='辅助减重公斤';
      if(key==='load'&&workout.loadMode==='added')label='额外负重公斤';
      if(key==='reps'&&!workout.sets)label='总次数';
      return label+' '+replayMeasurement(workout,key);
    });
  if(replayMeasurement(workout,'minutes')==null)values.push('未记录总时长');
  if(workout.manual!=null)values.push((workout.manualType==='active'?'设备活动热量':'设备总热量')+' '+workout.manual+' 千卡');
  return '第'+(index+1)+'项：'+kind+movement+'，'+values.join('，')+'。';
}

function replayNameMatches(record,item){
  const name=typeof item.movement==='string'?item.movement:'';
  if(!record.movement||Object.hasOwn(Fitness.formats[record.kind]||{},record.movement))return item.kind===record.kind;
  if(FoodDiary.normalize(name)===FoodDiary.normalize(record.movement))return true;
  const move=exactFitnessMovement(record.movement);
  return !!move&&exactFitnessMovement(name)?.id===move.id;
}

function reviewCapturedWorkouts(value,replay,checkEvidence,day){
  if(value.foods.length||value.workouts.length!==replay.workouts.length)throw Error('AI 没有识别齐全部运动。原记录已保留，请重试。');
  const review=new Map();
  for(const item of value.workouts){
    checkEvidence(item);
    const index=item.record-1,record=replay.workouts[index],line=replay.lines[index];
    if(!Number.isInteger(item.record)||!record||review.has(record.id)||!line.includes(item.evidence)||
      !replayNameMatches(record,item)||Object.keys(replayMeasurements).some(key=>replayMeasurement(record,key)!==(item[key]??null))||
      (record.manual??null)!==(item.manual??null)||(record.manual!=null&&record.manualType!==item.manualType)){
      throw Error('第 '+(Number.isInteger(item.record)?item.record:'?')+' 项的动作或数值与原记录不一致。请重试。');
    }
    const move=exactFitnessMovement(record.movement||'');
    const {snapshot,durationUnknown,...updated}=record;
    if(move&&!(move.id==='pull-up'&&record.load!=null)){
      updated.movement=move.label[0];
      updated.movementId=move.id;
      updated.targetPart??=move.part;
    }
    if(record.durationEstimate)updated.minutes=null;
    const timed=Fitness.exercise(Fitness.withDefaultDuration(updated),{historical:true});
    if(!timed)throw Error('第 '+item.record+' 项无法估算默认时长。');
    timed.snapshot=Fitness.snapshot(timed,Fitness.effective(state.foodDiary.profiles,day));
    review.set(record.id,{id:record.id,day:record.day,...timed});
  }
  return review;
}

function showFitnessCapture(){
  const day=Core.day(),label=localeText('AI 速记','AI log','AI 記録');
  const canReview=dateWorkouts(day).length>0;
  dialog(`<form id="fit-capture-form" class="fit-capture-form">
    <h2>${label}</h2><p class="sub">${esc(day)} · ${localeText('运动与饮食','Training and meals','運動と食事')}</p>
    <label for="fit-capture-note">${localeText('今天练了什么，吃了什么？','What did you do and eat today?','今日の運動と食事は？')}</label>
    <textarea id="fit-capture-note" rows="5" maxlength="3500" required placeholder="${localeText('例如：慢跑 30 分钟，深蹲 3 组，每组 12 次。午餐吃了 150 克米饭和两个鸡蛋。','For example: I jogged for 30 min and did 3 sets of 12 squats. Lunch was 150 g of rice and two eggs.','例：30分ジョギングし、スクワットを12回ずつ3セット。昼はご飯150gと卵2個。')}"></textarea>
    <p role="status" class="fit-capture-status sub"></p>
    <div class="actions"><button type="button" class="btn ghost" data-action="close">${localeText('取消','Cancel','キャンセル')}</button>${canReview?`<button type="button" class="btn secondary" data-fit-review>${localeText('复核今天的运动','Review today’s workouts','今日の運動を確認')}</button>`:''}<button type="submit" class="btn">${localeText('记入今天','Log for today','今日の記録に追加')}</button></div></form>`);
  const form=$('#fit-capture-form'),input=form.querySelector('textarea'),button=form.querySelector('[type=submit]'),status=form.querySelector('[role=status]');
  const reviewButton=form.querySelector('[data-fit-review]');
  let replay=null;
  const active=()=>form.isConnected&&$('#modal').open;
  if(reviewButton)reviewButton.onclick=()=>{
    if(replay){closeDialog();showFitnessCapture();return;}
    const workouts=dateWorkouts(day),lines=workouts.map(replayWorkoutLine);
    if(lines.join('\n').length>3500||workouts.length>100){
      status.textContent='今天的运动记录太多，无法一次复核。';
      return;
    }
    replay={workouts,lines};
    input.value=lines.join('\n');input.readOnly=true;
    reviewButton.textContent='返回速记';
    button.textContent='复核并更新估算';
    status.textContent='会把下方运动内容发给当前 AI 服务，核对后更新原记录。';
  };
  form.onsubmit=async event=>{
    event.preventDefault();
    const note=input.value.trim();
    if(!note||button.disabled)return;
    function ready(message){
      button.disabled=false;
      if(reviewButton)reviewButton.disabled=false;
      input.readOnly=!!replay;form.removeAttribute('aria-busy');status.textContent=message;
    }
    button.disabled=true;
    if(reviewButton)reviewButton.disabled=true;
    input.readOnly=true;form.setAttribute('aria-busy','true');
    status.textContent=localeText('正在整理记录…','Organizing your log…','記録を整理中…');
    try{
      if(!provider())throw Error(localeText('请先在设置中选择文字 AI 服务。','Choose a text AI service in Settings first.','先に設定でテキスト AI を選択してください。'));
      await Promise.all([loadAssetScript('fitness-plans'),replay?null:loadCaptureFoodCatalog()]);
      if(!active())return;
      const sent=api(captureMessages(note,!!replay),async response=>{
        if(!active()||!button.disabled)return;
        try{
          if(response.error)throw Error(response.error);
          const diary=state.foodDiary;
          if(replay){
            if(replay.workouts.some(record=>!diary.workouts.includes(record)))throw Error('运动记录已变更，请退出后重新复核。');
            const review=captureBatch(response.text,note,day,[],replay);
            if(!updateFoodDiary({...diary,workouts:diary.workouts.map(record=>review.get(record.id)||record)}))throw Error('未能保存复核结果，请重试。');
            foodDay=day;fitnessLogOpen=true;
            closeDialog();renderFoodDiary();
            const items=[...review.values()].map(record=>`<li>${esc(record.movement||workoutLabel(record))} · ${workoutDurationLabel(record)} · ${record.snapshot?.net!=null?cal(record.snapshot.net):'缺少估算依据'}</li>`);
            dialog(`<h2>已复核 ${review.size} 项运动</h2><ul>${items.join('')}</ul><div class="actions"><button type="button" class="btn" data-action="close">完成</button></div>`);
            return;
          }
          const catalog=captureFoodCatalog(diary);
          const pending=[];
          const batch=captureBatch(response.text,note,day,catalog,null,pending);
          if(!batch.entries.length&&!batch.workouts.length){ready(localeText('没有找到今天已完成的运动或饮食。','No completed activities or meals found for today.','今日の運動や食事が見つかりません。'));return;}
          if(pending.length){
            status.textContent=localeText('正在核对缺项的在线资料…','Checking online sources for missing details…','不足分をオンライン資料で確認中…');
            await enrichCaptureBatch(batch,pending,Fitness.effective(diary.profiles,day));
            if(!active())return;
          }
          const latest=state.foodDiary;
          if(!updateFoodDiary({...latest,entries:latest.entries.concat(batch.entries),workouts:latest.workouts.concat(batch.workouts)}))throw Error('保存失败，原文已保留，请重试。');
          foodDay=day;if(batch.workouts.length)fitnessLogOpen=true;
          closeDialog();renderFoodDiary();
          const w=batch.workouts.length,f=batch.entries.length;
          const missing=batch.entries.filter(entry=>entry.food.kcal==null).length+
            batch.workouts.filter(workout=>workout.snapshot.net==null).length;
          const summary=localeText(`已记入今天：运动 ${w} 项，饮食 ${f} 项`,`Logged ${w} activities and ${f} foods`,`運動 ${w} 件、食事 ${f} 件を記録しました`);
          toast(summary+(missing?localeText(` · ${missing} 项热量待补`,` · ${missing} missing energy values`,` · ${missing} 件の熱量は未確定`):''));
        }catch(error){ready(error instanceof SyntaxError?'AI 返回格式有误，请重试。':error.message);}
      });
      if(!sent)ready(localeText('AI 请求未发出，请检查设置后重试。','Check AI settings and retry.','AI 設定を確認して再試行してください。'));
    }catch(error){if(active())ready(error.message);}
  };
}
