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

async function findActivityReference(item){
  const group=Object.hasOwn(Fitness.activityGroups,item.activityGroup)?item.activityGroup:'sports';
  const query=typeof item.activityLookup==='string'?item.activityLookup.trim():item.movement;
  if(typeof query!=='string'||query.length>120||!/[A-Za-z]{3}/.test(query))return null;
  const key=FoodDiary.normalize(query);
  const rows=await readActivityReference(group);
  const exact=rows.filter(row=>FoodDiary.normalize(row.title)===key);
  if(exact.length===1)return exact[0];
  const byName=rows.filter(row=>FoodDiary.normalize(row.title.split(',')[0])===key);
  if(byName.length===1)return byName[0];
  const general=byName.filter(row=>/^[^,]+,\s*general[. ]*$/i.test(row.title));
  return general.length===1?general[0]:null;
}

function captureOnlineFoodRows(kind,query){
  return new Promise(resolve=>{
    const timeout=setTimeout(()=>resolve([]),7000);
    const finish=rows=>{clearTimeout(timeout);resolve(rows);};
    try{
      requestFoodOnline(kind,query,1,response=>{
        try{
          if(!response.data){finish([]);return;}
          if(kind==='off-detail'){
            const detail=FoodOnline.offProduct(response.data.product,query);
            finish(detail?[detail]:[]);
          }else finish(FoodOnline.results(kind,response.data).matches);
        }
        catch{finish([]);}
      });
    }catch{finish([]);}
  });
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

function portionFromOnlineFood(food,entry){
  if(food?.kcal==null)return null;
  const expected=entry.food.basis;
  if(food.basis===expected&&(expected!=='serving'||/^(?:份|servings?)$/i.test(entry.food.unit)))
    return FoodDiary.cleanPortion({food,amount:entry.amount});
  if(food.basis!=='serving'||expected==='serving')return null;
  const size=food.serving?.trim().match(/^([0-9]+(?:\.[0-9]+)?)\s*(g|ml)$/i);
  if(!size||!(Number(size[1])>0)||(size[2].toLowerCase()==='g'?'100g':'100ml')!==expected)return null;
  const values=FoodDiary.nutrition({food,amount:100/Number(size[1])});
  return FoodDiary.cleanPortion({food:{...food,...values,basis:expected,unit:entry.food.unit,serving:''},amount:entry.amount});
}

function captureFoodQuery(item,entry){
  const name=entry.food.zh;
  const lookup=typeof item.foodLookup==='string'?item.foodLookup.trim():'';
  const barcode=typeof item.barcode==='string'?FoodOnline.barcodeQuery(item.barcode):'';
  if(barcode&&item.evidence?.replace(/[\s-]/g,'').includes(barcode))return {kind:'off-detail',query:barcode};
  if(item.packaged===true||!lookup&&/[^\u0000-\u007f]/.test(name))return {kind:'off',query:name};
  return {kind:'usda',query:lookup||name};
}

async function findCaptureFood(item,entry,queries){
  const {kind,query}=captureFoodQuery(item,entry);
  if(!query||query.length>120)return null;
  const cacheKey=kind+':'+FoodDiary.normalize(query);
  if(!queries.has(cacheKey)){
    if(queries.size>=6)return null;
    queries.set(cacheKey,captureOnlineFoodRows(kind,query));
  }
  const candidates=(await queries.get(cacheKey)).flatMap(row=>{
    if(kind!=='off-detail'&&![row.zh,row.ja,row.en,row.brand&&row.brand+' '+(row.zh||row.ja||row.en)].some(name=>
      captureFoodKeywordMatch(query,name,kind==='usda')))return [];
    if(kind==='usda'&&row.food?.datasetType==='Branded')return [];
    const portion=portionFromOnlineFood(row.food,entry);
    if(!portion)return [];
    return [portion];
  });
  if(!candidates.length||(kind==='off'||kind==='off-detail')&&candidates.length!==1)return null;
  const rank={Foundation:0,'SR Legacy':1,'Survey (FNDDS)':2};
  candidates.sort((a,b)=>(rank[a.food.datasetType]??3)-(rank[b.food.datasetType]??3));
  const first=candidates[0];
  return {...first,food:FoodDiary.cleanFood({...first.food,zh:entry.food.zh,retrievedAt:Core.day()})};
}

async function enrichCaptureBatch(batch,pending,profile){
  const queries=new Map();
  await Promise.allSettled(pending.map(async ({item,entry,workout,index})=>{
    if(entry){
      const portion=await findCaptureFood(item,entry,queries);
      if(portion)batch.entries[index]={...entry,...portion};
      return;
    }
    const activityReference=await findActivityReference(item);
    if(!activityReference)return;
    const {snapshot,...record}=workout;
    const estimated=Fitness.exercise({...record,activityReference});
    if(estimated)batch.workouts[index]={...record,...estimated,snapshot:Fitness.snapshot(estimated,profile)};
  }));
}
