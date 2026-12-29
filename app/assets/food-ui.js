'use strict';

let foodDay = '', selectedMeal = 'breakfast';
const foodSourcePage = 'https://www.mext.go.jp/a_menu/syokuhinseibun/mext_00001.html';
const foodDate = () => foodDay || Core.day();
const currentFoodEntries = () => state.foodDiary.entries.filter(entry=>entry.day === foodDate());
const newFoodId = prefix => prefix+'-'+(crypto.randomUUID?.() || (Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)));
const unitOfFood = food => food.basis === '100g' ? 'g' : food.basis === '100ml' ? 'mL' : food.unit;
function updateFoodDiary(next) {
  return updateLearning({foodDiary:FoodDiary.trackChanges(state.foodDiary,next)});
}

function foodDialog(content) {
  dialog(content);
  const modal=$('#modal'), title=modal.querySelector('#modal-title');
  if(!title)return;
  const header=document.createElement('header');
  header.className='food-dialog-head';
  header.append(title,modal.querySelector('.modal-close'));
  modal.prepend(header);
}

const foodEntryStates={amount:'待补份量',weight:'待补重量或容量',preparation:'待选做法或同款',missing:'营养资料缺失',failed:'查询失败'};
const foodEntryEnergy=entry=>foodEntryStates[entry.foodStatus]||
  (capturePortionUnspecified(entry.food)?'待补份量':foodEnergyLabel(FoodDiary.nutrition(entry).kcal,foodEnergyEstimated(entry.food)));

function foodNames(food) {
  const name=FoodOnline.localize(food);
  const chinese=name.zh||name.zhHant;
  const lead=chinese||name.ja||name.en;
  return '<strong lang="'+(chinese?'zh':name.ja?'ja':'en')+'">'+esc(lead)+'</strong>';
}

function foodOriginalNames(food) {
  if(!(food.zh||food.zhHant)||!(food.en||food.ja))return '';
  return '<details class="food-search-more"><summary>原文品名</summary><p class="sub">'+
    [food.ja,food.en].filter(Boolean).map(esc).join(' · ')+'</p></details>';
}

function foodSourceLabel(food) {
  return food.source === 'mext' ? '日本食品成分表 · 可食部 · '+food.id.slice(5)
    : food.source === 'pc-china' ? '中国食物成分 · OCR 整理资料'
    : food.source === 'cncdc' ? '中国食物成分表'
    : food.source === 'nhc' ? '中国卫健委'
    : food.source === 'tfda' ? '台湾食品营养资料库 · 每 100 g'
    : food.source === 'off' ? 'Open Food Facts · 包装资料'
    : food.source === 'usda' ? 'USDA FoodData Central'
    : food.source === 'recipe' ? '配方估算 · 按原料和成品重量'
    : food.source === 'label' ? '包装营养标签（手填）' : '个人录入';
}

