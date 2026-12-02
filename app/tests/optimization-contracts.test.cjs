'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const Diary = require('../assets/food-diary.js');
const Fitness = require('../assets/fitness.js');
const FoodOnline = require('../assets/food-online.js');
const Cycles = require('../assets/cycle-plans.js');
const Core = require('../assets/core.js');

const assets = path.join(__dirname,'../assets');
const read = name => fs.readFileSync(path.join(assets,name),'utf8');

test('official food catalogs are complete, individually attributable and searchable', () => {
  const curated = vm.runInNewContext(read('food-catalog.js')+'\nFOOD_CATALOG');
  const context = vm.createContext({window:{}});
  for (const file of ['food-catalog-extra.js','food-tw-fda-data.js','food-usda-data.js'])
    vm.runInContext(read(file),context);
  const {FOOD_CATALOG_EXTRA, TW_FDA_FOODS, USDA_FOODS}=context.window;
  assert.equal(curated.length+FOOD_CATALOG_EXTRA.length,2538);
  assert.equal(TW_FDA_FOODS.length,2213);
  assert.equal(USDA_FOODS.length,1416);
  const catalog=[...curated,...FOOD_CATALOG_EXTRA,...TW_FDA_FOODS,...USDA_FOODS];
  assert.equal(new Set(catalog.map(food=>food.id)).size,catalog.length);
  assert.ok(catalog.every(food=>Diary.cleanFood(food)?.provenance?.license));
  assert.equal(Diary.search(catalog,'雞蛋')[0].id,'mext-12005');
  assert.equal(Diary.search(catalog,'mantou')[0].source,'tfda');
  assert.ok(Diary.search(catalog,'avocado').some(food=>food.source==='usda'));
  assert.ok(Diary.search(catalog,'アマランサス').some(food=>food.id==='mext-01001'));
  const queries=require('./fixtures/food-search-gold.json');
  const misses=queries.filter(([query,id])=>!Diary.search(catalog,query).slice(0,5).some(food=>food.id===id));
  console.log('Food Top 5:',queries.length-misses.length,'/',queries.length);
  assert.ok(queries.length>=200 && misses.length<=queries.length*.05,JSON.stringify(misses));
  const rich=catalog.find(food=>food.traceNutrients?.length);
  assert.ok(Diary.cleanFood(rich).traceNutrients.every(key=>rich[key]===0));
  const clean=Diary.cleanFood({...curated[0],kcal:null});
  assert.equal(Diary.cleanFood(clean).foodId,'mext:12005');
  assert.equal(Diary.cleanFood(clean).kcal,null);
});

test('recipes propagate missing nutrients and USDA branded values keep their stated serving', () => {
  const egg={id:'mext-12005',zh:'egg',source:'mext',basis:'100g',kcal:134,fiber:0};
  const unknown={id:'custom-food-unknown',zh:'unknown',basis:'100g',kcal:null,fiber:2};
  const recipe=Diary.estimateRecipe({id:'custom-food-recipe',name:'fixture',weight:100,
    ingredients:[{food:egg,amount:50},{food:unknown,amount:50}]});
  assert.equal(recipe.source,'recipe');
  assert.equal(recipe.kcal,null);
  assert.equal(recipe.fiber,1);
  assert.equal(Diary.estimateRecipe({id:'custom-food-none',name:'x',weight:0,ingredients:[{food:egg,amount:1}]}),null);
  const {matches:[{food}]}=FoodOnline.results('usda',{foods:[{fdcId:123,dataType:'Branded',description:'Fixture',
    servingSize:30,servingSizeUnit:'g',labelNutrients:{calories:{value:80},sodium:{value:40}}}]});
  assert.equal(food.basis,'serving');
  assert.equal(food.kcal,80);
  assert.equal(food.sodiumMg,40);
  assert.equal(Diary.cleanFood(food).provider,'usda-branded');
  assert.equal(new URL(FoodOnline.requestUrl('usda','egg',1,{demoKey:false})).searchParams.has('api_key'),false);
});

test('estimate snapshots preserve model information and legacy workouts are readable', () => {
  const profile={kg:63,cm:170,age:30,sex:'male',activity:0,split:[20,30,50]};
  const cycle={version:2,kind:'outdoor_bike',distance:7.6,minutes:30,effort:'moderate',weight:63};
  const snapshot=Fitness.snapshot(cycle,profile);
  assert.equal(snapshot.version,3);
  assert.equal(snapshot.method,'speed-interp');
  assert.equal(snapshot.restingBasis,'profile-mifflin');
  assert.equal(snapshot.inputs.distance,7.6);
  const restored=Fitness.exercise({...cycle,snapshot});
  assert.deepEqual(Fitness.snapshot(restored,{...profile,kg:90}),snapshot);
  assert.equal(Fitness.exercise({...cycle,minutes:2}),null);
  assert.ok(Fitness.exercise({...cycle,minutes:2},{historical:true}));
  const outside=Fitness.snapshot({...cycle,distance:25},profile);
  assert.equal(outside.status,'out-of-model');
  assert.equal(outside.net,null);
  assert.deepEqual(Fitness.exercise({...cycle,distance:25,snapshot:outside}).snapshot,outside);
});

test('cycle trend requires multiple days and preserves device-specific body fat measurements', () => {
  const profiles={};
  for(const [day,kg] of [['01',63],['03',64],['05',63],['09',62],['11',62],['13',62]])
    profiles['2026-11-'+day]={kg,bodyFat:20,bodyFatMethod:'Fixture method'};
  const plan={startDate:'2026-11-01',endDate:'2026-11-16',timeZone:'Asia/Tokyo'};
  assert.deepEqual(Cycles.trends(plan,profiles,'2026-11-06').weights,[]);
  const trend=Cycles.trends(plan,profiles,'2026-11-16');
  assert.ok(trend.weights[0].average>trend.weights.at(-1).average);
  assert.equal(trend.composition.length,2);
  assert.equal(trend.method,'Fixture method');
  const scene=Core.validateImport({...Core.emptyLearning(),localGames:[{
    id:'local-fixture',name:'Fixture',platform:'PC',steamAppId:42
  }]});
  assert.equal(scene.localGames[0].steamAppId,42);
});

test('forward migration backs up the old state and avoids racing another save', async () => {
  const migration=vm.runInNewContext(read('migrations.js')+'\nMigrations');
  const before={...Core.emptyLearning(),foodDiary:{goal:1800}};
  const after=Core.validateImport(before);
  const raw=JSON.stringify(before);
  let current=raw;
  const calls=[];
  const input={raw,before,after,read:()=>current,backup:async(value,id)=>calls.push([value,id]),
    write:state=>{current=JSON.stringify(state);return true;}};
  assert.equal(await migration.persist(input),true);
  assert.equal(calls[0][0],raw);
  assert.match(calls[0][1],/food-goal-by-date/);
  assert.equal(await migration.persist(input),false);
  current=raw;
  assert.equal(await migration.persist({...input,backup:async()=>{current='newer write';}}),false);
  assert.equal(current,'newer write');
});
