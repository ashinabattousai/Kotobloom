'use strict';

let foodDay = '', selectedMeal = 'breakfast';
const foodNumber = new Intl.NumberFormat('zh-CN',{maximumFractionDigits:1});
const foodSourcePage = 'https://www.mext.go.jp/a_menu/syokuhinseibun/mext_00001.html';
const foodDate = () => foodDay || Core.day();
const currentFoodEntries = () => state.foodDiary.entries.filter(entry=>entry.day === foodDate());
const newFoodId = prefix => prefix+'-'+(crypto.randomUUID?.() || (Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)));
const unitOfFood = food => food.basis === '100g' ? 'g' : food.unit;
const formatFood = value => foodNumber.format(value);

function updateFoodDiary(next) {
  const previous = state.foodDiary;
  state.foodDiary = next;
  if (save()) return true;
  state.foodDiary = previous;
  return false;
}

function foodNames(food) {
  const lead = food.zh || food.ja || food.en;
  return '<strong lang="'+(food.zh?'zh-CN':food.ja?'ja':'en')+'">'+esc(lead)+'</strong>'+
    ((food.zh && (food.ja || food.en)) || (!food.zh && food.ja && food.en)
      ? '<small class="food-names">'+(food.zh && food.ja ? '<span lang="ja">'+esc(food.ja)+'</span>' : '')+
        (food.en && (food.zh || food.ja) ? '<span lang="en">'+esc(food.en)+'</span>' : '')+'</small>' : '');
}

function foodSourceLabel(food) {
  return food.source === 'mext' ? '日本食品成分表 · 可食部 · '+food.id.slice(5)
    : food.source === 'label' ? '包装营养标签（手填）' : '个人录入';
}

function homeFoodDiary() {
  const recorded = state.foodDiary.entries.filter(entry=>entry.day === Core.day());
  const detail = recorded.length ? '今日 '+formatFood(FoodDiary.totals(recorded).values.kcal)+' kcal'
    : '搜索食物、算份量、记一餐';
  return '<button class="study-shortcut" data-action="nav" data-value="food-diary">'+icon('leaf',21)+
    '<span><strong>饮食记录</strong><small>'+detail+'</small></span>'+icon('arrow',17)+'</button>';
}

function renderFoodDiary() {
  const day = foodDate(), entries = currentFoodEntries(), {values,missing} = FoodDiary.totals(entries);
  const goal = state.foodDiary.goal;
  const macros = [['protein','蛋白质','Protein','たんぱく質'],['fat','脂肪','Fat','脂質'],['carbs','碳水','Carbohydrates','炭水化物']];
  $('#main').innerHTML = '<div class="food-page">'+
    '<button class="small-link" data-action="nav" data-value="home">'+icon('back',18)+' 返回今天</button>'+
    '<div class="food-heading"><h1 class="page-title">饮食记录</h1>'+
    '<label class="food-date">记录日期 <input id="food-date" type="date" aria-label="记录日期" value="'+day+'"></label></div>'+
    '<div class="food-layout"><section class="food-summary" aria-labelledby="food-summary-heading">'+
    '<div class="food-summary-top"><h2 id="food-summary-heading">当天摄入</h2>'+
    '<button class="small-link" data-action="food-goal">'+(goal===null?'设置热量目标':'编辑热量目标')+'</button></div>'+
    '<p class="food-energy"><strong id="food-kcal">'+formatFood(values.kcal)+'</strong> <span>kcal'+(goal===null?'':' / '+formatFood(goal)+' kcal 目标')+'</span></p>'+
    '<dl class="food-macros">'+macros.map(([key,zh,en,ja])=>'<div><dt>'+zh+'<small><span lang="ja">'+ja+'</span> · <span lang="en">'+en+'</span></small></dt>'+
      '<dd>'+(entries.some(entry=>entry.food[key]!=null)?formatFood(values[key])+' g':'—')+
      (missing.has(key) && entries.some(entry=>entry.food[key]!=null)?' <small>已知部分</small>':'')+'</dd></div>').join('')+'</dl>'+
    (missing.size?'<p class="sub food-missing">部分食物只记录了热量，营养合计仅统计已知数值。</p>':'')+
    '<div class="food-summary-actions"><button class="btn" data-action="food-add">'+icon('plus',18)+' 记食物</button>'+
    '<button class="btn secondary" data-action="food-templates">常用餐</button></div></section>'+
    '<div class="food-ledger">'+Object.entries(FoodDiary.meals).map(([meal,label])=>renderFoodMeal(meal,label,entries.filter(entry=>entry.meal===meal))).join('')+'</div></div>'+
    '<button class="small-link food-credit" data-action="food-credit">食物成分表来源</button></div>';

  $('#food-date').addEventListener('change',event=>{
    if (!FoodDiary.validDate(event.target.value)) {event.target.value=foodDate(); return;}
    foodDay = event.target.value;
    renderFoodDiary();
    $('#food-date').focus({preventScroll:true});
  });
}

