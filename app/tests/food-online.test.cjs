'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const Diary = require('../assets/food-diary.js');
const Online = require('../assets/food-online.js');
const Core = require('../assets/core.js');
const egg = {zh:'水煮鸡蛋',ja:'ゆで卵',en:'Boiled egg',aliases:['鸡蛋','たまご']};
const product = {code:'1234567890123',product_name_ja:'無糖茶',product_name_zh:'无糖茶',
  product_name_en:'Unsweetened tea',product_quantity_unit:'ml',quantity:'500 mL',
  nutrition_data_per:'100g',nutriments:{'energy-kcal_100g':8,proteins_100g:0,carbohydrates_100g:2}};
const off = Online.offProduct(product,product.code);
assert.equal(off.food.basis,'100ml');
assert.equal(Diary.nutrition({food:Diary.cleanFood(off.food),amount:250}).kcal,20);
assert.equal(off.food.fat,null);
assert.ok(Math.abs(Online.offProduct({...product,nutriments:{'energy-kj_100g':418.4}},product.code).food.kcal-100)<1e-8);
assert.equal(Online.offProduct({...product,product_quantity_unit:'',quantity:''},product.code).food,null);
assert.equal(Online.offProduct({...product,nutrition_data_per:'serving',serving_size:'250 mL',
  nutriments:{'energy-kcal_serving':20}},product.code).food.basis,'serving');
assert.equal(Online.sourceUrl('off-1234567890123'),'https://world.openfoodfacts.org/product/1234567890123');
assert.equal(Online.sourceUrl('off-?bad'),'');
assert.equal(Online.barcodeQuery(' ０３４０ ００４７-０６９３ '),'034000470693');
assert.equal(Online.barcodeQuery('3 in 1'),'');
assert.equal(Online.offProduct({...product,code:'0034000470693'},'034000470693').id,'off-0034000470693');
assert.equal(Online.offProduct(product,'034000470693'),null);
assert.equal(Online.usdaQuery('鸡蛋',[egg]),'Boiled egg');
assert.equal(Online.usdaQuery('たまご',[egg]),'Boiled egg');
assert.equal(Online.usdaQuery('矿泉水',[egg]),'');
assert.equal(Online.usdaQuery('ice cream',[egg]),'ice cream');
assert.equal(new URL(Online.requestUrl('usda','bread')).searchParams.has('dataType'),false);
assert.equal(Online.results('off',{hits:[{code:'2004113544183',lang:'en',product_name:'塩豚焼肉おにぎり'}]}).matches[0].ja,'塩豚焼肉おにぎり');
assert.equal(Online.results('off',{hits:[{code:'89000000',lang:'en',product_name:'海苔'}]}).matches[0].zh,'海苔');
assert.equal(Online.results('off',{hits:[{code:'9876543210',product_name:'无数据'},product]}).matches[0].food.kcal,8);
assert.match(new URL(Online.requestUrl('off','饼干')).searchParams.get('fields'),/nutriments/);
const usda = {fdcId:173424,description:'Egg, whole, cooked, hard-boiled',dataType:'SR Legacy',
  foodNutrients:[{nutrientId:1008,unitName:'KCAL',value:155},{nutrientId:1004,unitName:'G',value:10.6}]};
assert.equal(Online.results('usda',{foods:[{...usda,fdcId:123456,dataType:'Foundation',foodNutrients:[
  {nutrientId:2047,unitName:'KCAL',value:240}]}],totalPages:1}).matches[0].food.kcal,240);

