'use strict';

const activityReferenceRequests=requestQueue(8000);
const activityReferenceTables=new Map();

function receiveActivityReference({token,html}){
  activityReferenceRequests.receive(token,typeof html==='string'?html:'');
}

function readActivityReference(group){
  if(activityReferenceTables.has(group))return activityReferenceTables.get(group);
  const pending=new Promise(resolve=>{
    const token=newFoodId('activity-search');
    if(typeof window.Android?.searchActivityReference==='function'){
      if(!activityReferenceRequests.send(token,resolve,'',()=>Android.searchActivityReference(token,group)))resolve('');
      return;
    }
    fetch('https://pacompendium.com/'+group+'/',{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(7500)})
      .then(response=>response.ok?response.text():'').then(resolve,()=>resolve(''));
  }).then(html=>{
    const table=document.createElement('template');
    table.innerHTML=html;
    const rows=Array.from(table.content.querySelectorAll('table tr')).flatMap(row=>{
      if(row.cells.length!==3)return [];
      const [code,met,title]=Array.from(row.cells,cell=>cell.textContent.trim());
      const reference=Fitness.activityReference({group,code,met:Number(met),title});
      return reference?[reference]:[];
    });
    if(!rows.length)activityReferenceTables.delete(group);
    return rows;
  });
  activityReferenceTables.set(group,pending);
  return pending;
}

const captureActivityAliases={
  地板球:'Floorball',室内曲棍球:'Indoor field hockey',击剑:'Fencing',擊劍:'Fencing',
  乒乓球:'Table tennis',门球:'Croquet',門球:'Croquet',无篮板篮球:'Netball',
  划独木舟:'Canoeing',蹦床:'Trampoline',雪鞋徒步:'Snowshoeing'
};
const captureFallbackGroups=['sports','conditioning-exercise','water-activities','winter-activities','dancing'];

function captureActivityName(item){
  const name=typeof item.movement==='string'?item.movement.trim():'';
  const lookup=typeof item.activityLookup==='string'?item.activityLookup.trim():'';
  return lookup||captureActivityAliases[FoodDiary.normalize(name)]||name;
}

function matchActivityReference(rows,query,effort){
  const key=FoodDiary.normalize(query);
  const exact=rows.filter(row=>FoodDiary.normalize(row.title)===key);
  if(exact.length===1)return exact[0];
  const byName=rows.filter(row=>FoodDiary.normalize(row.title.split(',')[0])===key);
  if(byName.length===1)return byName[0];
  const serviceWords={light:/\b(?:light|easy|slow)\b/i,moderate:/\bmoderate\b/i,vigorous:/\b(?:vigorous|fast|hard)\b/i};
  const intensity=serviceWords[effort];
  if(intensity){
    const eligible=byName.filter(row=>intensity.test(row.title.split(',').slice(1).join(',')));
    if(eligible.length===1)return eligible[0];
  }
  const general=byName.filter(row=>/^[^,]+,\s*general(?:\s*\([^)]*\))?[. ]*$/i.test(row.title));
  return general.length===1?general[0]:null;
}

async function findActivityReference(item,lookups){
  const query=captureActivityName(item);
  if(query.length>120||!/[A-Za-z]{3}/.test(query))return null;
  const group=Object.hasOwn(Fitness.activityGroups,item.activityGroup)?item.activityGroup:'sports';
  const read=key=>lookups('activity:'+key,()=>readActivityReference(key),[]);
  const match=matchActivityReference(await read(group),query,item.effort);
  if(match)return match;
  const remaining=captureFallbackGroups.filter(key=>key!==group);
  const tables=await Promise.all(remaining.map(read));
  return matchActivityReference(tables.flat(),query,item.effort);
}

function captureFoodKeywordMatch(query,name,unordered=false){
  if(!name)return false;
  if(FoodDiary.normalize(query)===FoodDiary.normalize(name))return true;
  if(!unordered)return false;
  const strictWords=text=>text.toLowerCase().match(/[a-z0-9]+/g)?.sort().join(' ');
  if(!strictWords(query))return false;
  if(strictWords(query)===strictWords(name))return true;
  const removeDatasetTerms=text=>text.replace(/\bmature seeds\b|\bwithout salt\b/gi,' ');
  const comparable=removeDatasetTerms(name).replace(/\bcooked,?\s+boiled\b/gi,'boiled');
  return strictWords(query)===strictWords(comparable);
}

function captureFoodQueries(item,entry){
  const name=entry.food.zh;
  const lookup=typeof item.foodLookup==='string'?item.foodLookup.trim():'';
  const barcode=typeof item.barcode==='string'?FoodOnline.barcodeQuery(item.barcode):'';
  if(barcode&&item.evidence?.normalize('NFKC').replace(/[\s-]/g,'').includes(barcode))return [['off-detail',barcode]];
  if(FoodOnline.relatedFoods(name).length)return [['off',name]];
  if(item.packaged===true)return [['off',name],['usda',name]];
  const primary=lookup||entry.food.en||name;
  return /^[\x00-\x7f]+$/.test(primary)?[['usda',primary],['off',name]]:[['off',name],['usda',primary]];
}

