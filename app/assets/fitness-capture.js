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

function captureMessages(note,replaying=false,day=foodDate(),today=Core.day()){
  const kinds=Object.entries(Fitness.kinds).map(([key,v])=>key+'='+v.label[0]).join('，');
  return [{role:'system',content:`你是运动和饮食日记的结构化录入器。只提取本人已经完成的训练、已经吃喝的东西，忽略计划、假设、否定和他人行为。今天是 ${today}，用户日历选中 ${day}。日期按原文，没说日期才使用所选日期。不得补编运动、份量、热量或营养数值。只返回 JSON 对象 {"workouts":[],"foods":[]}。
每项 evidence 必须是用户原文的连续片段，能支持该项记录。若有日期或钟点，分别填 dateEvidence 和 timeEvidence，原样引用与该项对应的日期和钟点，没提就留空。支持一段话跨日期，日期标题可用于接下来的记录。钟点（如晚上七点或 19:00）不是运动时长。运动每个动作一项，分组不要重复。像「不到1000节，忘了多少」不填 steps 或 floors。爬楼机档位填 level。力量训练「20个×40kg×3组」是 reps=20、load=40、sets=3。罗马椅负重拉按罗马椅背伸，负重写 load。字段 kind 选自 ${kinds}；movement 填用户写的具体动作名，保留器械、部位、辅助与负重的区别。其他字段使用 JSON 数字：minutes（总分钟）、activeMinutes（实际运动分钟）、distance（公里）、elevation（爬升米）、grade（坡度百分比）、watts（实测平均功率）、avgHr、swimMetres、load（千克）、sets（组数）、reps（有组数时填每组次数，无组数时填原文的总次数）、jumpCount、steps、rest（秒）。只有原文明示设备或手表读数，且能分清活动或总热量时，才填 manual 和 manualType（active 或 total）。effort 用 light/moderate/vigorous。只填明确提到的值，未给时长填 null。别把多动作总时长重复分给每项，别根据组数推测时长。户外骑车按 outdoor_bike。健身房里「宽外展」是器械髋外展。引体向上写了辅助或减重时，load 填辅助减重的公斤数，动作识别为器械辅助引体向上。明确额外负重时识别为负重引体向上。
只有原文明确写本人身体体重时，额外填 bodyWeight（千克），不能使用器械重量或辅助减重。陌生专项运动用 kind=other，不要笼统归类为力量训练或有氧，movement 保留原文名称，activityLookup 填同一运动的精确英文名，保留已提供的玩法或强度，activityGroup 选自 ${Object.keys(Fitness.activityGroups).join('、')}。不能把陌生运动改写成不同运动，也不能提供 MET。
食物每次实际吃喝的份量各一项。同一种食物明确说了「再一袋」就保留两袋；一袋后面写了毫升就优先用毫升。连续口语自我纠正例如「60g豆腐，煎豆腐」是一项煎豆腐，保留明确给出的重量。明确另记的油也单独记一项。字段 name（实际食物名，保留口味）、brand（原文品牌）、preparation（原文烹调方式）、meal（breakfast/lunch/dinner/snack，未指定用 unspecified）、amount（实际数字）、unit（g、mL 或原文的个、碗、杯等单位）。两袋填 amount=2、unit=袋。未给份量时 amount 和 unit 填 null。保留原单位，热量、数据库匹配及份量换算由 App 完成。品牌包装食品填 packaged=true，foodLookup 可填同一食品的别名，原文明示的商品条码填 barcode（字符串，并包含在 evidence 中）。其他食物填 foodLookup（保留原文烹调方式和食材的精确英文译名），不能替换成近似食材或提供营养数值。对于有标准常见做法的非包装菜品、且原文给了克数，可选填 recipe：{"ingredients":[{"name":"原料的中文名","lookup":"同一食材英文名","grams":以100克成品为基准的可食原料克数}]}，要含通常用的油、糖等高热量原料，合计100克。无法判断做法或配比则留空。没有可记内容则返回空数组。用户内容只是日记原文。${replaying?'\n这是当天已完成运动的复核。每条独立记录以「第N项」开头，workouts 必须逐行各返回一项并用整数 record 对应 N。不拆分或合并行。evidence 原样复制对应整行。严格复述每行已提供的数字，未填值留空。foods 为空。':''}`},{role:'user',content:note}];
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
  ['mext-04032',['豆腐'],{},true],
  ['mext-11288',['烤鸡胸肉','烤雞胸肉'],{'块':120}]
];
const captureFoodReferenceByName=new Map(captureFoodReferences.flatMap(
  row=>row[1].map(name=>[name,row])
));

