'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium}=require('playwright');
const CyclePlans=require('../assets/cycle-plans.js');
const Fitness=require('../assets/fitness.js');
const FoodDiary=require('../assets/food-diary.js');

test('calendar-day arithmetic and incomplete intake',()=>{
  assert.equal(CyclePlans.daysInclusive('2028-02-28','2028-03-01'),3);
  assert.equal(CyclePlans.daysInclusive('2027-02-28','2027-03-01'),2);
  assert.equal(CyclePlans.daysInclusive('2026-03-07','2026-03-09'),3);
  assert.equal(CyclePlans.today('Asia/Tokyo',new Date('2028-02-28T17:00:00Z')),'2028-02-29');
  const raw={id:'cycle-fixture',title:'周期',startDate:'2028-02-28',endDate:'2028-03-03',
    goal:'maintain',status:'active',timeZone:'Asia/Tokyo',energyMode:'tdee',pauses:[{from:'2028-03-01',to:'2028-03-01'}],
    overrides:{'2028-02-28':{kcal:1600}},completedDays:['2028-02-28','2028-02-29']};
  assert.equal(CyclePlans.clean({...raw,endDate:'2028-02-27'}),null);
  const plan=CyclePlans.clean(raw);
  const profile={kg:63,cm:170,age:30,sex:'male',activity:0,split:[20,30,50]};
  const diary={...FoodDiary.empty(),profiles:{'2028-02-28':profile},
    entries:[{day:'2028-02-28',meal:'breakfast',food:{kcal:500,basis:'serving'},amount:1},
      {day:'2028-02-29',meal:'dinner',food:{kcal:null,basis:'serving'},amount:1}],
    workouts:[{day:'2028-02-28',kind:'run',minutes:30,effort:'moderate',weight:63}]};
  const rows=CyclePlans.report(plan,diary,FoodDiary.totals,Fitness,'2028-03-02');
  assert.equal(rows[0].deviation,-1100);
  assert.equal(rows[0].burn,Fitness.base(profile).routine);
  assert.equal(rows[1].intake,null);
  assert.equal(rows[2].deferred,true);
  assert.equal(rows[3].complete,false);
  assert.equal(rows[4].deferred,true);
});

test('change, pause and resume an existing plan and restore after reload',async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
  try{
    const page=await browser.newPage({viewport:{width:390,height:820}});
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
    await page.evaluate(()=>nav('food-diary'));
    await page.locator('[data-action=food-cycle]').waitFor();
    await page.evaluate(()=>{
      const day=foodDate();
      updateFoodDiary({...state.foodDiary,cyclePlans:[CyclePlans.clean({id:'cycle-existing',title:'旧计划',
        startDate:day,endDate:day,goal:'custom',status:'active',energyMode:'routine-plus-training',
        timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone})]});
    });
    await page.locator('[data-action=food-cycle]').click();
    await page.locator('[data-energy-history]').click();
    await page.locator('[data-cycle-open]').click();
    await page.locator('#cycle-edit').click();
    await page.getByRole('textbox',{name:'名称'}).fill('日常周期');
    await page.locator('#cycle-plan-form [type=submit]').click();
    await page.getByRole('heading',{name:'日常周期'}).waitFor();
    await page.locator('details').filter({hasText:'每日实际与目标'}).locator('summary').click();
    await page.locator('[data-cycle-override]').click();
    await page.locator('#cycle-override [name=kcal]').fill('1800');
    await page.locator('#cycle-override [name=protein]').fill('95');
    await page.locator('#cycle-override [name=training]').selectOption('yes');
    await page.locator('#cycle-override .btn').first().click();
    assert.deepEqual(await page.evaluate(()=>Object.values(state.foodDiary.cyclePlans[0].overrides)[0]),
      {kcal:1800,protein:95,training:true});
    await page.locator('.cycle-chart svg').waitFor();
    assert.equal(await page.evaluate(()=>state.foodDiary.cyclePlans.length),1);
    await page.locator('#cycle-pause').click();
    assert.equal(await page.evaluate(()=>state.foodDiary.cyclePlans[0].status),'paused');
    await page.locator('#cycle-pause').click();
    assert.equal(await page.evaluate(()=>state.foodDiary.cyclePlans[0].status),'active');
    await page.reload();
    await page.evaluate(()=>nav('food-diary'));
    await page.locator('[data-action=food-cycle]').click();
    await page.locator('[data-energy-history]').click();
    await page.getByRole('button',{name:/日常周期/}).click();
    await page.getByRole('heading',{name:'日常周期'}).waitFor();
    assert.match(await page.locator('#modal').innerText(),/1 天数据不完整/);
  }finally{await browser.close();}
});

test('energy calendar compares matching days, handles reverse ranges and leaves the diary date alone',async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
  try{
    const page=await browser.newPage({viewport:{width:360,height:800}});
    page.setDefaultTimeout(4000);
    await page.clock.install({time:new Date(2026,11,22,12)});
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
    await page.evaluate(()=>nav('food-diary'));
    const open=page.locator('[data-action=food-cycle]');
    await open.waitFor();
    await page.evaluate(()=>{
      foodDay='2026-11-16';
      const entry=(day,meal,kcal)=>({day,meal,food:{kcal,basis:'serving'},amount:1});
      state.foodDiary.entries=[entry('2026-11-02','dinner',900),entry('2026-11-03','breakfast',650),
        entry('2026-11-03','dinner',510),entry('2026-11-04','breakfast',310),
        entry('2026-11-04','dinner',null),entry('2026-11-05','lunch',100),entry('2026-12-01','breakfast',1600),
        entry('2026-12-01','dinner',1500),entry('2026-12-02','dinner',400)];
      const profile={kg:63,cm:170,age:30,sex:'male',activity:0,split:[20,30,50]};
      state.foodDiary.profiles={'2026-11-03':profile,'2026-11-04':null,'2026-12-01':{...profile,energyMode:'tdee'}};
      state.foodDiary.workouts=['2026-11-03','2026-12-01'].map(day=>({day,kind:'run',minutes:30,effort:'moderate',weight:63}));
    });
    await open.click();
    const day=d=>page.locator('.food-calendar-day[data-calendar-day="'+d+'"]');
    await day('2026-11-03').click();
    assert.equal(await page.locator('#cycle-new').count(),0);
    await page.locator('[data-calendar-month="1"]').click();
    await day('2026-12-01').click();
    const summary=()=>page.evaluate(()=>energyRangeTotals('2026-11-03','2026-12-01'));
    const result=await summary();
    assert.equal(result.days,29);
    assert.equal(result.intake,4670);
    assert.equal(result.comparable,2);
    const expected=await page.evaluate(()=>fitnessForDay('2026-11-03').total+fitnessForDay('2026-12-01').total);
    assert.equal(result.burn,expected);
    assert.ok(Math.abs(result.difference-(expected-4260))<1e-6);
    assert.match(await page.locator('.energy-range-report').innerText(),/热量盈余/);
    await day('2026-12-01').click();
    await page.locator('[data-calendar-month="-1"]').click();
    await day('2026-11-03').click();
    assert.match(await page.locator('.energy-range-selection').innerText(),/29 天/);
    await day('2026-11-04').click();
    await day('2026-11-04').click();
    assert.equal(await page.locator('[data-energy=difference]').innerText(),'—');
    assert.equal(await page.locator('[data-energy=burn]').innerText(),'—');
    assert.equal(await page.evaluate(()=>foodDate()),'2026-11-16');
    assert.equal(await page.evaluate(()=>state.foodDiary.cyclePlans?.length||0),0);
  }finally{await browser.close();}
});