let expandedTrainingDay='';
function renderFoodDiary() {
  const day = foodDate(), entries = currentFoodEntries(), {values,missing} = FoodDiary.totals(entries);
  const workouts=dateWorkouts(day), energy=fitnessForDay(day,workouts);
  const estimated=entries.some(entry=>entry.food.kcal!=null&&foodEnergyEstimated(entry.food));
  const goal=FoodDiary.goalOn(state.foodDiary,day)??energy.target??null;
  const known=new Set(FoodDiary.nutrients.filter(key=>entries.some(entry=>entry.food[key]!=null)));
  const profile=Fitness.effective(state.foodDiary.profiles,day);
  const targets=FoodDiary.macroGoalOn(state.foodDiary,day)??(profile&&goal!=null?Fitness.macros(goal,profile.split):null);
  const byMeal=new Map(Object.keys(FoodDiary.meals).map(meal=>[meal,[]]));
  const intake=missing.has('kcal')?null:values.kcal;
  const fitness=fitnessMarkup(day,energy,intake,goal,workouts);
  const minutes=workouts.reduce((sum,workout)=>sum+workout.minutes,0);
  for(const entry of entries)byMeal.get(entry.meal)?.push(entry);
  $('#main').innerHTML = MysteryUI.banner('food')+'<div class="food-page">'+
    '<div class="food-heading"><div class="title-with-caption"><h1 class="page-title">'+icon("utensils",22)+'饮食记录</h1><span class="kana" lang="ja" aria-hidden="true">食事記録</span></div>'+
    '<div class="food-tools"><button type="button" id="food-date" class="food-date" data-action="food-calendar" value="'+day+'" aria-haspopup="dialog" aria-label="'+esc(localeText('记录日期','Diary date','記録日')+' '+day)+'">'+
    icon('calendar',18)+'<span>'+foodDateFormatter().format(calendarDate(day))+'</span>'+icon('arrow',16)+'</button>'+fitnessCaptureButton()+'</div></div>'+
    '<dl class="food-day-totals"><div><dt>'+localeText('当日摄入','Daily intake','当日の摂取量')+'</dt><dd>'+
    (intake==null?'—':formatFood(intake))+(goal==null?'':' / '+formatFood(goal))+' <small>kcal</small></dd></div><div><dt>'+
    localeText('运动时长','Training time','運動時間')+'</dt><dd>'+workoutDurationLabel({minutes,durationEstimate:workouts.some(workout=>workout.durationEstimate)})+
    '</dd></div></dl>'+(entries.length||workouts.length?fitness:'<details class="food-training-entry" '+(expandedTrainingDay===day?'open':'')+'><summary><span>'+localeText('能量与训练','Energy & training','エネルギーと運動')+'</span></summary>'+fitness+'</details>')+'<div class="food-layout"><div class="food-overview">'+intakeCards(values,goal,targets,known,missing)+
    (estimated?'<p class="sub food-missing">热量合计含估算值，点食品记录可查看参考份量。</p>':'')+
    (['kcal','protein','fat','carbs'].some(key=>missing.has(key))?'<p class="sub food-missing">营养合计只计入已记录的数值。</p>':'')+
    (entries.some(captureMissingEnergy)?'<button class="small-link" type="button" data-action="food-fill-capture-energy">补算本日速记热量</button>':'')+
    '<div class="food-summary-actions"><button class="btn" data-action="food-add">'+icon('plus',18)+' 记食物</button>'+
    '<button class="btn secondary" data-action="food-templates">常用餐</button><button class="btn secondary" data-action="food-cycle">'+localeText('区间统计','Date range','期間集計')+'</button></div></div>'+
    '<div class="food-ledger">'+Object.entries(FoodDiary.meals).filter(([meal])=>meal!=='unspecified'||byMeal.get(meal).length).map(([meal,label])=>renderFoodMeal(meal,label,byMeal.get(meal))).join('')+'</div></div>'+
    '<button class="small-link food-credit" data-action="food-credit">食物成分表来源</button></div>';
  const fold=$('.food-training-entry');
  if(fold){
    const head=fold.querySelector('summary');
    for(const action of ['fitness-profile','fitness-week']){
      const button=fold.querySelector('[data-action="'+action+'"]');
      if(button){
        head.append(button);
        if(action==='fitness-profile')button.addEventListener('click',()=>{fold.open=true;expandedTrainingDay=day;});
      }
    }
    fold.ontoggle=()=>{if(fold.isConnected)expandedTrainingDay=fold.open?day:'';};
  }
  const workoutLog=$('.fitness-log');
  if(workoutLog)workoutLog.ontoggle=()=>{if(workoutLog.isConnected)fitnessLogOpen=workoutLog.open;};
}

const capturePortionUnspecified = food => food.unit==='次（份量未填）';

function renderFoodMeal(meal,label,entries) {
  return '<section class="food-meal" aria-labelledby="food-meal-'+meal+'"><div class="food-meal-head">'+
    '<h2 id="food-meal-'+meal+'">'+label+'</h2><span class="food-meal-total">'+foodEnergyTotal(entries)+'</span>'+
    '<button class="small-link" data-action="food-add" data-value="'+meal+'" aria-label="添加'+label+'">'+icon('plus',17)+' 添加</button></div>'+
    (entries.length?'<ul class="food-meal-entries">'+entries.map(entry=>'<li><button class="food-row" data-action="food-edit" data-value="'+entry.id+'">'+
      '<span>'+foodNames(entry.food)+'</span><span class="food-row-values"><strong>'+foodEntryEnergy(entry)+'</strong>'+
      '<small>'+(entry.time?esc(entry.time)+' · ':'')+(capturePortionUnspecified(entry.food)?'':formatFoodAmount(entry.amount)+' '+esc(unitOfFood(entry.food)))+'</small></span></button></li>').join('')+'</ul>'+
      '<button class="small-link food-save-template" data-action="food-save-template" data-value="'+meal+'">存为常用餐</button>'
      :'')+'</section>';
}

function drawFoodPicker(meal, query='', initial=null) {
  if ($('#modal').open) closeDialog();
  selectedMeal = meal;
  if(typeof FOOD_CATALOG!=='undefined'&&typeof CHINA_FOOD_CATALOG!=='undefined'&&typeof PANTRY_FOODS!=='undefined')return mountFoodPicker(query,initial);
  return afterResources(
    ()=>Promise.all(['food-catalog','food-china','food-pantry-data'].map(loadAssetScript)),
    ()=>{if(route==='food-diary'&&!$('#modal').open)mountFoodPicker(query,initial);},
    '食品搜索读取失败，请重试。'
  );
}

function mealOptions(value) {
  return Object.entries(FoodDiary.meals).map(([id,label])=>'<option value="'+id+'"'+(id===value?' selected':'')+'>'+label+'</option>').join('');
}

function foodAmountInput(value) {
  return '<label for="food-amount">实际份量 <span id="food-unit"></span></label>'+
    '<input id="food-amount" inputmode="decimal" type="number" min="0.001" max="10000" step="any" required value="'+value+'">';
}