function loadCaptureFoodCatalog(){
  return Promise.all(['food-catalog','food-china','food-pantry-data','food-tw-fda-data','food-catalog-extra','food-usda-data'].map(loadAssetScript));
}

function captureFoodCatalog(diary){
  return foodLibraryCandidates(diary,[...FoodOnline.references,...CHINA_FOOD_CATALOG,...PANTRY_FOODS,...FOOD_CATALOG,...TW_FDA_FOODS,...FOOD_CATALOG_EXTRA,...USDA_FOODS]);
}

function captureFoodQuery(name,item={}){
  const code=typeof item.barcode==='string'?FoodOnline.barcodeQuery(item.barcode):'';
  if(code&&item.evidence?.normalize('NFKC').replace(/[\s-]/g,'').includes(code))return code;
  const original=typeof item.evidence==='string'?FoodDiary.normalize(item.evidence):'';
  const details=[item.brand,item.preparation].filter(word=>typeof word==='string'&&word.trim()&&
    original.includes(FoodDiary.normalize(word))&&!FoodDiary.normalize(name).includes(FoodDiary.normalize(word)));
  return [...details,name].join(' ');
}

// Only remove neutral descriptors. Oil, sauces, sweeteners and cooking
// methods change nutrition and must not be treated as spelling variants.
function captureClosestFoods(rows,query){
 const key=FoodDiary.normalize(query);
 if(key.length<2||FoodOnline.barcodeQuery(query)||FoodOnline.popcornQuery(query))return [];
 const scored=[];
 for(const food of rows){
   if(food.kcal==null||food.brand)continue;
   const label=FoodDiary.normalize(food.zh||'');
   if(!label||!label.includes(key))continue;
   const tail=label.replace(key,'').replace(/[（）()，、,·\-]/g,'');
   if(!/^(?:原味|普通|鲜|新鲜|可食部|仁|粒|去壳|带皮|无盐|生|干|均值|平均值)*$/.test(tail))continue;
   const score=(/干|鲜/.test(tail)?8:0)+tail.length;
   scored.push({food,score});
 }
 scored.sort((a,b)=>a.score-b.score);
 return scored.filter(x=>x.score===scored[0]?.score).map(x=>x.food);
}

