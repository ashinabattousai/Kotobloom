'use strict';

const assert=require('node:assert/strict');
const path=require('node:path');
const {test}=require('node:test');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

test('a new device restores the same account and propagates diary edits and deletions',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const accounts=new Map(),errors=[],app=pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href;
  async function device(uid){
   const ctx=await browser.newContext(),page=await ctx.newPage();
   page.on('pageerror',error=>errors.push(error.message));
   await ctx.exposeFunction('storedAccount',(action,data)=>{
    if(action==='login')return {uid,email:uid+'@example.invalid'};
    if(action==='logout')return {};
    assert.equal(data.uid,uid);
    const saved=accounts.get(uid)||{revision:'',manifest:null};
    if(action==='read')return saved;
    assert.equal(action,'write');
    if(saved.revision!==data.revision)return {conflict:true};
    accounts.set(uid,{revision:String(Number(saved.revision)+1),manifest:data.manifest});
    return {conflict:false};
   });
   await ctx.addInitScript(account=>{
    const session='fixture-native-google';
    window.Android={loadSettings:()=>'{ "providers": [] }',stopSpeech(){},setTheme(){},musicCommand(){},
     accountProfile:()=>localStorage.getItem(session)||'{}',
     phase6Command(domain,action,raw,token){
      if(domain!=='account')return;
      storedAccount(action,JSON.parse(raw)).then(data=>{
       if(action==='login')localStorage.setItem(session,JSON.stringify(data));
       if(action==='logout')localStorage.removeItem(session);
       NativeEvent('phase6Result',{token,...data});
      });
     }
    };
   },uid);
   await page.goto(app);
   return page;
  }
  const open=async page=>{
   await page.evaluate(()=>nav('settings'));
   await page.locator('#open-cloud-account').click();
  };
  const signIn=async(page,uid,carry=false)=>{
   await open(page);
   if(carry)await page.locator('#cloud-account-import').check();
   await page.getByRole('button',{name:'使用 Google 登录',exact:true}).click();
   await page.waitForFunction(id=>typeof state!=='undefined'&&activeCloudUid===id,uid);
  };
  const synchronize=async page=>page.evaluate(async()=>{await syncCloudAccount(); return accountSyncMessage;});
  const tablet=await device('same-person');
  await tablet.evaluate(async()=>{
   await nav('food-diary');
   const day=Core.day(),food={id:'custom-food-rice',source:'manual',basis:'100g',zh:'米饭',kcal:130};
   updateLearning({custom:[{id:'custom-test',lang:'ja',word:'例',meaning:'示例',example:'',translation:''}]});
   updateFoodDiary({...state.foodDiary,entries:[{id:'entry-one',day,meal:'lunch',food,amount:120}],
    workouts:[{id:'workout-one',day,version:2,kind:'walk',weight:67,minutes:30,effort:'moderate'}]});
  });
  await signIn(tablet,'same-person',true);
  const phone=await device('same-person');
  await signIn(phone,'same-person');
  assert.deepEqual(await phone.evaluate(()=>[state.custom.length,state.foodDiary.entries[0].amount,state.foodDiary.workouts.length]),[1,120,1]);
  await phone.evaluate(async()=>{
   await nav('food-diary');
   await new Promise(resolve=>setTimeout(resolve,10));
   updateFoodDiary({...state.foodDiary,entries:[{...state.foodDiary.entries[0],amount:95}],workouts:[]});
  });
  assert.equal(await synchronize(phone),'记录已同步。');
  assert.equal(await synchronize(tablet),'记录已同步。');
  assert.deepEqual(await tablet.evaluate(()=>[state.foodDiary.entries[0].amount,state.foodDiary.workouts.length]),[95,0]);
  const other=await device('another-person');
  await signIn(other,'another-person');
  assert.deepEqual(await other.evaluate(()=>[state.custom.length,state.foodDiary.entries.length,state.foodDiary.workouts.length]),[0,0,0]);
  await open(tablet);
  await tablet.getByRole('button',{name:'退出账号',exact:true}).click();
  await tablet.waitForFunction(()=>typeof state!=='undefined'&&activeCloudUid==='');
  assert.equal(await tablet.evaluate(()=>state.foodDiary.entries[0].amount),120);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
