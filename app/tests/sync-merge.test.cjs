'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const Core=require('../assets/core.js');
const FoodDiary=require('../assets/food-diary.js');
const sync=require('../assets/sync-merge.js');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

const shot='snap-'+'a'.repeat(64)+'.webp';
const audio='clip-'+'b'.repeat(64)+'.m4a';
function card(id,withMedia=false){
 return {id:'custom-'+id,lang:'ja',word:id,reading:'',meaning:'meaning',example:'文。',translation:'',
  sourceRef:{kind:'video',mediaId:'movie',itemTitle:'映画',startMs:500,endMs:800,cue:1},
  ...(withMedia?{audioClip:audio,imageSnap:shot}:{})};
}
function device(cards,progress={}){
 return {...Core.emptyLearning(),custom:cards,progress};
}

test('a newer diary edit and an offline deletion survive a stale device',()=>{
 const day='2026-12-07', original=Core.emptyLearning();
 const meal={id:'entry-tablet',day,meal:'lunch',amount:110,
  food:{id:'custom-food-rice',source:'manual',basis:'100g',unit:'g',zh:'米饭',kcal:130}};
 const workout={id:'workout-tablet',day,kind:'outdoor_bike',minutes:30,effort:'moderate',weight:68,version:2};
 original.foodDiary=FoodDiary.trackChanges(original.foodDiary,{...original.foodDiary,entries:[meal],workouts:[workout]},100);
 const tablet={...original,foodDiary:FoodDiary.trackChanges(original.foodDiary,{...original.foodDiary,
  entries:[{...original.foodDiary.entries[0],amount:80}],workouts:[]},200)};
 const other=sync.merge(original,sync.manifest(tablet));
 assert.equal(other.foodDiary.entries[0].amount,80);
 assert.equal(other.foodDiary.entries[0].updatedAt,200);
 assert.deepEqual(other.foodDiary.workouts,[]);
 assert.deepEqual(other.foodDiary.deleted.workouts,{'workout-tablet':200});
 assert.deepEqual(sync.manifest(sync.merge(other,sync.manifest(original))),sync.manifest(other));
 const restored={...other,foodDiary:FoodDiary.trackChanges(other.foodDiary,{...other.foodDiary,workouts:[workout]},200)};
 assert.equal(sync.merge(other,sync.manifest(restored)).foodDiary.workouts[0].updatedAt,201);
});

test('offline additions and highest-review FSRS records merge with media and book positions intact',()=>{
 const first=device([card('tablet',true)],{'custom-tablet':{due:10000,step:2,reviews:7,s:2,d:5,lastReview:5000,lapses:1}});
 const second=device([card('phone',true),card('tablet',true)],{'custom-tablet':{due:20000,step:0,reviews:5}});
 first.books.book={page:2,paragraph:0,offset:0,fontSize:22,updatedAt:15,bookmarks:[{page:1,paragraph:0}]};
 second.books.book={page:4,paragraph:1,offset:0,fontSize:22,updatedAt:20,bookmarks:[{page:4,paragraph:0}]};
 first.studyLog['2026-11-29']={ms:5000,checkedIn:false};
 second.studyLog['2026-11-29']={ms:6000,checkedIn:true};
 const merged=sync.merge(first,sync.manifest(second));
 assert.deepEqual(merged.custom.map(row=>row.id),['custom-phone','custom-tablet']);
 assert.equal(merged.progress['custom-tablet'].reviews,7);
 assert.equal(merged.progress['custom-tablet'].lastReview,5000);
 assert.equal(merged.books.book.page,4);
 assert.deepEqual(merged.books.book.bookmarks.map(mark=>mark.page),[1,4]);
 assert.deepEqual(merged.studyLog['2026-11-29'],{ms:6000,checkedIn:true});
 assert.deepEqual(sync.manifest(merged),sync.manifest(sync.merge(second,sync.manifest(first))));
});

test('DAV 412 retry re-reads the winner and publishes both offline cards with deduplicated media',async()=>{
 let remote={revision:'"v1"',manifest:sync.manifest(device([card('a',true)]))};
 let local=device([card('b',true)]),revisions=[],transfers=[],calls=0;
 await sync.synchronize({
  read:async()=>remote,
  media:async names=>transfers.push(names),
  snapshot:()=>local,
  write:async (revision,manifest)=>{
   revisions.push(revision);
   if(calls++===0){
    remote={revision:'"v2"',manifest:sync.manifest(device([card('a',true),card('simultaneous')]))};
    return {conflict:true};
   }
   remote={revision:'"v3"',manifest};return {conflict:false};
  },
  apply:async value=>{local=value;}
 });
 assert.deepEqual(revisions,['"v1"','"v2"']);
 assert.deepEqual(transfers,[[audio,shot],[audio,shot]]);
 assert.deepEqual(local.custom.map(row=>row.id),['custom-a','custom-b','custom-simultaneous']);
 assert.deepEqual(sync.manifest(local),remote.manifest);
});