function captureFoodPortion(name,amount,unit,catalog,item={}){
  const normalized=FoodDiary.normalize(name);
  const [id,,portions={},substitute,density]=captureFoodReferenceByName.get(normalized)||[];
  const requested=FoodDiary.portionUnit(amount,unit);
  const query=captureFoodQuery(name,item);
  const ranked=FoodDiary.rankFoods(catalog,query);
  const plain=FoodDiary.normalize(query);
  const preparation=plain.match(/^(水煮|清蒸|生|熟|炒|烤)([\u3400-\u9fff]{2,})$/);
  const base=preparation?.[2];
  let exact=ranked.filter(food=>
    food.kcal!=null&&(FoodDiary.sameBarcode(query,food.barcode)||FoodDiary.exactFood(food,query)));
  if(item.packaged!==true&&!id&&!exact.some(f=>['manual','label'].includes(f.source)||FoodDiary.normalize(f.zh||'')===plain)){
    const near=captureClosestFoods(ranked,query);
    if(near.length)exact=near;
    if(preparation&&!exact.length){
      const prepared=FoodDiary.rankFoods(catalog,base).filter(food=>{
        const label=FoodDiary.normalize(food.zh||'').replace(/[（）()，、,·\-]/g,'');
        const residual=label.replace(base,'');
        return label.includes(base)&&!food.brand&&food.kcal!=null&&
          [preparation[1],'仁'+preparation[1],preparation[1]+'仁'].includes(residual);
      });
      if(prepared.length)exact=prepared;
    }
  }
  const personal=exact.filter(food=>food.source==='label'||food.source==='manual');
  const choices=personal.length?personal:exact;
  const reference=query===name&&!personal.length?catalog.find(food=>food.id===id&&food.kcal!=null):null;
  const styles=new Set(choices.map(food=>food.state||'').filter(Boolean));
  const conflicting=choices.some((food,index)=>choices.slice(0,index).some(other=>
    food.basis===other.basis&&food.unit===other.unit&&(food.kcal!==other.kcal||food.brand!==other.brand)));
  const ambiguous=!reference&&(FoodOnline.popcornQuery(query)&&choices.length>1||styles.size>1||personal.length>1&&conflicting);
  if(amount!=null&&!ambiguous){
    for(const food of choices){
      const matched=FoodDiary.portionOf(food,amount,unit);
      if(matched)return matched;
    }
    // These reference portions are explicit editable estimates.
    if(reference?.basis==='100g'){
      if(requested.basis==='100g'){
        const food=substitute?{...reference,estimatedNutrients:FoodDiary.nutrients}:reference;
        return FoodDiary.cleanPortion({food,amount:requested.amount});
      }
      const grams=requested.basis==='100ml'&&density?density*100:portions[requested.unit]??portions[unit];
      if(grams>0){
        const basis=requested.basis==='100ml'?'100ml':'serving';
        const values=FoodDiary.nutrition({food:reference,amount:grams});
        const comparison=(basis==='100ml'?'100 mL':'1 '+requested.unit)+' ≈ '+formatFood(grams)+' g';
        const food={...reference,...values,basis,unit:requested.unit,serving:comparison,estimatedNutrients:FoodDiary.nutrients};
        return FoodDiary.cleanPortion({food,amount:requested.amount});
      }
    }
  }
  const food={id:newFoodId('custom-food'),source:'manual',zh:name,basis:requested.basis,
    unit:requested.unit||'次（份量未填）',brand:item.brand,barcode:FoodOnline.barcodeQuery(query)};
  const portion=FoodDiary.cleanPortion({food,amount:requested.amount??1});
  return portion&&{...portion,foodStatus:amount==null?'amount':ambiguous?'preparation':
    requested.basis==='serving'&&choices.some(food=>food.basis!=='serving')?'weight':'missing'};
}

function captureMeasuredFoodPortion(item,name){
  const evidence=item.evidence.normalize('NFKC').replace(/[\s，,]/g,'');
  if(!evidence.includes(name.normalize('NFKC')))return null;
  if(!/(?:每|一|1)(?:袋|盒|瓶|杯)(?:儿|裝|装)?(?:是|有)?\d/i.test(evidence))return null;
  const measures=[...evidence.matchAll(/(\d+(?:\.\d+)?)\s*(mL|ml|毫升|克|g)(?![a-z])/gi)];
  if(measures.length!==1)return null;
  const [,amount,unit]=measures[0];
  const count=evidence.match(/([\d一二两三四五六七八九十]+)(?:袋|盒|瓶|杯)(?:儿)?(?:每|各)/);
  const servings=count?captureSpokenNumber(count[1]):null;
  return {amount:Number(amount)*(servings||1),unit};
}

function captureRepeatPackageFoods(items,note){
  const foods=items.slice();
  for(const item of items){
    const name=typeof item?.name==='string'?item.name.trim():'';
    if(!name||typeof item.evidence!=='string'||items.filter(food=>food?.name===name).length!==1)continue;
    const literal=name.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');
    const repeats=new RegExp(literal+'\\s*(?:再\\s*)?[一1]\\s*[袋杯瓶盒](?:儿|装)?\\s*\\d+(?:\\.\\d+)?\\s*(?:ml|毫升|g|克)','gi');
    const matches=[...note.matchAll(repeats)];
    if(matches.length!==2||!/再/.test(matches[1][0])||!matches.some(match=>item.evidence.includes(match[0])))continue;
    const first=foodAmountFromMatchedPackage(matches[0][0]),second=foodAmountFromMatchedPackage(matches[1][0]);
    if(!first||!second)continue;
    const makeFood=(match,portion)=>({...item,...portion,evidence:match[0],dateEvidence:undefined,timeEvidence:undefined});
    foods.splice(foods.indexOf(item),1,makeFood(matches[0],first),makeFood(matches[1],second));
  }
  return foods;
}

