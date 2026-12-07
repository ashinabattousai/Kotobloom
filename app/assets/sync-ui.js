'use strict';

const phase6Calls=new Map();
let phase6Serial=0,cloudRunning=false,ankiRunning=false;
const lanView={mode:'idle',rooms:[],message:''};
const phase6Available=()=>typeof window.Android?.phase6Command==='function';

function phase6(domain,action,data={}){
 const token='phase6-'+(++phase6Serial);
 return new Promise((resolve,reject)=>{
  if(!phase6Available()){reject(Error('此功能可在 Android 应用中使用。'));return;}
 const max=domain==='anki'?900000:action==='media'?300000:domain==='account'&&action==='login'?180000:60000;
  const timeout=setTimeout(()=>receivePhase6({token,error:'请求超时。可稍后重试。'}),max);
  phase6Calls.set(token,{resolve,reject,timeout});
  try{Android.phase6Command(domain,action,JSON.stringify(data),token);}
  catch{receivePhase6({token,error:'无法调用 Android 接口。'});}
 });
}

function receivePhase6(data){
 const call=phase6Calls.get(data?.token);
 if(!call)return;
 clearTimeout(call.timeout);phase6Calls.delete(data.token);
 if(data.error)call.reject(Error(data.error));else call.resolve(data);
}

function openCloudSync(){
 if(activeCloudUid)return openCloudAccount();
 dialog(`<h2>多端同步</h2><div id="cloud-sync-panel"><p class="sub" role="status">正在读取同步设置…</p></div>`);
 const panel=$('#cloud-sync-panel');
 phase6('cloud','profile').then(profile=>renderCloudSync(panel,profile)).catch(error=>{panel.textContent=error.message;});
}

function cloudProfileForm(profile,type){
 return `<form id="cloud-sync-form" class="phase6-form">
  <label>同步位置<select id="cloud-kind" name="type">
   <option value="webdav" ${type==='webdav'?'selected':''}>WebDAV</option>
   <option value="github" ${type==='github'?'selected':''}>GitHub 私有仓库</option>
  </select></label>
  ${type==='webdav'?`<label>WebDAV 目录 HTTPS 地址<input name="url" type="url" placeholder="https://dav.example.com/kotobloom" value="${esc(profile.url||'')}" required maxlength="1024"></label>
   <label>用户名<input name="user" autocomplete="username" maxlength="120" value="${esc(profile.user||'')}"></label>
   <label>应用密码<input name="secret" type="password" autocomplete="current-password" maxlength="512"></label>`:
  `<label>所有者<input name="owner" pattern="[A-Za-z0-9-]{1,40}" maxlength="40" value="${esc(profile.owner||'')}"></label>
   <label>仓库<input name="repo" pattern="[A-Za-z0-9_.\\-]{1,100}" maxlength="100" value="${esc(profile.repo||'kotobloom-sync')}"></label>
   <label>GitHub 令牌<input name="secret" type="password" autocomplete="off" required maxlength="300"></label>`}
  <div class="row wrap"><button class="btn" type="submit">保存同步位置</button>
   ${type==='github'?'<button class="btn secondary" type="submit" data-new-repo>新建私有仓库</button>':''}</div>
 </form>`;
}

function renderCloudSync(panel,profile,type=profile.type||'webdav',editing=!profile.type){
 if(!panel.isConnected)return;
 const place=profile.type==='github'?profile.owner+'/'+profile.repo:profile.url;
 panel.innerHTML=`<p class="sub">合并词卡、复习进度、书签和学习记录。随词卡同步原声与剧照。</p>
  ${place?`<p class="phase6-address" data-user-copy>${esc(place)}</p>`:''}
  <p id="cloud-status" class="sub" aria-live="polite"></p>
  <button class="small-link" id="cloud-recovery" hidden ${cloudRunning?'disabled':''}>恢复同步前记录</button>
  ${editing?cloudProfileForm(profile,type):`<div class="row wrap">
   <button class="btn" id="cloud-run" ${cloudRunning?'disabled':''}>立即同步</button>
   <button class="btn secondary" id="cloud-edit" ${cloudRunning?'disabled':''}>换同步位置</button>
   <button class="small-link" id="cloud-forget" ${cloudRunning?'disabled':''}>移除配置</button></div>`}`;
 const status=panel.querySelector('#cloud-status'),recovery=panel.querySelector('#cloud-recovery');
 recovery.onclick=()=>undoLearningRestore(syncRecoverySlot);
 showLearningRecoveryButton(recovery,syncRecoverySlot);
 if(!editing){
  panel.querySelector('#cloud-run').onclick=()=>runCloudSync(panel);
  panel.querySelector('#cloud-edit').onclick=()=>renderCloudSync(panel,profile,type,true);
  panel.querySelector('#cloud-forget').onclick=()=>phase6('cloud','forget').then(result=>renderCloudSync(panel,result))
   .catch(error=>{status.textContent=error.message;});
  return;
 }
 const form=panel.querySelector('#cloud-sync-form');
 form.elements.type.onchange=()=>renderCloudSync(panel,profile,form.elements.type.value,true);
 form.onsubmit=async event=>{
  event.preventDefault();
  const data=Object.fromEntries(new FormData(form)),create=event.submitter?.hasAttribute('data-new-repo');
  if(data.type==='github'&&!create&&(!data.owner||!data.repo)){status.textContent='请输入仓库所有者和名称。';return;}
  const buttons=[...form.querySelectorAll('button')];
  buttons.forEach(button=>button.disabled=true);
  status.textContent=create?'正在新建私有库…':'正在检查同步位置…';
  try{
   const result=await phase6('cloud',create?'createRepo':'setup',data);
   renderCloudSync(panel,result);
  }catch(error){status.textContent=error.message;}
  finally{data.secret='';form.elements.secret.value='';buttons.forEach(button=>button.disabled=false);}
 };
}