function finishFoodSave(next, message) {
  if (!updateFoodDiary(next)) return;
  closeDialog();
  renderFoodDiary();
  toast(message);
}

function showFoodPortion(food, entry=null, origin=currentFoodPickerState()) {
  if ($('#modal').open) closeDialog();
  const previous = [...state.foodDiary.entries].reverse().find(item=>item.food.id === food.id && item.food.basis === food.basis);
  const amount = entry?.amount ?? previous?.amount ?? (food.basis === 'serving' ? 1 : 100);
  const missingCapture=!!entry&&(!!entry.foodStatus||entry.id.startsWith('entry-')&&food.source==='manual'&&food.kcal==null);
  const sourceUrl = food.source==='mext'?foodSourcePage:FoodOnline.sourceUrl(food.id)||FoodDiary.cleanFood(food)?.provenance?.url;
  const nutritionAtBase = [['protein','蛋白质','g'],['fat','脂肪','g'],['carbs','碳水','g'],['fiber','膳食纤维','g'],
    ['sugars','糖','g'],['sodiumMg','钠','mg'],['saltG','盐','g']].filter(([key])=>food[key]!=null).map(([key,label,unit])=>
    label+' '+(food.traceNutrients?.includes(key)?'微量':(food.estimatedNutrients?.includes(key)?'约 ':'')+formatFood(food[key])+' '+unit)).join(' · ');
  foodDialog('<h2>'+ (entry?'编辑记录':'确认份量')+'</h2><p class="food-form-names">'+foodNames(food)+'</p>'+
    '<p class="sub">'+esc(foodSourceLabel(food))+' · '+foodReference(food)+' · '+foodEnergyLabel(food.kcal,foodEnergyEstimated(food))+'</p>'+
    (nutritionAtBase?'<p class="sub">'+nutritionAtBase+'</p>':'')+foodOriginalNames(FoodOnline.localize(food))+
    (origin?.query&&FoodOnline.relatedFoods(origin.query).some(row=>row.id===food.id)?'<p class="sub">这是同类食物的参考数据。所搜商品的实际热量请以包装或品牌资料为准。</p>':'')+
    (food.source==='recipe'&&food.serving?'<p class="sub">'+esc(food.serving)+'</p>':'')+
    (food.recipe&&origin?'<button type="button" class="small-link" id="food-adjust-selected-recipe">调整配方</button>':'')+(sourceUrl?'<button class="small-link" id="food-portion-original">查看原始资料</button>':'')+
    '<form id="food-portion-form"><label for="food-meal-select">餐次</label><select id="food-meal-select">'+mealOptions(entry?.meal||selectedMeal)+'</select>'+
    foodAmountInput(amount)+(missingCapture?'<button type="button" class="small-link" id="food-correct-capture">'+(entry.foodStatus==='preparation'?'选择食物或做法':'补实际份量')+'</button>':'')+
    (entry?.time?'<p class="sub">记录时间 '+esc(entry.time)+'</p>':'')+
    (entry?.foodEvidence?'<details class="food-search-more"><summary>速记原文</summary><p class="sub">'+esc(entry.foodEvidence)+'</p></details>':'')+
    '<p class="food-form-estimate" id="food-estimate" aria-live="polite"></p>'+
    '<div class="actions"><button type="submit" class="btn">保存记录</button>'+
    (entry?'<button type="button" class="btn ghost" data-action="food-delete" data-value="'+entry.id+'">删除记录</button>'
      :'<button type="button" class="btn secondary" id="food-back-to-search">返回搜索</button>')+'</div></form>');
  $('#food-unit').textContent = '（'+unitOfFood(food)+'）';
  const update = () => {
    const amount = $('#food-amount').valueAsNumber;
    const result = entry?.foodStatus ? foodEntryEnergy(entry) : Number.isFinite(amount) && amount > 0 ? foodEnergyLabel(FoodDiary.nutrition({food,amount}).kcal,foodEnergyEstimated(food)) : '—';
    $('#food-estimate').textContent = '本次热量 '+result;
  };
  $('#food-amount').addEventListener('input',update);
  update();
  if (missingCapture) $('#food-correct-capture').onclick=()=>entry.foodStatus==='preparation'?
    drawFoodPicker(entry.meal,entry.food.zh,{correction:entry}):showCapturePortion(entry,origin);
  $('#food-adjust-selected-recipe')?.addEventListener('click',()=>showRecipeBuilder([...foodPicker.local.values()],origin,food));
  if (sourceUrl) $('#food-portion-original').onclick = ()=>openFoodDatabase(sourceUrl);
  if (!entry) $('#food-back-to-search').onclick = ()=>drawFoodPicker($('#food-meal-select').value,origin?.query,origin);
  $('#food-portion-form').onsubmit = event=>{
    event.preventDefault();
    const meal = $('#food-meal-select').value;
    const portion = FoodDiary.cleanPortion({food,amount:$('#food-amount').valueAsNumber});
    if (!portion || !Object.hasOwn(FoodDiary.meals,meal)) return;
    const record = { ...(entry||{}),id:entry?.id ?? newFoodId('food-entry'),day:entry?.day ?? foodDate(),meal,...portion,...(entry?.time?{time:entry.time}:{}),...(entry?.captureKey?{captureKey:entry.captureKey}:{}) };
    const entries = entry ? state.foodDiary.entries.map(item=>item.id === entry.id ? record : item)
      : [...state.foodDiary.entries,record];
    const foods=food.source==='recipe'&&!state.foodDiary.foods.some(item=>item.id===food.id)
      ? [...state.foodDiary.foods,portion.food] : state.foodDiary.foods;
    finishFoodSave({...state.foodDiary,entries,foods},entry?'记录已更新。':'已加入'+FoodDiary.meals[meal]+'。');
  };
}

