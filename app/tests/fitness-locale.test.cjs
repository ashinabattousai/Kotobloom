'use strict';

const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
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
const daily=Fitness.summary(profile,[workout]);
near(daily.total,baseline.routine+Fitness.burn(workout));
near(daily.macro.protein*4+daily.macro.fat*9+daily.macro.carbs*4,daily.total);
const backup=Core.validateImport({...Core.emptyLearning(),foodDiary:{profiles:{'2026-11-25':profile},
  workouts:[{...workout,id:'workout-1',day:'2026-11-25'},{...workout,id:'invalid',day:'2026-11-31'}]}});
assert.equal(backup.foodDiary.workouts.length,1);
assert.deepEqual(Fitness.effective(backup.foodDiary.profiles,'2026-11-25'),profile);
assert.equal(Fitness.effective(backup.foodDiary.profiles,'2026-11-24'),null);

(async()=>{
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.clock.setFixedTime(new Date(2026,10,25,12));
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
    const expected=Fitness.summary(profile,[workout,{...workout,kind:'cable',minutes:20}]);
    assert.equal(await page.evaluate(()=>Math.round(fitnessForDay(foodDate()).total)),Math.round(expected.total));
    await page.locator('.quick-tools summary').click();
    await page.locator('label.header-chinese-switch').click();
    assert.equal(await page.locator('html').getAttribute('lang'),'en');
    assert.equal(await page.locator('#toast.show').count(),0);
    assert.equal(await page.locator('h1').innerText(),'Food diary');
    assert.match(await page.locator('.fitness-balance').innerText(),/Estimated daily burn/);
    assert.doesNotMatch(await page.locator('#main').innerText(),/\p{Script=Han}/u);
    if(process.env.KOTOBLOOM_QA_OUT){
      await page.locator('#header .quick-tools').evaluate(sheet=>sheet.open=false);
      await page.evaluate(()=>window.scrollTo(0,0));
      await page.screenshot({path:path.join(process.env.KOTOBLOOM_QA_OUT,'fitness-phone-en.png'),animations:'disabled'});
    }
    await page.locator('#header [data-action=lang][data-value=ja]').click();
    assert.equal(await page.locator('html').getAttribute('lang'),'ja');
    assert.equal(await page.locator('h1').innerText(),'食事記録');
    if(process.env.KOTOBLOOM_QA_OUT){
      await page.setViewportSize({width:1200,height:840});
      await page.evaluate(()=>window.scrollTo(0,0));
      await page.screenshot({path:path.join(process.env.KOTOBLOOM_QA_OUT,'fitness-tablet-ja.png'),animations:'disabled'});
      await page.setViewportSize({width:390,height:844});
    }
    await page.reload();
    await show('food-diary');
    assert.equal(await page.locator('h1').innerText(),'食事記録');
    assert.equal(await page.evaluate(()=>state.foodDiary.workouts.length),2);
    await page.locator('.fitness-log summary').click();
    await action('fitness-edit').click();
    await action('fitness-remove').click();
    await page.locator('#confirm-action').click();
    assert.equal(await page.evaluate(()=>state.foodDiary.workouts.length),1);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log('PASS: two workouts, daily burn and macros, migrated backup, localized food diary and edit/delete');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