async function runCloudSync(panel){
 if(cloudRunning||backupBusy||tapeSaving)return;
 if(learningReadFailed)return toast(damagedLearningMessage);
 cloudRunning=backupBusy=true;
 const buttons=[...panel.querySelectorAll('button')],status=panel.querySelector('#cloud-status');
 const report=message=>{if(status.isConnected)status.textContent=message;};
 buttons.forEach(button=>button.disabled=true);
 try{
  syncStudyClock(false,true);
  await tapePrune;
  let recoverySaved=false;
  const previousMedia=[];
  await SyncMerge.synchronize({
   snapshot:()=>state,
   read:()=>{report('正在读取远端学习记录…');return phase6('cloud','read');},
   media:async names=>{
    for(let i=0;i<names.length;i+=20){
     report('正在同步词卡媒体 '+Math.min(i+20,names.length)+' / '+names.length);
     await phase6('cloud','media',{names:names.slice(i,i+20)});
    }
   },
   write:(revision,manifest)=>{report('正在写入合并后的学习记录…');return phase6('cloud','write',{revision,manifest});},
   apply:async next=>{
    const manifest=SyncMerge.manifest(next);
    if(JSON.stringify(manifest)===JSON.stringify(SyncMerge.manifest(state)))return state;
    if(!recoverySaved){
     const old=await readLearningRecovery(syncRecoverySlot);
     if(old)previousMedia.push(...TapeCards.mediaRefs(JSON.parse(old.raw)));
     const current=state;
     previousMedia.push(...TapeCards.mediaRefs(current));
     await saveLearningRecovery(localStorage.getItem(learningKey),syncRecoverySlot);
     recoverySaved=true;
     if(state!==current)next=SyncMerge.merge(state,manifest);
    }
    if(!save(next))throw Error('本机学习记录无法保存。');
    return state;
   }
  }).finally(()=>releaseTapeMedia(previousMedia));
  if(route==='settings')renderSettings();
  refreshTapeMediaStatus();
  report('本机和远端的学习记录已合并。');
  toast('学习记录已同步。');
 }catch(error){report(error.message);if(!status.isConnected)toast(error.message);}
 finally{
  cloudRunning=backupBusy=false;
  buttons.forEach(button=>button.disabled=false);
  showLearningRecoveryButton(panel.querySelector('#cloud-recovery'),syncRecoverySlot);
 }
}

function openAnkiExport(cards){
 if(!cards.length)return toast('磁带词卡库还没有可导出的词卡。');
 if(ankiRunning)return toast('正在导出上一批词卡。');
 dialog(`<h2>导出到 Anki</h2><p class="sub">将 ${cards.length} 张磁带词卡及其原声、剧照发送到所选牌组。</p>
  <form id="anki-export-form" class="phase6-form">
   <label>目标<select name="type"><option value="droid">AnkiDroid</option><option value="connect">AnkiConnect</option></select></label>
   <label>牌组名称<input name="deck" maxlength="120" value="Kotobloom" required></label>
   <div id="anki-connect-fields" class="phase6-form" hidden>
    <label>服务地址<input name="url" type="url" value="http://127.0.0.1:8765" maxlength="1024"></label>
    <label>笔记类型<input name="model" value="Basic" maxlength="120"></label>
    <label>服务密钥（可选）<input name="secret" type="password" maxlength="256" autocomplete="off"></label>
   </div>
   <p id="anki-status" class="sub" aria-live="polite"></p>
   <button class="btn" type="submit">发送到 Anki</button>
  </form>`);
 const form=$('#anki-export-form');
 form.elements.type.onchange=()=>{$('#anki-connect-fields').hidden=form.elements.type.value!=='connect';};
 form.onsubmit=async event=>{
  event.preventDefault();
  if(ankiRunning||tapeSaving||backupBusy)return;
  const status=$('#anki-status'),button=form.querySelector('button[type=submit]');
  button.disabled=true;ankiRunning=true;
  const info=Object.fromEntries(new FormData(form));
  let sent=0,skipped=0;
  try{
   for(let start=0;start<cards.length;start+=100){
    if(!form.isConnected)break;
    status.textContent='正在发送 '+Math.min(cards.length,start+100)+' / '+cards.length;
    const result=await phase6('anki','export',{...info,cards:cards.slice(start,start+100)});
    sent+=result.sent;skipped+=result.skipped;
    if(result.problem)throw Error(result.problem);
   }
   const message='已发送 '+sent+' 张，跳过 '+skipped+' 张已导出的词卡。';
   if(status.isConnected)status.textContent=message;else toast(message);
  }catch(error){
   const message=(sent?'已发送 '+sent+' 张。':'')+error.message;
   if(status.isConnected)status.textContent=message;else toast(message);
  }finally{info.secret='';form.elements.secret.value='';button.disabled=false;ankiRunning=false;}
 };
}

