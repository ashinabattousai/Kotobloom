'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const Fitness=require('../assets/fitness.js'),Core=require('../assets/core.js');
const {fitnessMoves,buildFitnessPlan}=require('../assets/fitness-plans.js');
const base={version:2,kind:'run',weight:70,minutes:30,effort:'light'};
assert.equal(new Set(fitnessMoves.map(x=>x.id)).size,fitnessMoves.length);
assert.ok(fitnessMoves.length>=250);
for(const area of [...Object.keys(Fitness.parts),'push','pull']){
  for(const equipment of ['bodyweight','dumbbell','gym']){
    for(const minutes of [10,20,25,30,45,60]){
      for(const effort of ['light','moderate','vigorous']){
        for(let variation=0;variation<5;variation++){
          const p=buildFitnessPlan(area,equipment,minutes,effort,variation);
          const schedule=p.moves.reduce((s,m)=>s+m.sets*m.activeSeconds+(m.sets-1)*m.rest,0);
          assert.ok(schedule+15*(p.moves.length-1)+Object.values(p.phases).reduce((a,b)=>a+b,0)*60<=minutes*60+0.1);
        }
      }
    }
  }
}
assert.equal(Fitness.estimate({...base,distance:5}).method,'speed');
assert.equal(Fitness.estimate({...base,manual:200,manualType:'total'}).net,163.25);
assert.equal(Fitness.estimate({...base,weight:null}).net,null);
const profileWeight={kg:63,cm:178,age:27,sex:'male',activity:0};
const missingWeight={...base,weight:null};
assert.equal(Fitness.estimate(missingWeight,profileWeight).net,Fitness.estimate({...base,weight:63},profileWeight).net);
assert.equal(Fitness.snapshot(missingWeight,profileWeight).inputs.weight,63);
assert.equal(missingWeight.weight,null);
assert.equal(Fitness.exercise({...base,kind:'weights',sets:1.5}),null);
assert.equal(Fitness.exercise({...base,kind:'weights',minutes:1,sets:5,rest:120}),null);
assert.ok(Fitness.exercise({...base,version:undefined,kind:'weights',sets:1.5}));
assert.ok(Fitness.burn({...base,kind:'badminton',activeMinutes:20})<Fitness.burn({...base,kind:'badminton',activeMinutes:30}));
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
  try{
    const p=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const enter=()=>p.locator('label[for="section-food-diary"]').click();
    const action=id=>p.locator('[data-action="'+id+'"]').first().click();
    const form=p.locator('#fitness-plan-form');
    const row=n=>form.locator('[data-row="'+n+'"]').first();
    await p.clock.install({time:new Date(2026,10,29,12)});
    await p.goto(pathToFileURL(process.env.KOTOBLOOM_TEST_INDEX||path.resolve(__dirname,'../assets/index.html')).href);
    const expandTraining=async()=>{
      await p.locator('.food-training-entry').evaluate(fold=>{
        if(!fold.open)fold.querySelector('summary').click();
      });
    };
    await enter();await expandTraining();await action('fitness-catalog');
    await p.locator('#move-query').fill('引体');
    assert.equal(await p.locator('[data-choose="pull-up"]').count(),1);
    await p.locator('#move-query').fill('chin-up');
    assert.equal(await p.locator('[data-choose="chin-up"]').count(),1);
    const defaults=await p.evaluate(()=>['machine-assisted-pull-up','weighted-pull-up','dead-hang'].map(id=>{
      const row=sessionMove(movementById.get(id)).rows[0];
      return [row.mode,row.unit];
    }));
    assert.deepEqual(defaults,[['assisted','reps'],['added','reps'],['body','seconds']]);
    await p.locator('#move-query').fill('wotui');
    const move='dumbbell-floor-press';
    await p.locator('[data-star="'+move+'"]').click();
    await p.locator('[data-choose="'+move+'"]').click();
    await form.locator('[name=weight]').fill('70');
    for(const [i,kg,count] of [[0,8,12],[1,12,10],[2,12,8]]){
      await row(i).locator('[name=kg]').fill(String(kg));
      await row(i).locator('[name=count]').fill(String(count));
      if(i===0){await row(i).locator('summary').click();await row(i).locator('[name=warm]').check();await row(i).locator('[name=seconds]').fill('20');}
      await row(i).locator('[data-set]').click();
    }
    await form.locator('[name=actualMinutes]').fill('0.1');
    assert.match(await form.locator('output').innerText(),/实测分段已经超过总时长/);
    assert.equal(await form.locator('[type=submit]').isDisabled(),true);
    await form.locator('[name=actualMinutes]').fill('');
    await p.keyboard.press('Escape');await p.reload();await enter();await expandTraining();
    await p.getByRole('button',{name:'继续训练'}).click();
    await form.waitFor();
    assert.equal(await form.locator('[data-set][aria-pressed=true]').count(),3);
    assert.match(await form.locator('[data-session=clock]').innerText(),/继续计时/);
    await p.clock.fastForward(5*60000);
    await form.locator('[data-session=clock]').click();
    await p.clock.fastForward(38*60000);
    if(process.env.KOTOBLOOM_QA_OUT){
      for(const w of [390,1000]){
        await p.setViewportSize({width:w,height:800});
        await p.locator('#modal').evaluate(d=>d.scrollTop=0);
        await p.screenshot({path:path.join(process.env.KOTOBLOOM_QA_OUT,'studio-'+w+'.png')});
      }
    }
    for(const width of [320,390,800,1200]){
      await p.setViewportSize({width,height:844});
      assert.ok(await p.locator('#modal').evaluate(d=>d.scrollWidth<=d.clientWidth+1),String(width));
    }
    await form.locator('[type=submit]').click();
    const data=await p.evaluate(()=>structuredClone(state.foodDiary));
    assert.equal(data.workouts.length,1);
    const [record]=data.workouts;
    assert.ok(record.minutes>=38&&record.minutes<39);
    assert.ok(record.pausedSeconds>=300&&record.pausedSeconds<310);
    assert.equal(Fitness.volume(record.setLog),432);
    assert.equal(Fitness.volume(record.setLog,true),624);
    assert.equal(record.snapshot.method,'plan');
    assert.deepEqual(Core.validateImport({...Core.emptyLearning(),foodDiary:data}).foodDiary.workouts[0],record);
    await action('fitness-edit');
    const hist=p.locator('#fitness-history');
    await hist.locator('[name=includeWarm]').check();
    assert.match(await hist.locator('output').innerText(),/624/);
    await hist.locator('[name=includeWarm]').uncheck();
    await hist.locator('[name=minutes]').fill('0.1');
    assert.match(await hist.locator('output').innerText(),/实测分段已经超过总时长/);
    await hist.locator('[name=minutes]').fill(String(record.minutes));
    await p.evaluate(()=>{
      const day=state.foodDiary.workouts[0].day;
      state.foodDiary.profiles[day]={age:36,kg:90,cm:180,sex:'male',activity:0,split:[25,30,45]};
    });
    await hist.locator('[type=submit]').click();
    assert.deepEqual(await p.evaluate(()=>state.foodDiary.workouts[0].snapshot),record.snapshot);
    await action('fitness-edit');
    await hist.locator('[data-row="2"] [name=count]').fill('9');
    assert.match(await hist.locator('output').innerText(),/456/);
    await hist.locator('[name=templateName]').fill('周日卧推');await hist.locator('[data-template-save]').click();
    await hist.locator('[type=submit]').click();
    const updated=await p.evaluate(()=>structuredClone(state.foodDiary));
    assert.equal(updated.workouts.length,1);assert.equal(updated.workouts[0].id,record.id);
    assert.equal(updated.workouts[0].setLog[2].count,9);
    assert.deepEqual(Core.validateImport({...Core.emptyLearning(),foodDiary:updated}).foodDiary.workoutTemplates,updated.workoutTemplates);
    assert.ok(updated.favoriteMoves.includes(move));
    await p.evaluate(()=>{state.foodDiary.profiles={};renderFoodDiary();});
    await action('fitness-add');
    const quick=p.locator('#fitness-workout');
    await quick.locator('[name=weight]').fill('70');await quick.locator('[name=minutes]').fill('30');
    await quick.locator('[name=distance]').fill('5');await quick.locator('[name=effort]').selectOption('vigorous');
    assert.match(await quick.locator('output').innerText(),/305 kcal[\s\S]*强度仅记录体感/);
    await quick.locator('[name=distance]').fill('');assert.match(await quick.locator('output').innerText(),/349 kcal/);
    await p.keyboard.press('Escape');
    await action('fitness-add');
    const search=quick.locator('#quick-workout-search');
    await search.fill('髋外展');
    await quick.locator('[data-workout-kind=machine-hip-abduction]').click();
    assert.equal(await quick.locator('[name=movement]').inputValue(),'器械髋外展');
    await quick.locator('[name=sets]').fill('3');
    await quick.locator('[name=reps]').fill('12');
    await quick.locator('[type=submit]').click();
    await p.locator('.fitness-log [data-action=fitness-edit]').last().click();
    assert.equal(await search.isVisible(),false);
    await quick.locator('.fitness-edit-activity > summary').click();
    await search.fill('臀推');
    await quick.locator('[data-workout-kind=barbell-hip-thrust]').click();
    assert.equal(await search.isVisible(),false);
    assert.equal(await quick.locator('[name=movement]').inputValue(),'杠铃臀推');
    await quick.locator('[name=sets]').fill('3');
    await quick.locator('[name=reps]').fill('12');
    await quick.locator('[type=submit]').click();
    const relabelled=await p.evaluate(()=>state.foodDiary.workouts.at(-1));
    assert.equal(relabelled.movementId,'barbell-hip-thrust');
    assert.equal(relabelled.minutes,4.1);
    assert.equal(relabelled.durationEstimate,'sets');
    assert.equal(relabelled.reps,12);
    await p.locator('.fitness-log [data-action=fitness-edit]').last().click();
    await quick.locator('[name=minutes]').fill('6');
    await quick.locator('[type=submit]').click();
    const corrected=await p.evaluate(()=>state.foodDiary.workouts.at(-1));
    assert.equal(corrected.minutes,6);
    assert.equal(corrected.durationEstimate,undefined);
    await p.locator('.fitness-log [data-action=fitness-edit]').first().click();
    await hist.locator('[data-history-move]').first().click();
    await p.locator('#move-query').fill('kuanwaizhan');
    await p.locator('[data-choose=machine-hip-abduction]').click();
    await hist.locator('[type=submit]').click();
    assert.equal(await p.evaluate(()=>state.foodDiary.workouts[0].setLog[0].moveId),'machine-hip-abduction');
    assert.equal(await p.evaluate(()=>state.foodDiary.workouts[0].setLog[2].count),9);
    assert.deepEqual(errors,[]);
    console.log('PASS: 2700 schedules, catalogue, source selection, search, favourites, per-set load, draft reload, pause/resume, overtime, backup, history edit and template.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
