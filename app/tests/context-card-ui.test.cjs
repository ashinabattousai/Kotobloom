'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const file=pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href;

function wave(seconds){
 const rate=8000,frames=rate*seconds;
 const bytes=Buffer.alloc(44+frames*2);
 bytes.write('RIFF',0);bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);
 bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);
 bytes.writeUInt32LE(rate,24);bytes.writeUInt32LE(rate*2,28);bytes.writeUInt16LE(2,32);
 bytes.writeUInt16LE(16,34);bytes.write('data',36);bytes.writeUInt32LE(frames*2,40);
 for(let i=0;i<frames;i++)bytes.writeInt16LE(Math.round(10000*Math.sin(2*Math.PI*440*i/rate)),44+i*2);
 return Array.from(bytes);
}

(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try {
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const click=(action,value)=>page.locator(`[data-action="${action}"]${value?`[data-value="${value}"]`:''}`).first().click();
  await page.goto(file);
  await page.evaluate(()=>openBook(3));
  await page.getByRole('button',{name:'クラスメイト',exact:true}).first().click();
  await click('tape-mine-book');
  const draft=page.locator('#tape-draft-context');
  const base=await draft.innerText();
  await page.locator('[data-tape-expand=after]').click();
  assert.notEqual(await draft.innerText(),base);
  await page.locator('#tape-card-form [type=submit]').click();
  assert.equal(await page.evaluate(()=>state.custom.at(-1).sourceRef.page),3);
  assert.equal(await page.evaluate(()=>route),'book');
  await page.reload();
  await page.evaluate(()=>showLibraryOverview());
  await click('tape-library');
  await click('tape-view','source');
  await click('tape-review-work');
  await click('reveal');
  assert.equal(await page.locator('.ratings button').count(),4);
  await click('tape-jump');
  await page.locator('#book-peek-title').waitFor();
  assert.equal(await page.locator('#book-peek-title').textContent(),'クラスメイト');
  assert.equal(await page.evaluate(()=>bookPage),3);

  await page.evaluate(async raw=>{
   const material={id:'test-listening',title:'听力样片',name:'test.wav',lang:'ja',created:Date.now(),
    offset:0,position:0,marked:[],blob:new Blob([Uint8Array.from(raw)],{type:'audio/wav'}),
    cues:[{start:200,end:850,text:'前の文。'},{start:1100,end:2000,text:'本の文。',translation:'正文。'},{start:2200,end:2800,text:'次の文。'}]};
   await writePersonal(material);
   personalItems=[material];
   nav('personal-listening');
   openPersonalPlayer(material);
  },wave(4));
  await page.waitForFunction(()=>personalSession?.ready);
  async function mine(){
   await page.evaluate(()=>{personalSession.requested=1;paintPersonalPlayer();});
   await click('tape-mine-listening');
   await page.locator('[data-tape-expand=after]').click();
   await page.locator('#tape-meaning').fill('选中字幕');
   await page.locator('#tape-card-form [type=submit]').click();
   await page.locator('#modal').waitFor({state:'hidden'});
   return page.evaluate(()=>state.custom.at(-1));
  }
  const first=await mine(),second=await mine();
  assert.equal(first.audioClip,second.audioClip);
  assert.equal(first.sourceRef.startMs,980);
  assert.equal(first.sourceRef.endMs,3000);
  assert.equal(first.example,'本の文。\n次の文。');
  assert.equal(first.translation,'正文。');
  await page.evaluate(()=>showLibraryOverview());
  await click('tape-library');

  await click('tape-jump',first.id);
  await page.waitForFunction(()=>personalSession?.ready&&Math.abs(personalSession.position-980)<20);
  // Remove the original source. The new card must still play its own offline audio.
  await page.evaluate(async()=>{
   await writePersonal(personalSession.material,true);
   personalItems=null;
   showLibraryOverview();
  });
  await click('tape-library');
  await click('tape-audio',first.id);
  await page.waitForFunction(()=>tapePlaying?.player.currentTime>0.05);
  assert.ok(await page.evaluate(()=>tapePlaying.player.duration>1.9));
  async function remove(id){
   await click('word-detail',id);
   await click('delete-word',id);
   await page.locator('#confirm-action').click();
   await page.evaluate(()=>tapePrune);
  }
  await remove(first.id);
  assert.ok(await page.evaluate(async name=>!!await tapeMediaRead(name),first.audioClip));
  await remove(second.id);
  assert.equal(await page.evaluate(async name=>!!await tapeMediaRead(name),first.audioClip),false);
  assert.deepEqual(errors,[]);
  await page.close();

  const android=await browser.newPage();
  await android.addInitScript(()=>{
   window.backupCalls=[];
   window.Android={
    loadSettings:()=>JSON.stringify({providers:[],active:''}),
    stopSpeech(){},
    captureCardAudio(){},
    exportBackup(data){backupCalls.push(['json',JSON.parse(data)]);},
    exportCardBackup(data,media){backupCalls.push(['zip',JSON.parse(data),JSON.parse(media)]);},
    commitCardBackup(key,token){backupCalls.push(['commit',key]);queueMicrotask(()=>NativeEvent('tapeMedia',{token}));},
    discardCardBackup(key){backupCalls.push(['discard',key]);},
    removeCardMedia(_,__,token){queueMicrotask(()=>NativeEvent('tapeMedia',{token}));}
   };
  });
  await android.goto(file);
  await android.evaluate(card=>{
   state.custom=[card];
   state.saved[card.id]=true;
   save();
   nav('settings');
  },first);
  await android.locator('[data-action=export]').click();
  await android.waitForFunction(()=>backupCalls.some(call=>call[0]==='zip'));
  assert.deepEqual(await android.evaluate(()=>backupCalls.find(call=>call[0]==='zip')[2]),[first.audioClip]);
  await android.locator('[data-action=export-json]').click();
  await android.waitForFunction(()=>backupCalls.some(call=>call[0]==='json'));
  assert.equal(await android.evaluate(()=>backupCalls.find(call=>call[0]==='json')[1].custom[0].audioClip),undefined);
  await android.evaluate(()=>{
   const [,data,media]=backupCalls.find(call=>call[0]==='zip');
   data.custom[0].meaning='来自备份';
   NativeEvent('tapeBackup',{token:'bad',raw:JSON.stringify(data),media:[]});
   NativeEvent('tapeBackup',{token:'cancelled',raw:JSON.stringify(data),media});
  });
  await android.locator('#modal [data-action=close]').first().click();
  await android.waitForFunction(()=>backupCalls.some(call=>call[0]==='discard'&&call[1]==='cancelled'));
  await android.evaluate(()=>{
   const [,data,media]=backupCalls.find(call=>call[0]==='zip');
   data.custom[0].meaning='来自备份';
   NativeEvent('tapeBackup',{token:'confirmed',raw:JSON.stringify(data),media});
  });
  await android.locator('#confirm-action').click();
  await android.waitForFunction(()=>state.custom[0].meaning==='来自备份'&&!backupBusy);
  assert.deepEqual(await android.evaluate(()=>backupCalls.filter(call=>call[0]==='commit')),[['commit','confirmed']]);
  assert.equal(await android.evaluate(async()=>JSON.parse((await readLearningRecovery()).raw).custom[0].meaning),'选中字幕');
  console.log('PASS: book point and return, real browser clip playback without the original, deduplication and deletion, source review, Android backup bridge and recovery.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
