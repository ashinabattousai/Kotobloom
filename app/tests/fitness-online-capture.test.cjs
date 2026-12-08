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

test('capture follows the calendar, retains clock times and tries other sources when needed',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:390,height:820},isMobile:true,hasTouch:true});
  const calls=[];
  await page.exposeFunction('dateLookupFixture',(kind,request)=>{
   calls.push([kind,request]);
   if(kind==='activity'){
    if(request==='sports')return {html:'<table><tr><td>15200</td><td>6.0</td><td>Fencing, general</td></tr></table>'};
    return {html:'<table><tr><td>02010</td><td>3</td><td>Exercise</td></tr></table>'};
   }
   if(request.includes('api.nal.usda.gov'))return {status:429};
   if(request.includes(encodeURIComponent('测试鲜莓饮')))return {data:{hits:[{code:'9900012345678',
    product_name_zh:'测试鲜莓饮',product_quantity_unit:'ml',nutriments:{'energy-kcal_100g':52}}]}};
   return {data:{hits:[]}};
  });
  await page.addInitScript(()=>{
   window.Android={loadSettings:()=>'{ "providers": [] }',stopSpeech(){},setTheme(){},musicCommand(){},
    searchFood(token,url){dateLookupFixture('food',url).then(value=>NativeEvent('foodOnline',{token,...value}));},
    searchActivityReference(token,group){dateLookupFixture('activity',group).then(value=>NativeEvent('activityReference',{token,...value}));}
   };
  });
  await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  await page.evaluate(async()=>{
   await nav('food-diary');
   settings.providers=[{id:'fixture'}];
   settings.active='fixture';
   api=(messages,callback)=>{window.capturePrompt=messages[0].content;window.deliver=callback;return true;};
  });
  const devtools=await page.context().newCDPSession(page);
  await devtools.send('Input.synthesizePinchGesture',{x:195,y:410,scaleFactor:1.6,gestureSourceType:'touch'});
  assert.equal(await page.evaluate(()=>visualViewport.scale),1);
  const [today,selected,yesterday]=await page.evaluate(()=>{
   const date=calendarDate(Core.day());
   date.setDate(date.getDate()-1);
   const previous=Core.day(date);
   date.setDate(date.getDate()-1);
   return [Core.day(),Core.day(date),previous];
  });
  await page.locator('#food-date').click();
  if(!await page.locator('[data-calendar-day="'+selected+'"]').count()){
   await page.locator('[data-calendar-month="-1"]').click();
  }
  await page.locator('[data-calendar-day="'+selected+'"]').click();
  const note='早上7点半吃两个鸡蛋，喝250毫升测试鲜莓饮。昨天晚上七点半击剑40分钟体重68kg。2026年12月2日 12:40吃了180克自制番茄蛋拌饭，吃了豆角。';
  await page.getByRole('button',{name:'AI 速记',exact:true}).click();
  assert.match(await page.locator('#fit-capture-form').innerText(),new RegExp(selected));
  await page.locator('#fit-capture-note').fill(note);
  await page.locator('#fit-capture-form [data-fit-preview]').click();
  await page.waitForFunction(()=>typeof window.deliver==='function');
  assert.match(await page.evaluate(()=>window.capturePrompt),new RegExp(today+'.*'+selected));
  await page.evaluate(data=>window.deliver({text:JSON.stringify(data)}),{
   foods:[
    {name:'鸡蛋',meal:'breakfast',amount:2,unit:'个',evidence:'两个鸡蛋'},
    {name:'测试鲜莓饮',meal:'breakfast',amount:250,unit:'mL',foodLookup:'Test berry beverage',evidence:'250毫升测试鲜莓饮'},
    {name:'自制番茄蛋拌饭',meal:'lunch',amount:180,unit:'g',foodLookup:'Homemade tomato and egg rice',
     recipe:{ingredients:[{name:'米饭',grams:80},{name:'鸡蛋',grams:15},{name:'食用油',grams:5}]},evidence:'180克自制番茄蛋拌饭'},
    {name:'豆角',amount:null,unit:null,evidence:'吃了豆角'}
   ],
   workouts:[{kind:'other',movement:'击剑',bodyWeight:68,activityGroup:'conditioning-exercise',
    activeMinutes:32,evidence:'击剑40分钟体重68kg'}]
  });
  await page.getByRole('heading',{name:'AI 速记预览'}).waitFor();
  assert.equal(await page.evaluate(()=>state.foodDiary.entries.length+state.foodDiary.workouts.length),0);
  await page.getByRole('button',{name:'确认记入'}).click();
  await page.waitForFunction(()=>state.foodDiary.entries.length===4);
  const [entries,workouts]=await page.evaluate(()=>[state.foodDiary.entries,state.foodDiary.workouts]);
  assert.deepEqual(entries.map(e=>e.day),[selected,selected,'2026-12-02','2026-12-02']);
  assert.deepEqual(entries.map(e=>e.time),['07:30','07:30','12:40','12:40']);
  assert.deepEqual(entries.map(e=>e.food.source),['mext','off','recipe','manual']);
  assert.equal(entries[1].food.kcal,52);
  assert.ok(entries[2].food.kcal>0);
  assert.ok(entries[2].food.estimatedNutrients.includes('kcal'));
  assert.equal(workouts[0].day,yesterday);
  assert.equal(workouts[0].time,'19:30');
  assert.equal(workouts[0].minutes,40);
  assert.equal(workouts[0].activityReference.code,'15200');
  assert.ok(calls.some(([kind,value])=>kind==='activity'&&value==='sports'));
  assert.ok(calls.some(([kind,value])=>kind==='food'&&value.includes('api.nal.usda.gov')));
  assert.ok(calls.some(([kind,value])=>kind==='food'&&value.includes('search.openfoodfacts.org')));
  await page.reload();
  await page.evaluate(async()=>{await nav('food-diary');foodDay='2026-12-02';renderFoodDiary();});
  assert.equal(await page.evaluate(()=>state.foodDiary.workouts[0].time),'19:30');
  assert.equal(await page.getByText('待补份量',{exact:true}).count(),1);
  await page.locator('.food-row').filter({hasText:'豆角'}).click();
  await page.locator('#food-correct-capture').click();
  await page.locator('#food-amount').fill('200');
  await page.getByRole('button',{name:'更新原记录'}).click();
  await page.waitForFunction(id=>state.foodDiary.entries.find(e=>e.id===id)?.amount===200,entries[3].id);
  const corrected=await page.evaluate(id=>state.foodDiary.entries.find(e=>e.id===id),entries[3].id);
  assert.equal(corrected.time,'12:40');
  assert.equal(corrected.amount,200);
  assert.equal(corrected.food.source,'cncdc');
  assert.ok(await page.evaluate(id=>FoodDiary.nutrition(state.foodDiary.entries.find(e=>e.id===id)).kcal,corrected.id)>65);
 }finally{await browser.close();}
});

