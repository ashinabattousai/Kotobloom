'use strict';

const musicPlugins={items:[],account:new Map(),id:'',itemsPage:[],page:1,action:'',args:{},epoch:0,more:false,busy:false,message:''};
const publicMusicPresets=[
 ['incompetech','com.incompetech.kotobloom.music','Kevin MacLeod'],
 ['open-music','org.openmusicarchive.kotobloom','Open Music Archive'],
 ['archive-audio','org.archive.kotobloom.audio','Internet Archive · 音乐与有声书']
];
let pluginLogin=null,pluginLoginTimer=0,pluginLoginEpoch=0;

function recordCanPlugins(){
 return recordCanOnline()&&Android.musicOnlineVersion()>=3;
}

function renderMusicPlugins(target){
 const state=musicPlugins;
 const active=state.items.find(item=>item.id===state.id);
 target.innerHTML=`<div class="record-source-title"><h2>自定义音源</h2><div>
  ${recordSourceButton('showNavidrome','Navidrome')}${recordSourceButton('showLx','洛雪音源')}
  ${recordSourceButton('pluginPick','导入插件')}</div></div>
  <div class="row wrap">${publicMusicPresets.filter(([,id])=>!state.items.some(item=>item.id===id))
    .map(([key,,name])=>recordSourceButton('pluginPreset','添加 '+name,key)).join('')}</div>
  <p class="record-source-status" role="status">${esc(state.message)}</p>
  ${state.items.length?`<div class="record-plugin-list">${state.items.map(pluginRow).join('')}</div>`:
   '<p class="record-source-placeholder">选择自己信任的 .kotoplug 文件。</p>'}
  ${active&&!active.unavailable?pluginResultsMarkup(active):''}`;
}

function pluginRow(source){
 const account=musicPlugins.account.get(source.id);
 return `<article class="record-plugin-row"><div><strong data-user-copy>${esc(source.name)}</strong>
  <small data-user-copy>${source.unavailable?'需重新导入':esc(source.version)}${account?.loggedIn?' · '+esc(account.name||'已登录'):''}</small></div>
  <div class="row wrap">${source.unavailable?'':recordSourceButton('pluginSelect','打开',source.id)}
  ${source.capabilities?.includes('login')?recordSourceButton('pluginLogin','扫码登录',source.id):''}
  ${recordSourceButton('pluginRemove','移除',source.id)}</div></article>`;
}

function pluginResultsMarkup(source){
 const state=musicPlugins;
 const types=[['song','歌曲'],['playlist','歌单'],['album','专辑'],['artist','歌手']];
 if(source.capabilities.includes('lyricsSearch')&&source.capabilities.includes('lyricsFetch'))types.push(['lyrics','歌词']);
 return `<section aria-label="插件曲库">
  ${source.capabilities.includes('home')?recordSourceButton('pluginHome','浏览推荐',source.id):''}
  ${source.capabilities.includes('search')||types.some(([id])=>id==='lyrics')?`<form class="record-source-search" id="record-plugin-search">
   <input type="search" name="query" maxlength="150" aria-label="搜索插件曲库" placeholder="输入歌名或关键词" value="${esc(state.args.query||'')}" required>
   <select name="type" aria-label="搜索类型">${types.filter(([id])=>source.capabilities.includes('search')||id==='lyrics')
    .map(([id,label])=>`<option value="${id}" ${(state.action==='lyricsSearch'?'lyrics':state.args.type)===id?'selected':''}>${label}</option>`).join('')}</select>
   <button type="submit" ${state.busy?'disabled':''}>搜索</button></form>`:''}
  <div class="record-online-tracks">${state.itemsPage.map((item,index)=>`<button type="button" data-plugin-result="${index}"
    ${item.type==='song'&&!source.capabilities.includes('stream')?'disabled':''}>
   <span data-user-copy><strong>${esc(item.title)}</strong><small>${esc(item.artist||item.album||'')}</small></span>
   ${item.duration?`<time>${recordClock(item.duration)}</time>`:''}</button>`).join('')}</div>
  ${state.page>1?recordSourceButton('pluginPrevious','上一页'):''}
  ${state.more?recordSourceButton('pluginNext','下一页'):''}
 </section>`;
}

function browseMusicPlugin(action,args={},page=1){
 const state=musicPlugins;
 const source=state.items.find(item=>item.id===state.id);
 if(!source?.capabilities.includes(action)||state.busy)return;
 state.action=action;state.args=args;state.page=page;state.more=false;state.itemsPage=[];state.busy=true;
 state.message='正在读取音源…';
 const input={id:source.id,action,args:{...args,page,pageSize:30},epoch:++state.epoch};
 recordCommand('pluginBrowse',JSON.stringify(input));
 renderRecordOnline();
}

