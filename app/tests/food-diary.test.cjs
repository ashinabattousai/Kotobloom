'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const Core = require('../assets/core.js');
const Diary = require('../assets/food-diary.js');
const assets = path.join(__dirname,'../assets');
const catalog = vm.runInNewContext(fs.readFileSync(path.join(assets,'food-catalog.js'),'utf8')+'\nFOOD_CATALOG');
const firstMatch = q => Diary.search(catalog,q)[0];
assert.equal(catalog.length,46);
for (const query of ['鸡蛋','雞蛋','egg','ＥＧＧ','卵','たまご','タマゴ','ゆで卵']) assert.equal(firstMatch(query).id,'mext-12005');
assert.equal(firstMatch('生鸡蛋').id,'mext-12004');
assert.equal(firstMatch('白飯').id,'mext-01088');
assert.equal(firstMatch('飯糰').id,'mext-01111');
assert.equal(Diary.search(catalog,'unlisted ingredient').length,0);
assert.equal(catalog.every(food=>Diary.cleanFood(food)),true);
assert.equal(Diary.validDate('2026-02-29'),false);
assert.equal(Diary.validDate('2024-02-29'),true);
assert.equal(Diary.nutrition({food:firstMatch('鸡蛋'),amount:75}).kcal,100.5);
const incomplete=Diary.cleanFood({...firstMatch('鸡蛋'),kcal:null,sodiumMg:100,fiber:0});
assert.equal(incomplete.kcal,null);
const incompleteTotals=Diary.totals([{food:incomplete,amount:50}]);
assert.ok(incompleteTotals.missing.has('kcal'));
assert.equal(incompleteTotals.values.sodiumMg,50);
assert.equal(incompleteTotals.values.fiber,0);
const legacy = {version:1,lang:'ja',custom:[],progress:{keep:{due:1,step:0,reviews:1}}};
assert.deepEqual(Core.validateImport(legacy).foodDiary,Diary.empty());
const historical=Diary.validate({goal:1900},'2026-11-23');
assert.equal(Diary.goalOn(historical,'2026-11-22'),null);
assert.equal(Diary.goalOn(historical,'2026-11-23'),1900);
historical.goals['2026-11-25']=2100;
historical.goals['2026-11-27']=null;
assert.equal(Diary.goalOn(historical,'2026-11-24'),1900);
assert.equal(Diary.goalOn(historical,'2026-11-26'),2100);
assert.equal(Diary.goalOn(historical,'2026-11-27'),null);
const label = Diary.cleanFood({id:'custom-food-1',zh:'鲑鱼饭团',ja:'鮭おにぎり',en:'Salmon rice ball',basis:'serving',unit:'个',source:'label',kcal:180,protein:null,fat:0});
assert.equal(Diary.nutrition({food:label,amount:1.5}).kcal,270);
assert.equal(Diary.nutrition({food:label,amount:1.5}).fat,0);
assert.equal(Diary.nutrition({food:label,amount:1.5}).protein,null);
assert.ok(Math.abs(Diary.energyKcal(1046,'kJ')-250)<1e-8);
assert.deepEqual(Core.validateImport({...legacy,foodDiary:{entries:[{id:'broken',day:'2026-11-21',meal:'snack',amount:Infinity,food:label}],goal:'1800'}}).foodDiary,Diary.empty());

