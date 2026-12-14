'use strict';

const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const Fitness=require('../assets/fitness.js');
const Core=require('../assets/core.js');

const profile={age:30,cm:175,kg:70,sex:'male',activity:0,split:[20,30,50]};
const workout={kind:'run',minutes:30,distance:5,effort:'moderate',weight:70};
const near=(a,b)=>assert.ok(Math.abs(a-b)<0.01,`${a} expected ${b}`);
const baseline=Fitness.base(profile);
near(baseline.bmi,22.8571);
near(baseline.resting,1648.75);
near(baseline.routine,1978.5);
assert.equal(Fitness.paceOf(workout),6);
assert.equal(Fitness.parsePace('6:30'),6.5);
assert.ok(Number.isNaN(Fitness.parsePace('6:80')));
assert.equal(Fitness.exercise({...workout,pace:4}),null);
assert.ok(Fitness.burn({...workout,kind:'treadmill',grade:8})>Fitness.burn({...workout,kind:'treadmill',grade:0}));
assert.equal(Fitness.burn({...workout,manual:200,manualType:'active'}),200);
near(Fitness.burn({...workout,manual:200,manualType:'total'}),163.25);
near(Fitness.summary(null,[workout]).training,Fitness.burn(workout));
const daily=Fitness.summary(profile,[workout]);
near(daily.total,baseline.routine+Fitness.met(workout)*0.0175*70*30-baseline.resting*30/1440);
near(daily.macro.protein*4+daily.macro.fat*9+daily.macro.carbs*4,daily.total);
const tdee=Fitness.summary({...profile,energyMode:'tdee'},[workout]);
assert.equal(tdee.mode,'tdee');
near(tdee.total,baseline.routine);
near(tdee.training,daily.training);
const backup=Core.validateImport({...Core.emptyLearning(),foodDiary:{profiles:{'2026-11-25':profile},
  workouts:[{...workout,id:'workout-1',day:'2026-11-25'},{...workout,id:'invalid',day:'2026-11-31'}]}});
assert.equal(backup.foodDiary.workouts.length,1);
assert.deepEqual(Fitness.effective(backup.foodDiary.profiles,'2026-11-25'),profile);
assert.equal(Fitness.effective(backup.foodDiary.profiles,'2026-11-24'),null);


assert.ok(Object.keys(Fitness.kinds).length>=150);
for(const kind of Object.keys(Fitness.kinds)){
  const record=Fitness.exercise({...workout,kind,distance:kind==='swim'?0.75:workout.distance});
  assert.ok(record,kind);
  const estimate=Fitness.estimate(record);
  if(estimate.method==='missing')assert.equal(estimate.net,null);
  else assert.ok(Number.isFinite(estimate.net),kind);
}
const diagnostics={...workout,weight:70};
const run={...diagnostics,elevation:300};
assert.ok(Fitness.burn(run)>Fitness.burn({...run,elevation:0}));
assert.ok(Fitness.burn({...run,distance:undefined})>Fitness.burn({...run,distance:undefined,elevation:0}));
const walk={...diagnostics,kind:'walk',distance:2.5};
assert.ok(Fitness.met({...walk,grade:10})>Fitness.met({...walk,grade:0}));
assert.ok(Fitness.met({...walk,grade:-10})<Fitness.met({...walk,grade:0}));
const stairs={...diagnostics,kind:'stairs'};
assert.ok(Fitness.met({...stairs,steps:2500})>Fitness.met({...stairs,steps:900}));
assert.equal(Fitness.met({...stairs,floors:150}),Fitness.met({...stairs,steps:2400}));
assert.ok(Fitness.met({...stairs,level:17})>Fitness.met({...stairs,level:4}));
const weights={...diagnostics,kind:'weights',sets:8,reps:12};
assert.ok(Fitness.met({...weights,rest:40})>Fitness.met({...weights,rest:180}));
assert.ok(Fitness.met({...weights,sets:12,rest:40})>Fitness.met({...weights,sets:4,rest:40}));
assert.ok(Fitness.met({...diagnostics,kind:'basketball',avgHr:164,distance:undefined},{...profile,restHr:62})
  >Fitness.met({...diagnostics,kind:'basketball',avgHr:95,distance:undefined},{...profile,restHr:62}));