test('capture keeps approximate counts out of calculations and resolves spoken gym shorthand',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const page=await browser.newPage();
  await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  const {workouts:results,entries}=await page.evaluate(async()=>{
   await nav('food-diary');
   await loadAssetScript('fitness-plans');
   await loadCaptureFoodCatalog();
   const gym={
    foods:[
     {name:'牛奶',meal:'breakfast',amount:1,unit:'袋',evidence:'牛奶一袋儿200ml'},
     {name:'煎豆腐',meal:'dinner',amount:80,unit:'g',evidence:'80g煎豆腐'},
     {name:'油',meal:'dinner',amount:12,unit:'g',evidence:'油12g'}
    ],
    workouts:[
     {kind:'stairs',movement:'爬楼机',minutes:12,level:3,steps:800,evidence:'爬楼机12分钟3档0.5速，爬了不到800节，忘了多少节'},
     {kind:'other',movement:'罗马椅负重拉',evidence:'罗马椅负重拉十五公斤'},
     {kind:'other',movement:'宽外宽外展',evidence:'宽外宽外展15个×30kg×4组'},
     {kind:'bike',movement:'骑行',distance:6,evidence:'骑行6公里'}
    ]
   };
   const note='3月8号，牛奶一袋儿200ml，牛奶再一袋儿200ml，晚餐80g煎豆腐、油12g。'+gym.workouts.map(item=>item.evidence).join('。');
   return captureBatch(JSON.stringify(gym),note,'2030-03-09',captureFoodCatalog(state.foodDiary),null,[],'2030-03-10');
  });
  assert.deepEqual(entries.map(row=>row.amount),[200,200,80,12]);
  assert.deepEqual(entries.map(row=>row.food.basis),['100ml','100ml','100g','100g']);
  assert.ok(entries.every(row=>row.food.kcal!=null));
  assert.ok(entries[2].food.estimatedNutrients.includes('kcal'));
  assert.deepEqual(results.map(row=>row.day),Array(4).fill('2030-03-08'));
  assert.deepEqual(results.map(row=>row.kind),['stairs','weights','weights','outdoor_bike']);
  assert.equal(results[0].steps,undefined);
  assert.equal(results[0].level,3);
  assert.equal(results[1].movementId,'roman-chair-back-extension');
  assert.equal(results[1].loadMode,'added');
  assert.equal(results[1].load,15);
  assert.equal(results[2].movementId,'machine-hip-abduction');
  assert.deepEqual([results[2].reps,results[2].load,results[2].sets],[15,30,4]);
  assert.equal(results[3].minutes,24);
  assert.equal(results[3].durationEstimate,'distance');
 }finally{await browser.close();}
});


