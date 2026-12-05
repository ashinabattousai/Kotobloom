'use strict';

const assert=require('node:assert/strict');
const path=require('node:path');
const {test}=require('node:test');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

test('account preview migrates a guest, restores from the backup and isolates two accounts',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:800,height:860}});
  const backups=new Map(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.exposeFunction('testBackupStore',(domain,action,data)=>{
   assert.equal(domain,'account-preview');
   if(action==='read')return {snapshot:backups.get(data.id)||null};
   assert.equal(action,'write');
   backups.set(data.id,data.snapshot);
   return {};
  });
  await page.addInitScript(()=>{
   window.Android={accountPreviewAvailable:()=>true,loadSettings:()=>'{ "providers": [] }',stopSpeech(){},setTheme(){},musicCommand(){},
    phase6Command(domain,action,json,token){
     testBackupStore(domain,action,JSON.parse(json)).then(value=>NativeEvent('phase6Result',{...value,token}));
    }
   };
  });
  const appUrl=pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href;
  const open=async()=>{
   await page.evaluate(()=>nav('settings'));
   await page.getByRole('button',{name:'管理账号'}).click();
  };
  const signIn=async(id,merge=false)=>{
   await open();
   await page.getByLabel('测试账号',{exact:true}).selectOption(id);
   if(merge)await page.getByLabel('合并访客的学习、饮食和运动记录').check();
   await page.getByRole('button',{name:'登录测试账号'}).click();
   try{await page.waitForFunction(expected=>typeof state!=='undefined'&&activePreviewAccount===expected,id,{timeout:5000});}
   catch(error){
    const status=await page.locator('#account-preview-status').allTextContents();
    throw Error('Could not sign in: '+JSON.stringify({id,status,errors}),{cause:error});
   }
  };
  const signOut=async()=>{
   await open();
   await page.getByRole('button',{name:'退出账号'}).click();
   await page.waitForFunction(()=>typeof state!=='undefined'&&activePreviewAccount==='');
  };
  const recordIds=()=>page.evaluate(()=>({
   cards:state.custom.map(row=>row.id),
   foods:state.foodDiary.entries.map(row=>row.id),
   workouts:state.foodDiary.workouts.map(row=>row.id),
   bookPage:state.books.fixture?.page
  }));
  const migrated={cards:['custom-guest'],foods:['food-entry-guest'],workouts:['workout-guest'],bookPage:2};
  await page.goto(appUrl);
  await page.evaluate(async()=>{
   const day=Core.day(),food={id:'custom-food-fixture',zh:'米饭',basis:'100g',kcal:130};
   updateLearning({
    custom:[{id:'custom-guest',lang:'ja',word:'例',meaning:'示例',example:'',translation:''}],
    books:{fixture:{page:2,updatedAt:15}},
    foodDiary:{...state.foodDiary,
     entries:[{id:'food-entry-guest',day,meal:'lunch',food,amount:120}],
     workouts:[{id:'workout-guest',day,version:2,kind:'outdoor_bike',effort:'moderate',weight:64,minutes:30,distance:7.2}]}
   });
   await saveLearningRecovery(JSON.stringify(state));
  });
  await signIn('a',true);
  assert.deepEqual(await recordIds(),migrated);
  assert.equal(await page.evaluate(async()=>Boolean(await readLearningRecovery())),false);
  await page.evaluate(()=>updateLearning({custom:[]}));
  await expectSavedDeletion();
  await signOut();
  assert.deepEqual(await recordIds(),migrated);
  await signIn('b');
  assert.deepEqual(await recordIds(),{cards:[],foods:[],workouts:[],bookPage:undefined});
  await signOut();
  await page.evaluate(()=>localStorage.removeItem(previewStorageKey('a')));
  await signIn('a');
  assert.deepEqual(await recordIds(),{...migrated,cards:[]});
  assert.deepEqual(errors,[]);

  const normal=await browser.newPage();
  await normal.goto(appUrl);
  await normal.evaluate(()=>nav('settings'));
  assert.equal(await normal.getByRole('button',{name:'管理账号'}).count(),0);

  async function expectSavedDeletion(){
   await open();
   await page.getByRole('button',{name:'立即保存测试备份'}).click();
   await page.getByText('测试备份已保存。',{exact:true}).waitFor();
   assert.deepEqual(backups.get('a').data.custom,[]);
   await page.locator('#modal .modal-close').click();
  }
 }finally{await browser.close();}
});
