'use strict';

const recordOnline={settings:{},search:[],lists:[],playlists:[],query:'',selected:'',pending:'',
 limit:256,used:0,caching:false,message:'',art:new Set(),source:'navidrome',lx:{},lxRows:[],lxQuery:''};
const recordCanOnline=()=>typeof Android!=='undefined'&&typeof Android.musicOnlineVersion==='function';
const recordCanLx=()=>recordCanOnline()&&Android.musicOnlineVersion()>=2;

function recordStatus(message){
 recordOnline.message=message;
 const status=$('.record-source-status');
 if(status)status.textContent=message;
}
function recordSourceButton(action,label,id=''){
 return `<button type="button" data-online-action="${action}" data-online-id="${esc(id)}">${label}</button>`;
}
function renderRecordOnline(){
 if(renderRhineSources())return;
 const target=recordRoom.view?.online, online=recordOnline;
 const practice=recordRoom.mode==='practice';
 if(!target?.isConnected||!(practice||recordRoom.mode==='online'))return;
 if(practice){
  const list=online.playlists.find(item=>item.id===online.selected);
  let content='';
  if(list){
   const tracks=list.tracks.map(id=>recordRoom.catalog.get(id)).filter(Boolean);
   content=`<div class="record-playlist-heading">
    ${recordSourceButton('showPlaylists','返回歌单')}
    <h3 data-user-copy>${esc(list.name)}</h3>
    ${recordSourceButton('playList','开始练习',list.id)}${recordSourceButton('editList','编辑歌单',list.id)}
   </div><div class="record-online-tracks">${tracks.map(track=>`<button type="button" data-online-action="playPracticeTrack" data-online-id="${esc(track.id)}"><span data-user-copy><strong>${esc(track.title)}</strong><small>${esc(track.artist)}</small></span><time>${track.duration?recordClock(track.duration):''}</time></button>`).join('')||'<p>这张歌单的曲目已移出曲库。</p>'}</div>`;
  }else{
   content=`<div class="record-playlist-grid">${online.playlists.map(item=>`<article class="record-playlist-card">
    <button type="button" data-online-action="viewList" data-online-id="${esc(item.id)}"><span class="record-list-mark" aria-hidden="true">♬</span><strong data-user-copy>${esc(item.name)}</strong><small data-user-copy>${item.tracks.filter(id=>recordRoom.catalog.has(id)).length} ${localeText('首','tracks','曲')}</small></button>
    ${recordSourceButton('deleteList','移除歌单',item.id)}
   </article>`).join('')||'<p class="record-list-empty">导入一张歌单，就能逐首跟练。</p>'}</div>`;
  }
  target.innerHTML=`<div class="record-source-title"><h2>歌词练习</h2><div>${recordSourceButton('legacyPractice','磁带精听室')}${recordSourceButton('createList','新建歌单')}${recordSourceButton('import','导入歌单')}</div></div>
   <p class="record-source-status" role="status">${esc(online.message)}</p>${content}`;
  return;
 }
 if(online.source==='plugins'&&recordCanPlugins()){renderMusicPlugins(target);return;}
 if(online.source==='lx'&&recordCanLx()){renderLxSource(target);return;}
 const live=!!online.settings.server;
 const profiles=online.settings.profiles||[];
 const snapshot=online.settings.snapshot;
 const serverTools=live&&recordCanPlugins()?`<div class="row wrap record-server-tools">
  ${profiles.length>1?`<label>服务器 <select data-navidrome-select aria-label="选择服务器">${profiles.map(profile=>
   `<option value="${esc(profile.id)}" ${profile.id===online.settings.id?'selected':''}>${esc(profile.server)}</option>`).join('')}</select></label>`:''}
  ${recordSourceButton('addServer','添加服务器')}${recordSourceButton('refreshSnapshot','刷新曲库快照')}
  ${snapshot?.count?`<small data-user-copy>${snapshot.count} 首 · ${esc(new Date(snapshot.time).toLocaleString())}</small>`:''}
 </div>`:'';
 target.innerHTML=`<div class="record-source-title"><h2>在线音源</h2><div>${recordCanPlugins()?recordSourceButton('showPlugins','自定义音源'):''}${recordCanLx()?recordSourceButton('showLx','洛雪音源'):''}${recordSourceButton('setup',live?'音源设置':'连接 Navidrome')}${recordSourceButton('cache','缓存设置')}</div></div>
  ${serverTools}
  ${live?`<form class="record-source-search" data-online-form="search"><input name="query" type="search" maxlength="150" value="${esc(online.query)}" placeholder="搜索在线歌曲" aria-label="搜索在线歌曲"><button type="submit">搜索</button><button type="button" data-online-action="lists">服务器歌单</button></form>`:
  '<div class="record-source-placeholder"><p>连接 Navidrome 后，可搜索歌曲、流式播放并导入服务器歌单。</p><button type="button" data-online-action="setup">添加音源</button></div>'}
  <p class="record-source-status" role="status">${esc(online.message)}</p>
  <div class="record-online-tracks">
  ${online.lists.map(item=>`<button type="button" data-online-action="previewList" data-online-id="${esc(item.id)}"><span class="record-list-mark" aria-hidden="true">♬</span><span data-user-copy><strong>${esc(item.name)}</strong><small>${item.count}</small></span><span>导入</span></button>`).join('')}
  ${online.search.map(track=>`<button type="button" data-online-action="playSearch" data-online-id="${esc(track.id)}"><span class="record-list-mark" aria-hidden="true">♪</span><span data-user-copy><strong>${esc(track.title)}</strong><small>${esc(track.artist||track.album)}</small></span><time>${track.duration?recordClock(track.duration):''}</time></button>`).join('')}
  </div>`;
}