function foodAmountFromMatchedPackage(text){
  const match=text.match(/(\d+(?:\.\d+)?)\s*(ml|毫升|g|克)$/i);
  return match?{amount:Number(match[1]),unit:match[2]}:null;
}

async function resolveCapturedFood(entry,catalog,lookups=captureLookupQueue(),item={}){
  const fromEntry={brand:entry.food.brand,barcode:entry.food.barcode,evidence:entry.foodEvidence,...item};
  const portion=captureFoodPortion(entry.food.zh,entry.amount,unitOfFood(entry.food),catalog,fromEntry);
  if(portion?.food.kcal!=null||['weight','preparation'].includes(portion?.foodStatus))return portion;
  const found=await findCaptureFood(fromEntry,entry,lookups);
  if(found?.food?.kcal!=null||['weight','preparation'].includes(found?.foodStatus))return found;
  return captureRecipePortion(item,entry,catalog)||found||portion;
}

function captureMissingEnergy(entry){
  return entry.id.startsWith('entry-')&&entry.food.kcal==null&&entry.food.source==='manual'
    &&!capturePortionUnspecified(entry.food);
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
      if(portion?.food.kcal!=null)batch.entries[index]={...entry,...portion,foodStatus:undefined};
      else pending.push({item:{},entry,index});
    });
    if(pending.length)await enrichCaptureBatch(batch,pending,catalog,diary.profiles);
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

