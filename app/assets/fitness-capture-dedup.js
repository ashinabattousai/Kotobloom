'use strict';

const captureWorkoutFacts=['distance','elevation','pace','grade','watts','swimMetres','load','sets','reps',
  'jumpCount','steps','floors','level','rest','avgHr','activeMinutes','manual','manualType','loadMode'];

function captureFoodIdentity(entry){
  const {food,day,meal,time,amount}=entry;
  const key=food.source==='manual'||food.source==='recipe'
    ?FoodDiary.normalize(food.zh||food.en||food.ja):food.foodId;
  return JSON.stringify([day,meal,time??null,key,food.basis,unitOfFood(food),amount]);
}

function captureWorkoutIdentity(workout){
  const move=workout.movementId||FoodDiary.normalize(workout.movement||'');
  return JSON.stringify([workout.day,workout.time??null,workout.kind,move,
    workout.durationEstimate?null:workout.minutes,...captureWorkoutFacts.map(key=>workout[key]??null)]);
}

async function assignCaptureKeys(batch,note){
  const normalized=note.normalize('NFKC').replace(/\s+/g,'').replace(/[。.!?！？；;]+$/,'').toLowerCase();
  const rows=[...batch.entries,...batch.workouts];
  const days=[...new Set(rows.map(row=>row.day))];
  const encoder=new TextEncoder();
  const keys=await Promise.all(days.map(async day=>{
    const digest=await crypto.subtle.digest('SHA-256',encoder.encode(day+'\n'+normalized));
    return [day,Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('')];
  }));
  const byDay=new Map(keys);
  for(const row of rows)row.captureKey=byDay.get(row.day);
}

function captureRowsIncluded(incoming,existing,identity){
  const counts=new Map();
  for(const row of existing){
    const key=identity(row);
    counts.set(key,(counts.get(key)||0)+1);
  }
  for(const row of incoming){
    const key=identity(row),count=counts.get(key)||0;
    if(!count)return false;
    counts.set(key,count-1);
  }
  return true;
}

function captureAlreadyLogged(batch,diary){
  const rows=[...batch.entries,...batch.workouts];
  const keys=new Set(rows.map(row=>row.captureKey).filter(Boolean));
  if([...diary.entries,...diary.workouts].some(row=>keys.has(row.captureKey)))return true;
  return rows.length>0&&captureRowsIncluded(batch.entries,diary.entries,captureFoodIdentity)&&
    captureRowsIncluded(batch.workouts,diary.workouts,captureWorkoutIdentity);
}

function captureStableIds(batch){
  function assign(rows,prefix,identity){
    const counts=new Map();
    const ordered=[...rows].sort((a,b)=>identity(a).localeCompare(identity(b),'en'));
    const ids=new Map(ordered.map(row=>{
      const index=(counts.get(row.captureKey)||0)+1;
      counts.set(row.captureKey,index);
      return [row,prefix+row.captureKey+'-'+index];
    }));
    return rows.map(row=>({...row,id:ids.get(row)}));
  }
  return {entries:assign(batch.entries,'entry-',captureFoodIdentity),workouts:assign(batch.workouts,'workout-',captureWorkoutIdentity)};
}