function showRecipeBuilder(catalog,origin,preset=null) {
  const ingredients=preset?.recipe?.ingredients.slice()||[];
  dialog(`<h2>按配方估算</h2><form id="food-recipe-form">
    <label for="recipe-name">食物名称</label><input id="recipe-name" maxlength="100" required value="${esc(preset?.zh||origin.query)}">
    <label for="recipe-search">查找原料（每 100 g）</label><input id="recipe-search" type="search" maxlength="100">
    <div class="food-form-pair"><div><label for="recipe-ingredient">原料</label><select id="recipe-ingredient"></select></div>
    <div><label for="recipe-grams">原料克数</label><input id="recipe-grams" type="number" min="0.001" max="10000" step="any"></div></div>
    <button type="button" class="btn secondary" id="recipe-add">加入原料</button>
    <ul id="recipe-items" class="food-meal-entries"></ul>
    <label for="recipe-yield">成品总重量（g）</label><input id="recipe-yield" type="number" min=".1" max="10000" step="any" required>
    <p class="sub">按原料营养和成品重量折算。缺失项显示为未知，烹调损失未纳入。</p>
    <output id="recipe-preview" role="status"></output>
    <div class="actions"><button type="submit" class="btn">确认配方与份量</button>
    <button type="button" class="btn secondary" id="recipe-back">返回搜索</button></div></form>`);
  const masses=catalog.filter(food=>food.basis==='100g');
  const byId=new Map(masses.map(food=>[food.id,food]));
  const name=$('#recipe-name'),search=$('#recipe-search'),selector=$('#recipe-ingredient'),grams=$('#recipe-grams'),weight=$('#recipe-yield');
  if(preset)weight.value=preset.recipe.weight;
  const id=newFoodId('custom-food');
  const estimate=()=>{
    const food=FoodDiary.estimateRecipe({id,name:name.value,ingredients,weight:weight.valueAsNumber});
    if(!food)return null;
    const detail=ingredients.map(part=>(part.food.zh||part.food.ja||part.food.en)+' '+formatFood(part.amount)+' g').join('、');
    return {...food,serving:'成品 '+formatFood(weight.valueAsNumber)+' g · '+detail,estimatedNutrients:FoodDiary.nutrients};
  };
  function preview() {
    const food=estimate();
    $('#recipe-preview').textContent=food?'每 100 g · '+foodEnergyLabel(food.kcal):'填写原料和成品重量后可查看估算。';
  }
  function drawOptions(){
    selector.replaceChildren(...FoodDiary.search(masses,search.value).slice(0,20).map(food=>new Option(food.zh||food.ja||food.en,food.id)));
  }
  function drawIngredients(){
    $('#recipe-items').innerHTML=ingredients.map(({food,amount},i)=>
      `<li class="food-recipe-ingredient"><label for="recipe-part-${i}">${esc(food.zh||food.ja||food.en)}</label><input id="recipe-part-${i}" data-recipe-portion="${i}" type="number" value="${amount}" min=".001" max="10000" step="any" aria-label="${esc(food.zh||food.ja||food.en)}（克）" required><span>g</span><button class="small-link" type="button" data-remove-ingredient="${i}">移除</button></li>`).join('');
    preview();
  }
  search.oninput=drawOptions;
  name.oninput=weight.oninput=preview;
  $('#recipe-add').onclick=()=>{
    const portion=FoodDiary.cleanPortion({food:byId.get(selector.value),amount:grams.valueAsNumber});
    if(!portion||ingredients.length>=30)return toast('请选择原料并填写有效克数，最多 30 项。');
    ingredients.push(portion);
    grams.value='';
    drawIngredients();
  };
  $('#recipe-items').oninput=event=>{
    const field=event.target;
    if(field.dataset.recipePortion===undefined)return;
    ingredients[Number(field.dataset.recipePortion)].amount=field.valueAsNumber;
    preview();
  };
  $('#recipe-items').onclick=event=>{
    const button=event.target.closest('[data-remove-ingredient]');
    if(button){ingredients.splice(Number(button.dataset.removeIngredient),1);drawIngredients();}
  };
  $('#recipe-back').onclick=()=>drawFoodPicker(selectedMeal,origin.query,origin);
  $('#food-recipe-form').onsubmit=event=>{
    event.preventDefault();
    const food=estimate();
    if(!food)return toast('请检查原料与成品重量。');
    showFoodPortion(food,null,origin);
  };
  drawOptions();
  drawIngredients();
}

