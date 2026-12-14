'use strict';

const theaterSources={selected:null,stack:[],items:[],offset:0,more:false,busy:false,error:'',query:'',serial:0};
const publicVideoPresets=[
 ['w3school','cn.w3school.kotobloom.video','W3School 中文站 · 公开视频'],
 ['blender','org.blender.kotobloom.films','Blender 开放电影'],
 ['nasa','gov.nasa.svs.kotobloom','NASA 科学影像']
];

async function updateTheaterCatalog(action='catalog',data={}){
 try{theater.sourceCatalog=await theaterRequest(action,data);}
 catch(error){if(route==='theater')toast(error.message);}
 if(route==='theater'&&theater.tab==='sources')renderTheaterSources();
}

function theaterServerForm(){
 return `<details class="theater-source-form"><summary>添加 Jellyfin / Emby</summary>
  <form id="theater-server-setup">
   <label>服务器类型<select name="type"><option>Jellyfin</option><option>Emby</option></select></label>
   <label>HTTPS 地址<input name="server" type="url" placeholder="https://media.example.com" maxlength="320" required></label>
   <label>用户名<input name="user" autocomplete="username" maxlength="120" required></label>
   <label>密码<input name="password" type="password" autocomplete="current-password" maxlength="512"></label>
   <div><button class="btn" type="submit">连接服务器</button></div>
  </form></details>`;
}

function renderTheaterSources(){
 const target=$('#theater-source-panel');
 if(!target)return;
 if(!theaterNative()){target.innerHTML='<p class="sub">媒体服务器和视频插件可在 Android 应用中使用。</p>';return;}
 if(!theater.sourceCatalog){
  target.innerHTML='<p class="sub" role="status">正在读取来源…</p>';
  if(!theaterSources.loading){
   theaterSources.loading=true;
   theaterRequest('catalog').then(value=>{theater.sourceCatalog=value;renderTheaterSources();})
    .catch(error=>{if(target.isConnected)target.textContent=error.message;})
    .finally(()=>{theaterSources.loading=false;});
  }
  return;
 }
 const entries=[...theater.sourceCatalog.servers.map(row=>({...row,kind:'server'})),
  ...theater.sourceCatalog.plugins.map(row=>({...row,title:row.name,kind:'plugin'}))];
 const state=theaterSources;
 const selected=entries.find(row=>row.id===state.selected?.id&&row.kind===state.selected?.kind);
 if(!selected)state.selected=null;
 const can=method=>selected?.capabilities?.includes(method);
 const folder=state.stack.at(-1);
 target.innerHTML=`
  <details class="video-connections"><summary>在线频道</summary><div class="video-presets">
   ${publicVideoPresets.filter(([,id])=>!entries.some(row=>row.kind==='plugin'&&row.id===id))
    .map(([key,,name])=>`<button class="btn secondary" data-theater-source="preset" data-value="${key}">添加 ${name}</button>`).join('')}
  </div></details>
  <details class="video-connections"><summary>连接更多来源</summary>
   <button class="btn secondary" data-theater-source="import">导入视频插件</button>${theaterServerForm()}</details>
  <div class="theater-source-list video-channels">${entries.length?entries.map((row,index)=>`<div class="theater-source-row">
     <button type="button" class="small-link" aria-pressed="${selected===row}" data-theater-source="select" data-value="${index}" data-user-copy>${esc(row.title)}</button>
     <button type="button" class="small-link" data-theater-source="remove" data-value="${index}">移除</button></div>`).join(''):
   '<p class="sub">还没有连接媒体服务器或导入视频插件。</p>'}</div>
  ${selected?`<section class="theater-source-list">
   <div class="row wrap">${state.stack.length?`<button class="small-link" data-theater-source="up">上一级</button><strong data-user-copy>${esc(folder.title)}</strong>`:''}
    ${can('home')?`<button class="small-link" data-theater-source="method" data-value="home">首页</button>`:''}
    ${can('categories')?`<button class="small-link" data-theater-source="method" data-value="categories">分类</button>`:''}
    ${can('login')?`<button class="small-link" data-theater-source="login">扫码登录</button>`:''}
   </div>
   ${can('search')?`<form id="theater-plugin-search" class="row wrap"><input name="q" type="search" aria-label="搜索视频" required maxlength="100" value="${esc(state.query)}"><button class="btn secondary">搜索</button></form>`:''}
   ${state.busy?'<p class="sub" role="status">正在读取影片…</p>':state.error?`<p class="sub" role="status">${esc(state.error)}</p>`:
    state.items.map((row,index)=>`<div class="theater-source-row"><button type="button" class="small-link" data-theater-source="item" data-value="${index}" data-user-copy>${esc(row.title)}${row.folder?' ›':''}</button></div>`).join('')||
    '<p class="sub">这里没有影片。可尝试搜索或切换目录。</p>'}
   ${state.more&&!state.busy?`<div class="row wrap">
    ${state.offset?`<button class="small-link" data-theater-source="page" data-value="-1">上一页</button>`:''}
    <button class="small-link" data-theater-source="page" data-value="1">下一页</button></div>`:
    state.offset&&!state.busy?`<button class="small-link" data-theater-source="page" data-value="-1">上一页</button>`:''}
  </section>`:''}`;
 target.querySelector('#theater-server-setup').onsubmit=async event=>{
  event.preventDefault();
  const form=event.currentTarget,button=form.querySelector('button');
  button.disabled=true;
  const payload=Object.fromEntries(new FormData(form));
  try{await updateTheaterCatalog('setup',payload);}
  finally{payload.password='';if(form.isConnected){form.elements.password.value='';button.disabled=false;}}
 };
 const search=target.querySelector('#theater-plugin-search');
 if(search)search.onsubmit=event=>{
  event.preventDefault();
  state.query=search.elements.q.value.trim();state.stack=[];state.method='search';state.offset=0;readTheaterSource();
 };
 target.onclick=event=>{
  const button=event.target.closest('[data-theater-source]');
  if(!button)return;
  const {theaterSource:action,value}=button.dataset,item=entries[Number(value)];
  if(action==='import')return pickTheaterFile('plugin');
  if(action==='preset'){
   button.disabled=true;
   return theaterRequest('pluginPreset',{id:value}).then(info=>{
    if(route==='theater'&&theater.tab==='sources'&&target.isConnected)showTheaterPluginTrust(info);
    else return theaterRequest('pluginDiscard',{ticket:info.ticket});
   }).catch(error=>toast(error.message)).finally(()=>{button.disabled=false;});
  }
  if(action==='select'){
   Object.assign(state,{selected:item,stack:[],items:[],offset:0,more:false,error:'',query:'',
    method:item.kind==='plugin'?item.capabilities.find(method=>method==='home'||method==='categories'):''});
   return readTheaterSource();
  }
  if(action==='remove')return confirmDialog('移除这个来源？','已保存的词卡仍可从资料库打开。',()=>
   updateTheaterCatalog(item.kind==='server'?'removeServer':'pluginRemove',{id:item.id}));
  if(action==='method'){state.stack=[];state.offset=0;state.method=value;return readTheaterSource();}
  if(action==='up'){state.stack.pop();state.offset=0;return readTheaterSource();}
  if(action==='page'){state.offset=Math.max(0,state.offset+Number(value));return readTheaterSource();}
  if(action==='login')return showSourcePluginLogin(selected,{
   send:payload=>theaterRequest('pluginLogin',payload).then(receivePluginLogin)
    .catch(error=>{if(pluginLogin?.epoch===payload.epoch)pluginLoginFailed(error.message);}),
   done:()=>{}
  });
  if(action==='item'){
   const row=state.items[Number(value)];
   if(!row||!selected)return;
   if(row.folder){state.stack.push(row);state.offset=0;return readTheaterSource();}
   button.disabled=true;
   theaterRequest('playRemote',{id:selected.id,kind:selected.kind,ref:row.ref,title:row.title}).then(record=>{
    if(!theater.library.some(item=>item.id===record.id))theater.library.push(record);
    if(route==='theater'&&theater.tab==='sources'&&target.isConnected)openTheaterItem(record);
   }).catch(error=>toast(error.message)).finally(()=>{button.disabled=false;});
  }
 };
}

