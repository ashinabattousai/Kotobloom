'use strict';

const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try {
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
   window.Android={
    loadSettings:()=>'{"providers":[],"active":""}',stopSpeech(){},
    exportBackup:text=>{window.savedBackup=JSON.parse(text);},
    pickPersonalFile:(token,kind)=>{window.lastPick={token,kind};},
    openPersonalAudio:(id,token)=>{window.openedAudio={id,token};},
    releasePersonalAudio(){}
   };
  });
  await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  assert.equal(await page.evaluate(()=>studyResourcesReady),false);
  assert.equal(await page.locator('script[src="library-data.js"],script[src="book-data.js"],script[src="lexicon.js"],script[src="word-card-defaults.js"]').count(),0);
  const action=(id)=>page.locator('[data-action="'+id+'"]').first();
  const material={id:'local-audio',name:'test.wav',title:'听力样例',lang:'ja',
   cues:[{start:0,end:3000,text:'こんにちは'}],position:1482,offset:25,marked:[0],created:1710000000000};
  await page.evaluate(async material=>{
   await writePersonal({...material,audioId:'device-audio'});
   updateLearning({nickname:'备份版本'});
   nav('settings');
  },material);
  await action('export').click();
  await page.waitForFunction(()=>window.savedBackup);
  const exported=await page.evaluate(()=>window.savedBackup);
  assert.deepEqual(exported.personalListening,[material]);
  await page.evaluate(async material=>{
   await writePersonal(material,true);
   updateLearning({nickname:'导入前的数据'});
   NativeEvent('import',JSON.stringify(savedBackup));
  },material);
  assert.match(await page.locator('#modal').innerText(),/听力 1 份/);
  assert.equal(await page.evaluate(()=>state.nickname),'导入前的数据');
  await page.locator('#confirm-action').click();
  await page.waitForFunction(()=>!backupBusy);
  assert.equal(await page.evaluate(()=>state.nickname),'备份版本');
  assert.deepEqual(await page.evaluate(()=>personalRecords()),[{...material,needsAudio:true}]);
  await action('undo-learning-restore').click();
  await page.locator('#confirm-action').click();
  await page.waitForFunction(()=>!backupBusy);
  assert.equal(await page.evaluate(()=>state.nickname),'导入前的数据');

  await page.evaluate(()=>nav('personal-listening'));
  await action('personal-open').click();
  await page.locator('#confirm-action').click();
  assert.equal(await page.evaluate(()=>lastPick.kind),'audio');
  await page.evaluate(()=>NativeEvent('personalFile',{...lastPick,id:'new-device-audio',name:'test.wav'}));
  await page.getByRole('status').getByText('已重新关联音频。').waitFor();
  assert.deepEqual(await page.evaluate(async()=>{
   const [row]=await personalRecords();
   return [row.audioId,row.needsAudio,row.position,row.marked,row.cues[0].text];
  }),['new-device-audio',false,1482,[0],'こんにちは']);
  await action('personal-open').click();
  assert.equal(await page.evaluate(()=>openedAudio.id),'new-device-audio');
  await page.evaluate(()=>nav('lookup'));
  assert.equal(await page.evaluate(()=>studyResourcesReady),false);
  await page.locator('#lookup-input').fill('abandon');
  await page.locator('.lookup-word-list .compact-word').first().waitFor();
  assert.equal(await page.evaluate(()=>lookupResourcesReady),true);
  assert.equal(await page.evaluate(()=>studyResourcesReady),false,'Lookup leaves unrelated learning resources deferred');
  assert.equal(await page.locator('#lookup-input').count(),1);
  assert.deepEqual(errors,[]);
  console.log('PASS deferred study resources, backup preview, undo and personal media relink');
 } finally {
  await browser.close();
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