function showCapturePortion(entry,origin){
  closeDialog();
  const needsAmount=capturePortionUnspecified(entry.food)||entry.foodStatus==='amount'||entry.foodStatus==='weight';
  const currentUnit=needsAmount?(entry.food.piece?.basis==='100ml'?'mL':'g'):unitOfFood(entry.food);
  const units=[...new Set(['g','mL','个','份','碗','杯','片','袋','盒','块',currentUnit])];
  foodDialog('<h2>补实际份量</h2><p class="food-form-names">'+foodNames(entry.food)+'</p>'+
    '<form id="capture-portion-form"><div class="food-form-pair"><div>'+
    foodAmountInput(needsAmount?'':entry.amount)+'</div>'+
    '<div><label for="capture-portion-unit">单位</label><select id="capture-portion-unit">'+
    units.map(unit=>'<option value="'+esc(unit)+'"'+(unit===currentUnit?' selected':'')+'>'+esc(unit)+'</option>').join('')+
    '</select></div></div><p class="sub" id="capture-portion-status" role="status"></p>'+
    '<div class="actions"><button class="btn" type="submit">更新原记录</button>'+
    '<button type="button" class="btn secondary" id="capture-portion-label">填写营养标签</button></div></form>');
  const form=$('#capture-portion-form');
  const amount=$('#food-amount'),unit=$('#capture-portion-unit');
  const submit=form.querySelector('[type="submit"]'),label=$('#capture-portion-label');
  const status=$('#capture-portion-status');
  function draft(){
    const basis=unit.value==='g'?'100g':unit.value==='mL'?'100ml':'serving';
    return {...entry,amount:amount.valueAsNumber,food:{...entry.food,basis,unit:unit.value}};
  }
  label.onclick=()=>{
    const item=draft();
    if(!Number.isFinite(item.amount))item.amount=entry.amount;
    showManualFood(item.food,origin,item);
  };
  form.onsubmit=async event=>{
    event.preventDefault();
    if(submit.disabled)return;
    const added=draft();
    if(!FoodDiary.cleanPortion(added))return;
    submit.disabled=true;
    label.disabled=true;
    status.textContent='正在查询这份食物的热量…';
    try{
      await loadCaptureFoodCatalog();
      const catalog=captureFoodCatalog(state.foodDiary);
      const match=await resolveCapturedFood(added,catalog);
      if(!form.isConnected||!$('#modal').open)return;
      const diary=state.foodDiary;
      const current=diary.entries.find(row=>row.id===entry.id);
      if(!current||current.updatedAt!==entry.updatedAt){
        status.textContent='这条记录已更新，请重新打开。';
        return;
      }
      if(match?.foodStatus==='preparation'){
        drawFoodPicker(entry.meal,entry.food.zh,{correction:{...added,foodStatus:'preparation'}});
        return;
      }
      const updated={...added,...match,foodStatus:match?.food?.kcal!=null?undefined:match?.foodStatus||'missing'};
      finishFoodSave({...diary,entries:diary.entries.map(row=>row.id===entry.id?updated:row)},updated.food.kcal!=null?
        '份量已更新，热量 '+foodEnergyLabel(FoodDiary.nutrition(updated).kcal,foodEnergyEstimated(updated.food))+'。':
        '份量已更新。还缺可靠的热量资料，可填写营养标签。');
    }catch{
      status.textContent='食物资料读取失败，请重试。';
    }finally{
      submit.disabled=false;
      label.disabled=false;
    }
  };
}