function showPluginTrust(info){
 if(route!=='rhine'&&(route!=='music'||recordRoom.mode!=='online')){recordCommand('pluginDiscard',info.ticket);return;}
 let approved=false;
 dialog(`<h2>确认音乐插件</h2><p data-user-copy><strong>${esc(info.name)}</strong> ${esc(info.version)}</p>
  <p class="sub">文件 SHA-256 校验通过</p>
  <dl class="plugin-permissions"><dt>能力</dt><dd>${esc(info.capabilities.join('、'))}</dd>
  <dt>权限</dt><dd>${esc(info.permissions.join('、')||'无')}</dd>
  <dt>网络域名</dt><dd>${esc(info.domains.join('、')||'无')}</dd>
  <dt>请求方法</dt><dd>${esc(info.methods.join('、')||'无')}</dd></dl>
  <div class="actions"><button type="button" class="btn ghost" data-action="close">取消</button>
  <button type="button" class="btn" id="plugin-approve">信任并启用</button></div>`);
 $('#plugin-approve').onclick=()=>{approved=true;closeDialog();recordCommand('pluginApprove',info.ticket);};
 $('#modal').addEventListener('close',()=>{if(!approved)recordCommand('pluginDiscard',info.ticket);},{once:true});
}

function stopPluginLogin(){
 clearTimeout(pluginLoginTimer);
 pluginLogin=null;
}

function showMusicPluginLogin(id){
 const source=musicPlugins.items.find(item=>item.id===id);
 showSourcePluginLogin(source,{
  send:payload=>recordCommand('pluginLogin',JSON.stringify(payload)),
  done:account=>{musicPlugins.account.set(id,account);renderRecordOnline();}
 });
}

function showSourcePluginLogin(source,options){
 if(!source||(options.supportsLogin??source.capabilities?.includes('login'))!==true)return;
 stopPluginLogin();
 const {id}=source,epoch=++pluginLoginEpoch;
 pluginLogin={id,epoch,expires:Date.now()+180000,...options};
 dialog(`<h2>扫码登录</h2><p class="sub" data-user-copy>${esc(source.name)}</p>
  <div id="plugin-qr" hidden></div><p id="plugin-qr-status" role="status">正在获取二维码…</p>
  <button class="btn secondary" type="button" id="plugin-qr-refresh" hidden>刷新二维码</button>`);
 $('#plugin-qr-refresh').onclick=()=>showSourcePluginLogin(source,options);
 options.send({id,epoch,op:'begin'});
}

function renderPluginQr(qr,target){
 if(qr.imageBase64&&/^(?:iVBORw0KGgo|\/9j\/)[A-Za-z0-9+/=]{16,220000}$/.test(qr.imageBase64)){
  const image=document.createElement('img');
  image.alt='登录二维码';
  image.src=(qr.imageBase64.startsWith('iVB')?'data:image/png;base64,':'data:image/jpeg;base64,')+qr.imageBase64;
  target.replaceChildren(image);
 }else if(qr.content&&typeof qrcode==='function'){
  const code=qrcode(0,'M');
  const old=qrcode.stringToBytes;
  try{
   qrcode.stringToBytes=qrcode.stringToBytesFuncs['UTF-8']||old;
   code.addData(qr.content);
   code.make();
  }finally{qrcode.stringToBytes=old;}
  const canvas=document.createElement('canvas'),n=code.getModuleCount(),scale=4;
  canvas.width=canvas.height=(n+8)*scale;
  canvas.setAttribute('role','img');canvas.setAttribute('aria-label','登录二维码');
  const paint=canvas.getContext('2d');
  paint.fillStyle='#fff';paint.fillRect(0,0,canvas.width,canvas.height);paint.fillStyle='#000';
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(code.isDark(y,x))paint.fillRect((x+4)*scale,(y+4)*scale,scale,scale);
  target.replaceChildren(canvas);
 }
 target.hidden=!target.childElementCount;
}

function pluginLoginFailed(message){
 clearTimeout(pluginLoginTimer);
 const status=$('#plugin-qr-status');
 if(!status||!$('#modal').open)return;
 status.textContent=message;
 $('#plugin-qr-refresh').hidden=false;
 $('#plugin-qr').hidden=true;
}

async function receivePluginLogin(data){
 const active=pluginLogin,status=$('#plugin-qr-status');
 if(!active||!status||!$('#modal').open||data.id!==active.id||data.epoch!==active.epoch)return;
 if(data.state==='done'){
  clearTimeout(pluginLoginTimer);
  status.textContent='已登录。';$('#plugin-qr').hidden=true;
  active.done(data.account||{loggedIn:true});return;
 }
 if(data.state==='failed'||!data.session)return pluginLoginFailed(data.message||'二维码已失效，请刷新。');
 if(data.qr)try{
  if(data.qr.content&&!data.qr.imageBase64&&typeof qrcode!=='function')await loadAssetScript('qrcode-generator');
  if(pluginLogin!==active||!status.isConnected||!$('#modal').open)return;
  renderPluginQr(data.qr,$('#plugin-qr'));
 }catch{if(pluginLogin===active)return pluginLoginFailed('二维码无法显示，请刷新。');return;}
 status.textContent=data.message||(data.qr?.scanned?'已扫码，请在手机上确认。':'请使用对应客户端扫码。');
 clearTimeout(pluginLoginTimer);
 pluginLoginTimer=setTimeout(()=>{
  if(pluginLogin!==active||!$('#modal').open||!status.isConnected)return;
  if(Date.now()>=active.expires)return pluginLoginFailed('二维码已过期，请刷新。');
  active.send({id:active.id,epoch:active.epoch,op:'poll',session:data.session});
 },Math.max(1200,Math.min(10000,data.pollMs||2000)));
}