test('local edits arriving during a successful upload join the next revision, and deletions survive an offline peer',async()=>{
 let local=device([card('old'),card('removed')]),remote={revision:'',manifest:null},writes=0;
 await sync.synchronize({
  read:async()=>remote,media:async()=>{},snapshot:()=>local,apply:next=>{local=next;},
  write:async (revision,next)=>{
   if(writes++===0)local={...local,custom:[card('old'),card('new')],syncDeleted:{'custom-removed':123}};
   remote={revision:'sha-'+writes,manifest:next};return {};
  }
 });
 assert.equal(writes,2);
 assert.deepEqual(remote.manifest.data.custom.map(row=>row.id),['custom-new','custom-old']);
 const fromOffline=sync.merge(device([card('removed')]),remote.manifest);
 assert.equal(fromOffline.custom.some(row=>row.id==='custom-removed'),false);
});

test('sync, listening room and Anki controls reach their native bridge without changing local cards',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
   window.phaseFixture={log:[],mode:'idle',room:{}};
   window.Android={loadSettings:()=>'{"providers":[]}',stopSpeech(){},setTheme(){},musicCommand(){},
    phase6Command(domain,action,raw,token){
     const data=JSON.parse(raw),fixture=phaseFixture;
     fixture.log.push({domain,action,data});
     let result={};
     if(domain==='cloud'){
      if(action==='profile')result={type:'webdav',url:'https://dav.example.test/library'};
      if(action==='read')result={revision:'etag',manifest:fixture.manifest};
      if(action==='write'){
       fixture.manifest=data.manifest;
       result={conflict:false};
      }
     }
     if(domain==='room'){
      if(action==='host')fixture.room={mode:'host',name:data.name,code:'0123456789AB-ABCDEF23'};
      if(action==='scan')fixture.room={mode:'scan',rooms:['Phone']};
      if(action==='join')fixture.room={mode:'guest',name:data.name,message:'由房主控制'};
      if(action==='leave')fixture.room={mode:'idle',rooms:[],message:''};
      result={mode:'idle',rooms:[],message:'',...fixture.room};
     }
     if(domain==='anki'&&action==='export')result={sent:data.cards.length,skipped:0,problem:''};
     queueMicrotask(()=>NativeEvent('phase6Result',{...result,token}));
    }
   };
  });
  await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  await page.evaluate(async ({rows,remote})=>{
   await saveLearningRecovery(JSON.stringify(Core.emptyLearning()));
   updateLearning({custom:rows});
   phaseFixture.manifest=remote;
   nav('settings');
  },{rows:[card('offline',true)],remote:sync.manifest(device([card('peer')]))});
  await page.locator('[data-phase6=cloud]').click();
  await page.locator('#cloud-run').click();
  await page.waitForFunction(()=>!cloudRunning&&state.custom.some(row=>row.id==='custom-peer'));
  assert.equal(await page.evaluate(()=>phaseFixture.log.some(call=>call.action==='media'&&call.data.names.length===2)),true);
  await page.locator('#cloud-recovery').waitFor();
  const recovery=()=>page.evaluate(async()=>({
   imported:JSON.parse((await readLearningRecovery()).raw).custom,
   synced:JSON.parse((await readLearningRecovery(syncRecoverySlot)).raw).custom.map(row=>row.id)
  }));
  assert.deepEqual(await recovery(),{imported:[],synced:['custom-offline']});
  await page.locator('#cloud-run').click();
  await page.waitForFunction(()=>!cloudRunning);
  assert.deepEqual(await recovery(),{imported:[],synced:['custom-offline']});
  await page.locator('#modal .modal-close').click();
  await page.evaluate(()=>nav('music'));
  await page.getByLabel('唱片室选项',{exact:true}).click();
  await page.locator('[data-phase6=room]').click();
  await page.locator('#lan-host-form input').fill('Tablet');
  await page.locator('#lan-host-form [type=submit]').click();
  await page.getByLabel('加入码',{exact:true}).waitFor();
  if(process.env.KOTOBLOOM_SYNC_SCREENSHOT)await page.screenshot({path:process.env.KOTOBLOOM_SYNC_SCREENSHOT});
  assert.equal(await page.locator('.lan-code').textContent(),'0123456789AB-ABCDEF23');
  await page.locator('[data-phase6=room-leave]').click();
  await page.locator('[data-phase6=room-scan]').click();
  await page.locator('#lan-join-form input').fill('0123456789AB-ABCDEF23');
  await page.locator('#lan-join-form [type=submit]').click();
  await page.waitForFunction(()=>lanView.mode==='guest');
  await page.locator('[data-phase6=room-leave]').click();
  await page.waitForFunction(()=>lanView.mode==='idle');
  await page.locator('#modal .modal-close').click();
  await page.evaluate(()=>showTapeCard(state.custom.find(row=>row.id==='custom-offline')));
  await page.locator('[data-phase6=anki-card]').click();
  await page.locator('#anki-export-form select').selectOption('connect');
  await page.locator('#anki-export-form button[type=submit]').click();
  await page.waitForFunction(()=>$('#anki-status')?.textContent.includes('已发送 1 张'));
  const result=await page.evaluate(()=>phaseFixture.log.find(call=>call.domain==='anki'));
  assert.equal(result.data.cards[0].audioClip,audio);
  assert.equal(result.data.cards[0].imageSnap,shot);
  assert.equal(await page.evaluate(()=>state.custom.length),2);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
