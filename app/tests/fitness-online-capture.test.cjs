'use strict';

const assert=require('node:assert/strict');
const path=require('node:path');
const {test}=require('node:test');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const Fitness=require('../assets/fitness.js');

test('moving time determines speed while paused time contributes only resting activity',()=>{
 const data={version:2,kind:'outdoor_bike',effort:'moderate',weight:64,minutes:60,activeMinutes:30,distance:7.6};
 assert.equal(Fitness.validity(data).status,'ok');
 assert.equal(Fitness.paceOf(data),30/7.6);
 assert.ok(Math.abs(Fitness.estimate(data,null).net-110.88)<1e-8);
 const run={...data,kind:'run',distance:5,pace:6};
 assert.equal(Fitness.exercise(run).pace,6);
 assert.equal(Fitness.validity(run).status,'ok');
 assert.equal(Fitness.exercise({...run,activeMinutes:0}),null);
});

test('quick capture looks up unknown records, preserves unmatched entries and fits the tablet ledger',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:1120,height:830}});
  const calls=[],errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.exposeFunction('lookupFixture',(kind,request)=>{
   calls.push([kind,request]);
   if(kind==='activity')return {html:'<table><tr><td>15205</td><td>10.5</td><td>Floorball</td></tr></table>'};
   if(request.includes('/api/v2/product/9900012345678'))return {data:{product:{code:'9900012345678',
    product_name_zh:'测试谷物棒',product_quantity_unit:'g',nutriments:{'energy-kcal_100g':399}}}};
   if(request.includes('api.nal.usda.gov'))return {data:{foods:[
    {fdcId:168874,description:'Teff, uncooked',dataType:'SR Legacy',foodNutrients:[{nutrientId:1008,unitName:'KCAL',value:367}]},
    {fdcId:168875,description:'Teff, cooked',dataType:'SR Legacy',foodNutrients:[{nutrientId:1008,unitName:'KCAL',value:101}]}
   ]}};
   return {status:503};
  });
  await page.addInitScript(()=>{
   window.Android={loadSettings:()=>'{ "providers": [] }',stopSpeech(){},setTheme(){},musicCommand(){},
    searchFood(token,url){lookupFixture('food',url).then(value=>NativeEvent('foodOnline',{token,...value}));},
    searchActivityReference(token,group){lookupFixture('activity',group).then(value=>NativeEvent('activityReference',{token,...value}));}
   };
  });
  await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  await page.evaluate(()=>nav('food-diary'));
  await page.getByRole('button',{name:'AI 速记',exact:true}).click();
  const note='午餐125克埃塞俄比亚苔麸生粒、35克测试谷物棒条码9900012345678、1碗自创混搭；体重72kg，打地板球40分钟实打30分钟。';
  await page.locator('#fit-capture-note').fill(note);
  await page.evaluate(()=>{
   settings.providers=[{id:'fixture'}];
   settings.active='fixture';
   api=(messages,callback)=>{window.deliver=callback;return true;};
  });
  await page.locator('#fit-capture-form [type=submit]').click();
  await page.waitForFunction(()=>typeof window.deliver==='function');
  await page.evaluate(data=>window.deliver({text:JSON.stringify(data)}),{
   foods:[
    {name:'埃塞俄比亚苔麸生粒',meal:'lunch',amount:0.125,unit:'kg',foodLookup:'Teff, uncooked',evidence:'125克埃塞俄比亚苔麸生粒'},
    {name:'测试谷物棒',meal:'lunch',amount:35,unit:'g',packaged:true,barcode:'9900012345678',evidence:'35克测试谷物棒条码9900012345678'},
    {name:'自创混搭',meal:'lunch',amount:1,unit:'碗',evidence:'1碗自创混搭'}
   ],
   workouts:[{kind:'other',movement:'地板球',minutes:40,activeMinutes:30,bodyWeight:72,
    activityLookup:'Floorball',activityGroup:'sports',evidence:'体重72kg，打地板球40分钟实打30分钟'}]
  });
  await page.waitForFunction(()=>state.foodDiary.entries.length===3);
  const results=await page.evaluate(()=>({
   sources:state.foodDiary.entries.map(row=>row.food.source),
   values:state.foodDiary.entries.map(row=>FoodDiary.nutrition(row).kcal),
   workout:state.foodDiary.workouts[0]
  }));
  assert.deepEqual(results.sources,['usda','off','manual']);
  assert.equal(results.values[0],458.75);
  assert.ok(Math.abs(results.values[1]-139.65)<1e-8);
  assert.equal(results.values[2],null);
  assert.deepEqual(results.workout.snapshot.compendiumCodes,['15205']);
  assert.equal(results.workout.activityReference.met,10.5);
  assert.ok(Math.abs(results.workout.snapshot.net-362.88)<1e-8);
  assert.deepEqual(calls.filter(([kind])=>kind==='activity'),[['activity','sports']]);
  await page.reload();
  await page.waitForFunction(()=>typeof state!=='undefined');
  assert.equal(await page.evaluate(()=>state.foodDiary.workouts[0].activityReference.code),'15205');
  await page.evaluate(async()=>{
   await nav('food-diary');
   const first=state.foodDiary.entries[0];
   updateFoodDiary({...state.foodDiary,entries:Array.from({length:32},(_,i)=>({...first,id:'entry-tablet-'+i}))});
   renderFoodDiary();
  });
  const positions=()=>page.locator('.food-meal-entries > li').evaluateAll(rows=>rows.slice(0,3).map(row=>{
   const {x,y,width}=row.getBoundingClientRect();
   return {x,y,width};
  }));
  const [a,b,c]=await positions();
  assert.ok(b.x>a.x&&a.y===b.y&&c.y>a.y);
  await page.setViewportSize({width:390,height:820});
  const [d,e]=await positions();
  assert.ok(d.x===e.x&&e.y>d.y&&d.width<390);
  await page.evaluate(()=>{
   nav('settings');
   updateLearning({theme:'dark'});
   applyAppearance();
   dialog('<h2>主题检查</h2><label for="surface-option">示例</label><select id="surface-option"><option>当前</option><option>其他</option></select>');
  });
  await page.locator('#modal .choice-trigger').click();
  const colors=await page.evaluate(()=>{
   const color=selector=>getComputedStyle(document.querySelector(selector)).backgroundColor;
   return [color('#modal'),color('#choice-sheet'),document.body.dataset.theme];
  });
  assert.equal(colors[0],colors[1]);
  assert.equal(colors[2],'dark');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