function receiveRecordPluginEvent(data){
 const state=musicPlugins;
 switch(data.type){
  case 'pluginList':
   state.items=data.items;
   if(state.id&&!state.items.some(item=>item.id===state.id)){state.id='';state.itemsPage=[];state.epoch++;}
   renderRecordOnline();return true;
  case 'pluginInspect':showPluginTrust(data);return true;
  case 'pluginResults':
   if(data.id!==state.id||data.epoch!==state.epoch)return true;
   state.itemsPage=data.items;state.more=data.hasMore;state.busy=false;
   state.message=data.items.length?'':'没有找到结果。';
   renderRecordOnline();return true;
  case 'pluginAccount':
   state.account.set(data.id,data.account);renderRecordOnline();return true;
  case 'pluginLogin':receivePluginLogin(data);return true;
  case 'pluginLyricAttached':
   if(recordRoom.track===data.id)recordCommand('lyrics',data.id);
   toast('歌词已添加。');return true;
  case 'error':
   if(data.scope!=='plugin')return false;
   state.busy=false;state.message=data.message;
   if(pluginLogin&&$('#plugin-qr-status')&&$('#modal').open)pluginLoginFailed(data.message);
   else toast(data.message);
   renderRecordOnline();return true;
 }
 return false;
}

function pluginControl(action,id){
 const state=musicPlugins;
 switch(action){
  case 'showPlugins':
   recordOnline.source='plugins';recordCommand('pluginList');renderRecordOnline();return true;
  case 'pluginPick':recordCommand('pluginPick');return true;
  case 'pluginPreset':recordCommand('pluginPreset',id);return true;
  case 'pluginSelect':{
   const source=state.items.find(item=>item.id===id);
   if(!source)return true;
   state.id=id;state.itemsPage=[];state.args={};state.page=1;state.message='';state.busy=false;state.epoch++;
   if(source.capabilities.includes('account'))recordCommand('pluginAccount',JSON.stringify({id,epoch:state.epoch}));
   if(source.capabilities.includes('home'))browseMusicPlugin('home');
   else renderRecordOnline();
   return true;
  }
  case 'pluginHome':browseMusicPlugin('home');return true;
  case 'pluginNext':browseMusicPlugin(state.action,state.args,state.page+1);return true;
  case 'pluginPrevious':browseMusicPlugin(state.action,state.args,Math.max(1,state.page-1));return true;
  case 'pluginLogin':showMusicPluginLogin(id);return true;
  case 'pluginRemove':
   confirmDialog('移除这个音乐插件？','其授权、登录凭据和插件设置会删除。',()=>{
    state.account.delete(id);recordCommand('pluginRemove',id);
   });
   return true;
 }
 return false;
}

document.addEventListener('submit',event=>{
 const form=event.target.closest('#record-plugin-search');
 if(!form||!recordCanPlugins())return;
 event.preventDefault();
 const data=new FormData(form),type=data.get('type'),query=String(data.get('query')||'').trim();
 if(!query)return;
 if(type==='lyrics'){
  const song=recordSong();
  browseMusicPlugin('lyricsSearch',{query,type,title:song?.title||'',artist:song?.artist||'',durationMs:song?.duration||0});
 }else browseMusicPlugin('search',{query,type});
});

document.addEventListener('click',event=>{
 const button=event.target.closest('[data-plugin-result]');
 if(!button||button.disabled||!recordCanPlugins())return;
 const row=musicPlugins.itemsPage[Number(button.dataset.pluginResult)];
 if(!row)return;
 if(row.type==='song'){
  if(route==='rhine')return playRhineSource('rhinePluginPlay',row.id);
  recordCommand('pluginPlay',row.id);recordMode('play');return;
 }
 if(row.type==='lyrics'){
  if(!recordRoom.track)return toast('请先选择要添加歌词的歌曲。');
  recordCommand('pluginAttachLyric',JSON.stringify({id:musicPlugins.id,ref:row.ref,track:recordRoom.track}));
  return;
 }
 browseMusicPlugin(row.type,{id:row.ref,type:'song'});
});

document.querySelector('#modal').addEventListener('close',()=>{if(!$('#modal').open)stopPluginLogin();});
