'use strict';

const learningRecoverySlot='previous-learning';
const syncRecoverySlot='previous-sync';
let backupBusy=false;

function portableListening(material) {
 return {
  id:material.id, title:material.title, name:material.name, lang:material.lang,
  cues:material.cues, position:material.position, offset:material.offset,
  marked:material.marked, created:material.created
 };
}

function validateListeningBackup(records) {
 if(!Array.isArray(records))throw Error('听力资料格式无效。');
 const ids=new Set();
 return records.map(record=>{
  if(!record||typeof record.id!=='string'||!/^[a-z0-9-]{1,100}$/i.test(record.id)||ids.has(record.id)||
     typeof record.title!=='string'||typeof record.name!=='string'||!['en','ja'].includes(record.lang)||
     !Array.isArray(record.cues)||record.cues.length>4000||
     !Array.isArray(record.marked)||!Number.isFinite(record.created)||
     !Number.isFinite(record.position)||record.position<0||!Number.isFinite(record.offset)||Math.abs(record.offset)>300000)
   throw Error('听力资料格式无效。');
  ids.add(record.id);
  let previous=-1;
  const cues=record.cues.map(cue=>{
   if(!cue||!Number.isSafeInteger(cue.start)||cue.start<0||cue.start<previous||
      !Number.isSafeInteger(cue.end)||cue.end<=cue.start||typeof cue.text!=='string'||!cue.text)
    throw Error('听力字幕格式无效。');
   previous=cue.start;
   return {start:cue.start,end:cue.end,text:cue.text,...(typeof cue.translation==='string'?{translation:cue.translation}:{})};
  });
  if(record.marked.some(index=>!Number.isInteger(index)||index<0||index>=cues.length))
   throw Error('听力标记格式无效。');
  return {...portableListening(record),title:record.title.slice(0,120),name:record.name.slice(0,1024),
   cues,marked:[...new Set(record.marked)],needsAudio:true};
 });
}

async function readLearningRecovery(slot=learningRecoverySlot) {
 const db=await personalDatabase();
 return new Promise((resolve,reject)=>{
  const request=db.transaction('recovery').objectStore('recovery').get(slot);
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 });
}

async function saveLearningRecovery(raw,slot=learningRecoverySlot) {
 const db=await personalDatabase();
 return new Promise((resolve,reject)=>{
  const transaction=db.transaction('recovery','readwrite');
  transaction.oncomplete=resolve;
  transaction.onabort=()=>reject(transaction.error);
  transaction.objectStore('recovery').put({raw:raw??JSON.stringify(Core.emptyLearning())},slot);
 });
}

async function mergeListeningBackup(records) {
 if(!records.length)return 0;
 const db=await personalDatabase();
 const added=await new Promise((resolve,reject)=>{
  const transaction=db.transaction('materials','readwrite');
  const store=transaction.objectStore('materials');
  const request=store.getAllKeys();
  let count=0;
  transaction.oncomplete=()=>resolve(count);
  transaction.onabort=()=>reject(transaction.error);
  request.onsuccess=()=>{
   const existing=new Set(request.result);
   for(const record of records) {
    if(existing.has(record.id))continue;
    store.add(record);
    count++;
   }
  };
 });
 personalItems=null;
 return added;
}

async function exportLearningBackup(lightweight=false) {
 if(!native)return toast('APK 中可将学习备份保存到系统文件夹。');
 if(backupBusy||tapeSaving)return;
 if(learningReadFailed) {
  if(unreadableLearning!==null)Android.exportBackup(unreadableLearning);
  else toast(damagedLearningMessage);
  return;
 }
 backupBusy=true;
 try {
  rememberPersonal();
  const materials=await personalRecords();
  syncStudyClock(false,true);
  const data={...state,exportedAt:Date.now(),personalListening:materials.map(portableListening)};
  const media=TapeCards.mediaRefs(data);
  if(media.length&&!lightweight&&hasNativeTapeMedia()){
   Android.exportCardBackup(JSON.stringify(data),JSON.stringify(media));
  }else{
   if(media.length)data.custom=data.custom.map(({audioClip,audioDurationMs,imageSnap,...card})=>card);
   Android.exportBackup(JSON.stringify(data));
  }
 } catch {
  toast('无法读取听力资料，未导出备份。');
 } finally {
  backupBusy=false;
 }
}

