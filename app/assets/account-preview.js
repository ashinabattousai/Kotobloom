'use strict';

const previewAccounts={a:'测试账号 A',b:'测试账号 B'};
const previewSessionKey='kotobloom.account-preview';
const guestLearningKey='kotobloom.learning';
const accountPreview=window.Android?.accountPreviewAvailable?.()===true;
const previewStorageKey=id=>guestLearningKey+'.account-preview.'+id;
const activePreviewAccount=(()=>{
 if(!accountPreview)return '';
 try{
  const id=localStorage.getItem(previewSessionKey);
  return Object.hasOwn(previewAccounts,id)?id:'';
 }catch{return '';}
})();
let previewBackupTimer,previewBusy=false;

function accountPreviewSettings(){
 if(!accountPreview)return '';
 return `<div class="section-head"><h2>账号</h2></div>
  <section class="card"><div class="row between wrap">
   <span>${activePreviewAccount?previewAccounts[activePreviewAccount]:'访客'}</span>
   <button type="button" class="btn secondary" id="open-account-preview">管理账号</button>
  </div><p class="sub">本地测试版 · 使用测试账号模拟备份和恢复。</p></section>`;
}

function previewSnapshot(id,record){
 return phase6('account-preview','write',{id,snapshot:SyncMerge.manifest(record)});
}

function schedulePreviewBackup(){
 if(!activePreviewAccount)return;
 clearTimeout(previewBackupTimer);
 previewBackupTimer=setTimeout(()=>{
  if(!learningReadFailed)void previewSnapshot(activePreviewAccount,state).catch(()=>toast('账号测试备份失败，记录已保存在本机。'));
 },800);
}

async function selectPreviewAccount(id,mergeGuest){
 if(!Object.hasOwn(previewAccounts,id))return;
 const {snapshot}=await phase6('account-preview','read',{id});
 const key=previewStorageKey(id),raw=localStorage.getItem(key);
 let next=raw===null?SyncMerge.merge(Core.emptyLearning(),snapshot):Core.validateImport(JSON.parse(raw));
 if(mergeGuest){
  const guest=localStorage.getItem(guestLearningKey);
  if(guest!==null)next=SyncMerge.merge(next,SyncMerge.manifest(Core.validateImport(JSON.parse(guest))));
 }
 localStorage.setItem(key,JSON.stringify(next));
 await previewSnapshot(id,next);
 localStorage.setItem(previewSessionKey,id);
 location.reload();
}

function openAccountPreview(){
 if(!accountPreview)return;
 dialog(`<h2>账号</h2><div class="phase6-form" id="account-preview-panel">
  <p class="sub">当前使用 ${activePreviewAccount?previewAccounts[activePreviewAccount]:'访客'}。测试备份保存在此设备的测试版应用中。</p>
  ${activePreviewAccount?`<div class="row wrap">
    <button type="button" class="btn" id="account-preview-save">立即保存测试备份</button>
    <button type="button" class="btn secondary" id="account-preview-logout">退出账号</button>
   </div>`:`<label for="account-preview-select">测试账号</label>
   <select id="account-preview-select">${Object.entries(previewAccounts).map(([id,name])=>`<option value="${id}">${name}</option>`).join('')}</select>
   <label for="account-preview-import"><input type="checkbox" id="account-preview-import">合并访客的学习、饮食和运动记录</label>
   <button type="button" class="btn" id="account-preview-login">登录测试账号</button>`}
  <p role="status" class="sub" id="account-preview-status"></p>
 </div>`);
 const panel=$('#account-preview-panel'),status=panel.querySelector('[role=status]');
 const action=(selector,run)=>{
  const button=panel.querySelector(selector);
  if(!button)return;
  button.onclick=async()=>{
   if(previewBusy||cloudRunning||backupBusy||tapeSaving||busy||generating){
    status.textContent='请等待当前操作完成后再试。';
    return;
   }
   previewBusy=true;
   const buttons=panel.querySelectorAll('button');
   buttons.forEach(item=>item.disabled=true);
   status.textContent='正在处理…';
   try{
    syncStudyClock(false,true);
    clearTimeout(previewBackupTimer);
    await run();
   }catch(error){status.textContent=error.message||'账号操作失败，请重试。';}
   finally{
    previewBusy=false;
    buttons.forEach(item=>item.disabled=false);
   }
  };
 };
 const backup=()=>{
  if(learningReadFailed)throw Error(damagedLearningMessage);
  return previewSnapshot(activePreviewAccount,state);
 };
 action('#account-preview-save',async()=>{
  await backup();
  status.textContent='测试备份已保存。';
 });
 action('#account-preview-logout',async()=>{
  if(!learningReadFailed)await backup();
  localStorage.removeItem(previewSessionKey);
  location.reload();
 });
 action('#account-preview-login',()=>selectPreviewAccount(
  panel.querySelector('#account-preview-select').value,panel.querySelector('#account-preview-import').checked));
}