function renderLxSource(target){
 const online=recordOnline, source=online.lx;
 const platformNames={kw:'酷我',kg:'酷狗',tx:'QQ 音乐',wy:'网易云',mg:'咪咕'};
 const platforms=Object.keys(source.platforms||{}).map(key=>platformNames[key]||key).join(' · ');
 target.innerHTML=`<div class="record-source-title"><h2>洛雪音源</h2><div>
  ${recordSourceButton('showNavidrome','Navidrome')}${recordCanPlugins()?recordSourceButton('showPlugins','自定义音源'):''}${source.name?recordSourceButton('lxSetup','音源设置'):''}${recordSourceButton('lxAdd','导入音源')}${recordSourceButton('cache','缓存设置')}
 </div></div>
 ${source.sources?.length>1?`<label class="record-lx-switch">当前音源<select data-lx-select>${source.sources.map(item=>
  `<option value="${esc(item.id)}" ${item.id===source.active?'selected':''}>${esc(item.name)}</option>`).join('')}</select></label>`:''}
 ${source.name?`<p data-user-copy><strong>${esc(source.name)}</strong><small> · ${esc(platforms)}</small></p>`:
 '<p class="record-source-placeholder">歌单会通过 GD音乐台（music.gdstudio.xyz）在线播放，也可以选择自己的洛雪音源。</p>'}
 <form class="record-source-search" data-online-form="lxSearch">
  <input name="query" type="search" maxlength="150" value="${esc(online.lxQuery)}" placeholder="搜索已导入的洛雪歌曲" aria-label="搜索已导入的洛雪歌曲">
  <button type="submit">搜索</button><button type="button" data-online-action="import">导入歌单</button>
 </form>
 <p class="record-source-status" role="status">${esc(online.message)}</p>
 <div class="record-online-tracks">${online.lxRows.map(track=>`<button type="button" data-online-action="lxPlay" data-online-id="${esc(track.id)}"><span class="record-list-mark" aria-hidden="true">♪</span><span data-user-copy><strong>${esc(track.title)}</strong><small>${esc(track.artist||track.album)}</small></span><time>${track.duration?recordClock(track.duration):''}</time></button>`).join('')}</div>`;
}