(async()=>{
  const browser = await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try {
    const page = await browser.newPage({viewport:{width:390,height:820}});
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      window.requests=[];
      window.Android={
        loadSettings:()=>JSON.stringify({providers:[],active:''}),
        stopSpeech(){},
        searchFood:(token,url)=>requests.push({token,url}),
        openExternal:url=>{window.lastOpen=url;}
      };
    });
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
    const click = (action,value)=>page.locator('[data-action="'+action+'"]'+(value?'[data-value="'+value+'"]':'')).first().click();
    const scope = name=>page.locator('[data-food-scope="'+name+'"]').click();
    const fill = q=>page.locator('#food-find').fill(q);
    const search = ()=>page.locator('#food-query-submit').click();
    const requestList = ()=>page.evaluate(()=>requests);
    const latest = async()=>(await requestList()).at(-1);
    const respond = (token,payload)=>page.evaluate(([token,payload])=>NativeEvent('foodOnline',{token,...payload}),[token,payload]);
    const snapshot = ()=>page.evaluate(()=>JSON.parse(localStorage.getItem('kotobloom.learning'))?.foodDiary || FoodDiary.empty());

    await click('nav','food-diary');
    await click('food-add','lunch');
    await fill('馒头');
    await page.locator('[data-action=food-select][data-value=tfda-r2400201]').waitFor();
    assert.equal(await page.locator('[data-action=food-select][data-value=tfda-r2400201]').count(),1);
    await click('food-select','tfda-r2400201');
    assert.match(await page.locator('#modal').innerText(),/248 kcal/);
    await page.locator('#food-back-to-search').click();
    await fill('奶香馒头');
    await page.locator('#food-more-off').click();
    assert.equal(new URL((await latest()).url).searchParams.get('q'),'奶香馒头');
    await scope('local');
    await fill('鸡蛋');
    assert.equal((await requestList()).length,1);
    assert.equal(await page.locator('#food-results [data-action=food-select]').first().getAttribute('data-value'),'mext-12005');

    await scope('off');
    await fill('おにぎり');
    assert.equal((await requestList()).length,1);
    await search();
    const stale = await latest();
    assert.equal(new URL(stale.url).searchParams.get('q'),'おにぎり');
    await fill('無糖茶');
    await search();
    const active = await latest();
    await respond(stale.token,{data:{hits:[{code:'90000000',product_name_ja:'过期结果'}],page_count:1}});
    assert.equal(await page.locator('[data-action=food-online-item]').count(),0);
    await respond(active.token,{data:{hits:[{code:product.code,product_name_zh:'无糖茶'},
      {code:'9876543210',product_name:'Unknown food'}],page_count:2}});
    assert.equal(await page.locator('[data-action=food-online-item]').count(),2);
    assert.equal((await snapshot()).entries.length,0);
    assert.equal((await snapshot()).foods.length,0);
    await scope('usda');
    assert.equal(await page.locator('[data-action=food-online-item]').count(),0);
    await scope('off');
    assert.equal(await page.locator('[data-action=food-online-item]').count(),2);
    assert.equal((await requestList()).at(-1).token,active.token);

    await click('food-online-item','off-9876543210');
    await respond((await latest()).token,{status:404});
    assert.match(await page.locator('#modal').innerText(),/核对原始资料后可手填/);
    await page.locator('#food-back-to-search').click();
    assert.equal(await page.locator('[data-action=food-online-item]').count(),2);

    await click('food-online-item','off-'+product.code);
    const details = await latest();
    assert.equal(new URL(details.url).pathname,'/api/v2/product/'+product.code+'.json');
    await respond(details.token,{data:{product}});
    assert.match(await page.locator('#modal').innerText(),/每 100 mL/);
    await page.locator('#food-amount').fill('250');
    assert.match(await page.locator('#food-estimate').innerText(),/20 kcal/);
    await page.locator('#food-portion-original').click();
    assert.equal(await page.evaluate(()=>lastOpen),Online.sourceUrl('off-'+product.code));
    await page.getByRole('button',{name:'保存记录',exact:true}).click();
    let saved = await snapshot();
    assert.equal(saved.entries[0].food.source,'off');
    assert.equal(saved.entries[0].food.basis,'100ml');
    assert.deepEqual(Core.validateImport({version:1,lang:'ja',custom:[],progress:{},foodDiary:saved}).foodDiary,saved);
    assert.equal(saved.foods.length,0);

    await click('food-add','lunch');
    await fill('无糖茶');
    assert.equal(await page.locator('[data-action=food-select][data-value=off-'+product.code+']').count(),1);
    await scope('usda');
    await fill('鸡蛋');
    await search();
    const base = await latest();
    assert.equal(new URL(base.url).searchParams.get('query'),'Boiled egg');
    await respond(base.token,{data:{foods:[usda],totalPages:2}});
    await page.locator('#food-next-page').click();
    const next = await latest();
    assert.equal(new URL(next.url).searchParams.get('pageNumber'),'2');
    await respond(next.token,{status:429});
    assert.match(await page.locator('#food-result-count').innerText(),/上限/);
    assert.equal((await snapshot()).entries.length,1);
    await search();
    await respond((await latest()).token,{data:{foods:[usda],totalPages:1}});
    await click('food-online-item','usda-173424');
    assert.match(await page.locator('#modal').innerText(),/155 kcal/);
    await page.locator('#food-back-to-search').click();
    assert.equal(await page.locator('[data-food-scope=usda]').getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('[data-action=food-online-item]').count(),1);

    await scope('off');
    await fill('００００ ００００');
    await search();
    assert.equal(new URL((await latest()).url).pathname,'/api/v2/product/00000000.json');
    await respond((await latest()).token,{status:404});
    assert.match(await page.locator('#food-result-count').innerText(),/条码没有查到商品/);
    await fill('０３４０ ００４７-０６９３');
    await search();
    assert.equal(new URL((await latest()).url).pathname,'/api/v2/product/034000470693.json');
    await respond((await latest()).token,{data:{product:{...product,code:'0034000470693'}}});
    assert.match(await page.locator('#modal').innerText(),/每 100 mL/);
    await page.locator('#food-back-to-search').click();
    assert.equal(await page.locator('[data-action=food-online-item][data-value=off-0034000470693]').count(),1);
    assert.equal((await snapshot()).entries.length,1);
    await page.setViewportSize({width:320,height:600});
    assert.ok(await page.locator('#modal').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    if(process.env.KOTOBLOOM_QA_OUT){
      await page.setViewportSize({width:390,height:820});
      await page.screenshot({path:path.join(process.env.KOTOBLOOM_QA_OUT,'food-online.png'),animations:'disabled'});
    }
    assert.deepEqual(errors,[]);
    console.log('PASS online sources: explicit search, native bridge callbacks, stale results, pagination, volume, item links, selected-only persistence and backup.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
