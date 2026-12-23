'use strict';

function sourceHubEntry(){
 return `<button type="button" id="source-hub-open" class="card" aria-controls="source-hub">
  <span><strong>源设置</strong><small>词典与服务、书源、食物库、音源和片源</small></span>
  ${icon('back',20)}</button>`;
}

function sourceHubMarkup(study){
 const sections=[['study','学习'],['reading','阅读'],['food','饮食'],['music','唱片室'],['theater','放映室']];
 return `<section id="source-hub" hidden>
  <header><button type="button" class="icon-btn" id="source-hub-back" aria-label="返回全部设置">${icon('back',22)}</button><h1>源设置</h1></header>
  <div class="source-switch" role="group" aria-label="管理的来源">${sections.map(([key,label])=>
   `<button type="button" data-source-tab="${key}" aria-pressed="false">${label}</button>`).join('')}</div>
  <div id="source-hub-study" hidden>
   ${window.UserDictionaries?.available?'<div class="section-head"><h2>离线词典</h2><button class="btn secondary" data-action="dictionary-manager">管理 Yomitan 词典</button></div>':''}
   ${study}
  </div>
  <div id="source-hub-content"></div>
 </section>`;
}

function bindSourceHub(previous){
 $('#source-hub-open').onclick=()=>showSourceSection('study');
 $('#source-hub-back').onclick=backSourceHub;
 for(const tab of document.querySelectorAll('[data-source-tab]'))tab.onclick=()=>showSourceSection(tab.dataset.sourceTab);
 if(previous)showSourceSection(previous);
}

function backSourceHub(){
 const hub=$('#source-hub');
 if(!hub||hub.hidden)return false;
 if(hub.dataset.active==='reading'&&sourceBack())return true;
 hub.hidden=true;
 $('#source-hub-content').replaceChildren();
 $('#settings-home').hidden=false;
 $('#source-hub-open').focus({preventScroll:true});
 scrollTo(0,Number(hub.dataset.scroll)||0);
 return true;
}

function showSourceSection(key){
 const hub=$('#source-hub');
 if(!hub||(!hub.hidden&&hub.dataset.active===key))return;
 if(hub.hidden)hub.dataset.scroll=scrollY;
 $('#settings-home').hidden=true;
 hub.hidden=false;
 hub.dataset.active=key;
 GlassMotion.update();
 const area=$('#source-hub-content');
 for(const tab of hub.querySelectorAll('[data-source-tab]'))tab.setAttribute('aria-pressed',String(tab.dataset.sourceTab===key));
 $('#source-hub-study').hidden=key!=='study';
 area.replaceChildren();
 scrollTo(0,0);
 if(key==='study')return;
 const panel=document.createElement('section');
 panel.id='source-hub-'+key;
 area.append(panel);
 const androidOnly='<p class="sub">请在 Android 应用中管理此来源。</p>';
 if(key==='reading'){
  if(!novelAvailable()){panel.innerHTML=androidOnly;return;}
  panel.innerHTML='<div id="source-hub-books"></div><div id="web-source-body"></div>';
  sourceRoomHome();
  renderWebSources();
 }else if(key==='music'){
  if(!recordCanOnline()){panel.innerHTML=androidOnly;return;}
  panel.innerHTML='<section class="rhine-source-sheet"></section>';
  openRhineSources();
 }else if(key==='theater'){
  if(typeof window.Android?.theaterCommand!=='function'){panel.innerHTML=androidOnly;return;}
  mountAnimeRules(panel);
 }else if(key==='food'){
  if(!native){panel.innerHTML=androidOnly;return;}
  panel.innerHTML='<p role="status">正在读取食物库…</p>';
  Promise.all(['food-ui','food-online','food-online-ui'].map(loadAssetScript)).then(()=>{
   if(!panel.isConnected)return;
   const keyAvailable=typeof Android.saveFoodKey==='function'&&typeof Android.hasFoodKey==='function';
   panel.innerHTML=`<h2>食物库</h2>
     <p class="sub">本机食物库可离线检索。包装食品使用 Open Food Facts，基础食材使用 USDA。</p>
     <div class="row wrap">
      ${canInstallFoodPack()?'<button class="btn secondary" id="food-pack-settings">管理离线食物库</button>':''}
      ${keyAvailable?'<button class="btn secondary" id="food-key-settings">设置 USDA 密钥</button>':''}
     </div>`;
   panel.querySelector('#food-pack-settings')?.addEventListener('click',()=>showFoodPackSettings());
   panel.querySelector('#food-key-settings')?.addEventListener('click',()=>showFoodKeySettings());
  }).catch(()=>{panel.innerHTML='<p role="alert">暂时无法读取，请重新打开饮食设置。</p>';});
 }
}
