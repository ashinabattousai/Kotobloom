'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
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
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
  try{
    const page=await browser.newPage({viewport:{width:390,height:820}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      window.requests=[];
      window.Android={
        loadSettings:()=>JSON.stringify({providers:[],active:''}),stopSpeech(){},
        searchFood:(token,url)=>requests.push({token,url}),
        openExternal:url=>{window.lastOpen=url;}
      };
    });
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
    const click=(action,value)=>page.locator('[data-action="'+action+'"]'+(value?'[data-value="'+value+'"]':'')).first().click();
    const picker=()=>click('food-add','lunch');
    const input=page.locator('#food-find');
    const respond=(token,payload)=>page.evaluate(([token,payload])=>NativeEvent('foodOnline',{token,...payload}),[token,payload]);
    const findRequest=async pattern=>{
      await page.waitForFunction(pattern=>requests.some(req=>decodeURIComponent(req.url).includes(pattern)),pattern);
      return page.evaluate(pattern=>requests.find(req=>decodeURIComponent(req.url).includes(pattern)),pattern);
    };
    const snapshot=()=>page.evaluate(()=>state.foodDiary);
    await click('nav','food-diary');
    await page.waitForFunction(()=>typeof updateFoodDiary==='function');
    await page.evaluate(()=>{
      const customized=FoodDiary.cleanFood({id:'custom-food-test-nutrition',source:'label',zh:'小素丸子',basis:'100g',kcal:300});
      const empty=FoodDiary.cleanFood({id:'custom-food-test-empty',source:'manual',zh:'小素丸子',basis:'100g'});
      updateFoodDiary({...state.foodDiary,foods:[empty],entries:[{id:'food-entry-history',day:'2026-01-03',
        meal:'lunch',food:customized,amount:40}]});
    });
    await picker();
    await input.fill('小素丸子');
    const balls=page.locator('#food-results .food-row').filter({hasText:'小素丸子'});
    await balls.first().waitFor();
    assert.equal(await balls.count(),1);
    assert.match(await balls.first().innerText(),/300 kcal/);
    await balls.first().click();
    await page.locator('#food-amount').fill('50');
    assert.match(await page.locator('#food-estimate').innerText(),/150 kcal/);
    assert.match(await page.locator('#modal').innerText(),/包装营养标签/);
    await page.locator('#food-back-to-search').click();
    assert.equal(await page.locator('[data-food-scope]').count(),0);

    await input.dispatchEvent('compositionstart');
    await input.fill('测试组字');
    await page.waitForTimeout(320);
    assert.equal(await page.evaluate(()=>requests.some(row=>decodeURIComponent(row.url).includes('测试组字'))),false);
    await input.dispatchEvent('compositionend');
    const stale=await findRequest('测试组字');
    await input.fill('０３４０ ００４７-０６９３');
    const active=await findRequest('/product/034000470693.json');
    await respond(stale.token,{data:{hits:[{code:'90000000',product_name_ja:'过期结果'}]}});
    await respond(active.token,{data:{product:{...product,code:'0034000470693'}}});
    const tea=page.locator('#food-results [data-value=off-0034000470693]');
    await tea.waitFor();
    assert.equal(await page.getByText('过期结果').count(),0);
    assert.equal((await snapshot()).entries.length,1);
    await tea.click();
    assert.match(await page.locator('#modal').innerText(),/每 100 mL/);
    await page.locator('#food-amount').fill('250');
    assert.match(await page.locator('#food-estimate').innerText(),/20 kcal/);
    await page.locator('#food-portion-original').click();
    assert.match(await page.evaluate(()=>window.lastOpen),/product\/0034000470693/);
    await page.getByRole('button',{name:'保存记录',exact:true}).click();
    const saved=await snapshot();
    assert.equal(saved.entries.at(-1).food.basis,'100ml');
    assert.deepEqual(Core.validateImport({version:1,lang:'ja',custom:[],progress:{},foodDiary:saved}).foodDiary,saved);

    await picker();
    await input.fill('爆米花');
    assert.match(await page.locator('#food-results').innerText(),/空气爆制/);
    assert.match(await page.locator('#food-results').innerText(),/油爆/);
    const air=await findRequest('popcorn+air+popped'),packaged=await findRequest('q=popcorn');
    await respond(packaged.token,{data:{hits:[],page_count:1}});
    const oil=await findRequest('popcorn+oil+popped');
    await respond(air.token,{data:{foods:[{...usda,fdcId:167959,description:'Snacks, popcorn, air-popped',
      foodNutrients:[{nutrientId:1008,unitName:'KCAL',value:387}]}],totalPages:1}});
    await respond(oil.token,{status:429});
    await page.getByText('更多方式',{exact:true}).click();
    await page.getByRole('button',{name:'手填食物或包装标签'}).click();
    await page.locator('#food-manual-kcal').fill('300');
    await page.locator('[data-energy-unit=kJ]').click();
    assert.equal(await page.locator('#food-manual-kcal').inputValue(),'1255.2');
    await page.locator('[data-energy-unit=kcal]').click();
    assert.equal(await page.locator('#food-manual-kcal').inputValue(),'300');
    for(const [width,height] of [[320,540],[390,820],[820,1120],[1120,760]]){
      await page.setViewportSize({width,height});
      for(const theme of ['light','dark']){
        const checked=await page.evaluate(theme=>{
          document.body.dataset.theme=theme;
          document.documentElement.style.fontSize='20px';
          const modal=document.querySelector('#modal');
          const title=modal.querySelector('#modal-title').getBoundingClientRect();
          const close=modal.querySelector('.modal-close').getBoundingClientRect();
          return modal.scrollWidth<=modal.clientWidth+1&&title.right<=close.left;
        },theme);
        assert.ok(checked,theme+' '+width);
      }
    }
    await page.evaluate(()=>{window.appBack();state.showChinese=false;});
    await page.context().setOffline(true);
    await picker();
    for(const term of ['爆米花','爆穀']){
      await input.fill(term);
      assert.match(await page.locator('#food-results').innerText(),/空气爆制爆米花/);
      assert.match(await page.locator('#food-results').innerText(),/油爆爆米花/);
      assert.doesNotMatch(await page.locator('#food-results').innerText(),/Snacks, popcorn/);
    }
    for(const term of ['黑椒鸡块','上校鸡块']){
      await input.fill(term);
      assert.match(await page.locator('#food-result-count').innerText(),/参考/);
      assert.match(await page.locator('#food-results').innerText(),/鸡块/);
    }
    const branded=await page.evaluate(async()=>{
      await loadCaptureFoodCatalog();
      const reply={foods:[{name:'上校鸡块',foodLookup:'chicken nuggets',amount:50,unit:'g',meal:'lunch',evidence:'50克上校鸡块'}],workouts:[]};
      return captureBatch(JSON.stringify(reply),'午餐50克上校鸡块。',Core.day(),captureFoodCatalog(state.foodDiary)).entries[0];
    });
    assert.equal(branded.food.kcal,null);
    assert.equal(branded.foodStatus,'missing');
    assert.deepEqual(errors,[]);
    console.log('PASS unified search, personal nutrition, IME, stale network responses, barcode, volume, source links, energy units and responsive dialogs.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