assert.equal(Fitness.met({...diagnostics,avgHr:180},profile),Fitness.met(diagnostics,profile));
near(Fitness.base({...profile,bodyFat:20}).resting,1579.6);
assert.equal(Fitness.exercise({...diagnostics,kind:'swim',distance:0.75}).swimMetres,750);
assert.equal(Fitness.met({...diagnostics,kind:'tennis',movement:'singles'}),7.3);
assert.equal(Fitness.met({...diagnostics,kind:'basketball',movement:'shooting'}),4.5);
const riding={kind:'outdoor_bike',weight:63,effort:'moderate',distance:7.6,version:2};
const bikeProfile={...profile,kg:63,cm:170};
const estimates=[30,28,21].map(minutes=>Fitness.estimate(Fitness.exercise({...riding,minutes})));
const profiled=[30,28,21].map(minutes=>Fitness.estimate(Fitness.exercise({...riding,minutes}),bikeProfile));
assert.deepEqual(estimates.map(e=>Math.round(e.gross)),[132,135,197]);
assert.deepEqual(estimates.map(e=>Math.round(e.net)),[99,104,174]);
assert.deepEqual(profiled.map(e=>Math.round(e.net)),[100,104,174]);
assert.equal(Fitness.estimate({...riding,minutes:30,manual:151,manualType:'active'}).net,151);
assert.equal(Fitness.estimate({...riding,minutes:30,activeMinutes:30}).net,estimates[0].net);
assert.ok(estimates.every(e=>e.method==='speed-interp'));
const badRide={...riding,minutes:2};
assert.equal(Fitness.validity(badRide).status,'implausible');
assert.equal(Fitness.exercise(badRide),null);
assert.ok(Fitness.exercise(badRide,{historical:true}));
assert.equal(Fitness.estimate(badRide).net,null);
const fastRide={...riding,minutes:12,distance:10};
assert.equal(Fitness.validity(fastRide).status,'out-of-model');
assert.equal(Fitness.estimate(Fitness.exercise(fastRide)).net,null);
assert.equal(Fitness.estimate(Fitness.exercise({...fastRide,manual:100,manualType:'active'})).net,100);
assert.ok(Math.abs(Fitness.estimate({...riding,minutes:60,distance:16}).net-Fitness.estimate({...riding,minutes:60,distance:15.9}).net)<5);
const targets=Object.fromEntries(Object.keys(Fitness.goals).map(mode=>[mode,Fitness.summary({...profile,goalMode:mode},[])]));
near(targets.cut.target,baseline.resting);
near(targets.cut_mild.target,baseline.routine-300);
near(targets.bulk.target,baseline.routine+250);
for(const estimate of Object.values(targets)){
  near(estimate.macro.protein*4+estimate.macro.fat*9+estimate.macro.carbs*4,estimate.target);
}
const {buildFitnessPlan,fitnessMoveLibrary}=require('../assets/fitness-plans.js');
assert.equal(Object.values(fitnessMoveLibrary).flat(2).length,120);
for(const part of Object.keys(Fitness.parts)){
  for(const equipment of ['bodyweight','dumbbell','gym']){
    for(const [minutes,count] of [[25,3],[45,5],[60,6]]){
      const plan=buildFitnessPlan(part,equipment,minutes);
      assert.equal(plan.moves.length,count);
      const scheduledSeconds=plan.moves.reduce((sum,move)=>sum+move.activeSeconds*move.sets+move.rest*(move.sets-1),0);
      assert.ok(scheduledSeconds<=(minutes-Object.values(plan.phases).reduce((a,b)=>a+b,0))*60,JSON.stringify({part,equipment,minutes}));
      assert.ok(Fitness.exercise({...plan,weight:70,targetPart:part,planItems:count}));
    }
  }
}
for(const [part,expected] of [['push','chest'],['pull','back']]){
  const plan=buildFitnessPlan(part,'gym',45);
  assert.equal(plan.part,expected);
  assert.equal(new Set(plan.moves.map(move=>move.muscle)).size,3);
}
const enhanced=Core.validateImport({...Core.emptyLearning(),foodDiary:{
  profiles:{'2026-11-25':{...profile,activity:3,bodyFat:20,restHr:62,goalMode:'bulk'}},
  workouts:[{...workout,id:'workout-2',day:'2026-11-25',kind:'dumbbell',targetPart:'back',avgHr:142,planMet:3.4,planItems:3}]
}});
assert.deepEqual(enhanced.foodDiary.profiles['2026-11-25'],{...profile,activity:3,bodyFat:20,restHr:62,goalMode:'bulk'});
assert.equal(enhanced.foodDiary.workouts[0].targetPart,'back');
assert.equal(enhanced.foodDiary.workouts[0].avgHr,142);
assert.equal(enhanced.foodDiary.workouts[0].planMet,3.4);
assert.equal(enhanced.foodDiary.workouts[0].planItems,3);

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.clock.install({time:new Date(2026,10,25,12)});
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
    const action=(name)=>page.locator('[data-action="'+name+'"]').first();
    const show=key=>page.locator('label[for="section-'+key+'"]').click();
    const fill=async(form,key,value)=>page.locator(form+' [name='+key+']').fill(String(value));
    await show('food-diary');
    await action('fitness-profile').click();
    for(const key of ['age','cm','kg'])await fill('#fitness-profile',key,profile[key]);
    await page.locator('#fitness-profile [name=sex]').selectOption('male');
    await page.locator('#fitness-profile [type=submit]').click();
    assert.match(await page.locator('.fitness-metrics').innerText(),/22.9/);
    await action('fitness-add').click();
    await fill('#fitness-workout','minutes',30);
    await fill('#fitness-workout','pace','6:00');
    await page.locator('#fitness-workout [type=submit]').click();
    assert.match(await page.locator('.fitness-log').innerText(),/5 km · 6:00 \/km/);
    await action('fitness-add').click();
    await page.locator('#fitness-workout [name=kind]').selectOption('cable');
    for(const [k,value] of Object.entries({minutes:20,movement:'Lat pulldown',load:35,sets:3,reps:12,rest:60}))await fill('#fitness-workout',k,value);
    await page.locator('#fitness-workout [type=submit]').click();
    assert.equal(await page.locator('.fitness-log li').count(),2);
    assert.match(await page.locator('.fitness-log').innerText(),/Lat pulldown/);
    const expected=Fitness.summary(profile,[workout,{...workout,kind:'cable',minutes:20,sets:3,reps:12,rest:60,load:35}]);
    assert.equal(await page.evaluate(()=>Math.round(fitnessForDay(foodDate()).total)),Math.round(expected.total));

    assert.equal(await page.evaluate(()=>assetScriptLoads.has('fitness-plans')),true);
    assert.equal(await page.evaluate(()=>assetScriptLoads.has('fitness-session')),false);
    const labels=['maintain','cut_mild','cut','bulk'];
    await page.locator('[data-action=fitness-view][data-value=energy]').click();
    for(const mode of labels){
      await page.locator('[data-action=fitness-goal][data-value='+mode+']').click();
      const target=await page.locator('.fitness-target').innerText();
      assert.ok((await page.locator('.intake-amounts').innerText()).includes(target));
      assert.equal(await page.locator('[data-action=fitness-goal][data-value='+mode+']').getAttribute('aria-pressed'),'true');
    }
    await page.evaluate(()=>{state.foodDiary.goals[foodDate()]=1750.5;renderFoodDiary();});
    assert.match(await page.locator('.fitness-target').innerText(),/1,750\.5/);
    assert.match(await page.locator('.intake-amounts').innerText(),/1,750\.5/);
    await page.evaluate(()=>{delete state.foodDiary.goals[foodDate()];renderFoodDiary();});
    for(const width of [320,390,600,900,1200]){
      await page.setViewportSize({width,height:844});
      const metrics=await page.locator('.fitness-dashboard .fitness-metrics > div').evaluateAll(cards=>
        cards.map(card=>({x:card.offsetLeft,y:card.offsetTop})));
      assert.equal(metrics[0].y,metrics[1].y);
      assert.equal(metrics[2].y,metrics[3].y);
      assert.equal(metrics[0].x,metrics[2].x);
      assert.ok(metrics[2].y>metrics[0].y);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+' width');
    }
    await page.setViewportSize({width:390,height:844});
    await page.locator('[data-action=fitness-view][data-value=training]').click();
    await action('fitness-add').click();
    assert.equal(await page.locator('#fitness-workout [name=kind] option').count(),Object.keys(Fitness.kinds).length);
    const quickSearch=page.locator('#quick-workout-search');
    await quickSearch.fill('广场健身舞');
    assert.equal(await page.locator('[data-workout-kind]').count(),1);
    await page.locator('[data-workout-kind=square_dance]').click();
    assert.equal(await page.locator('#fitness-workout [name=kind]').inputValue(),'square_dance');
    await quickSearch.fill('中式八球');
    await page.locator('[data-workout-kind=billiards]').click();
    assert.equal(await page.locator('#fitness-workout [name=kind]').inputValue(),'billiards');
    await quickSearch.fill('八段锦');
    await page.locator('[data-workout-kind=baduanjin]').click();
    assert.equal(await page.locator('#fitness-workout [name=kind]').inputValue(),'baduanjin');
    await page.locator('[data-category=sports]').click();
    assert.equal(await page.locator('#fitness-workout [name=kind]').inputValue(),'baduanjin');
    await page.locator('[data-category=cardio]').click();
    await page.locator('#fitness-workout [name=kind]').selectOption('swim');
    await fill('#fitness-workout','swimMetres',750);
    await page.locator('#fitness-workout [name=swimUnit]').selectOption('km');
    assert.equal(await page.locator('#fitness-workout [name=swimMetres]').inputValue(),'0.75');
    await page.locator('[data-preset=walk]').click();
    assert.equal(await page.locator('#fitness-workout [name=minutes]').inputValue(),'30');
    await fill('#fitness-workout','distance',2.5);
    await fill('#fitness-workout','grade',0);
    const before=await page.locator('.fitness-estimate strong').innerText();
    await fill('#fitness-workout','grade',10);
    assert.notEqual(await page.locator('.fitness-estimate strong').innerText(),before);
    await page.keyboard.press('Escape');
    await action('fitness-recent').click();
    assert.equal(await page.locator('#fitness-workout [name=kind]').inputValue(),'cable');
    assert.equal(await page.locator('#fitness-workout [name=load]').inputValue(),'35');
    await page.keyboard.press('Escape');
    await page.locator('.fitness-area-list summary').click();
    await page.locator('[data-action=fitness-plan][data-value=back]').click();
    const form=page.locator('#fitness-plan-form');
    await form.waitFor();
    assert.equal(await form.locator('[name=area]').inputValue(),'back');
    await form.locator('[name=equipment]').selectOption('gym');
    await form.locator('[name=duration]').selectOption('45');
    assert.equal(await form.locator('.fitness-plan-moves li').count(),5);
    assert.match(await form.locator('.fitness-plan-moves li').first().innerText(),/高位下拉/);
    assert.equal(await form.locator('[type=submit]').isDisabled(),true);
    if(process.env.KOTOBLOOM_QA_OUT){
      await page.locator('#modal').evaluate(d=>d.scrollTop=0);
      await page.screenshot({path:path.join(process.env.KOTOBLOOM_QA_OUT,'fitness-plan-phone.png'),animations:'disabled'});
    }
    assert.equal(await form.locator('.fitness-plan-moves details[open]').count(),0);
    await form.locator('.fitness-plan-moves summary').first().click();
    await form.locator('[data-move="0"][data-set="0"]').click();
    assert.equal(await form.locator('[name=equipment]').isDisabled(),true);
    assert.equal(await form.locator('.fitness-rest').isVisible(),true);
    const rest=form.locator('[data-rest-time]');
    const seconds=Number.parseInt(await rest.innerText(),10);
    await form.locator('[data-rest-action=extend]').click();
    assert.ok(Number.parseInt(await rest.innerText(),10)>=seconds+13);
    await form.locator('[data-rest-action=skip]').click();
    assert.equal(await form.locator('.fitness-rest').isVisible(),false);
    await form.locator('[data-move="0"][data-set="1"]').click();
    await page.clock.fastForward(80000);
    assert.equal(await form.locator('.fitness-rest').isVisible(),false);
    await form.locator('[type=submit]').click();
    const logged=await page.evaluate(()=>state.foodDiary.workouts.at(-1));
    assert.equal(logged.targetPart,'back');
    assert.equal(logged.planItems,1);
    assert.ok(logged.minutes<3);
    const foldedTraining=page.locator('.food-training-entry:not([open]) > summary > span');
    if(await foldedTraining.isVisible())await foldedTraining.click();
    await action('fitness-week').click();
    assert.equal(await page.locator('.fitness-week-chart li').count(),7);
    assert.match(await page.locator('.fitness-week-parts').innerText(),/背部/);
    await page.keyboard.press('Escape');
    await page.evaluate(()=>{foodDay='2026-12-02';renderFoodDiary();});
    if(await foldedTraining.isVisible())await foldedTraining.click();
    await action('fitness-week').click();
    assert.match(await page.locator('#modal > .sub').first().innerText(),/2026-11-26 – 2026-12-02/);
    assert.match(await page.locator('#modal').innerText(),/这 7 天还没有运动记录/);
    await page.keyboard.press('Escape');
    await page.evaluate(()=>{foodDay='';renderFoodDiary();});
    await page.locator('.quick-tools summary').click();
    await page.locator('label.header-chinese-switch').click();
    await page.waitForFunction(()=>document.documentElement.lang==='en');
    assert.equal(await page.locator('html').getAttribute('lang'),'en');
    assert.equal(await page.locator('#toast.show').count(),0);
    assert.equal(await page.locator('h1').innerText(),'Food diary');
    await page.locator('[data-action=fitness-view][data-value=energy]').click();
    assert.match(await page.locator('.fitness-balance').innerText(),/Estimated daily burn/);
    assert.doesNotMatch(await page.locator('#main').innerText(),/\p{Script=Han}/u);
    if(process.env.KOTOBLOOM_QA_OUT){
      await page.locator('#header .quick-tools').evaluate(sheet=>sheet.open=false);
      await page.evaluate(()=>window.scrollTo(0,0));
      await page.screenshot({path:path.join(process.env.KOTOBLOOM_QA_OUT,'fitness-phone-en.png'),animations:'disabled'});
    }
    const japanese=page.locator('#header [data-action=lang][data-value=ja]');
    assert.equal(await japanese.isVisible(),false,'Food hides study language controls');
    await show('home');
    await japanese.click();
    await show('food-diary');
    assert.equal(await page.locator('html').getAttribute('lang'),'ja');
    assert.equal(await page.locator('h1').innerText(),'食事記録');
    if(process.env.KOTOBLOOM_QA_OUT){
      await page.evaluate(()=>{state.theme='dark';applyAppearance();renderFoodDiary();});
      await page.evaluate(()=>window.scrollTo(0,0));
      await page.screenshot({path:path.join(process.env.KOTOBLOOM_QA_OUT,'fitness-phone-ja-dark.png'),animations:'disabled'});
      await page.setViewportSize({width:1200,height:840});
      await page.evaluate(()=>window.scrollTo(0,0));
      await page.screenshot({path:path.join(process.env.KOTOBLOOM_QA_OUT,'fitness-tablet-ja.png'),animations:'disabled'});
      await page.setViewportSize({width:390,height:844});
    }
    await page.reload();
    await show('food-diary');
    assert.equal(await page.locator('h1').innerText(),'食事記録');
    assert.equal(await page.evaluate(()=>state.foodDiary.workouts.length),3);
    if(!await page.locator('.fitness-log').evaluate(node=>node.open))await page.locator('.fitness-log summary').click();
    await action('fitness-edit').click();
    await page.locator('.fitness-edit-delete summary').click();
    await action('fitness-remove').click();
    await page.locator('#confirm-action').click();
    assert.equal(await page.evaluate(()=>state.foodDiary.workouts.length),2);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log('PASS activity catalogue, personalized estimates, layouts, goals, workout presets, timer, weekly view, backup and three languages');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