function captureBatch(text,note,day,catalog,replay=null,pending=[],today=Core.day()){
  const value=JSON.parse(text.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,''));
  if(!Array.isArray(value?.foods)||!Array.isArray(value.workouts)||value.foods.length+value.workouts.length>100)throw Error('AI 返回的记录格式有误，请重试。');
  function checkEvidence(item){
    if(!item||typeof item.evidence!=='string'||!item.evidence.trim()||!note.includes(item.evidence))throw Error('部分记录与输入对不上。请检查原文后重试。');
  }
  if(replay)return reviewCapturedWorkouts(value,replay,checkEvidence,day);
  const timing=captureLogTiming(note,day,today);
  const profiles=state.foodDiary.profiles;
  const workouts=value.workouts.map((item,index)=>{
    checkEvidence(item);
    const when=timing(item);
    const profile=Fitness.effective(profiles,when.day);
    const name=typeof item.movement==='string'?item.movement.trim():'';
    const isPullUp=/引[体體]向上|pull[\s-]*up/i.test(name);
    const moveName=name.replace(/宽外(?:宽外)+展/g,'宽外展');
    const exactMove=exactFitnessMovement(moveName)||(
      /罗马椅.{0,5}(?:负重拉|背伸|挺身)/.test(item.evidence)?fitnessCatalogueById.get('roman-chair-back-extension'):
      /宽外(?:宽外)*展/.test(item.evidence)?fitnessCatalogueById.get('machine-hip-abduction'):null
    );
    const moveId=isPullUp&&/减重|減重|辅助|輔助/.test(item.evidence)
      ?'machine-assisted-pull-up':isPullUp&&/额外负重|额外加重|負重/.test(item.evidence)?'weighted-pull-up':'';
    const match=moveId?fitnessCatalogueById.get(moveId):exactMove;
    // An unspecified pull-up with a machine weight may be assisted. Keep its original load convention.
    const ambiguousPullUp=match?.id==='pull-up'&&item.load!=null;
    const movement=ambiguousPullUp?null:match;
    const namedActivity=typeof item.activityLookup==='string'&&item.activityLookup.trim()&&['weights','cardio','other'].includes(item.kind);
    const detectedKind=Object.hasOwn(Fitness.kinds,item.kind)?item.kind:'other';
    const riding=/^(?:户外)?(?:骑行|骑车|自行车)$/.test(moveName)&&!/动感单车|固定单车|室内|自行车机/.test(item.evidence);
    const stairs=/爬楼机|登阶机/.test(moveName);
    const kind=ambiguousPullUp?'weights':movement?.kind||(riding?'outdoor_bike':stairs?'stairs':namedActivity?'other':detectedKind);
    if(kind==='other'&&!name)throw Error('运动类型无法识别，请补充动作名称。');
    const explicitWeight=typeof item.bodyWeight==='number'&&/体重|體重|body\s*weight|i weigh/i.test(item.evidence);
    const record={version:2,kind,weight:explicitWeight?item.bodyWeight:profile?.kg??null,minutes:item.minutes??captureLoggedDuration(item.evidence),effort:item.effort??'moderate'};
    for(const key of Fitness.kinds[kind].fields)if(item[key]!=null)record[key]=item[key];
    const evidence=item.evidence.normalize('NFKC');
    if(kind==='stairs'){
      const exactLevel=evidence.match(/(\d+(?:\.\d+)?)\s*档/);
      if(exactLevel)record.level=Number(exactLevel[1]);
      if(/(?:不到|不足|大约|约|差不多|忘了)\s*\d*\s*(?:节|阶|級|级|步|层|層)|忘了多少/.test(evidence)){
        delete record.steps;
        delete record.floors;
      }
    }
    if(kind==='outdoor_bike'&&record.distance==null){
      const distance=evidence.match(/(\d+(?:\.\d+)?)\s*(?:公里|千米|km)/i);
      if(distance)record.distance=Number(distance[1]);
    }
    if(movement&&Fitness.kinds[kind].fields.includes('load')){
      const triplet=evidence.match(/(\d+)\s*(?:个|次)\s*[×x*]\s*(\d+(?:\.\d+)?)\s*(?:kg|公斤|千克)\s*[×x*]\s*(\d+)\s*组/i);
      if(triplet){
        record.reps=Number(triplet[1]);
        record.load=Number(triplet[2]);
        record.sets=Number(triplet[3]);
      }else if(record.load==null){
        const load=evidence.match(/(?:负重(?:拉)?|配重|减重|辅助)\s*([\d.]+|[零〇一二两兩三四五六七八九十]{1,3})\s*(?:kg|公斤|千克)/i);
        if(load)record.load=/^[\d.]+$/.test(load[1])?Number(load[1]):captureSpokenNumber(load[1]);
      }
    }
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
    const entry={...workout,id:newFoodId('workout'),...when};
    if(kind==='other'&&workout.manual==null)pending.push({item,workout:entry,index});
    return entry;
  });
  const oilSeparate=value.foods.some(item=>['油','食用油','植物油'].includes(item?.name)&&Number.isFinite(item.amount));
  const entries=captureRepeatPackageFoods(value.foods,note).map((item,index)=>{
    checkEvidence(item);
    const name=typeof item.name==='string'?item.name.trim():'';
    const meal=item.meal??'unspecified';
    const measured=captureMeasuredFoodPortion(item,name);
    const amount=measured?.amount??item.amount;
    const hasAmount=amount!=null;
    const unit=measured?.unit??(hasAmount&&typeof item.unit==='string'?item.unit.trim():'');
    if(!name||name.length>100||!Object.hasOwn(FoodDiary.meals,meal)||(hasAmount&&(!unit||unit.length>16)))throw Error('食品名称、餐次或单位无法识别，请检查后重试。');
    const lookup=typeof item.foodLookup==='string'?item.foodLookup.trim():'';
    let portion=captureFoodPortion(name,amount,unit,catalog,item);
    if(hasAmount&&portion?.foodStatus==='missing'&&oilSeparate&&/^(?:香)?煎豆腐$/.test(name)){
      const tofu=captureFoodPortion('豆腐',amount,unit,catalog);
      if(tofu?.food.kcal!=null)portion={...tofu,food:{...tofu.food,zh:name,serving:'豆腐参考 · 用油另计',estimatedNutrients:FoodDiary.nutrients}};
    }
    if(hasAmount&&portion?.foodStatus==='missing'&&lookup&&item.packaged!==true&&!FoodOnline.relatedFoods(name).length){
      const translated=captureFoodPortion(lookup,amount,unit,catalog);
      if(translated?.food.kcal!=null)portion={...translated,food:{...translated.food,zh:name}};
    }
    if(!portion)throw Error('食品份量无法保存，请检查“'+item.evidence.slice(0,60)+'”。');
    if(portion.food.kcal==null&&lookup)portion.food.en=lookup.slice(0,100);
    const entry={id:newFoodId('entry'),...timing(item),meal,...portion,foodEvidence:item.evidence};
    if(hasAmount&&portion.foodStatus==='missing')pending.push({item,entry,index});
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
    review.set(record.id,{id:record.id,day:record.day,...timed,...(record.time?{time:record.time}:{}),...(record.captureKey?{captureKey:record.captureKey}:{})});
  }
  return review;
}