function lxSourceDialog(add=false){
 const current=add?{}:recordOnline.lx;
 dialog(`<h2>洛雪自定义源</h2><form class="record-dialog-form" data-online-form="lxScript">
  <label>允许访问的 HTTPS 域名<textarea name="hosts" maxlength="4096" rows="3" placeholder="api.example.com">${esc((current.hosts||[]).join('\n'))}</textarea></label>
  <p>请填入脚本服务和音频 CDN 的域名，每行一个。请使用你有权使用的原始洛雪脚本。</p>
  ${typeof window.Android?.musicLxFallbackEnabled==='function'?`<label><input type="checkbox" id="lx-fallback"
    ${Android.musicLxFallbackEnabled()?'checked':''}> 自定义音源不可用时，允许用已导入的同名同歌手洛雪曲目替补</label>`:''}
  <div class="actions"><button class="btn" type="submit">选择 .js 音源文件</button>${current.name?'<button class="btn secondary" type="submit" data-save-lx-hosts>保存域名</button><button class="btn secondary" type="button" data-online-action="lxForget">移除洛雪音源</button>':''}</div>
 </form>`);
 $('#lx-fallback')?.addEventListener('change',event=>{
  const box=event.currentTarget;
  if(!Android.setMusicLxFallback(box.checked)){box.checked=!box.checked;toast('替补音源设置保存失败。');}
 });
}

function sourceDialog(add=false){
 const {server='',user=''}=add?{}:recordOnline.settings;
 dialog(`<h2>Navidrome 音源</h2><form class="record-dialog-form" data-online-form="setup">
  <label>服务器 HTTPS 地址<input name="server" type="url" value="${esc(server)}" placeholder="https://music.example.com" maxlength="2048" required></label>
  <label>用户名<input name="user" maxlength="160" value="${esc(user)}" autocomplete="username" required></label>
  <label>密码<input name="secret" type="password" maxlength="512" autocomplete="current-password" required></label>
  <p role="status" class="record-dialog-status"></p><div class="actions"><button class="btn" type="submit">连接并保存</button>${server?'<button class="btn secondary" type="button" data-online-action="forget">断开音源</button>':''}</div>
 </form>`);
}

function playlistDialog(){
 dialog(`<h2>导入歌单</h2><div class="actions">
  <button type="button" class="btn secondary" data-online-action="file">选择 M3U、Folia 或洛雪歌单文件</button>
  <button type="button" class="btn secondary" data-online-action="browseLists">浏览服务器歌单</button></div>
  <form class="record-dialog-form" data-online-form="playlist">
   <label>歌单地址或 Navidrome 歌单 ID<input name="address" type="text" maxlength="2048" inputmode="url" required placeholder="https://…/playlist.m3u8"></label>
   <p role="status" class="record-dialog-status"></p><button class="btn" type="submit">读取歌单</button>
  </form>`);
}
function formatRecordCache(bytes){
 return new Intl.NumberFormat(document.documentElement.lang||'zh',{maximumFractionDigits:1}).format(bytes/1048576)+' MB';
}
function updateRecordCache(){
 const field=$('#record-cache-usage');
 if(field)field.textContent=formatRecordCache(recordOnline.used)+' / '+recordOnline.limit+' MB';
 const label=$('[data-record-action=cacheTrack]');
 if(label){label.disabled=recordOnline.caching;label.textContent=recordOnline.caching?'正在缓存…':'缓存本曲';}
}
function cacheDialog(){
 dialog(`<h2>音乐缓存</h2><form class="record-dialog-form">
  <label>磁盘缓存上限<select id="record-cache-limit">${[0,128,256,512,1024].map(value=>`<option value="${value}" ${recordOnline.limit===value?'selected':''}>${value?value+' MB':'关闭'}</option>`).join('')}</select></label>
  <p id="record-cache-usage" data-user-copy></p><p>${localeText('缓存用于下载的在线歌曲和封面。达到上限时优先移除最久未使用的缓存。','The cache is used for downloaded songs and cover art. At the limit, the least recently used items are removed first.','キャッシュはダウンロードした曲とジャケット画像に使用します。上限に達すると、最も長く使われていない項目から削除します。')}</p>
  <div class="actions"><button class="btn secondary" type="button" data-online-action="clearCache">清除音乐缓存</button></div>
 </form>`);
 $('#record-cache-limit').onchange=event=>recordCommand('musicCacheLimit','',Number(event.target.value));
 updateRecordCache();
}

