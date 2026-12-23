'use strict';

const assert=require('node:assert/strict');
const path=require('node:path');
const {test}=require('node:test');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

test('optional food pack feeds both the picker and quick capture through the offline bridge',async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
  try {
    const page=await browser.newPage();
    const calls=[];
    await page.exposeFunction('lookupPack',(query,pageNumber)=>{
      calls.push([query,pageNumber]);
      return {foods:[{id:'pc-china-011409',source:'pc-china',zh:'油条',
        basis:'100g',unit:'g',kcal:388,protein:6.9,fat:17.6,carbs:51}],more:false};
    });
    await page.addInitScript(()=>{
      let installed=false;
      window.packReleaseAvailable=false;
      window.Android={
        loadSettings:()=>'{"providers":[]}',stopSpeech(){},setTheme(){},musicCommand(){},
        hasOfflineFoodPack:()=>installed,
        isInstallingFoodPack:()=>false,
        chooseFoodPack(){
          installed=true;
          NativeEvent('foodPack',{total:5638431});
        },
        checkPublishedFoodPack(){
          NativeEvent('foodPack',window.packReleaseAvailable?
            {releaseStatus:'ready',size:503609453,installedSize:1263108096,records:5638431}:
            {releaseStatus:'unpublished'});
        },
        downloadPublishedFoodPack(){
          window.usedOneClick=true;
          NativeEvent('foodPack',{downloaded:0});
          installed=true;
          NativeEvent('foodPack',{total:5638431});
        },
        downloadFoodPack(url){
          window.packDownload=url;
          installed=true;
          NativeEvent('foodPack',{total:5638431});
        },
        searchOfflineFood(token,query,pageNumber){
          lookupPack(query,pageNumber).then(data=>NativeEvent('foodOnline',{token,data}));
        },
        searchFood(){throw Error('Offline match unexpectedly queried a website');}
      };
    });
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
    await page.evaluate(()=>nav('settings'));
    await page.locator('#source-hub-open').click();
    await page.locator('[data-source-tab=food]').click();
    await page.getByRole('button',{name:'管理离线食物库'}).click();
    await page.getByText('公开数据包暂未提供。').waitFor();
    await page.evaluate(()=>{window.packReleaseAvailable=true;});
    await page.getByRole('button',{name:'重新检查'}).click();
    assert.match(await page.locator('#food-pack-published-info').innerText(),/504 MB/);
    await page.getByRole('button',{name:'一键下载并安装'}).click();
    assert.equal(await page.evaluate(()=>window.usedOneClick),true);
    await page.getByRole('button',{name:'选择数据包更新'}).click();
    await page.locator('#food-pack-panel [role=status]').getByText('已安装',{exact:false}).waitFor();
    await page.getByText('使用自己的下载链接',{exact:true}).click();
    await page.locator('#food-pack-url').fill('https://downloads.example.org/kotobloom.kfood');
    await page.getByRole('button',{name:'下载并安装',exact:true}).click();
    assert.equal(await page.evaluate(()=>window.packDownload),'https://downloads.example.org/kotobloom.kfood');
    await page.locator('#food-pack-back').click();
    await page.locator('label[for=section-food-diary]').click();
    await page.locator('[data-action=food-add][data-value=lunch]').click();
    await page.locator('#food-find').fill('油条');
    const row=page.locator('#food-results [data-value=pc-china-011409]');
    await row.waitFor();
    assert.match(await row.innerText(),/388/);
    await row.click();
    assert.match(await page.locator('#modal').innerText(),/中国食物成分/);
    const capture=await page.evaluate(async()=>{
      const portion=await findCaptureFood(
        {name:'油条',evidence:'75克油条'},
        {food:{zh:'油条',basis:'100g',unit:'g'},amount:75},
        (_id,query)=>query()
      );
      return {kcal:FoodDiary.nutrition(portion).kcal,source:portion.food.source};
    });
    assert.deepEqual(capture,{kcal:291,source:'pc-china'});
    assert.deepEqual(calls,[['油条',1],['油条',1]]);
  } finally {
    await browser.close();
  }
});