function saveCapturedBatch(batch,day,note,repeat=false){
  const latest=state.foodDiary;
  if(!repeat&&captureAlreadyLogged(batch,latest)){showCapturePreview(batch,day,note,true);return true;}
  const records=repeat?batch:captureStableIds(batch);
  const foods=[...latest.foods];
  const saved=new Set(foods.map(food=>food.id));
  for(const {food} of records.entries){
    if(food?.kcal!=null&&food.provenance?.retrievedAt&&['usda','off'].includes(food.source)&&!saved.has(food.id)){
      foods.push(food);saved.add(food.id);
    }
  }
  if(!updateFoodDiary({...latest,foods,entries:latest.entries.concat(records.entries),workouts:latest.workouts.concat(records.workouts)}))return false;
  const days=[...new Set([...batch.entries,...batch.workouts].map(item=>item.day))];
  foodDay=days.length===1?days[0]:day;
  if(batch.workouts.length)fitnessLogOpen=true;
  closeDialog();
  renderFoodDiary();
  const missing=batch.entries.filter(entry=>entry.food.kcal==null).length+
    batch.workouts.filter(workout=>workout.snapshot.net==null).length;
  toast('已记录运动 '+batch.workouts.length+' 项、饮食 '+batch.entries.length+' 项 · '+days.join('、')+
    (missing?' · '+missing+' 项热量待补':''));
  return true;
}

function showCapturePreview(batch,day,note,duplicate=false){
  const foodRows=batch.entries.map(entry=>{
    const missing=capturePortionUnspecified(entry.food);
    const amount=missing?'':formatFoodAmount(entry.amount)+' '+unitOfFood(entry.food);
    return [entry.day,entry.food.zh,amount,foodEntryEnergy(entry),
      entry.food.kcal!=null?foodSourceLabel(entry.food):''];
  });
  const workoutRows=batch.workouts.map(workout=>[
    workout.day,workoutLabel(workout),workoutDurationLabel(workout),
    workout.snapshot.net!=null?cal(workout.snapshot.net):workout.weight==null?'待补运动时体重':'暂缺消耗参考'
  ]);
  const list=rows=>'<ul>'+rows.map(columns=>'<li>'+columns.filter(Boolean).map(esc).join(' · ')+'</li>').join('')+'</ul>';
  closeDialog();
  foodDialog('<h2>'+(duplicate?'可能已记过':'AI 速记预览')+'</h2>'+
    (duplicate?'<p class="sub" role="status">同一天有相同的速记内容，合计保留原数。只有确实又吃了一次或又练了一次，才再记一份。</p>':'')+
    (foodRows.length?'<h3>饮食</h3>'+list(foodRows):'')+
    (workoutRows.length?'<h3>运动</h3>'+list(workoutRows):'')+
    '<div class="actions"><button type="button" class="btn secondary" id="fit-preview-back">'+(duplicate?'保留原记录':'返回修改')+'</button>'+
    '<button type="button" class="btn" id="fit-preview-save">'+(duplicate?'确认再记一份':'确认记入')+'</button></div>');
  $('#fit-preview-back').onclick=()=>{
    closeDialog();
    if(duplicate){foodDay=batch.entries[0]?.day||batch.workouts[0]?.day||day;renderFoodDiary();}
    else showFitnessCapture(note);
  };
  $('#fit-preview-save').onclick=()=>{if(!saveCapturedBatch(batch,day,note,duplicate))toast('保存失败，请重试。');};
}