function showManualFood(item=null, origin=currentFoodPickerState(), entry=null) {
  const title = item?.zh || item?.ja || item?.en || origin?.query.trim() || '';
  closeDialog();
  const numberField = (key,label,required=false) =>
    '<label for="food-manual-'+key+'">'+label+'</label><input id="food-manual-'+key+'" type="number" min="0" max="'+(key==='kcal'?9000:1000)+
    '" step="any" inputmode="decimal" '+(required?'required':'')+'>';
  foodDialog('<h2>'+(entry?'补全速记食物':'手填食物')+'</h2><form id="food-manual-form">'+
    '<label for="food-manual-zh">常用名称</label><input id="food-manual-zh" maxlength="100" required value="'+esc(title)+'">'+
    '<div class="food-form-pair"><div><label for="food-manual-ja">日文名（可留空）</label><input id="food-manual-ja" maxlength="100" value="'+esc(item?.ja)+'"></div>'+
    '<div><label for="food-manual-en">英文名（可留空）</label><input id="food-manual-en" maxlength="100" value="'+esc(item?.en)+'"></div></div>'+
    '<div class="food-form-pair"><div><label for="food-manual-basis">营养表基准</label><select id="food-manual-basis"><option value="serving">每份</option><option value="100g">每 100 g</option><option value="100ml">每 100 mL</option></select></div>'+
    '<div id="food-unit-group"><label for="food-manual-unit">每份怎么计</label><input id="food-manual-unit" value="份" maxlength="16" placeholder="例如 个、瓶"></div></div>'+
    '<p class="sub">按上面选择的基准填写。包装上没有的营养项可以留空。</p>'+
    '<div class="food-energy-field">'+numberField('kcal','热量')+
    '<select id="food-manual-energy-unit" data-inline-choice hidden aria-label="热量单位"><option value="kcal">kcal</option><option value="kJ">kJ</option></select>'+
    '<div class="food-energy-units" role="group" aria-label="热量单位"><button type="button" data-energy-unit="kcal" aria-pressed="true">kcal</button>'+
    '<button type="button" data-energy-unit="kJ" aria-pressed="false">kJ</button></div></div>'+
    '<div class="food-form-pair"><div>'+numberField('protein','蛋白质 g')+'</div>'+
    '<div>'+numberField('fat','脂肪 g')+'</div><div>'+numberField('carbs','碳水 g')+'</div></div>'+
    '<details class="food-search-more"><summary>品牌、条码与单份重量</summary>'+
    '<div class="food-form-pair"><div><label for="food-manual-brand">品牌</label><input id="food-manual-brand" maxlength="100" value="'+esc(item?.brand)+'"></div>'+
    '<div><label for="food-manual-barcode">条码</label><input id="food-manual-barcode" inputmode="numeric" maxlength="25" value="'+esc(item?.barcode)+'"></div></div>'+
    '<div class="food-form-pair"><div><label for="food-manual-piece-unit">计数单位</label><input id="food-manual-piece-unit" maxlength="16" placeholder="例如 个、袋" value="'+esc(item?.piece?.unit)+'"></div>'+
    '<div><label for="food-manual-piece-amount">每个或每袋的 g／mL</label><input id="food-manual-piece-amount" type="number" min="0.001" step="any" value="'+esc(item?.piece?.amount)+'"></div></div></details>'+
    '<label for="food-manual-source">数据来源</label><select id="food-manual-source"><option value="label">包装营养标签</option><option value="manual">个人录入</option></select>'+
    '<div class="food-form-pair"><div><label for="food-meal-select">餐次</label><select id="food-meal-select">'+mealOptions(entry?.meal||selectedMeal)+'</select></div>'+
    '<div>'+foodAmountInput(entry?.amount??1)+'</div></div>'+
    '<p class="food-form-estimate" id="food-estimate" aria-live="polite"></p><div class="actions"><button class="btn" type="submit">'+(entry?'更新原记录':'保存食物并记餐')+'</button>'+
    '<button class="btn secondary" type="button" id="food-back-to-search">'+(entry?'返回记录':'返回搜索')+'</button></div></form>');
  const get = name => $('#food-manual-'+name).value.trim();
  const basis = $('#food-manual-basis');
  const amount = $('#food-amount');
  const energyUnit = $('#food-manual-energy-unit');
  const energyInput = $('#food-manual-kcal');
  if(entry){
    basis.value=capturePortionUnspecified(item)?'100g':item.basis;
    $('#food-manual-unit').value=item.basis==='serving'&&!capturePortionUnspecified(item)?item.unit:'份';
    $('#food-manual-source').value='manual';
    if(capturePortionUnspecified(item))amount.value='';
  }
  function update() {
    const perHundred = basis.value !== 'serving';
    $('#food-unit-group').hidden = perHundred;
    $('#food-unit').textContent = '（'+(basis.value==='100g'?'g':basis.value==='100ml'?'mL':get('unit')||'份')+'）';
    const energy = energyInput.valueAsNumber;
    const servingEnergy = energy*amount.valueAsNumber/(perHundred?100:1);
    $('#food-estimate').textContent = '本次热量 '+(Number.isFinite(energy) && amount.valueAsNumber>0
      ? formatFood(servingEnergy)+' '+energyUnit.value+(energyUnit.value==='kJ'?'（'+formatFood(FoodDiary.energyKcal(servingEnergy,'kJ'))+' kcal）':'') : '—');
  }
  $('#food-manual-form').addEventListener('input',update);
  const energyButtons=[...document.querySelectorAll('#modal [data-energy-unit]')];
  for(const button of energyButtons)button.onclick=()=>{
    if(energyUnit.value===button.dataset.energyUnit)return;
    energyUnit.value=button.dataset.energyUnit;
    energyUnit.dispatchEvent(new Event('change',{bubbles:true}));
  };
  energyUnit.addEventListener('change',()=>{
    for(const button of energyButtons)button.setAttribute('aria-pressed',String(button.dataset.energyUnit===energyUnit.value));
    if (energyInput.value !== '' && Number.isFinite(energyInput.valueAsNumber)) {
      const next = energyUnit.value==='kJ' ? energyInput.valueAsNumber*4.184 : energyInput.valueAsNumber/4.184;
      energyInput.value = String(Number(next.toFixed(4)));
    }
    energyInput.max = energyUnit.value==='kJ'?'37656':'9000';
    $('label[for="food-manual-kcal"]').textContent = '热量 '+energyUnit.value;
    update();
  });
  basis.addEventListener('change',()=>{amount.value=basis.value === 'serving' ? 1 : 100; update();});
  update();
  $('#food-back-to-search').onclick = ()=>entry?showFoodPortion(entry.food,entry,origin):drawFoodPicker($('#food-meal-select').value,origin?.query,origin);
  $('#food-manual-form').onsubmit = event=>{
    event.preventDefault();
    const food = FoodDiary.cleanFood({id:newFoodId('custom-food'),zh:get('zh'),ja:get('ja'),en:get('en'),
      source:get('source'),basis:basis.value,unit:get('unit'),brand:get('brand'),barcode:get('barcode'),
      piece:{basis:basis.value,unit:get('piece-unit'),amount:FoodDiary.optionalNumber(get('piece-amount'))},
      ...Object.fromEntries(['kcal','protein','fat','carbs'].map(key=>[key,key==='kcal'
        ? FoodDiary.energyKcal(FoodDiary.optionalNumber(get(key)),energyUnit.value)
        : FoodDiary.optionalNumber(get(key))]))});
    const portion = food && FoodDiary.cleanPortion({food,amount:amount.valueAsNumber});
    if (!portion || !food.zh) return toast('请检查名称、份量和已填写的营养数值。');
    const meal = $('#food-meal-select').value;
    const diary=state.foodDiary;
    const record = entry?{...entry,meal,...portion,foodStatus:food.kcal==null?'missing':undefined}:{id:newFoodId('food-entry'),day:foodDate(),meal,...portion};
    const entries=entry?diary.entries.map(item=>item.id===entry.id?record:item):[...diary.entries,record];
    const foods=food.kcal!=null||!entry?[...diary.foods,food]:diary.foods;
    finishFoodSave({...diary,foods,entries},entry?'原食物记录已更新。':'食物已保存并记入'+FoodDiary.meals[meal]+'。');
  };
}

