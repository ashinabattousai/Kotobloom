(function(root){
  'use strict';

  const dayMs=86400000;
  const goals=['cut','maintain','gain','fitness','custom'];
  const statuses=['draft','active','paused','ended'];
  const modes=['routine-plus-training','tdee'];
  const ordinal=day=>typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day)
    &&new Date(day+'T00:00:00Z').toJSON()?.slice(0,10)===day ? Date.parse(day+'T00:00:00Z')/dayMs : NaN;
  const validDay=day=>Number.isInteger(ordinal(day));
  const daysInclusive=(start,end)=>ordinal(end)-ordinal(start)+1;
  const atDay=offset=>new Date(offset*dayMs).toISOString().slice(0,10);
  const weekday=day=>new Date(ordinal(day)*dayMs).getUTCDay();
  const amount=(candidate,min,max)=>Number.isFinite(candidate)&&candidate>=min&&candidate<=max;
  const dayTargets=value=>({
    ...(amount(value?.kcal,1,20000)?{kcal:value.kcal}:{}),
    ...(amount(value?.protein,0,2000)?{protein:value.protein}:{}),
    ...(typeof value?.training==='boolean'?{training:value.training}:{})
  });

  function clean(value){
    if(!value||typeof value.id!=='string'||!/^cycle-[a-z0-9-]{1,64}$/.test(value.id)||
      typeof value.title!=='string'||!value.title.trim()||!amount(daysInclusive(value.startDate,value.endDate),1,366)||
      !goals.includes(value.goal)||!statuses.includes(value.status)||!modes.includes(value.energyMode)) return null;
    let timeZone;
    try {timeZone=new Intl.DateTimeFormat('en',{timeZone:value.timeZone}).resolvedOptions().timeZone;}
    catch {return null;}
    const within=day=>validDay(day)&&day>=value.startDate&&day<=value.endDate;
    const overrides=Object.fromEntries(Object.entries(value.overrides||{}).filter(([day])=>within(day))
      .map(([day,entry])=>[day,dayTargets(entry)]));
    const dates=(Array.isArray(value.completedDays)?value.completedDays:[]).filter(within);
    const pauses=(Array.isArray(value.pauses)?value.pauses:[]).filter(p=>within(p?.from)&&
      (p.to==null||within(p.to)&&p.to>=p.from)).map(({from,to})=>({from,to:to??null}));
    return {id:value.id,title:value.title.trim().slice(0,80),startDate:value.startDate,endDate:value.endDate,
      goal:value.goal,status:value.status,timeZone,energyMode:value.energyMode,
      targetsByWeekday:Object.fromEntries(Array.from({length:7},(_,i)=>[i,dayTargets(value.targetsByWeekday?.[i])])),
      overrides,completedDays:[...new Set(dates)].sort(),pauses,
      updatedAt:amount(value.updatedAt,0,8.64e15)?value.updatedAt:0};
  }

  function today(zone,now=new Date()){
    const fields=Object.fromEntries(new Intl.DateTimeFormat('en',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'})
      .formatToParts(now).map(part=>[part.type,part.value]));
    return fields.year+'-'+fields.month+'-'+fields.day;
  }

  function report(plan,diary,totals,fitness,until=today(plan.timeZone)){
    const rows=[];
    const captured=new Set(plan.completedDays);
    const groupDates=items=>{
      const grouped=new Map();
      for(const item of items){
        if(!grouped.has(item.day))grouped.set(item.day,[]);
        grouped.get(item.day).push(item);
      }
      return grouped;
    };
    const dailyMeals=groupDates(diary.entries), dailyWorkouts=groupDates(diary.workouts);
    for(let index=ordinal(plan.startDate);index<=ordinal(plan.endDate);index++){
      const day=atDay(index), target={...plan.targetsByWeekday[weekday(day)],...plan.overrides[day]};
      const deferred=day>until||plan.status==='draft'||plan.pauses.some(({from,to})=>day>=from&&(to==null||day<=to));
      if(deferred){rows.push({day,target,deferred:true});continue;}
      const entries=dailyMeals.get(day)||[], workouts=dailyWorkouts.get(day)||[];
      const {values,missing}=totals(entries);
      const complete=entries.length>0&&(captured.has(day)||new Set(entries.map(entry=>entry.meal)).size>=2)&&!missing.has('kcal');
      const profile=fitness.effective(diary.profiles,day);
      const energy=fitness.summary(profile?{...profile,energyMode:plan.energyMode}:null,workouts);
      const burn=energy.mode==='tdee'||!energy.sessionBurns.some(value=>value==null)?energy.total:null;
      rows.push({day,target,complete,intake:complete?values.kcal:null,burn:complete?(burn??null):null,
        protein:complete&&!missing.has('protein')?values.protein:null,trainingMinutes:workouts.reduce((sum,workout)=>sum+workout.minutes,0),
        difference:complete&&burn!=null?values.kcal-burn:null,
        deviation:complete&&target.kcal!=null?values.kcal-target.kcal:null});
    }
    return rows;
  }

  function trends(plan,profiles,until=today(plan.timeZone)){
    const measured=Object.entries(profiles).filter(([day,row])=>day>=plan.startDate&&day<=plan.endDate&&day<=until&&row)
      .sort(([a],[b])=>a.localeCompare(b)).map(([day,{kg,bodyFat,bodyFatMethod}])=>({day,kg,bodyFat,bodyFatMethod}));
    const weights=measured.flatMap((sample,index)=>{
      const previous=measured.slice(Math.max(0,index-6),index+1).filter(row=>daysInclusive(row.day,sample.day)<=7);
      return previous.length<3?[]:[{day:sample.day,average:previous.reduce((sum,row)=>sum+row.kg,0)/previous.length}];
    });
    const reliable=weights.length>=2&&daysInclusive(weights[0].day,weights.at(-1).day)>=8?weights:[];
    const comparable=measured.filter(row=>row.bodyFat!=null&&row.bodyFatMethod);
    const last=comparable.at(-1);
    const first=last&&comparable.find(row=>row.bodyFatMethod===last.bodyFatMethod);
    const composition=first&&first!==last?[first,last].map(({day,kg,bodyFat})=>({day,
      fatKg:kg*bodyFat/100,leanKg:kg*(1-bodyFat/100)})):[];
    return {weights:reliable,composition,method:composition.length?last.bodyFatMethod:''};
  }

  const api={clean,daysInclusive,today,report,trends};
  root.CyclePlans=api;
  if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