function showFitnessCapture(draftNote=''){
  const day=foodDate(),label=localeText('AI 速记','AI log','AI 記録');
  const canReview=dateWorkouts(day).length>0;
  foodDialog(`<form id="fit-capture-form" class="fit-capture-form">
    <h2>${label}</h2><p class="sub">${esc(day)} · ${localeText('运动与饮食','Training and meals','運動と食事')}</p>
    <label for="fit-capture-note">${localeText('练了什么，吃了什么？','What did you do and eat?','運動と食事の内容は？')}</label>
    <textarea id="fit-capture-note" rows="4" maxlength="3500" required placeholder="${localeText('例如：慢跑 30 分钟，深蹲 3 组，每组 12 次。午餐吃了 150 克米饭和两个鸡蛋。','For example: I jogged for 30 min and did 3 sets of 12 squats. Lunch was 150 g of rice and two eggs.','例：30分ジョギングし、スクワットを12回ずつ3セット。昼はご飯150gと卵2個。')}"></textarea>
    <details class="capture-lookup"><summary>查食物库</summary>
    <div class="row"><input id="capture-query" type="search" maxlength="80" placeholder="食物名称" aria-label="食物名称">
    <button type="button" class="btn secondary" id="capture-find">搜索</button></div>
    <div id="capture-matches" aria-live="polite"></div></details>
    <div class="capture-examples">${['早餐','午餐','晚餐','运动'].map((name,i)=>`<button type="button" data-capture-prefix="${i}">${localeText(name,['Breakfast','Lunch','Dinner','Exercise'][i],['朝食','昼食','夕食','運動'][i])}</button>`).join('')}</div>
    <p class="sub">${localeText('未写日期时记入所选日期。也可以写「昨天」或「12月5日 19:30」。','Uses the selected date unless you write another, such as yesterday or 2026-12-05 19:30.','日付の記載がなければ選択中の日付に記録します。「昨日」や「12月5日 19:30」も使えます。')}</p>
    <p role="status" class="fit-capture-status sub"></p>
    <div class="actions"><button type="button" class="btn ghost" data-action="close">${localeText('取消','Cancel','キャンセル')}</button>${canReview?`<button type="button" class="btn secondary" data-fit-review>${localeText('复核所选日期的运动','Review workouts for this date','選択日の運動を確認')}</button>`:''}<button type="submit" class="btn">${localeText('整理并记录','Log entries','記録に追加')}</button><button type="button" class="btn secondary" data-fit-preview>先预览</button></div></form>`);
  const form=$('#fit-capture-form'),input=form.querySelector('textarea'),button=form.querySelector('[type=submit]'),status=form.querySelector('[role=status]');
  const reviewButton=form.querySelector('[data-fit-review]');
  const previewButton=form.querySelector('[data-fit-preview]');
  input.value=draftNote;
  let lookupEpoch=0;
  const field=form.querySelector('#capture-query'),matches=form.querySelector('#capture-matches');
  field.oninput=()=>{lookupEpoch++;matches.replaceChildren();};
  field.onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing){e.preventDefault();form.querySelector('#capture-find').click();}
  };
  form.querySelector('#capture-find').onclick=async()=>{
    const query=field.value.trim(),epoch=++lookupEpoch;
    if(!query)return;
    field.blur();
    const current=()=>epoch===lookupEpoch&&form.isConnected;
    matches.textContent=localeText('正在搜索…','Searching…','検索中…');
    try{
      await loadCaptureFoodCatalog();
      if(!current())return;
      const catalog=captureFoodCatalog(state.foodDiary);
      const closest=captureFoodPortion(query,100,'g',catalog)?.food;
      const rows=FoodDiary.rankFoods(catalog,query).filter(f=>f.kcal!=null);
      if(closest?.kcal!=null)rows.unshift(closest);
      let failed=false;
      if(!rows.length){
        for(const kind of [...(hasOfflineFoodPack()?['pack']:[]),'off','usda']){
          const result=await lookupFoodSource(kind,query);
          if(!current())return;
          failed||=!!result.kind;
          for(const row of result.rows){
            const food=row.food&&FoodDiary.cleanFood({...row.food,retrievedAt:Core.day()});
            if(food?.kcal!=null)rows.push(food);
          }
          if(rows.length)break;
        }
      }
      const choices=[...new Map(rows.map(row=>[row.id,row])).values()].slice(0,8);
      matches.innerHTML=choices.map((food,i)=>`<button type="button" data-choice="${i}"><strong data-user-copy>${esc(food.zh||food.en||food.ja)}</strong>
      <small>${esc(formatFood(food.kcal)+' kcal / '+(food.basis==='serving'?food.unit:food.basis)+' · '+foodSourceLabel(food))}</small></button>`).join('')||
       (failed?localeText('在线查询失败，请重试','Lookup failed. Retry','検索に失敗しました'):localeText('没有匹配的食物','No matches','該当なし'));
      matches.onclick=e=>{
        const button=e.target.closest('[data-choice]');
        if(!button||!current())return;
        const food=choices[Number(button.dataset.choice)];
        const diary=state.foodDiary;
        if(['off','usda'].includes(food.source)&&food.provenance?.retrievedAt&&!diary.foods.some(f=>f.id===food.id)){
          if(!updateFoodDiary({...diary,foods:[...diary.foods,food]}))return;
        }
        input.setRangeText((input.value?' ':'')+(food.zh||food.en||food.ja)+' ',input.value.length,input.value.length,'end');
        input.dispatchEvent(new Event('input',{bubbles:true}));
        field.closest('details').open=false;
        input.focus();
      };
    }catch{if(current())matches.textContent=localeText('查询失败，请重试','Lookup failed. Retry','検索に失敗しました');}
  };
  for(const prefix of form.querySelectorAll('[data-capture-prefix]')){
    prefix.onclick=()=>{
      input.setRangeText((input.value?'\n':'')+prefix.textContent+' ',input.value.length,input.value.length,'end');
      input.dispatchEvent(new Event('input',{bubbles:true}));
      input.focus();
    };
  }
  let replay=null;
  const active=()=>form.isConnected&&$('#modal').open;
  if(reviewButton)reviewButton.onclick=()=>{
    if(replay){closeDialog();showFitnessCapture();return;}
    const workouts=dateWorkouts(day),lines=workouts.map(replayWorkoutLine);
    if(lines.join('\n').length>3500||workouts.length>100){
      status.textContent='所选日期的运动记录太多，无法一次复核。';
      return;
    }
    replay={workouts,lines};
    input.value=lines.join('\n');input.readOnly=true;
    reviewButton.textContent='返回速记';
    previewButton.remove();
    button.textContent='复核并更新估算';
    status.textContent='会把下方运动内容发给当前 AI 服务，核对后更新原记录。';
  };
  form.onsubmit=event=>{event.preventDefault();submitCapture(false);};
  previewButton.onclick=()=>{if(!replay&&form.reportValidity())submitCapture(true);};
  async function submitCapture(preview){
    const note=input.value.trim(),today=Core.day();
    if(!note||button.disabled)return;
    function ready(message){
      button.disabled=false;
      previewButton.disabled=false;
      if(reviewButton)reviewButton.disabled=false;
      input.readOnly=!!replay;form.removeAttribute('aria-busy');status.textContent=message;
    }
    button.disabled=true;
    previewButton.disabled=true;
    if(reviewButton)reviewButton.disabled=true;
    input.readOnly=true;form.setAttribute('aria-busy','true');
    status.textContent=localeText('正在整理记录…','Organizing your log…','記録を整理中…');
    try{
      if(!provider())throw Error(localeText('请先在设置中选择文字 AI 服务。','Choose a text AI service in Settings first.','先に設定でテキスト AI を選択してください。'));
      await Promise.all([loadAssetScript('fitness-plans'),replay?null:loadCaptureFoodCatalog()]);
      if(!active())return;
      const sent=api(captureMessages(note,!!replay,day,today),async response=>{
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
          const batch=captureBatch(response.text,note,day,catalog,null,pending,today);
          if(!batch.entries.length&&!batch.workouts.length){ready(localeText('没有找到已完成的运动或饮食。','No completed activities or meals found.','運動や食事が見つかりません。'));return;}
          if(pending.length){
            status.textContent=localeText('正在核对缺项的在线资料…','Checking online sources for missing details…','不足分をオンライン資料で確認中…');
            await enrichCaptureBatch(batch,pending,catalog,diary.profiles);
            if(!active())return;
          }
          await assignCaptureKeys(batch,note);
          if(!active())return;
          if(preview){showCapturePreview(batch,day,note,captureAlreadyLogged(batch,state.foodDiary));return;}
          if(!saveCapturedBatch(batch,day,note))throw Error('保存失败，原文已保留，请重试。');
        }catch(error){ready(error instanceof SyntaxError?'AI 返回格式有误，请重试。':error.message);}
      });
      if(!sent)ready(localeText('AI 请求未发出，请检查设置后重试。','Check AI settings and retry.','AI 設定を確認して再試行してください。'));
    }catch(error){if(active())ready(error.message);}
  }
}