async function findCaptureFood(item,entry,lookups){
  const publicQueries=captureFoodQueries(item,entry);
  const barcode=publicQueries[0]?.[0]==='off-detail';
  const lookupName=captureFoodQuery(entry.food.zh,item);
  const names=barcode?[publicQueries[0][1]]:FoodOnline.relatedFoods(entry.food.zh).length?
    [lookupName]:[lookupName,item.foodLookup,entry.food.en];
  const packQueries=hasOfflineFoodPack()?[...new Set(names.filter(value=>typeof value==='string'&&value.trim()))].map(query=>['pack',query]):[];
  let failed=false,weight=false,ambiguous=false;
  for(const [kind,query] of [...packQueries,...publicQueries]){
    if(!query||query.length>100)continue;
    if(navigator.onLine===false&&kind!=='pack'){failed=true;continue;}
    const found=await lookups(kind+':'+FoodDiary.normalize(query),()=>lookupFoodSource(kind,query),{rows:[],kind:'timeout'});
    failed||=!!found.kind;
    const near=[];
    const matches=found.rows.flatMap(row=>{
      if(!row.food)return [];
      const food=FoodDiary.cleanFood(row.food);
      if(!food||food.kcal==null)return [];
      const matchBarcode=barcode&&FoodDiary.sameBarcode(query,row.lookupBarcode||food.barcode);
      if(!barcode&&item.packaged!==true&&food.datasetType!=='Branded'&&food.source!=='off')near.push(food);
      if(!matchBarcode&&kind!=='off-detail'&&!FoodDiary.exactFood(food,query)&&
        ![row.zh,row.ja,row.en].some(label=>captureFoodKeywordMatch(query,label,food.source==='usda')))return [];
      if(!matchBarcode&&food.source==='usda'&&(food.datasetType==='Branded')!==(item.packaged===true))return [];
      if(!matchBarcode&&kind==='pack'&&food.source==='off'&&item.packaged!==true)return [];
      return [food];
    });
    const ranked=FoodDiary.rankFoods(matches.length?matches:captureClosestFoods(near,query),'');
    if(ranked.length>1&&(kind!=='usda'||item.packaged===true)){ambiguous=true;continue;}
    const preferences={Foundation:0,'SR Legacy':1,'Survey (FNDDS)':2};
    ranked.sort((a,b)=>(preferences[a.datasetType]??3)-(preferences[b.datasetType]??3));
    const food=ranked[0];
    if(!food)continue;
    const portion=FoodDiary.portionOf(food,entry.amount,unitOfFood(entry.food));
    if(portion){
      return {...portion,foodStatus:undefined,food:FoodDiary.cleanFood({...portion.food,zh:entry.food.zh,
        aliases:[...portion.food.aliases,portion.food.zh].filter(Boolean),retrievedAt:Core.day()})};
    }
    if(entry.food.basis==='serving'&&food.basis!=='serving')weight=true;
  }
  return ambiguous?{foodStatus:'preparation'}:weight?{foodStatus:'weight'}:failed?{foodStatus:'failed'}:null;
}

function captureRecipePortion(item,entry,catalog){
  const recipe=item.recipe?.ingredients;
  if(entry.food.basis!=='100g'||item.packaged===true||!Array.isArray(recipe)||recipe.length<2||recipe.length>10)return null;
  if(recipe.some(part=>typeof part?.name!=='string'||!part.name.trim()||typeof part.grams!=='number'||!Number.isFinite(part.grams)||part.grams<=0))return null;
  if(Math.abs(recipe.reduce((sum,part)=>sum+part.grams,0)-100)>0.5)return null;
  const ingredients=recipe.map(part=>{
    const portion=captureFoodPortion(part.name,part.grams,'g',catalog);
    return portion?.food.kcal!=null||typeof part.lookup!=='string'?portion:captureFoodPortion(part.lookup,part.grams,'g',catalog);
  });
  if(ingredients.some(part=>part?.food.kcal==null))return null;
  const food=FoodDiary.estimateRecipe({id:newFoodId('custom-food'),name:entry.food.zh,ingredients,weight:100});
  if(!food)return null;
  return FoodDiary.cleanPortion({food:{...food,estimatedNutrients:FoodDiary.nutrients,
    serving:'常见做法估算 · '+recipe.map(part=>part.name+' '+formatFood(part.grams)+' g').join('、')},amount:entry.amount});
}

function captureLookupQueue(){
  const cache=new Map();
  let remaining=12;
  const deadline=Date.now()+20000;
  const waiting=[];
  let active=0;
  function run(){
    while(active<2&&waiting.length){
      const {request,resolve,fallback}=waiting.shift();
      if(Date.now()>=deadline){resolve(fallback);continue;}
      active++;
      Promise.resolve().then(request).then(resolve,()=>resolve(fallback)).finally(()=>{active--;run();});
    }
  }
  return (key,request,fallback)=>{
    if(cache.has(key))return cache.get(key);
    if(!remaining||Date.now()>=deadline)return Promise.resolve(fallback);
    remaining--;
    const pending=new Promise(resolve=>waiting.push({request,resolve,fallback}));
    cache.set(key,pending);
    run();
    return pending;
  };
}

async function enrichCaptureBatch(batch,pending,catalog,profiles){
  const lookups=captureLookupQueue();
  await Promise.allSettled(pending.map(async ({item,entry,workout,index})=>{
    if(entry){
      const portion=await resolveCapturedFood(entry,catalog,lookups,item);
      if(portion)batch.entries[index]={...entry,...portion,foodStatus:portion.food?.kcal!=null?undefined:portion.foodStatus};
      return;
    }
    const activityReference=await findActivityReference(item,lookups);
    if(!activityReference)return;
    const {snapshot,...record}=workout;
    const estimated=Fitness.exercise({...record,activityReference});
    if(estimated){
      const profile=Fitness.effective(profiles,workout.day);
      batch.workouts[index]={...record,...estimated,snapshot:Fitness.snapshot(estimated,profile)};
    }
  }));
}