function previewLearningBackup(raw,archive=null) {
 const discard=()=>{if(archive)Android.discardCardBackup(archive.token);};
 if(backupBusy||busy||generating||tapeSaving){
  discard();
  return toast('请等待当前操作完成后再导入备份。');
 }
 let imported,materials,data;
 try {
  data=JSON.parse(raw);
  imported=Core.validateImport(data);
  materials=data.personalListening===undefined?[]:validateListeningBackup(data.personalListening);
  if(archive&&JSON.stringify(TapeCards.mediaRefs(imported))!==JSON.stringify([...archive.media].sort()))
   throw Error('词卡原声与备份清单不一致。');
 } catch(error) {
  discard();
  return toast('导入失败：'+error.message);
 }
 const timestamp=Number.isFinite(data.exportedAt)?new Date(data.exportedAt):null;
 const date=timestamp&&!isNaN(timestamp)?timestamp.toLocaleString():'旧版备份（未记录导出时间）';
 const summary=date+'。学习记录 '+Object.keys(imported.studyLog).length+' 天，自建词卡 '+imported.custom.length+
  ' 张，饮食 '+imported.foodDiary.entries.length+' 项，听力 '+materials.length+' 份。整份恢复会替换学习和饮食记录，原数据可撤回。已有听力材料会保留。'+
  (imported.localBooks.length?'换设备时，打开本地读物可重新关联原本地读物文件。':'');
 let confirmed=false;
 confirmDialog('恢复这份备份？',summary+(archive?' 原声 '+archive.media.length+' 段。':''),()=>{
  confirmed=true;
  applyLearningBackup(imported,materials,archive);
 });
 if(imported.foodDiary.entries.length){
  $('#confirm-action').textContent='整份恢复';
  const merge=document.createElement('button');
  merge.type='button';
  merge.className='btn secondary';
  merge.id='merge-backup-food';
  merge.textContent='只合并饮食记录';
  merge.onclick=()=>{
   closeDialog();
   const days=[...new Set(imported.foodDiary.entries.map(entry=>entry.day))].sort();
   const period=days.length===1?days[0]:days[0]+' 至 '+days.at(-1);
   confirmDialog('合并饮食记录？',period+'，备份中有 '+imported.foodDiary.entries.length+' 条。已存在的记录会跳过。',
    ()=>mergeFoodBackup(imported.foodDiary.entries));
  };
  $('#confirm-action').before(merge);
 }
 if(archive)$('#modal').addEventListener('close',()=>{if(!confirmed)discard();},{once:true});
}

async function mergeFoodBackup(imported){
 if(backupBusy||learningReadFailed)return toast('当前无法合并饮食记录，请稍后再试。');
 const diary=state.foodDiary;
 const existing=new Set(diary.entries.map(entry=>entry.id));
 const added=imported.filter(entry=>!existing.has(entry.id));
 if(!added.length)return toast('这份备份的饮食记录已存在。');
 backupBusy=true;
 try{
  const current=localStorage.getItem(learningKey);
  await saveLearningRecovery(current);
  if(localStorage.getItem(learningKey)!==current)return toast('本机记录已更新，请重新合并。');
  if(!updateLearning({foodDiary:{...diary,entries:diary.entries.concat(added)}}))return;
  if(route==='settings')renderSettings();
  if(route==='food-diary')renderFoodDiary();
  toast('已合并 '+added.length+' 条饮食记录。');
 }catch{
  toast('无法保存恢复点，饮食记录未变更。');
 }finally{
  backupBusy=false;
 }
}

async function applyLearningBackup(imported,materials=[],archive=null,slot=learningRecoverySlot) {
 if(backupBusy||busy||generating||tapeSaving){
  if(archive)Android.discardCardBackup(archive.token);
  return toast('请等待当前操作完成后再恢复备份。');
 }
 backupBusy=true;
 let learningSaved=false,mediaCommitted=false,previousMedia=[];
 try {
  const current=localStorage.getItem(learningKey);
  const next=JSON.stringify(imported);
  await tapePrune;
  if(archive){
   await requestTapeMedia('commitCardBackup',archive.token);
   mediaCommitted=true;
  }
  if(current!==next) {
   const previousRecovery=await readLearningRecovery(slot);
   try{if(previousRecovery)previousMedia=TapeCards.mediaRefs(JSON.parse(previousRecovery.raw));}catch{}
   if(TapeCards.mediaRefs(state).length)previousMedia.push(...TapeCards.mediaRefs(state));
   await saveLearningRecovery(current,slot);
   if(localStorage.getItem(learningKey)!==current)
    return toast('学习记录已更新，请重新确认恢复。');
   if(!writeLearning(imported))return;
   useRestoredLearning(imported);
  }
  learningSaved=true;
  const added=await mergeListeningBackup(materials);
  if(route==='settings')renderSettings();
  if(route===personalRoute&&!personalSession)renderPersonalListening();
  toast(added?'备份已恢复。'+added+' 份听力材料待关联音频。':'学习记录已恢复。');
 } catch {
  toast(learningSaved?'学习记录已恢复，听力资料导入失败。可重新导入同一份备份。':
   archive?'无法恢复词卡备份，当前记录未被替换。':'无法保存恢复点，当前记录未被替换。');
 } finally {
  if(archive&&!mediaCommitted)Android.discardCardBackup(archive.token);
  if(mediaCommitted&&!learningSaved)previousMedia.push(...archive.media);
  await releaseTapeMedia(previousMedia);
  backupBusy=false;
 }
}

async function undoLearningRestore(slot=learningRecoverySlot) {
 if(backupBusy)return;
 try {
  const recovery=await readLearningRecovery(slot);
  if(!recovery)return toast('没有可撤回的恢复记录。');
  const previous=Core.validateImport(JSON.parse(recovery.raw));
  const sync=slot===syncRecoverySlot;
  confirmDialog(sync?'恢复同步前的本机记录？':'撤销上次导入？',
   sync?'这会恢复本机的学习和饮食记录，下一次同步仍会合并远端记录。':'恢复导入前的学习和饮食记录。听力材料会保留。',
   ()=>applyLearningBackup(previous,[],null,slot));
 } catch {
  toast('无法读取上次恢复点。');
 }
}

async function showLearningRecoveryButton(button,slot=learningRecoverySlot) {
 if(!button)return;
 try {
  const recovery=await readLearningRecovery(slot);
  if(recovery) {
   Core.validateImport(JSON.parse(recovery.raw));
   button.hidden=false;
  }
 } catch {}
}