async function readTheaterSource(){
 const state=theaterSources,selected=state.selected;
 if(!selected)return;
 const serial=++state.serial,folder=state.stack.at(-1),id=selected.id;
 state.busy=true;state.error='';renderTheaterSources();
 try{
  const result=selected.kind==='server'?
   await theaterRequest('browseServer',{id,parent:folder?.ref||'',offset:state.offset*30}):
   folder||state.method?await theaterRequest('pluginBrowse',{id,method:folder?'detail':state.method,
    args:{id:folder?.ref||'',keyword:state.query,query:state.query,page:state.offset+1}}):{items:[],more:false};
  if(serial===state.serial){state.items=result.items;state.more=result.more;}
 }catch(error){if(serial===state.serial)state.error=error.message;}
 finally{
  if(serial===state.serial){state.busy=false;renderTheaterSources();}
 }
}

function showTheaterPluginTrust(info){
 let approved=false;
 dialog(`<h2>确认视频插件</h2><p data-user-copy><strong>${esc(info.name)}</strong> ${esc(info.version)}</p>
  <p class="sub">文件 SHA-256 校验通过</p>
  <dl class="plugin-permissions"><dt>能力</dt><dd>${esc(info.capabilities.join('、'))}</dd>
  <dt>权限</dt><dd>${esc(info.permissions.join('、')||'无')}</dd>
  <dt>网络域名</dt><dd>${esc(info.domains.join('、')||'无')}</dd>
  <dt>请求方法</dt><dd>${esc(info.methods.join('、')||'无')}</dd></dl>
  <div class="actions"><button type="button" class="btn ghost" data-action="close">取消</button>
   <button type="button" class="btn" id="theater-plugin-approve">信任并启用</button></div>`);
 $('#theater-plugin-approve').onclick=()=>{
  approved=true;closeDialog();updateTheaterCatalog('pluginApprove',{ticket:info.ticket});
 };
 $('#modal').addEventListener('close',()=>{if(!approved)theaterSend('pluginDiscard',{ticket:info.ticket});},{once:true});
}
