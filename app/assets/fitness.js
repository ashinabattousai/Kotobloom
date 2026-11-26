(function(root){
  'use strict';

  const number = (n,min,max) => Number.isFinite(n) && n>=min && n<=max;
  const kinds = Object.freeze({
    run:        {label:['跑步','Running','ランニング'], fields:['distance','pace','elevation']},
    treadmill:  {label:['跑步机','Treadmill','トレッドミル'], fields:['distance','pace','grade']},
    stairs:     {label:['爬楼机','Stair climber','ステアクライマー'], fields:['floors','steps','level']},
    cable:      {label:['龙门架','Cable machine','ケーブルマシン'], fields:['movement','load','sets','reps','rest']},
    weights:    {label:['器械或自由重量','Weights / machines','筋トレマシン・フリーウエイト'], fields:['movement','load','sets','reps','rest']},
    bodyweight: {label:['自重训练','Bodyweight training','自重トレーニング'], fields:['movement','sets','reps','rest']},
    bike:       {label:['动感单车','Stationary cycling','エアロバイク'], fields:['distance','watts','level']},
    row:        {label:['划船机','Rowing machine','ローイングマシン'], fields:['distance','watts','level']},
    elliptical: {label:['椭圆机','Elliptical','クロストレーナー'], fields:['distance','level']},
    walk:       {label:['步行','Walking','ウォーキング'], fields:['distance','pace','grade']},
    other:      {label:['其他运动','Other exercise','その他の運動'], fields:['movement']}
  });
  const ranges={distance:[0.01,300],pace:[2,60],elevation:[0,20000],grade:[-25,30],
    floors:[0,3000],steps:[0,100000],level:[0,100],load:[0,1000],sets:[1,1000],
    reps:[1,1000],rest:[0,3600],watts:[0,2000]};
  // Planning factors for non-training time. They are not measured activity.
  const factors=[1.2,1.35,1.5];

  function profile(p){
    if(!p||!number(p.age,19,78)||!Number.isInteger(p.age)||!number(p.cm,100,250)||
       !number(p.kg,30,400)||!['male','female'].includes(p.sex)||!Number.isInteger(p.activity)||!number(p.activity,0,factors.length-1))return null;
    const split=p.split;
    if(!Array.isArray(split)||split.length!==3||
       !split.every((n,i)=>number(n,[10,20,45][i],[35,35,65][i]))||
       Math.abs(split.reduce((a,b)=>a+b,0)-100)>0.001)return null;
    return {age:p.age,cm:p.cm,kg:p.kg,sex:p.sex,activity:Number(p.activity),split:[...split]};
  }

  function exercise(e){
    if(!e||!Object.hasOwn(kinds,e.kind)||!number(e.minutes,0.1,720)||
       !['moderate','vigorous','light'].includes(e.effort)||!number(e.weight,30,400))return null;
    const result={kind:e.kind,minutes:e.minutes,effort:e.effort,weight:e.weight};
    for(const name of kinds[e.kind].fields){
      if(e[name]==null||e[name]==='')continue;
      if(name==='movement'){if(typeof e[name]!=='string')return null;result[name]=e[name].trim().slice(0,80);}
      else {
        if(!number(e[name],...ranges[name]))return null;
        result[name]=e[name];
      }
    }
    if(e.manual!=null){
      if(!number(e.manual,0,6000)||!['active','total'].includes(e.manualType))return null;
      result.manual=e.manual;result.manualType=e.manualType;
    }
    if(result.distance&&result.pace&&Math.abs(result.minutes/result.distance-result.pace)>0.05)return null;
    if(result.distance&&(result.kind==='run'||result.kind==='treadmill'||result.kind==='walk')&&result.distance/result.minutes*60>35)return null;
    if(result.pace&&!result.distance&&result.minutes/result.pace>300)return null;
    return result;
  }

  const effective = (profiles,day) => {
    const key=Object.keys(profiles||{}).filter(key=>key<=day).sort().at(-1);
    return key?profiles[key]:null;
  };

  function base(p){
    const bmi=p.kg/(p.cm/100)**2;
    // Mifflin–St Jeor (PMID 2305711), kcal/day.
    const resting=10*p.kg+6.25*p.cm-5*p.age+(p.sex==='male'?5:-161);
    return {bmi,resting,routine:resting*factors[p.activity]};
  }

  function parsePace(raw){
    if(raw==null||String(raw).trim()==='')return null;
    const text=String(raw).trim();
    const clock=text.match(/^(\d{1,2}):([0-5]\d)$/);
    return clock?Number(clock[1])+Number(clock[2])/60:/^\d+(?:[.,]\d+)?$/.test(text)?Number(text.replace(',','.')):NaN;
  }
  const paceOf=e=>e.distance?e.minutes/e.distance:(e.pace??null);
  const distanceOf=e=>e.distance??(e.pace?e.minutes/e.pace:null);
  const step=(value,bands)=>bands.find(([limit])=>value<limit)?.[1]??bands.at(-1)[1];

  // Activity coefficients from the 2024 Adult Compendium, with ACSM for graded treadmill running.
  function met(e){
    const pace=paceOf(e), speed=pace?60/pace:0;
    const strong=e.effort==='vigorous', easy=e.effort==='light';
    switch(e.kind){
      case 'run':
      case 'treadmill':
        if(e.kind==='treadmill'&&speed>=8.05&&speed<=20&&number(e.grade,0,20)){
          const metresPerMinute=speed*1000/60;
          return (3.5+metresPerMinute*(0.2+0.9*e.grade/100))/3.5;
        }
        if(!speed)return easy?6.5:strong?10.5:7.5;
        return step(speed,[[6.4,4.8],[7.5,6.5],[8.85,8.5],[9.65,9],[10.78,9.3],[11.26,10.5],
          [12.07,11],[12.87,11.8],[13.84,12],[14.49,12.5],[15.1,13],[17.7,14.8],[19.3,16.8],[20.9,18.5],[22.5,19.8],[Infinity,23]]);
      case 'walk': return speed?step(speed,[[3.2,2.3],[4.8,3],[5.6,3.8],[6.4,4.8],[Infinity,5.5]]):3.8;
      case 'stairs': return 9.3;
      case 'cable':
      case 'weights': return strong?6:3.5;
      case 'bodyweight': return strong?6.5:3;
      case 'elliptical': return strong?9:5;
      case 'row': return e.watts!=null?step(e.watts,[[100,5],[150,7.5],[200,11],[Infinity,14]]):strong?7.3:5;
      case 'bike': return e.watts!=null?step(e.watts,[[40,3.5],[55,4],[65,5],[85,5.8],[101,6],[126,6.8],[151,8],[200,10.3],[230,10.8],[260,12.5],[326,13.8],[Infinity,16.3]]):easy?3.5:strong?8:6.8;
      default: return easy?2.5:strong?7:4;
    }
  }

  function burn(e){
    const restingEquivalent=3.5*e.weight/200*e.minutes;
    if(e.manual!=null)return e.manualType==='active'?e.manual:Math.max(0,e.manual-restingEquivalent);
    return Math.max(0,(met(e)-1)*restingEquivalent);
  }

  function summary(p,sessions){
    const training=sessions.reduce((sum,e)=>sum+burn(e),0);
    if(!p)return {training};
    const result=base(p), total=result.routine+training;
    return {...result,training,total,macro:macros(total,p.split)};
  }
  function macros(kcal,split){
    return Object.fromEntries(['protein','fat','carbs'].map((key,i)=>[key,kcal*split[i]/100/(i===1?9:4)]));
  }

  const api={kinds,ranges,profile,exercise,effective,base,burn,met,summary,macros,parsePace,paceOf,distanceOf};
  root.Fitness=api;
  if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