test('quick capture reuses historical nutrition and corrects an unknown piece weight in place',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:390,height:740}});
  await page.addInitScript(()=>{
   window.Android={loadSettings:()=>'{"providers":[]}',stopSpeech(){},setTheme(){},
    searchFood(token){NativeEvent('foodOnline',{token,status:503});}};
  });
  await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  await page.evaluate(()=>nav('food-diary'));
  await page.getByRole('button',{name:'AI 速记',exact:true}).waitFor();
  await page.evaluate(()=>{
   const historical=FoodDiary.cleanFood({id:'custom-food-history-nutrition',source:'label',
     zh:'小素丸子',basis:'100g',kcal:300});
   const shell=FoodDiary.cleanFood({id:'custom-food-shell',source:'manual',zh:'小素丸子',basis:'100g'});
   updateFoodDiary({...state.foodDiary,foods:[shell],entries:[{id:'food-entry-history',day:'2026-01-03',
     meal:'lunch',amount:25,food:historical}]});
   settings.providers=[{id:'fixture'}];settings.active='fixture';
   api=(messages,callback)=>{window.deliverCapture=callback;return true;};
  });
  const note='午餐两个小素丸子。';
  const reply={workouts:[],foods:[{name:'小素丸子',meal:'lunch',amount:2,unit:'个',evidence:'两个小素丸子'}]};
  async function capture(text,data){
   await page.getByRole('button',{name:'AI 速记',exact:true}).click();
   await page.locator('#fit-capture-note').fill(text);
   await page.evaluate(()=>{window.deliverCapture=null;});
   await page.locator('#fit-capture-form [data-fit-preview]').click();
   await page.waitForFunction(()=>typeof window.deliverCapture==='function');
   await page.evaluate(data=>window.deliverCapture({text:JSON.stringify(data)}),data);
  }
  await capture(note,reply);
  await page.getByText('待补重量或容量',{exact:false}).first().waitFor();
  await page.locator('#fit-preview-save').click();
  await page.waitForFunction(()=>state.foodDiary.entries.length===2);
  const before=await page.evaluate(()=>state.foodDiary.entries.at(-1));
  assert.equal(before.food.kcal,null);
  assert.equal(before.foodStatus,'weight');
  await page.locator('[data-action=food-edit][data-value="'+before.id+'"]').click();
  await page.locator('#food-correct-capture').click();
  assert.equal(await page.locator('#food-amount').inputValue(),'');
  await page.locator('#food-amount').fill('50');
  await page.locator('#capture-portion-form [type=submit]').click();
  await page.waitForFunction(()=>state.foodDiary.entries.at(-1).food.kcal===300);
  const after=await page.evaluate(()=>({
   entry:state.foodDiary.entries.at(-1),count:state.foodDiary.entries.length,
   kcal:FoodDiary.nutrition(state.foodDiary.entries.at(-1)).kcal
  }));
  assert.equal(after.count,2);
  assert.equal(after.entry.id,before.id);
  assert.equal(after.entry.day,before.day);
  assert.equal(after.entry.foodEvidence,'两个小素丸子');
  assert.equal(after.kcal,150);
  await capture(note,reply);
  await page.getByRole('heading',{name:'可能已记过'}).waitFor();
  await page.locator('#fit-preview-back').click();
  assert.equal(await page.evaluate(()=>state.foodDiary.entries.length),2);
  await capture('晚餐50克小素丸子。',{workouts:[],foods:[{name:'小素丸子',meal:'dinner',amount:50,unit:'g',evidence:'50克小素丸子'}]});
  await page.locator('#fit-preview-save').waitFor();
  assert.match(await page.locator('#modal').innerText(),/150 kcal/);
 }finally{await browser.close();}
});
