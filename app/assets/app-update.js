'use strict';

let appUpdate=(()=>{
 try{
  const raw=window.Android?.appUpdateState?.();
  return raw?JSON.parse(raw):null;
 }catch{return null;}
})();
let hiddenUpdateVersion='';

function appUpdateSettings(){
 if(!appUpdate)return '';
 return `<section id="app-update-settings" class="card" aria-labelledby="app-update-title">
  <div class="row between wrap"><h2 id="app-update-title">应用更新</h2><span class="sub" id="app-update-current"></span></div>
  <p id="app-update-status" class="sub" role="status"></p>
  <progress id="app-update-progress" max="100" value="0" aria-label="更新下载进度" hidden></progress>
  <p id="app-update-notes" class="sub" hidden></p>
  <div class="row wrap"><button type="button" class="btn secondary" data-app-update="check">检查更新</button>
   <button type="button" class="btn" data-app-update="download" hidden>下载安装包</button>
   <button type="button" class="btn" data-app-update="install" hidden>安装更新</button></div>
  <label class="app-update-auto"><input id="app-update-auto" type="checkbox">在非计费网络自动下载更新</label>
 </section>`;
}

function paintAppUpdate(){
 if(!appUpdate)return;
 const {status,current,latest,notes,progress,message,auto}=appUpdate;
 const banner=$('#app-update-banner');
 const available=status==='ready'||status==='available';
 banner.hidden=!available||latest===hiddenUpdateVersion;
 if(!banner.hidden){
  banner.querySelector('span').textContent=status==='ready'?'新版 '+latest+' 已下载':'有新版本 '+latest;
  banner.querySelector('[data-app-update="open"]').textContent=status==='ready'?'查看并安装':'查看更新';
 }
 const panel=$('#app-update-settings');
 if(!panel)return;
 const summary={idle:'检查是否有可用更新。',checking:'正在检查更新…',current:'当前已是最新版本。',unpublished:'更新通道暂无发布。',
  available:'可更新到 '+latest+'。',downloading:'正在下载 '+latest+'…',ready:'新版 '+latest+' 可以安装。',
  error:'更新操作失败，请重试。'};
 const busy=status==='checking'||status==='downloading';
 panel.querySelector('#app-update-current').textContent='当前版本 '+current;
 panel.querySelector('#app-update-status').textContent=message||summary[status]||'';
 const progressBar=panel.querySelector('#app-update-progress');
 progressBar.hidden=status!=='downloading';
 progressBar.value=Number.isFinite(progress)?progress:0;
 const details=panel.querySelector('#app-update-notes');
 details.hidden=!notes;
 details.textContent=notes||'';
 panel.querySelector('[data-app-update="check"]').disabled=busy;
 panel.querySelector('[data-app-update="download"]').hidden=status!=='available'&&!(status==='error'&&latest);
 panel.querySelector('[data-app-update="install"]').hidden=status!=='ready';
 panel.querySelector('#app-update-auto').checked=auto===true;
}

function receiveAppUpdate(status){
 if(!appUpdate||!status||typeof status.status!=='string')return;
 appUpdate=status;
 paintAppUpdate();
}

function startAppUpdates(){
 if(!appUpdate)return;
 const check=()=>{if(!document.hidden)Android.appUpdateCommand('auto');};
 document.addEventListener('visibilitychange',check);
 window.addEventListener('online',check);
 setTimeout(check,1600);
 setInterval(check,6*60*60*1000);
 paintAppUpdate();
}

document.addEventListener('click',event=>{
 const action=event.target.closest('[data-app-update]')?.dataset.appUpdate;
 if(!action||!appUpdate)return;
 if(action==='open'){
  nav('settings');
  requestAnimationFrame(()=>$('#app-update-settings')?.scrollIntoView({block:'center'}));
  return;
 }
 if(action==='dismiss'){
  hiddenUpdateVersion=appUpdate.latest;
  paintAppUpdate();
  return;
 }
 Android.appUpdateCommand(action);
});

document.addEventListener('change',event=>{
 if(appUpdate&&event.target.id==='app-update-auto')
  Android.appUpdateCommand(event.target.checked?'autoOn':'autoOff');
});
