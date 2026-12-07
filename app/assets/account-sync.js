'use strict';

function getCloudAccount(){
 try{
  const raw=window.Android?.accountProfile?.();
  return raw?JSON.parse(raw):null;
 }catch{return null;}
}
const cloudAccount=getCloudAccount();
const cloudAccountKey='kotobloom.cloud-account';
const cloudLearningKey=uid=>'kotobloom.learning.cloud.'+uid;
const validCloudUid=uid=>typeof uid==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(uid);
const activeCloudUid=(()=>{
 if(!validCloudUid(cloudAccount?.uid))return '';
 try{return localStorage.getItem(cloudAccountKey)===cloudAccount.uid?cloudAccount.uid:'';}
 catch{return '';}
})();
let accountSyncTimer,accountSyncWork=null,accountAction=false,accountSyncMessage='';

function cloudAccountSettings(){
 if(!cloudAccount)return '';
 return `<div class="section-head"><h2>账号</h2></div><section class="card">
  <div class="row between wrap"><span>${activeCloudUid?esc(cloudAccount.email||'已登录'):'访客'}</span>
  <button type="button" class="btn secondary" id="open-cloud-account">${activeCloudUid?'管理账号':'登录或恢复记录'}</button></div>
 </section>`;
}

function accountTransport(uid){
 return {
  read:()=>phase6('account','read',{uid}),
  write:(revision,manifest)=>phase6('account','write',{uid,revision,manifest}),
  media:async()=>{}
 };
}

function updateAccountStatus(message){
 accountSyncMessage=message;
 const status=$('#cloud-account-status');
 if(status?.isConnected)status.textContent=message;
}

function syncCloudAccount(){
 if(!activeCloudUid)return Promise.resolve();
 if(accountSyncWork)return accountSyncWork;
 if(learningReadFailed||backupBusy||tapeSaving||cloudRunning)return Promise.resolve();
 updateAccountStatus('正在同步账号记录…');
 accountSyncWork=SyncMerge.synchronize({
  ...accountTransport(activeCloudUid),
  snapshot:()=>state,
  apply:async next=>{
   if(JSON.stringify(SyncMerge.manifest(next))===JSON.stringify(SyncMerge.manifest(state)))return state;
   const before=state;
   await saveLearningRecovery(localStorage.getItem(learningKey),syncRecoverySlot);
   if(state!==before)next=SyncMerge.merge(state,SyncMerge.manifest(next));
   if(!writeLearning(next))throw Error('本机无法保存同步记录。');
   state=next;
   if(route==='settings'||route==='food-diary')render();
   return state;
  }
 }).then(()=>updateAccountStatus('记录已同步。'),error=>{
  updateAccountStatus(error.message||'同步暂时失败，记录已保存在本机。');
 }).finally(()=>{accountSyncWork=null;});
 return accountSyncWork;
}

function scheduleCloudAccountSync(delay=2200){
 if(!activeCloudUid||document.hidden)return;
 clearTimeout(accountSyncTimer);
 accountSyncTimer=setTimeout(()=>{void syncCloudAccount();},delay);
}

function startCloudAccountSync(){
 if(!activeCloudUid)return;
 document.addEventListener('visibilitychange',()=>scheduleCloudAccountSync(500));
 window.addEventListener('online',()=>scheduleCloudAccountSync(500));
 setInterval(()=>{if(!document.hidden)void syncCloudAccount();},60000);
 scheduleCloudAccountSync(500);
}

async function activateCloudAccount(mergeGuest){
 const {uid}=await phase6('account','login');
 if(!validCloudUid(uid))throw Error('无法读取登录账号。');
 const key=cloudLearningKey(uid);
 const raw=localStorage.getItem(key);
 let next=raw===null?Core.emptyLearning():Core.validateImport(JSON.parse(raw));
 if(mergeGuest&&localStorage.getItem(guestLearningKey)!==null){
  if(learningReadFailed)throw Error(damagedLearningMessage);
  next=SyncMerge.merge(next,SyncMerge.manifest(state));
 }
 await SyncMerge.synchronize({
  ...accountTransport(uid),snapshot:()=>next,apply:async record=>{
   localStorage.setItem(key,JSON.stringify(record));
   next=record;
   return record;
  }
 });
 localStorage.setItem(cloudAccountKey,uid);
 location.reload();
}

function openCloudAccount(){
 dialog(`<h2>Google 账号</h2><div class="phase6-form" id="cloud-account-panel">
  ${activeCloudUid?`<p data-user-copy>${esc(cloudAccount.email||'已登录')}</p>
  <div class="row wrap"><button type="button" class="btn" data-cloud-account="sync">立即同步</button>
  <button type="button" class="btn secondary" data-cloud-account="logout">退出账号</button></div>`:`
  <p class="sub">登录后可恢复词卡文字、学习进度、饮食和运动记录。原声和剧照可通过本地备份转移。</p>
  <label class="account-import"><input type="checkbox" id="cloud-account-import">合并此设备的访客记录</label>
  <div class="row wrap"><button type="button" class="btn" data-cloud-account="login">使用 Google 登录</button>
  ${getCloudAccount()?.uid?'<button type="button" class="btn secondary" data-cloud-account="logout">退出当前 Google 账号</button>':''}</div>`}
  <p class="sub" role="status" id="cloud-account-status">${esc(accountSyncMessage)}</p>
 </div>`);
 const panel=$('#cloud-account-panel');
 panel.onclick=async event=>{
  const action=event.target.closest('[data-cloud-account]')?.dataset.cloudAccount;
  if(!action||accountAction||backupBusy||tapeSaving||busy||generating)return;
  accountAction=true;
  const controls=panel.querySelectorAll('button,input');
  controls.forEach(control=>control.disabled=true);
  try{
   if(action==='login'){
    updateAccountStatus('正在连接 Google 和云端记录…');
    syncStudyClock(false,true);
    await activateCloudAccount(panel.querySelector('#cloud-account-import').checked);
   }else if(action==='logout'){
    syncStudyClock(false,true);
    if(activeCloudUid)await syncCloudAccount();
    await phase6('account','logout');
    localStorage.removeItem(cloudAccountKey);
    location.reload();
   }else await syncCloudAccount();
  }catch(error){updateAccountStatus(error.message||'账号操作失败，请重试。');}
  finally{
   accountAction=false;
   controls.forEach(control=>control.disabled=false);
  }
 };
}