function renderFoodMeal(meal,label,entries) {
  return '<section class="food-meal" aria-labelledby="food-meal-'+meal+'"><div class="food-meal-head">'+
    '<h2 id="food-meal-'+meal+'">'+label+'</h2><span class="food-meal-total">'+formatFood(FoodDiary.totals(entries).values.kcal)+' kcal</span>'+
    '<button class="small-link" data-action="food-add" data-value="'+meal+'" aria-label="添加'+label+'">'+icon('plus',17)+' 添加</button></div>'+
    (entries.length?'<ul class="food-meal-entries">'+entries.map(entry=>'<li><button class="food-row" data-action="food-edit" data-value="'+entry.id+'">'+
      '<span>'+foodNames(entry.food)+'</span><span class="food-row-values"><strong>'+formatFood(FoodDiary.nutrition(entry).kcal)+' kcal</strong>'+
      '<small>'+formatFood(entry.amount)+' '+esc(unitOfFood(entry.food))+'</small></span></button></li>').join('')+'</ul>'+
      '<button class="small-link food-save-template" data-action="food-save-template" data-value="'+meal+'">存为常用餐</button>'
      :'<p class="sub food-meal-empty">还没有记录</p>')+'</section>';
}

function drawFoodPicker(meal, query='') {
  if ($('#modal').open) closeDialog();
  selectedMeal = meal;
  const available = [...FOOD_CATALOG,...state.foodDiary.foods];
  const database = new Map(available.map(food=>[food.id,food]));
  const recent = [...new Set([...state.foodDiary.entries].reverse().map(entry=>entry.food.id))].map(id=>database.get(id)).filter(Boolean);
  dialog('<h2>记食物</h2><label for="food-find">查找食物</label>'+
    '<input type="search" id="food-find" placeholder="鸡蛋 / egg / たまご" maxlength="100" autocomplete="off">'+
    '<p id="food-result-count" class="sub" role="status"></p><div id="food-results" class="food-search-results"></div>'+
    '<div class="actions"><button class="btn secondary" data-action="food-manual">'+icon('plus',18)+' 手填食物或包装标签</button></div>');
  const queryInput = $('#food-find');
  queryInput.value = query;
  function update() {
    const q = queryInput.value.trim();
    const matches = q ? FoodDiary.search(available,q) : [...new Set([...recent.slice(0,8),...available])];
    const shown = matches.slice(0,20);
    $('#food-result-count').textContent = q ? (shown.length === matches.length ? matches.length+' 条匹配' : '显示前 '+shown.length+' 条，共 '+matches.length+' 条')
      : (recent.length ? '最近吃过与常见食物' : '常见食物');
    $('#food-results').innerHTML = shown.length ? shown.map(food=>'<button class="food-row" data-action="food-select" data-value="'+food.id+'">'+
      '<span>'+foodNames(food)+'</span><span class="food-row-values"><strong>'+formatFood(food.kcal)+' kcal</strong>'+
      '<small>每 '+(food.basis==='100g'?'100 g':'1 '+esc(food.unit))+'</small></span></button>').join('')
      : '<p class="sub">没有搜到。试试其他语言，或手填包装营养表。</p>';
  }
  queryInput.addEventListener('input',event=>{if(!event.isComposing)update();});
  queryInput.addEventListener('compositionend',update);
  update();
  if (query) queryInput.focus();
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

function showFoodPortion(food, entry=null) {
  const query = $('#food-find')?.value || '';
  if ($('#modal').open) closeDialog();
  const previous = [...state.foodDiary.entries].reverse().find(item=>item.food.id === food.id && item.food.basis === food.basis);
  const amount = entry?.amount ?? previous?.amount ?? (food.basis === '100g' ? 100 : 1);
  dialog('<h2>'+ (entry?'编辑记录':'确认份量')+'</h2><p class="food-form-names">'+foodNames(food)+'</p>'+
    '<p class="sub">'+esc(foodSourceLabel(food))+' · 每 '+(food.basis==='100g'?'100 g':'1 '+esc(food.unit))+' '+formatFood(food.kcal)+' kcal</p>'+
    '<form id="food-portion-form"><label for="food-meal-select">餐次</label><select id="food-meal-select">'+mealOptions(entry?.meal||selectedMeal)+'</select>'+
    foodAmountInput(amount)+'<p class="food-form-estimate" id="food-estimate" aria-live="polite"></p>'+
    '<div class="actions"><button type="submit" class="btn">保存记录</button>'+
    (entry?'<button type="button" class="btn ghost" data-action="food-delete" data-value="'+entry.id+'">删除记录</button>'
      :'<button type="button" class="btn secondary" id="food-back-to-search">返回搜索</button>')+'</div></form>');
  $('#food-unit').textContent = '（'+unitOfFood(food)+'）';
  const update = () => {
    const amount = $('#food-amount').valueAsNumber;
    const result = Number.isFinite(amount) && amount > 0 ? formatFood(FoodDiary.nutrition({food,amount}).kcal)+' kcal' : '—';
    $('#food-estimate').textContent = '本次热量 '+result;
  };
  $('#food-amount').addEventListener('input',update);
  update();
  if (!entry) $('#food-back-to-search').onclick = ()=>drawFoodPicker($('#food-meal-select').value,query);
  $('#food-portion-form').onsubmit = event=>{
    event.preventDefault();
    const meal = $('#food-meal-select').value;
    const portion = FoodDiary.cleanPortion({food,amount:$('#food-amount').valueAsNumber});
    if (!portion || !Object.hasOwn(FoodDiary.meals,meal)) return;
    const record = { id:entry?.id ?? newFoodId('food-entry'),day:entry?.day ?? foodDate(),meal,...portion };
    const entries = entry ? state.foodDiary.entries.map(item=>item.id === entry.id ? record : item)
      : [...state.foodDiary.entries,record];
    finishFoodSave({...state.foodDiary,entries},entry?'记录已更新。':'已加入'+FoodDiary.meals[meal]+'。');
  };
}

function showManualFood() {
  const query = $('#food-find')?.value.trim() || '';
  closeDialog();
  const numberField = (key,label,required=false) =>
    '<label for="food-manual-'+key+'">'+label+'</label><input id="food-manual-'+key+'" type="number" min="0" max="'+(key==='kcal'?9000:1000)+
    '" step="any" inputmode="decimal" '+(required?'required':'')+'>';
  dialog('<h2>手填食物</h2><form id="food-manual-form">'+
    '<label for="food-manual-zh">常用名称</label><input id="food-manual-zh" maxlength="100" required value="'+esc(query)+'">'+
    '<div class="food-form-pair"><div><label for="food-manual-ja">日文名（可留空）</label><input id="food-manual-ja" maxlength="100"></div>'+
    '<div><label for="food-manual-en">英文名（可留空）</label><input id="food-manual-en" maxlength="100"></div></div>'+
    '<div class="food-form-pair"><div><label for="food-manual-basis">营养表基准</label><select id="food-manual-basis"><option value="serving">每份</option><option value="100g">每 100 g</option></select></div>'+
    '<div id="food-unit-group"><label for="food-manual-unit">每份怎么计</label><input id="food-manual-unit" value="份" maxlength="16" placeholder="例如 个、瓶"></div></div>'+
    '<p class="sub">按上面选择的基准填写。包装上没有的营养项可以留空。</p>'+
    '<div class="food-form-pair"><div>'+numberField('kcal','热量 kcal',true)+'</div><div>'+numberField('protein','蛋白质 g')+'</div>'+
    '<div>'+numberField('fat','脂肪 g')+'</div><div>'+numberField('carbs','碳水 g')+'</div></div>'+
    '<label for="food-manual-source">数据来源</label><select id="food-manual-source"><option value="label">包装营养标签</option><option value="manual">个人录入</option></select>'+
    '<div class="food-form-pair"><div><label for="food-meal-select">餐次</label><select id="food-meal-select">'+mealOptions(selectedMeal)+'</select></div>'+
    '<div>'+foodAmountInput(1)+'</div></div>'+
    '<p class="food-form-estimate" id="food-estimate" aria-live="polite"></p><div class="actions"><button class="btn" type="submit">保存食物并记餐</button>'+
    '<button class="btn secondary" type="button" id="food-back-to-search">返回搜索</button></div></form>');
  const get = name => $('#food-manual-'+name).value.trim();
  const basis = $('#food-manual-basis');
  const amount = $('#food-amount');
  function update() {
    const byWeight = basis.value === '100g';
    $('#food-unit-group').hidden = byWeight;
    $('#food-unit').textContent = '（'+(byWeight?'g':get('unit')||'份')+'）';
    const energy = $('#food-manual-kcal').valueAsNumber;
    $('#food-estimate').textContent = '本次热量 '+(Number.isFinite(energy) && amount.valueAsNumber>0
      ? formatFood(energy*amount.valueAsNumber/(byWeight?100:1))+' kcal' : '—');
  }
  $('#food-manual-form').addEventListener('input',update);
  basis.addEventListener('change',()=>{amount.value=basis.value === '100g' ? 100 : 1; update();});
  update();
  $('#food-back-to-search').onclick = ()=>drawFoodPicker($('#food-meal-select').value,query);
  $('#food-manual-form').onsubmit = event=>{
    event.preventDefault();
    const food = FoodDiary.cleanFood({id:newFoodId('custom-food'),zh:get('zh'),ja:get('ja'),en:get('en'),
      source:get('source'),basis:basis.value,unit:get('unit'),
      ...Object.fromEntries(FoodDiary.nutrients.map(key=>[key,FoodDiary.optionalNumber(get(key))]))});
    const portion = food && FoodDiary.cleanPortion({food,amount:amount.valueAsNumber});
    if (!portion || !food.zh) return toast('请填写有效的名称、份量和热量。');
    const meal = $('#food-meal-select').value;
    const entry = {id:newFoodId('food-entry'),day:foodDate(),meal,...portion};
    finishFoodSave({...state.foodDiary,foods:[...state.foodDiary.foods,food],entries:[...state.foodDiary.entries,entry]},'食物已保存并记入'+FoodDiary.meals[meal]+'。');
  };
}

function showFoodGoal() {
  dialog('<h2>每日热量目标</h2><form id="food-goal-form"><label for="food-goal">自己设定的目标（kcal）</label>'+
    '<input id="food-goal" value="'+(state.foodDiary.goal??'')+'" type="number" min="1" max="20000" step="any" inputmode="numeric">'+
    '<p class="sub">留空只看实际摄入。</p><button class="btn" type="submit">保存</button></form>');
  $('#food-goal-form').onsubmit = event=>{
    event.preventDefault();
    finishFoodSave({...state.foodDiary,goal:FoodDiary.optionalNumber($('#food-goal').value)},'热量目标已更新。');
  };
}

function saveFoodTemplate(meal) {
  const entries = currentFoodEntries().filter(entry=>entry.meal===meal);
  if (!entries.length) return;
  dialog('<h2>存为常用餐</h2><form id="food-template-form"><label for="food-template-name">这餐叫什么？</label>'+
    '<input id="food-template-name" required maxlength="50" value="'+FoodDiary.meals[meal]+'">'+
    '<p class="sub">'+entries.length+' 项，合计 '+formatFood(FoodDiary.totals(entries).values.kcal)+' kcal</p><button class="btn" type="submit">保存常用餐</button></form>');
  $('#food-template-form').onsubmit = event=>{
    event.preventDefault();
    const name = $('#food-template-name').value.trim();
    if (!name) return toast('请填写常用餐名称。');
    const template = {id:newFoodId('food-template'),name,meal,items:entries.map(({food,amount})=>({food,amount}))};
    finishFoodSave({...state.foodDiary,templates:[...state.foodDiary.templates,template]},'已存为常用餐。');
  };
}

function showFoodTemplates() {
  dialog('<h2>常用餐</h2>'+(state.foodDiary.templates.length
    ? '<ul class="food-template-list">'+state.foodDiary.templates.map(template=>'<li><div><strong>'+esc(template.name)+'</strong><p class="sub">'+
      FoodDiary.meals[template.meal]+' · '+template.items.length+' 项 · '+formatFood(FoodDiary.totals(template.items).values.kcal)+' kcal</p></div>'+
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
    case 'food-goal': return showFoodGoal();
    case 'food-manual': return showManualFood();
    case 'food-select': {
      const food = [...FOOD_CATALOG,...state.foodDiary.foods].find(item=>item.id === value);
      if (food) return showFoodPortion(food);
      break;
    }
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
      if (native && typeof Android.openExternal === 'function') Android.openExternal(foodSourcePage);
      else window.open(foodSourcePage,'_blank','noopener,noreferrer');
  }
});