function showFoodGoal() {
  const effectiveDay=foodDate();
  const goal=FoodDiary.goalOn(state.foodDiary,effectiveDay);
  const targets=FoodDiary.macroGoalOn(state.foodDiary,effectiveDay);
  foodDialog('<h2>每日营养目标</h2><form id="food-goal-form"><label for="food-goal">热量（kcal）</label>'+
    '<input id="food-goal" value="'+(goal??'')+'" type="number" min="1" max="20000" step="any" inputmode="numeric">'+
    '<div class="food-goal-macros">'+Object.entries(foodMacroLabels).map(([key,label])=>`<div><label for="food-goal-${key}">${label}（g）</label><input id="food-goal-${key}" type="number" min="0" max="2000" step="any" inputmode="decimal" value="${targets?.[key]??''}"></div>`).join('')+'</div>'+
    '<p class="sub">'+localeText('从 '+effectiveDay+' 起生效。手动目标优先于自动维持目标。','Applies from '+effectiveDay+'. Manual targets take priority over automatic maintenance targets.',effectiveDay+'から適用されます。手動の目標を優先します。')+'</p><button class="btn" type="submit">保存</button></form>');
  $('#food-goal-form').onsubmit = event=>{
    event.preventDefault();
    const goal=FoodDiary.optionalNumber($('#food-goal').value);
    const macros=Object.fromEntries(Object.keys(foodMacroLabels).map(key=>[key,FoodDiary.optionalNumber($('#food-goal-'+key).value)]));
    finishFoodSave({...state.foodDiary,goals:{...state.foodDiary.goals,[effectiveDay]:goal},
      macroGoals:{...state.foodDiary.macroGoals,[effectiveDay]:macros}},'营养目标已更新。');
  };
}

function saveFoodTemplate(meal) {
  const entries = currentFoodEntries().filter(entry=>entry.meal===meal);
  if (!entries.length) return;
  foodDialog('<h2>存为常用餐</h2><form id="food-template-form"><label for="food-template-name">这餐叫什么？</label>'+
    '<input id="food-template-name" required maxlength="50" value="'+FoodDiary.meals[meal]+'">'+
    '<p class="sub">'+entries.length+' 项，合计 '+foodEnergyTotal(entries)+'</p><button class="btn" type="submit">保存常用餐</button></form>');
  $('#food-template-form').onsubmit = event=>{
    event.preventDefault();
    const name = $('#food-template-name').value.trim();
    if (!name) return toast('请填写常用餐名称。');
    const template = {id:newFoodId('food-template'),name,meal,items:entries.map(({food,amount})=>({food,amount}))};
    finishFoodSave({...state.foodDiary,templates:[...state.foodDiary.templates,template]},'已存为常用餐。');
  };
}