function showListeningRoom(){
 dialog(`<h2>局域网一起听</h2><p id="lan-message" class="sub" aria-live="polite"></p><div id="lan-controls"></div>`);
 const panel=$('#lan-controls');
 panel.addEventListener('submit',event=>{
  const form=event.target;
  event.preventDefault();
  const data=Object.fromEntries(new FormData(form));
  if(form.id==='lan-host-form')sendRoom('host',data);
  if(form.id==='lan-join-form')sendRoom('join',data);
 });
 $('#modal').addEventListener('close',()=>{
  if(lanView.mode==='scan')sendRoom('stopScan');
 },{once:true});
 paintListeningRoom();
 sendRoom('status');
}

function sendRoom(action,data={}){
 return phase6('room',action,data).then(receiveLanRoom).catch(error=>{
  const message=$('#lan-message');
  if(message)message.textContent=error.message;else toast(error.message);
 });
}

function receiveLanRoom(value){
 Object.assign(lanView,{name:'',code:'',...value});
 const room=$('.record-room');
 if(room)room.dataset.roomRole=lanView.mode;
 for(const button of document.querySelectorAll('[data-phase6=room]')){
  button.textContent=lanView.mode==='host'?'一起听 · 房主':lanView.mode==='guest'?'一起听 · 已加入':'一起听';
 }
 paintListeningRoom();
}

function paintListeningRoom(){
 const panel=$('#lan-controls');
 if(!panel||!$('#modal').open)return;
 const current=lanView;
 $('#lan-message').textContent=current.message||'手机和平板需连到同一个 Wi-Fi。';
 const key=JSON.stringify([current.mode,current.name,current.code,current.rooms]);
 if(panel.dataset.key===key)return;
 panel.dataset.key=key;
 const keep=panel.querySelector('[name=code]')?.value||'';
 const selected=panel.querySelector('select')?.value||'';
 if(current.mode==='host'){
  panel.innerHTML=`<p><strong data-user-copy>${esc(current.name)}</strong></p>
   <p class="sub">把加入码交给同一 Wi-Fi 的设备。房主当前播放的音频和歌词会共享到房间。</p>
   <output class="lan-code" aria-label="加入码">${esc(current.code)}</output>
   <button class="btn secondary" data-phase6="room-leave">结束房间</button>`;
 }else if(['guest','joining','opening'].includes(current.mode)){
  panel.innerHTML=`<p data-user-copy>${esc(current.name||'正在连接…')}</p>
   <button class="btn secondary" data-phase6="room-leave">${current.mode==='guest'?'离开房间':'取消'}</button>`;
 }else if(current.mode==='scan'){
  panel.innerHTML=current.rooms.length?`<form id="lan-join-form" class="phase6-form">
   <label>发现的房间<select name="name">${current.rooms.map(name=>`<option ${name===selected?'selected':''} value="${esc(name)}">${esc(name)}</option>`).join('')}</select></label>
   <label>加入码<input name="code" value="${esc(keep)}" required maxlength="21" autocapitalize="characters" autocomplete="off"></label>
   <button class="btn" type="submit">加入房间</button>
  </form>`:'<p class="sub" role="status">正在搜索同一 Wi-Fi 的房间…</p>';
  panel.innerHTML+='<button class="small-link" data-phase6="room-leave">停止搜索</button>';
 }else{
  panel.innerHTML=`<form id="lan-host-form" class="phase6-form">
   <label>房间名称<input name="name" maxlength="16" placeholder="放課後テープ"></label>
   <div class="row wrap"><button class="btn" type="submit">建房</button>
   <button class="btn secondary" type="button" data-phase6="room-scan">搜索房间</button></div>
  </form>`;
 }
}

document.addEventListener('click',event=>{
 const button=event.target.closest('[data-phase6]');
 if(!button||button.disabled)return;
 switch(button.dataset.phase6){
  case 'cloud':return openCloudSync();
  case 'room':return showListeningRoom();
  case 'room-scan':return sendRoom('scan');
  case 'room-leave':return sendRoom('leave');
  case 'anki-library':return openAnkiExport(state.custom.filter(card=>card.sourceRef));
  case 'anki-card':{
   const card=state.custom.find(item=>item.id===button.dataset.value);
   if(card)return openAnkiExport([card]);
  }
 }
});
