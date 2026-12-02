(function (root) {
  'use strict';

  const fitness = typeof module !== 'undefined' ? require('./fitness.js') : root.Fitness;
  const cycles = typeof module !== 'undefined' ? require('./cycle-plans.js') : root.CyclePlans;
  const meals = {breakfast:'早餐', lunch:'午餐', dinner:'晚餐', snack:'加餐'};
  const macros = ['protein','fat','carbs'];
  const limits = {kcal:9000,protein:1000,fat:1000,carbs:1000,fiber:1000,sugars:1000,sodiumMg:1000000,saltG:1000};
  const nutrients = Object.keys(limits);
  const validNumber = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
  const validId = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value);
  const textField = (value, max=100) => typeof value === 'string' ? value.trim().slice(0,max) : '';
  const optionalNumber = value => value === '' || value == null ? null : Number(value);
  const energyKcal = (value, unit='kcal') => value == null ? null : unit === 'kJ' ? value / 4.184 : value;
  const empty = () => ({entries:[], foods:[], templates:[], goals:{}, macroGoals:{}, profiles:{}, workouts:[]});

  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value+'T12:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
  }

  function normalize(value) {
    return value.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,kana=>String.fromCharCode(kana.charCodeAt(0)-96))
      .replace(/[^\p{L}\p{N}]/gu,'');
  }

  function search(foods, query) {
    const full = normalize(query);
    if (!full) return foods;
    const words = query.normalize('NFKC').split(/\s+/).map(normalize).filter(Boolean);
    return foods.flatMap(food=>{
      const terms = [food.zh,food.ja,food.en,...(food.aliases||[])].filter(Boolean).map(normalize);
      const rank = terms.includes(full) ? 0 : terms.some(term=>term.startsWith(full)) ? 1
        : terms.some(term=>term.includes(full)) || words.every(word=>terms.some(term=>term.includes(word))) ? 2 : -1;
      return rank < 0 ? [] : [{food,rank}];
    }).sort((a,b)=>a.rank-b.rank).map(result=>result.food);
  }

  function cleanFood(value) {
    if (!value || !validId(value.id) || !['100g','100ml','serving'].includes(value.basis)) return null;
    const zh = textField(value.zh), ja = textField(value.ja), en = textField(value.en);
    if (!zh && !ja && !en) return null;
    const data = {};
    for (const key of nutrients) {
      if (value[key] != null && !validNumber(value[key],0,limits[key])) return null;
      data[key] = value[key] ?? null;
    }
    const sourceIds = {mext:/^mext-\d{5}$/, off:/^off-\d{4,24}$/, usda:/^usda-\d{1,12}$/, tfda:/^tfda-[a-z0-9]{1,20}$/};
    const source = Object.hasOwn(sourceIds,value.source) && sourceIds[value.source].test(value.id)
      ? value.source : value.source === 'label' ? 'label' : 'manual';
    const aliases = Array.isArray(value.aliases) ? value.aliases.slice(0,30).map(alias=>textField(alias)).filter(Boolean) : [];
    return {id:value.id,zh,ja,en,aliases,basis:value.basis,unit:textField(value.unit,16)||'份',source,serving:textField(value.serving),...data};
  }

  function cleanPortion(value) {
    const food = cleanFood(value?.food);
    return food && validNumber(value.amount,0.001,10000) ? {food,amount:value.amount} : null;
  }

  function uniqueList(values, clean) {
    const seen = new Set();
    return Array.isArray(values) ? values.flatMap(value=>{
      const item = clean(value);
      if (!item || seen.has(item.id)) return [];
      seen.add(item.id);
      return [item];
    }) : [];
  }

  function goalOnDate(goals, day) {
    let effective = '';
    for (const date of Object.keys(goals)) {
      if (date > effective && date <= day) effective = date;
    }
    return effective ? goals[effective] : null;
  }
  const goalOn = (diary, day) => goalOnDate(diary.goals,day);
  const macroGoalOn = (diary, day) => goalOnDate(diary.macroGoals,day);

  function validate(value, today) {
    const result = empty();
    if (!value || typeof value !== 'object') return result;
    if (value.goals && typeof value.goals === 'object' && !Array.isArray(value.goals)) {
      for (const [day, goal] of Object.entries(value.goals)) {
        if (validDate(day) && (goal===null || validNumber(goal,1,20000))) result.goals[day] = goal;
      }
    } else if (validNumber(value.goal,1,20000) && validDate(today)) {
      result.goals[today] = value.goal;
    }
    for (const [day, targets] of Object.entries(value.macroGoals || {})) {
      if (validDate(day) && targets && typeof targets === 'object') {
        result.macroGoals[day] = Object.fromEntries(macros.map(key=>[
          key,validNumber(targets[key],0,2000)?targets[key]:null
        ]));
      }
    }
    if (Array.isArray(value.cyclePlans)) result.cyclePlans=uniqueList(value.cyclePlans,cycles.clean);
    result.foods = uniqueList(value.foods, candidate=>candidate?.id?.startsWith?.('custom-food-') ? cleanFood(candidate) : null);
    result.entries = uniqueList(value.entries, entry=>{
      if (!entry || !validId(entry.id) || !validDate(entry.day) || !Object.hasOwn(meals,entry.meal)) return null;
      const portion = cleanPortion(entry);
      return portion ? {id:entry.id,day:entry.day,meal:entry.meal,...portion} : null;
    });
    result.templates = uniqueList(value.templates, template=>{
      if (!template || !validId(template.id) || !Object.hasOwn(meals,template.meal) || !Array.isArray(template.items)) return null;
      const name = textField(template.name,50), items = template.items.map(cleanPortion).filter(Boolean);
      return name && items.length ? {id:template.id,name,meal:template.meal,items} : null;
    });
    for (const [day, data] of Object.entries(value.profiles || {})) {
      const profile = fitness.profile(data);
      if (validDate(day) && (profile || data === null)) result.profiles[day] = profile;
    }
    if(Array.isArray(value.workoutTemplates)){
      result.workoutTemplates=uniqueList(value.workoutTemplates.slice(0,50),t=>{
        if(!validId(t?.id)||!textField(t.name,60))return null;
        const record=fitness.exercise(t.record);
        return record?.setLog?.length?{id:t.id,name:textField(t.name,60),record}:null;
      });
    }
    if(Array.isArray(value.favoriteMoves)){
      result.favoriteMoves=[...new Set(value.favoriteMoves.filter(id=>typeof id==='string'&&/^[a-z0-9_-]{1,100}$/.test(id)))].slice(0,512);
    }
    result.workouts = uniqueList(value.workouts, item=>{
      if (!item || !validDate(item.day) || !validId(item.id)) return null;
      const workout=fitness.exercise(item,{historical:true});
      return workout ? {id:item.id,day:item.day,...workout} : null;
    });
    return result;
  }

  function nutrition({food, amount}) {
    const multiplier = food.basis === 'serving' ? amount : amount/100;
    return Object.fromEntries(nutrients.map(key=>[key,food[key] == null ? null : food[key]*multiplier]));
  }

  function totals(entries) {
    const values = Object.fromEntries(nutrients.map(key=>[key,0]));
    const missing = new Set();
    for (const entry of entries) {
      const serving = nutrition(entry);
      for (const key of nutrients) {
        if (serving[key] == null) missing.add(key);
        else values[key] += serving[key];
      }
    }
    return {values,missing};
  }

  const api = {meals,nutrients,optionalNumber,energyKcal,empty,validDate,normalize,search,cleanFood,cleanPortion,goalOn,macroGoalOn,validate,nutrition,totals};
  root.FoodDiary = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