function recordOnlineEvent(data){
 if(receiveRecordPluginEvent(data))return;
 const state=recordOnline;
 switch(data.type){
  case 'sirenCatalog':
   sirenShelf.rows=data.items;sirenShelf.loading=false;sirenShelf.error='';
   if(route==='music'&&recordRoom.mode==='library')renderRecordList();
   break;
  case 'sirenReady':
   if(sirenShelf.pending!==data.cid)break;
   sirenShelf.pending='';
   if(route==='music'&&recordRoom.mode==='library'&&recordRoom.filter==='siren'){
    recordCommand('sirenPlay',data.id);recordMode('play');
   }
   break;
  case 'lxSettings':
   state.lx=data;renderRecordOnline();break;
  case 'lxHostsSaved':
   state.lx=data;
   if($('.record-dialog-form[data-online-form=lxScript]'))closeDialog();
   renderRecordOnline();toast('洛雪音源域名已保存。');break;
  case 'lxInstalled':
   state.lx=data;
   state.message=data.failed?.length?`已导入 ${data.imported} 个音源，${data.failed.join('、')} 未能加载。`:'';
   renderRecordOnline();if(!state.message)toast('洛雪音源已导入。');break;
  case 'lxSearch':
   if(state.pendingLxQuery!=null && state.pendingLxQuery!==data.query)break;
   state.lxRows=data.items;state.lxQuery=data.query;state.message=data.items.length?'':'没有匹配的洛雪歌曲。';
   renderRecordOnline();break;
  case 'lxListChoices':
   if($('#modal').open)closeDialog();
   dialog(`<h2>选择洛雪歌单</h2><div class="record-dialog-form">${data.items.map(item=>
    `<button class="btn secondary" type="button" data-online-action="pickLxList" data-online-id="${esc(item.id)}"><span data-user-copy>${esc(item.name)} · ${item.count}</span></button>`).join('')}</div>`);
   break;
  case 'snapshotReady':
   state.settings=data;state.message='曲库快照已更新。';renderRecordOnline();break;
  case 'settings':
   if(state.settings.id!==data.id){state.pendingQuery='';state.search=[];state.lists=[];state.query='';state.message='';}
   state.settings=data;
   renderRecordOnline();
   break;
  case 'configured':
   state.settings=data;
   state.query='';state.search=[];state.lists=[];state.message='';
   if($('.record-dialog-form[data-online-form=setup]'))closeDialog();
   renderRecordOnline();toast('音源已连接。');break;
  case 'search':
   if(state.pendingQuery!=null && state.pendingQuery!==data.query)break;
   state.search=data.items;state.lists=[];state.query=data.query;state.message=data.items.length?'':'没有找到在线歌曲。';
   renderRecordOnline();break;
  case 'lists':
   state.lists=data.items;state.search=[];state.message=data.items.length?'':'服务器没有可见歌单。';
   renderRecordOnline();break;
  case 'playlists':
   state.playlists=data.items;renderRecordOnline();break;
  case 'preview':
   if($('#modal').open)closeDialog();
   dialog(`<h2>歌单预览</h2><p data-user-copy><strong>${esc(data.name)}</strong></p>
    <p data-user-copy>${data.count} ${localeText('首可导入','tracks available','曲をインポートできます')}${data.skipped?' · '+data.skipped+' '+localeText('首来源未接入或无法匹配','unavailable or unmatched','曲は音源未接続または一致なし'):''}</p>
    ${data.count?`<button class="btn" type="button" data-online-action="commit" data-online-id="${esc(data.id)}">导入我的歌单</button>`:''}`);
   break;
  case 'imported':
   if($('#modal').open)closeDialog();
   state.selected=data.id;state.message='';
   if(route==='rhine'){toast('歌单已加入唱片室。');break;}
   if(route!=='music')nav('music',false,true);
   recordMode('practice');toast('歌单已导入歌词练习。');break;
  case 'cache':
   state.limit=data.limit;state.used=data.used;state.caching=data.busy;updateRecordCache();break;
  case 'cached': toast('歌曲已缓存。');break;
  case 'art':
   state.art.add(data.id);
   if(recordRoom.track===data.id&&route==='music'){renderRecordStage();updateRecordControls();}
   syncRecordMini();break;
  case 'error': {
   if(data.scope==='siren'){
    sirenShelf.loading=false;sirenShelf.pending='';sirenShelf.error=data.message;
    if(route==='music'&&recordRoom.mode==='library')renderRecordList();
   }
   const dialogStatus=$('.record-dialog-status');
   if(dialogStatus&&$('#modal').open)dialogStatus.textContent=data.message;else toast(data.message);
   recordStatus('');
   for(const button of document.querySelectorAll('[data-online-form] [type=submit]'))button.disabled=false;
   break;
  }
 }
}

