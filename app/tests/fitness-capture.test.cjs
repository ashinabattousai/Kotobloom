'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
    const note='慢跑30分钟，深蹲3组每组12次，午餐吃了两个鸡蛋。';
    const batch={workouts:[{kind:'jog',minutes:30,evidence:'慢跑30分钟'},
      {kind:'bodyweight',movement:'深蹲',sets:3,reps:12,evidence:'深蹲3组每组12次'}],
      foods:[{name:'鸡蛋',meal:'lunch',amount:2,unit:'个',evidence:'两个鸡蛋'}]};
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
    await page.evaluate(()=>nav('food-diary'));
    const launch=page.locator('[data-action=fitness-capture]');
    await launch.click();
    await page.locator('.capture-lookup summary').click();
    await page.locator('#capture-query').fill('花生');
    await page.locator('#capture-find').click();
    const closest=page.locator('#capture-matches button').first();
    await closest.waitFor();
    assert.match(await closest.innerText(),/花生仁/);
    assert.doesNotMatch(await closest.innerText(),/花生油|花生酱/);
    await page.locator('.capture-lookup summary').click();
    await page.locator('#fit-capture-note').fill(note);
    await page.evaluate(()=>{
      settings.providers=[{id:'fixture'}];settings.active='fixture';
      api=(messages,callback)=>{window.deliver=callback;window.calls=(window.calls||0)+1;return true;};
    });
    const submit=page.locator('#fit-capture-form [type=submit]');
    await submit.click();
    await page.waitForFunction(()=>typeof window.deliver==='function');
    await page.evaluate(()=>document.querySelector('#fit-capture-form').requestSubmit());
    assert.equal(await page.evaluate(()=>window.calls),1);
    await page.evaluate(()=>window.deliver({error:'测试网络错误'}));
    assert.equal(await page.locator('#fit-capture-note').inputValue(),note);
    await submit.click();
    await page.evaluate(value=>window.deliver({text:JSON.stringify(value)}),batch);
    await page.waitForSelector('#modal:not([open])',{state:'attached'});
    await launch.click();
    await page.locator('#fit-capture-note').fill(note);
    const previousCalls=await page.evaluate(()=>window.calls);
    await submit.click();
    await page.waitForFunction(count=>window.calls>count,previousCalls);
    await page.evaluate(value=>window.deliver({text:JSON.stringify(value)}),batch);
    await page.getByRole('heading',{name:'可能已记过'}).waitFor({timeout:4000});
    assert.deepEqual(await page.evaluate(()=>[state.foodDiary.entries.length,state.foodDiary.workouts.length]),[1,2]);
    await page.getByRole('button',{name:'保留原记录'}).click();
    await page.reload();
    const saved=await page.evaluate(()=>state.foodDiary);
    assert.equal(saved.workouts.length,2);
    assert.equal(saved.workouts[1].minutes,4.1);
    assert.equal(saved.workouts[1].durationEstimate,'sets');
    assert.equal(saved.workouts[1].reps,12);
    assert.equal(saved.entries.length,1);
    assert.equal(saved.entries[0].amount,2);
    assert.equal(saved.entries[0].meal,'lunch');
    assert.equal(saved.entries[0].food.unit,'个');
    assert.equal(saved.entries[0].food.kcal,67);
    assert.ok(saved.entries[0].food.estimatedNutrients.includes('kcal'));
    assert.match(saved.entries[0].captureKey,/^[a-f0-9]{64}$/);
    const duplicateCases=await page.evaluate(async note=>{
      await nav('food-diary');
      const diary=state.foodDiary;
      const entry=diary.entries[0];
      const clean=({captureKey,...row})=>row;
      const legacy={entries:[clean(entry)],workouts:diary.workouts.map(clean)};
      const same={entries:[{...entry}],workouts:diary.workouts.map(row=>({...row}))};
      const twoServings={entries:[{...entry},{...entry}],workouts:[]};
      const date=calendarDate(entry.day);
      date.setDate(date.getDate()-1);
      const anotherDay={entries:[{...entry,day:Core.day(date)}],workouts:[]};
      await assignCaptureKeys(anotherDay,note);
      const reversed={entries:[{...entry}],workouts:[...same.workouts].reverse()};
      return [
        captureAlreadyLogged(same,legacy),
        captureAlreadyLogged(twoServings,legacy),
        captureAlreadyLogged(anotherDay,diary),
        captureStableIds(same).workouts[0].id===captureStableIds(reversed).workouts[1].id
      ];
    },note);
    assert.deepEqual(duplicateCases,[true,false,false,true]);
    const portions=await page.evaluate(async()=>{
      await nav('food-diary');
      await loadCaptureFoodCatalog();
      const catalog=captureFoodCatalog(state.foodDiary);
      return [['猪肉',240,'g'],['馒头',100,'g'],['牛奶',240,'mL'],['柚子',0.5,'个'],['油',15,'g'],['白米饭',1,'碗'],['未知食品',null,'']].map(
        ([name,amount,unit])=>{
          const result=captureFoodPortion(name,amount,unit,catalog);
          return [FoodDiary.nutrition(result).kcal,result.amount,result.food.serving];
        });
    });
    assert.ok(portions.slice(0,6).every(([kcal])=>kcal>0));
    assert.equal(portions[3][1],0.5);
    assert.equal(portions[6][0],null);
    await page.evaluate(()=>{
      const legacy=FoodDiary.cleanPortion({food:{id:'custom-food-test',zh:'牛奶',source:'manual',basis:'100ml'},amount:240});
      const day=Core.day();
      updateFoodDiary({...state.foodDiary,entries:[...state.foodDiary.entries,
        {id:'entry-legacy',day,meal:'snack',...legacy},{id:'food-entry-manual',day,meal:'snack',...legacy}]});
      renderFoodDiary();
    });
    await page.locator('[data-action=food-fill-capture-energy]').click();
    await page.waitForFunction(()=>state.foodDiary.entries.find(e=>e.id==='entry-legacy').food.kcal!=null);
    const entries=await page.evaluate(()=>state.foodDiary.entries.slice(-2));
    assert.equal(entries[0].amount,240);
    assert.equal(entries[0].food.basis,'100ml');
    assert.equal(entries[1].food.kcal,null);
    assert.equal(await page.locator('[data-action=food-fill-capture-energy]').count(),0);
    await page.evaluate(()=>{
      const day=Core.day();
      const ride={id:'workout-ride',day,version:2,kind:'outdoor_bike',effort:'moderate',weight:64,minutes:30,distance:7.2};
      const move={id:'workout-hip',day,version:2,kind:'weights',effort:'moderate',weight:64,minutes:null,durationUnknown:true,
        movement:'宽外展',load:32,sets:3,reps:20};
      updateFoodDiary({...state.foodDiary,workouts:[ride,move]});
      api=(messages,callback)=>{window.deliver=callback;window.sentNote=messages[1].content;return true;};
      settings.providers=[{id:'fixture'}];settings.active='fixture';
      renderFoodDiary();
    });
    await launch.click();
    await page.locator('[data-fit-review]').click();
    await submit.click();
    await page.waitForFunction(()=>typeof window.sentNote==='string');
    const response=await page.evaluate(()=>{
      const [ride,move]=window.sentNote.split('\n');
      return {foods:[],workouts:[
        {record:1,kind:'outdoor_bike',minutes:30,distance:7.2,evidence:ride},
        {record:2,kind:'weights',movement:'器械髋外展',load:32,sets:3,reps:20,evidence:move}
      ]};
    });
    await page.evaluate(value=>window.deliver({text:JSON.stringify(value)}),{...response,workouts:[{...response.workouts[0],distance:8},response.workouts[1]]});
    assert.match(await page.locator('.fit-capture-status').innerText(),/不一致/);
    assert.equal(await page.evaluate(()=>state.foodDiary.workouts[0].snapshot),undefined);
    await page.evaluate(()=>{window.sentNote=undefined;});
    await submit.click();
    await page.waitForFunction(()=>typeof window.sentNote==='string');
    await page.evaluate(value=>window.deliver({text:JSON.stringify(value)}),response);
    await page.getByRole('heading',{name:'已复核 2 项运动'}).waitFor();
    const result=await page.evaluate(()=>state.foodDiary.workouts);
    assert.deepEqual(result.map(e=>e.id),['workout-ride','workout-hip']);
    assert.equal(Math.round(result[0].snapshot.net),101);
    assert.equal(result[1].movementId,'machine-hip-abduction');
    assert.equal(result[1].minutes,5.5);
    assert.equal(result[1].durationEstimate,'sets');
    assert.ok(result[1].snapshot.net>0);
    const assistance=await page.evaluate(()=>{
      const note='引体向上减重20公斤，总共28次。';
      const result=captureBatch(JSON.stringify({foods:[],workouts:[
        {kind:'bodyweight',movement:'引体向上',load:20,reps:28,evidence:note}
      ]}),note,Core.day(),[]);
      return result.workouts[0];
    });
    assert.equal(assistance.movementId,'machine-assisted-pull-up');
    assert.equal(assistance.loadMode,'assisted');
    assert.equal(assistance.load,20);
    assert.equal(assistance.minutes,5.7);
    assert.equal(assistance.durationEstimate,'reps');
    assert.equal(assistance.sets,undefined);
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