function showFoodTemplates() {
  foodDialog('<h2>常用餐</h2>'+(state.foodDiary.templates.length
    ? '<ul class="food-template-list">'+state.foodDiary.templates.map(template=>'<li><div><strong>'+esc(template.name)+'</strong><p class="sub">'+
      FoodDiary.meals[template.meal]+' · '+template.items.length+' 项 · '+foodEnergyTotal(template.items)+'</p></div>'+
      '<div class="food-template-actions"><button class="btn secondary" data-action="food-repeat" data-value="'+template.id+'">记到当天</button>'+
      '<button class="small-link" data-action="food-delete-template" data-value="'+template.id+'">删除</button></div></li>').join('')+'</ul>'
    : '<p class="sub">记完一餐后，点「存为常用餐」。下次可以连同原来的份量一起复用。</p>'));
}

function askFoodRemoval(type,id) {
  const isEntry = type === 'food-delete', key = isEntry ? 'entries' : 'templates';
  closeDialog();
  confirmDialog(isEntry?'删除这条饮食记录？':'删除这份常用餐？',
    isEntry?'删除后会重新计算当天合计。':'已记入日记的餐食会保留。',()=>{
      if (updateFoodDiary({...state.foodDiary,[key]:state.foodDiary[key].filter(item=>item.id!==id)})) {
        renderFoodDiary();
        toast('已删除。');
      }
    });
}

document.addEventListener('click',event=>{
  const button = event.target.closest('[data-action^="food-"]');
  if (!button || route !== 'food-diary' || button.disabled) return;
  const {action,value} = button.dataset;
  switch (action) {
    case 'food-add': return drawFoodPicker(value || selectedMeal);
    case 'food-fill-capture-energy': return fillCapturedFoodEnergy(button);
    case 'food-goal': return showFoodGoal();
    case 'food-calendar': return openFoodCalendar();
    case 'food-flip': return flipIntakeCard(button);
    case 'food-cycle': return afterResources(()=>loadAssetScript('food-cycle-ui'),()=>showEnergyRange(),'区间统计读取失败，请重试。');
    case 'food-manual': return showManualFood();
    case 'food-select': {
      const food = foodPicker?.local.get(value);
      if (food) {
        const correction=foodPicker?.correction;
        if(!correction)return showFoodPortion(food);
        const portion=FoodDiary.portionOf(food,correction.amount,unitOfFood(correction.food));
        return showFoodPortion(portion?.food||food,{...correction,foodStatus:undefined,
          amount:portion?.amount??'',food:portion?.food||food});
      }
      break;
    }
    case 'food-adjust-recipe': {
      const food=foodPicker?.local.get(value);
      if(food?.recipe)return showRecipeBuilder([...foodPicker.local.values()],currentFoodPickerState(),food);
      break;
    }
    case 'food-online-item': return foodPicker?.openItem(value);
    case 'food-edit': {
      const entry = currentFoodEntries().find(item=>item.id === value);
      if (entry) return showFoodPortion(entry.food,entry);
      break;
    }
    case 'food-templates': return showFoodTemplates();
    case 'food-save-template': return saveFoodTemplate(value);
    case 'food-repeat': {
      const template = state.foodDiary.templates.find(item=>item.id===value);
      if (!template) return;
      const entries = template.items.map(item=>({id:newFoodId('food-entry'),day:foodDate(),meal:template.meal,...item}));
      return finishFoodSave({...state.foodDiary,entries:[...state.foodDiary.entries,...entries]},'常用餐已记入'+FoodDiary.meals[template.meal]+'。');
    }
    case 'food-delete':
    case 'food-delete-template': return askFoodRemoval(action,value);
    case 'food-credit':
      dialog(`<h2>食物数据来源</h2>
        <p class="sub">家常菜按参考原料和成品重量折算。可在菜名旁调整配方。</p>
        <ul class="food-credit-list">
          <li><a href="https://nlc.chinanutri.cn/fq/">中国食物成分表 · 中国疾控中心营养与健康所</a></li>
          <li><a href="https://www.nhc.gov.cn/ewebeditor/uploadfile/2018/03/20180312095210298.pdf#page=12">中国卫健委 WS/T 557—2017 表 E.1</a></li>
          <li><a href="https://data.gov.tw/dataset/8543">台湾食品营养成分资料</a></li>
          <li><a href="${foodSourcePage}">日本食品标准成分表</a></li>
          <li><a href="https://fdc.nal.usda.gov/">美国 USDA FoodData Central</a></li>
        </ul>`);
      $('#modal .food-credit-list').onclick=event=>{
        const link=event.target.closest('a');
        if(link){event.preventDefault();openFoodDatabase(link.href);}
      };
  }
});