function localPlaylistDialog(list){
 const selected=new Set(list?.tracks||[]);
 dialog(`<h2>${list?'编辑歌单':'新建歌单'}</h2><form class="record-dialog-form" data-online-form="localPlaylist" data-list="${esc(list?.id||'')}">
  <label>歌单名称<input name="name" value="${esc(list?.name||'')}" maxlength="100" required></label>
  <fieldset class="record-playlist-picker"><legend>选择曲目</legend>
  ${[...recordRoom.catalog.values()].map(track=>`<label><input type="checkbox" name="track" value="${esc(track.id)}" ${selected.has(track.id)?'checked':''}><span data-user-copy>${esc(track.title)}${track.artist?' · '+esc(track.artist):''}</span></label>`).join('')||'<p>曲库暂无歌曲。</p>'}
  </fieldset><button class="btn" type="submit">保存歌单</button></form>`);
}

function playPractice(list,selected=''){
 if(!list)return;
 recordMode('practicePlay');
 recordCommand('playlistPlay',JSON.stringify({list,selected}));
}

document.addEventListener('submit',event=>{
 const form=event.target.closest('[data-online-form]');
 if(!form||!recordCanOnline())return;
 event.preventDefault();
 const input=new FormData(form);
 const kind=form.dataset.onlineForm;
 if(kind==='setup'){
  form.querySelector('[type=submit]').disabled=true;
  form.querySelector('.record-dialog-status').textContent='正在连接音源…';
  recordCommand('onlineSetup',JSON.stringify(Object.fromEntries(input)));
 }else if(kind==='lxScript'){
  const hosts=String(input.get('hosts')||'');
  if(event.submitter?.hasAttribute('data-save-lx-hosts'))recordCommand('lxHosts',hosts);
  else {closeDialog();recordCommand('lxScriptFile',hosts);}
 }else if(kind==='lxSearch'){
  recordOnline.pendingLxQuery=String(input.get('query')||'').trim();
  recordCommand('lxSearch',recordOnline.pendingLxQuery);
 }else if(kind==='search'){
  const query=String(input.get('query')).trim();
  if(query){recordOnline.pendingQuery=query;recordOnline.query=query;recordStatus('正在搜索…');recordCommand('onlineSearch',query);}
 }else if(kind==='localPlaylist'){
  const name=String(input.get('name')).trim(),checked=new Set(input.getAll('track'));
  if(!name||!checked.size)return toast('请填写歌单名并选择曲目。');
  const id=form.dataset.list, old=recordOnline.playlists.find(item=>item.id===id);
  const tracks=(old?.tracks||[]).filter(track=>checked.delete(track)).concat([...checked]);
  recordCommand('playlistSave',JSON.stringify({id,name,tracks}));
  closeDialog();
 }else if(kind==='playlist'){
  const address=String(input.get('address')).trim();
  if(!address)return;
  form.querySelector('[type=submit]').disabled=true;
  form.querySelector('.record-dialog-status').textContent='正在读取歌单…';
  let serverList=!/^https:\/\//i.test(address);
  if(!serverList&&recordOnline.settings.server){
   try{
    const link=new URL(address), server=new URL(recordOnline.settings.server);
    serverList=link.origin===server.origin&&!/\.(m3u8?|json)$/i.test(link.pathname)&&/\/playlist(?:s)?\//i.test(link.pathname+link.hash);
   }catch{}
  }
  recordCommand(serverList?'onlinePreview':'playlistUrl',address);
 }
});