(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
  try {
    const page = await browser.newPage({viewport:{width:390,height:800}});
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    await page.clock.setFixedTime(new Date(2026,10,21,10));
    await page.goto(pathToFileURL(path.join(assets,'index.html')).href);
    await page.context().setOffline(true);
    const click = (action,value)=>page.locator('[data-action="'+action+'"]'+(value?'[data-value="'+value+'"]':'')).first().click();
    const open = ()=>click('nav','food-diary');
    const kcal = ()=>page.locator('#food-kcal').innerText();
    const fill = (id,value)=>page.locator('#'+id).fill(value);
    const submit = name=>page.getByRole('button',{name,exact:true}).click();
    const backup = ()=>page.evaluate(()=>JSON.parse(localStorage.getItem('kotobloom.learning')));
    const screenshot = async name=>{
      if(process.env.KOTOBLOOM_QA_OUT){await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:path.join(process.env.KOTOBLOOM_QA_OUT,name+'.png'),animations:'disabled',style:'#toast{visibility:hidden}'});}
    };
    assert.equal(await page.evaluate(()=>typeof renderFoodDiary),'undefined');
    await open();
    const day = await page.locator('#food-date').getAttribute('value');
    assert.equal(await kcal(),'0');
    assert.equal(await page.evaluate(()=>typeof FOOD_CATALOG),'undefined');
    await click('food-add','breakfast');
    for(const [query,id] of [['土豆丝','recipe-cn-sour-potato'],['猪瘦肉','nhc-pork-lean'],['番茄炒蛋','recipe-cn-tomato-egg'],['青椒肉丝','recipe-cn-pepper-pork']]){
      await fill('food-find',query);
      assert.equal(await page.locator('#food-results [data-action=food-select]').first().getAttribute('data-value'),id);
    }
    await fill('food-find','土豆丝');
    await click('food-adjust-recipe','recipe-cn-sour-potato');
    assert.equal(await page.locator('#recipe-yield').inputValue(),'305');
    const estimate=await page.locator('#recipe-preview').innerText();
    const oil=page.getByRole('spinbutton',{name:'食用油（克）'});
    await oil.fill('20');
    assert.notEqual(await page.locator('#recipe-preview').innerText(),estimate);
    await page.locator('#recipe-back').click();
    for (const q of ['鸡蛋','egg','たまご','雞蛋','ＥＧＧ']){
      await fill('food-find',q);
      assert.equal(await page.locator('#food-results [data-action=food-select]').first().getAttribute('data-value'),'mext-12005');
    }
    await fill('food-find','鸡蛋');
    await screenshot('food-search-phone');
    await click('food-select','mext-12005');
    await fill('food-amount','75');
    assert.match(await page.locator('#food-estimate').innerText(),/100.5 kcal/);
    await submit('保存记录');
    assert.equal(await kcal(),'100.5');
    await click('food-edit');
    await fill('food-amount','100');
    await submit('保存记录');
    assert.equal(await kcal(),'134');

    await click('food-add','breakfast');
    await fill('food-find','鲑鱼饭团');
    assert.match(await page.locator('#food-results').innerText(),/没有搜到/);
    await click('food-manual');
    await fill('food-manual-ja','鮭おにぎり');
    await fill('food-manual-en','Salmon rice ball');
    await fill('food-manual-unit','个');
    await fill('food-manual-kcal','180');
    await fill('food-amount','1.5');
    assert.match(await page.locator('#food-estimate').innerText(),/270 kcal/);
    await submit('保存食物并记餐');
    assert.equal(await kcal(),'404');
    assert.match(await page.locator('.food-missing').innerText(),/只计入已记录/);
    await click('food-save-template','breakfast');
    await fill('food-template-name','常用早餐');
    await submit('保存常用餐');
    await click('food-goal');
    await fill('food-goal','1900');
    await fill('food-goal-protein','100');
    await fill('food-goal-fat','60');
    await fill('food-goal-carbs','210');
    await submit('保存');
    assert.match(await page.locator('.intake-card').first().innerText(),/1,900 kcal/);
    await click('food-flip');
    assert.match(await page.locator('.intake-detail').innerText(),/100 g/);
    assert.match(await page.locator('.intake-detail').innerText(),/210 g/);
    await click('food-flip');
    await page.setViewportSize({width:1200,height:760});
    await screenshot('food-diary-tablet');
    await page.reload();
    await open();
    assert.equal(await kcal(),'404');
    await click('food-calendar');
    await page.locator('.food-calendar-day[data-calendar-day="2026-11-22"]').click();
    assert.equal(await page.locator('#food-date').getAttribute('value'),'2026-11-22');
    assert.equal(await kcal(),'0');
    await click('food-templates');
    await click('food-repeat');
    assert.equal(await kcal(),'404');
    const exported = await backup();
    assert.deepEqual(Core.validateImport(exported).foodDiary,exported.foodDiary);
    assert.equal(Diary.macroGoalOn(exported.foodDiary,day).protein,100);
    assert.equal(exported.foodDiary.entries.filter(e=>e.day===day).length,2);
    assert.equal(exported.foodDiary.entries.filter(e=>e.day==='2026-11-22').length,2);

    await click('food-edit');
    await click('food-delete');
    await page.locator('#confirm-action').click();
    assert.equal(await kcal(),'270');
    await click('food-add','snack');
    for (const q of ['鲑鱼饭团','鮭おにぎり','Salmon rice ball']){
      await fill('food-find',q);
      assert.match(await page.locator('#food-results [data-action=food-select]').first().getAttribute('data-value'),/^custom-food-/);
    }
    await page.locator('#food-find').blur();
    await page.keyboard.press('Escape');
    await page.locator('#modal').waitFor({state:'hidden'});

    await click('food-templates');
    await page.evaluate(()=>{
      window.testSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = () => {throw new DOMException('Full','QuotaExceededError');};
    });
    await click('food-repeat');
    assert.equal(await kcal(),'270');
    assert.equal(await page.locator('#modal').isVisible(),true);
    await page.evaluate(()=>{Storage.prototype.setItem = window.testSetItem;window.appBack();});
    await page.evaluate(exported=>NativeEvent('import',JSON.stringify(exported)),exported);
    await page.locator('#confirm-action').click();
    await page.waitForFunction(()=>!backupBusy);
    assert.equal(await kcal(),'404');


    for (const width of [320,390,760,1200]){
      await page.setViewportSize({width,height:width===760?400:780});
      for (const skin of ['light','dark']){
        await page.evaluate(theme=>{state.theme=theme;render();},skin);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await click('food-add','lunch');
        await click('food-manual');
        assert.ok(await page.locator('#modal').evaluate(modal=>modal.scrollWidth<=modal.clientWidth+1));
        await page.evaluate(()=>window.appBack());
      }
    }
    await click('food-add','snack');
    await click('food-manual');
    await fill('food-manual-zh','包装米饼');
    await fill('food-manual-kcal','100');
    await page.locator('#food-manual-energy-unit').selectOption('kJ');
    assert.equal(await page.locator('#food-manual-kcal').inputValue(),'418.4');
    await fill('food-manual-kcal','1046');
    assert.match(await page.locator('#food-estimate').innerText(),/1,046 kJ（250 kcal）/);
    await submit('保存食物并记餐');
    const kjSaved = (await backup()).foodDiary.entries.at(-1);
    assert.equal(kjSaved.food.kcal,250);
    assert.equal(kjSaved.food.source,'label');
    assert.equal(kjSaved.food.zh,'包装米饼');
    await click('food-add','snack');
    await page.locator('#food-recipe').click();
    await fill('recipe-name','鸡蛋配方夹具');
    await fill('recipe-search','水煮鸡蛋');
    await page.locator('#recipe-ingredient').selectOption('mext-12005');
    await fill('recipe-grams','100');
    await page.locator('#recipe-add').click();
    await fill('recipe-yield','200');
    assert.match(await page.locator('#recipe-preview').innerText(),/67 kcal/);
    await submit('确认配方与份量');
    await submit('保存记录');
    const recipe=(await backup()).foodDiary.entries.at(-1);
    assert.equal(recipe.food.source,'recipe');
    assert.equal(recipe.food.kcal,67);
    assert.deepEqual(errors,[]);
    console.log('PASS food diary: 46 verified-source rows, trilingual aliases, offline diary, exact scaling, templates across days, editing, deletion, backup and responsive forms.');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
