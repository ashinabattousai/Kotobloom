(function (root) {
  'use strict';

  const fitness = typeof module !== 'undefined' ? require('./fitness.js') : root.Fitness;
  const cycles = typeof module !== 'undefined' ? require('./cycle-plans.js') : root.CyclePlans;
  const meals = {breakfast:'早餐', lunch:'午餐', dinner:'晚餐', snack:'加餐', unspecified:'未分餐'};
  const macros = ['protein','fat','carbs'];
  const limits = {kcal:9000,protein:1000,fat:1000,carbs:1000,fiber:1000,sugars:1000,sodiumMg:1000000,saltG:1000};
  const nutrients = Object.keys(limits);
  const validNumber = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
  const validId = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value);
  const validTime = value => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
  const validCaptureKey = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
  const validStamp = value => Number.isSafeInteger(value) && value>0;
  const syncRows = ['entries','workouts'];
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

  const stateWords = {
    raw:['raw','生鮮','生鲜','生食','なま'], cooked:['cooked','熟食','熟制','熟製','調理済み'],
    boiled:['boiled','水煮','ゆで','茹で'], fried:['fried','油炸','揚げ'],
    dried:['dried','干燥','乾燥','晒干','曬乾','干し'], processed:['processed','加工']
  };
  const stateSignals = {
    raw:/\b(?:raw|uncooked)\b|(?:^|[\s、（(])生(?:$|[\s、）)])/i, cooked:/\bcooked\b|熟製|熟制|調理済/i,
    boiled:/\bboiled\b|ゆで|茹で|水煮/i, fried:/\bfried\b|油炸|揚げ/i,
    dried:/\bdried\b|乾燥|干燥|干し/i, processed:/\bprocessed\b|加工/i
  };
  const searchIndex = new WeakMap();
  function foodTerms(food) {
    if (!searchIndex.has(food)) {
      const names = [food.zh,food.zhHant,food.ja,food.en].filter(Boolean).map(normalize);
      const aliases = (food.aliases||[]).filter(Boolean).map(normalize);
      const description=[food.zh,food.zhHant,food.ja,food.en].filter(Boolean).join(' ');
      const states=food.state&&Object.hasOwn(stateWords,food.state)?[food.state]
        :Object.keys(stateSignals).filter(key=>stateSignals[key].test(description));
      const modifiers=states.flatMap(key=>stateWords[key]).map(normalize);
      searchIndex.set(food,{names,aliases,terms:[...names,...aliases,...modifiers,...(food.brand?[normalize(food.brand),...names.map(name=>normalize(food.brand)+name)]:[])]});
    }
    return searchIndex.get(food);
  }

  function search(foods, query) {
    const full = normalize(query);
    if (!full) return foods;
    const barcode=query.normalize('NFKC').replace(/[\s-]/g,'');
    const segmented = query.normalize('NFKC').replace(/水煮|生鮮|生鲜|生食|熟食|油炸|干燥|乾燥|加工/g,' $& ');
    const separated = segmented.replace(/^生(?=白米|大米|雞|鸡|牛肉|豬肉|猪肉|魚|鱼)/,'raw ');
    const words = separated.split(/\s+/).map(normalize).filter(Boolean);
    return foods.flatMap(food=>{
      const {names,aliases,terms} = foodTerms(food);
      const exactCode = sameBarcode(barcode,food.barcode);
      const rank = exactCode ? 0 : names.includes(full) || aliases.includes(full) ? 1
        : terms.some(term=>term.startsWith(full)) ? 2
        : terms.some(term=>term.includes(full)) || words.every(word=>terms.some(term=>term.includes(word))) ? 3 : -1;
      // Mainland pantry names such as 土豆 take precedence over regional homonyms.
      const localExact = rank===1 && (food.source==='nhc' || food.source==='cncdc');
      return rank < 0 ? [] : [{food,rank:localExact?0.5:rank}];
    }).sort((a,b)=>a.rank-b.rank).map(result=>result.food);
  }


  const barcodeValue = value => typeof value==='string' ? value.normalize('NFKC').replace(/[\s-]/g,'') : '';
  const validBarcode = value => /^(?:\d{8}|\d{12,14})$/.test(value);
  function sameBarcode(first,second) {
    const a=barcodeValue(first),b=barcodeValue(second);
    return validBarcode(a)&&validBarcode(b)&&a.padStart(14,'0')===b.padStart(14,'0');
  }

  function exactFood(food,query) {
    const key=normalize(query);
    const {names,aliases}=foodTerms(food);
    return !!key&&(names.includes(key)||aliases.includes(key)||
      (!!food.brand&&names.some(name=>normalize(food.brand)+name===key)));
  }

  function rankFoods(foods,query) {
    const candidates=query?search(foods,query):foods;
    const byIdentity=new Map();
    const energy=food=>food.kcal!=null;
    const matchScore=food=>sameBarcode(query,food.barcode)?0:
      exactFood(food,query)?(energy(food)?1:5):energy(food)?2:6;
    const personal=food=>food.source==='label'?0:food.source==='manual'?1:2;
    for(const food of candidates){
      const name=normalize(food.zh||food.ja||food.en||'');
      const key=JSON.stringify([
        validBarcode(food.barcode)?food.barcode.padStart(14,'0'):name,
        normalize(food.brand||''),food.state||'',food.basis,food.basis==='serving'?food.unit:'',
        food.serving||''
      ]);
      const same=byIdentity.get(key)||[];
      const equivalent=same.findIndex(other=>!energy(other)||!energy(food)||
        nutrients.every(field=>food[field]===other[field]));
      if(equivalent===-1)same.push(food);
      else if(!energy(same[equivalent])&&energy(food)||energy(food)===energy(same[equivalent])&&
          (personal(food)<personal(same[equivalent])||same[equivalent].id===food.id&&!same[equivalent].brand&&food.brand))
        same[equivalent]=food;
      byIdentity.set(key,same);
    }
    return [...byIdentity.values()].flat().sort((a,b)=>query?
      matchScore(a)-matchScore(b)||personal(a)-personal(b):Number(energy(b))-Number(energy(a)));
  }

  function portionUnit(amount,unit) {
    unit=(typeof unit==='string'?unit:'').normalize('NFKC').trim();
    const counts={'個':'个','隻':'只','塊':'块','碗裝':'碗','枚':'个','serving':'份','servings':'份'};
    const weight=/^(mg|毫克|g|克|公克|kg|千克|公斤)$/i.test(unit);
    const volume=/^(ml|毫升|l|升|dl|分升|cl|厘升)$/i.test(unit);
    const scale=/^(kg|千克|公斤|l|升)$/i.test(unit)?1000:/^(dl|分升)$/i.test(unit)?100:
      /^(cl|厘升)$/i.test(unit)?10:/^(mg|毫克)$/i.test(unit)?0.001:1;
    return {basis:weight?'100g':volume?'100ml':'serving',unit:weight?'g':volume?'mL':counts[unit]||unit,
      amount:typeof amount==='number'?amount*scale:amount};
  }

  function portionOf(food,amount,unit) {
    if(food?.kcal==null)return null;
    const request=portionUnit(amount,unit);
    if(food.basis===request.basis&&(request.basis!=='serving'||
        portionUnit(1,food.unit).unit===request.unit||request.unit==='份'))return cleanPortion({food,amount:request.amount});
    const piece=food.piece;
    if(piece&&request.basis==='serving'&&food.basis===piece.basis&&request.unit===piece.unit)
      return cleanPortion({food,amount:request.amount*piece.amount});
    if(food.basis!=='serving'||request.basis==='serving')return null;
    const serving=food.serving?.normalize('NFKC').match(/(?:^|\()([0-9]+(?:\.[0-9]+)?)\s*(g|ml)\)?$/i);
    if(!serving)return null;
    const size=portionUnit(Number(serving[1]),serving[2]);
    if(!size.amount||size.basis!==request.basis)return null;
    const values=nutrition({food,amount:100/size.amount});
    return cleanPortion({food:{...food,...values,basis:request.basis,unit:request.unit,serving:''},amount:request.amount});
  }

  const sources = {
    'pc-china':{pattern:/^pc-china-[a-z0-9-]{1,24}$/,url:'',dataset:'中国食物成分 OCR',license:'用户提供',evidence:'transcribed'},
    cncdc:{pattern:/^cncdc-[1-9]\d{0,5}$/,url:'https://nlc.chinanutri.cn/fq/',dataset:'中国食物成分表 · 营养与健康所',license:'公开查询营养数值',evidence:'official-table'},
    nhc:{pattern:/^nhc-[a-z][a-z0-9-]{1,29}$/,url:'https://www.nhc.gov.cn/ewebeditor/uploadfile/2018/03/20180312095210298.pdf#page=12',dataset:'国家卫生健康委 WS/T 557—2017 表 E.1',license:'卫生行业标准营养数据',version:'2017',evidence:'official-table'},
    mext:{pattern:/^mext-\d{5}$/,url:'https://www.mext.go.jp/a_menu/syokuhinseibun/mext_00001.html',dataset:'日本食品標準成分表（八訂）増補2023年',license:'MEXT attribution terms',version:'2026-03-27',evidence:'official-table'},
    tfda:{pattern:/^tfda-[a-z0-9]{1,20}$/,url:'https://data.gov.tw/dataset/8543',dataset:'食品營養成分資料集',license:'Taiwan Open Government Data License 1.0',evidence:'official-table'},
    off:{pattern:/^off-\d{4,24}$/,url:'https://world.openfoodfacts.org/',dataset:'Open Food Facts',license:'ODbL 1.0',evidence:'community'},
    usda:{pattern:/^usda-\d{1,12}$/,url:'https://fdc.nal.usda.gov/',dataset:'USDA FoodData Central',license:'CC0 1.0',evidence:'official-table'}
  };
  const usdaProviders={'Foundation':'usda-foundation','SR Legacy':'usda-sr','Survey (FNDDS)':'usda-fndds','Branded':'usda-branded'};
  const foodStates=['raw','cooked','boiled','fried','dried','processed'];

  function cleanFood(value) {
    if (!value || !validId(value.id) || !['100g','100ml','serving'].includes(value.basis)) return null;
    const zh = textField(value.zh), ja = textField(value.ja), en = textField(value.en);
    if (!zh && !ja && !en) return null;
    const data = {};
    for (const key of nutrients) {
      if (value[key] != null && !validNumber(value[key],0,limits[key])) return null;
      data[key] = value[key] ?? null;
    }
    const registered=Object.hasOwn(sources,value.source)?sources[value.source]:null;
    const source = registered?.pattern.test(value.id) ? value.source
      : ['label','recipe'].includes(value.source) ? value.source : 'manual';
    const record=sources[source], provider=source==='usda'?((Object.hasOwn(usdaProviders,value.datasetType)?usdaProviders[value.datasetType]:'usda'))
      : source==='manual'?'custom':source;
    const providerId=record?value.id.slice(value.id.indexOf('-')+1):value.id;
    const aliases = Array.isArray(value.aliases) ? value.aliases.slice(0,30).map(alias=>textField(alias)).filter(Boolean) : [];
    const marks=key=>Array.isArray(value[key])?[...new Set(value[key].filter(n=>Object.hasOwn(limits,n)&&data[n]!=null))]:[];
    const zhHant=textField(value.zhHant);
    const provenance=record?{url:source==='cncdc'?record.url+'foodinfo/'+providerId+'.html':record.url,dataset:record.dataset,license:record.license,
      version:record.version||textField(value.provenance?.version??value.sourceVersion,40),
      ...(validDate(value.provenance?.retrievedAt??value.retrievedAt)?{retrievedAt:value.provenance?.retrievedAt??value.retrievedAt}:{})}:null;
    const barcode=barcodeValue(value.barcode||value.lookupBarcode);
    const piece=value.piece;
    const food={id:value.id,foodId:provider+':'+providerId,provider,providerId,zh,ja,en,aliases,
      names:{...(zh?{zhHans:zh}:{}),...(zhHant?{zhHant}:{}),...(ja?{ja}:{}),...(en?{en}:{})},
      ...(zhHant?{zhHant}:{}),basis:value.basis,unit:textField(value.unit,16)||'份',source,
      evidence:source==='recipe'?'recipe-estimate':source==='label'||provider==='usda-branded'?'label':record?.evidence||'user',
      serving:textField(value.serving),brand:textField(value.brand),barcode:source==='off'?providerId:validBarcode(barcode)?barcode:'',
      ...(piece&&['100g','100ml'].includes(piece.basis)&&textField(piece.unit,16)&&validNumber(piece.amount,0.001,10000)?
        {piece:{basis:piece.basis,unit:portionUnit(1,piece.unit).unit,amount:piece.amount}}:{}),
      state:foodStates.includes(value.state)?value.state:null,provenance,
      ...(source==='usda'&&Object.hasOwn(usdaProviders,value.datasetType)?{datasetType:value.datasetType}:{}),
      ...(value.nameReviewed===false?{nameReviewed:false}:{}),
      traceNutrients:marks('traceNutrients'),estimatedNutrients:marks('estimatedNutrients'),...data};
    return food;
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

  function trackChanges(previous, next, now=Date.now()) {
    if(syncRows.every(key=>previous[key]===next[key]))return next;
    const changed={...next},deleted={...previous.deleted};
    for(const key of syncRows){
      if(previous[key]===next[key])continue;
      const before=new Map(previous[key].map(row=>[row.id,row]));
      const remaining=new Set(next[key].map(row=>row.id));
      const removed={...deleted[key]};
      const stamp=id=>Math.max(now,(before.get(id)?.updatedAt||0)+1,(Object.hasOwn(removed,id)?removed[id]:0)+1);
      changed[key]=next[key].map(row=>before.get(row.id)===row?row:{...row,updatedAt:stamp(row.id)});
      for(const id of before.keys())if(!remaining.has(id))removed[id]=stamp(id);
      if(Object.keys(removed).length)deleted[key]=removed;
    }
    if(Object.keys(deleted).length)changed.deleted=deleted;
    return changed;
  }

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
    result.foods = uniqueList(value.foods, candidate=>{
      const food=cleanFood(candidate);
      return food&&(food.id.startsWith('custom-food-')||(['off','usda'].includes(food.source)&&food.provenance?.retrievedAt))?food:null;
    });
    const captureStates=['amount','weight','preparation','missing','failed'];
    result.entries = uniqueList(value.entries, entry=>{
      if (!entry || !validId(entry.id) || !validDate(entry.day) || !Object.hasOwn(meals,entry.meal)) return null;
      const portion = cleanPortion(entry);
      return portion ? {id:entry.id,day:entry.day,meal:entry.meal,...portion,
        ...(validTime(entry.time)?{time:entry.time}:{}),
        ...(validCaptureKey(entry.captureKey)?{captureKey:entry.captureKey}:{}),
        ...(captureStates.includes(entry.foodStatus)?{foodStatus:entry.foodStatus}:{}),
        ...(textField(entry.foodEvidence,400)?{foodEvidence:textField(entry.foodEvidence,400)}:{}),
        ...(validStamp(entry.updatedAt)?{updatedAt:entry.updatedAt}:{})} : null;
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
      return workout ? {id:item.id,day:item.day,...workout,
        ...(validTime(item.time)?{time:item.time}:{}),
        ...(validCaptureKey(item.captureKey)?{captureKey:item.captureKey}:{}),
        ...(validStamp(item.updatedAt)?{updatedAt:item.updatedAt}:{})} : null;
    });
    for(const key of syncRows){
      const removed=value.deleted?.[key];
      if(!removed||typeof removed!=='object'||Array.isArray(removed))continue;
      const deletions=Object.fromEntries(Object.entries(removed).filter(([id,stamp])=>validId(id)&&validStamp(stamp)));
      if(Object.keys(deletions).length){
        result.deleted??={};
        result.deleted[key]=deletions;
      }
    }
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

  function estimateRecipe({id,name,ingredients,weight}) {
    if(!Array.isArray(ingredients)||!ingredients.length||ingredients.length>30||!validNumber(weight,0.1,10000))return null;
    const portions=ingredients.map(cleanPortion);
    if(portions.some(part=>!part||part.food.basis!=='100g'))return null;
    const {values,missing}=totals(portions);
    const estimated=Object.fromEntries(nutrients.map(key=>[key,missing.has(key)?null:values[key]*100/weight]));
    return cleanFood({id,zh:name,basis:'100g',unit:'g',source:'recipe',...estimated});
  }

  const api = {estimateRecipe,meals,nutrients,optionalNumber,energyKcal,empty,validDate,normalize,search,rankFoods,exactFood,sameBarcode,portionUnit,portionOf,cleanFood,cleanPortion,goalOn,macroGoalOn,trackChanges,validate,nutrition,totals};
  root.FoodDiary = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