document.addEventListener('click',event=>{
 const button=event.target.closest('[data-online-action]');
 if(!button||!recordCanOnline())return;
 const {onlineAction:action,onlineId:id}=button.dataset;
 if(recordCanPlugins()&&pluginControl(action,id))return;
 switch(action){
  case 'showLx':
   recordOnline.source='lx';recordOnline.message='';renderRecordOnline();
   recordOnline.pendingLxQuery=recordOnline.lxQuery;
   recordCommand('lxStatus');recordCommand('lxSearch',recordOnline.lxQuery);break;
  case 'showNavidrome':
   recordOnline.source='navidrome';recordOnline.message='';renderRecordOnline();break;
  case 'lxSetup':lxSourceDialog();break;
  case 'lxAdd':lxSourceDialog(true);break;
  case 'lxForget':
   closeDialog();recordCommand('pause');recordCommand('lxForget');break;
  case 'pickLxList':recordCommand('lxPickList',id);break;
  case 'lxPlay':
   if(route==='rhine'){playRhineSource('rhineLxPlay',id);break;}
   if(!recordOnline.lx.name){lxSourceDialog();break;}
   recordMode('play');recordCommand('lxPlay',id);break;
  case 'setup':sourceDialog();break;
  case 'addServer':sourceDialog(true);break;
  case 'refreshSnapshot':recordStatus('正在刷新曲库快照…');recordCommand('onlineSnapshot');break;
  case 'forget':
   closeDialog();recordOnline.lists=[];recordOnline.search=[];recordOnline.query='';recordOnline.art.clear();
   recordCommand('pause');recordCommand('onlineForget');break;
  case 'cache':cacheDialog();break;
  case 'clearCache': recordCommand('musicCacheClear');break;
  case 'lists':
  case 'browseLists':
   if(route==='rhine'){recordStatus('正在读取歌单…');recordCommand('onlineLists');break;}
   if(!recordOnline.settings.server){if($('#modal').open)closeDialog();sourceDialog();break;}
   if($('#modal').open)closeDialog();
   if(route!=='music')nav('music',false,true);
   recordOnline.source='navidrome';recordMode('online');recordStatus('正在读取歌单…');recordCommand('onlineLists');break;
  case 'previewList': recordStatus('正在读取歌单…');recordCommand('onlinePreview',id);break;
  case 'playSearch':
   if(route==='rhine'){playRhineSource('rhineOnlinePlay',id);break;}
   recordMode('play');recordCommand('onlinePlay',id);break;
  case 'file':closeDialog();recordCommand('playlistFile');break;
  case 'import':playlistDialog();break;
  case 'commit': button.disabled=true;recordCommand('playlistCommit',id);break;
  case 'legacyPractice': nav('music-practice');break;
  case 'createList':localPlaylistDialog(null);break;
  case 'editList':localPlaylistDialog(recordOnline.playlists.find(list=>list.id===id));break;
  case 'viewList': recordOnline.selected=id;renderRecordOnline();break;
  case 'showPlaylists':recordOnline.selected='';renderRecordOnline();break;
  case 'playList':playPractice(id);break;
  case 'playPracticeTrack':playPractice(recordOnline.selected,id);break;
  case 'deleteList':
   confirmDialog('移除这个练习歌单？','曲库里的歌曲和本地音频会保留。',()=>recordCommand('playlistDelete',id));break;
 }
});

document.addEventListener('change',event=>{
 if(event.target.matches('[data-lx-select]'))recordCommand('lxSelect',event.target.value);
});

document.addEventListener('change',event=>{
 const select=event.target.closest('[data-navidrome-select]');
 if(select&&recordCanPlugins())recordCommand('onlineSelect',select.value);
});
