'use strict';

const gamePlatforms = {steam:'Steam',miyoushe:'米游社 · 原神'};
const gameRequests=requestQueue(60000);
const gameRows = {};
let gameSerial=0, gameEpoch=0, steamDataGeneration=0;
const gameState = id => gameRows[id] ||= {snapshot:null, message:'', busy:false, lastTry:0, ticket:null};
let configuredGameOrigin;
function gameOrigin() { return configuredGameOrigin ??= window.Android?.gameOrigin?.() || ''; }

function gameCall(id, action, params={}) {
  return new Promise((resolve,reject)=>{
    if (!window.Android?.gameCall) return reject(new Error('账号连接需要 Android 客户端。'));
    const key='game-'+(++gameSerial);
    const sent=gameRequests.send(key,value=>{
      if(value.error)reject(Object.assign(new Error(value.error),{code:value.code}));
      else resolve(value);
    },{error:'服务响应超时，请重试。'},()=>Android.gameCall(key,id+'/'+action,JSON.stringify(params)));
    if(!sent)reject(new Error('无法发送游戏同步请求，请重试。'));
  });
}
function receiveGameResult(value) {
  gameRequests.receive(value?.id,value);
}
function gameButton(action,id,label,disabled=false) {
  return `<button class="small-link" data-game-action="${action}" data-platform="${id}" ${disabled?'disabled':''}>${label}</button>`;
}
function gameUpdated(label,time) {
  return Number.isFinite(time)?' <small class="sub">'+label+' '+esc(new Date(time).toLocaleString())+'</small>':'';
}
function hoyoActionNeeded(role) {
  return [role.notesStatus,role.statsStatus].some(
    status=>['verification_required','authorization_required'].includes(status));
}

function hoyoRecovery(row) {
  if(!row.snapshot?.accounts?.some(hoyoActionNeeded))return '';
  const waiting=row.busy||!!row.ticket;
  return `<p class="sub">账号已绑定，部分原神数据需要米游社验证或重新授权。</p>
    <div class="actions">${gameButton('official','miyoushe','打开米游社官方工具')}
    ${gameButton('start','miyoushe','重新扫码授权',waiting)}</div>`;
}

function hoyoStatusLabel(status,feature) {
  if(status==='verification_required')return feature+'需要米游社验证';
  if(status==='authorization_required')return feature+'需要重新扫码授权';
  if(status==='not_visible')return feature+'尚未开放读取';
  return feature+'暂不可读';
}

function platformView(id) {
  const row=gameState(id), data=row.snapshot;
  const connected=data?.linked;
  const content=connected?'<p>账号已连接</p>':'';
  const profile=connected&&id==='steam'?'<p>'+esc(data.nickname||'Steam')+' · '+maskedAccount(data.account)+'</p>':'';
  return `<section class="game-platform"><div class="game-heading"><h2>${id==='steam'?'② Steam':'③ 米游社 · 原神'}</h2>
    <div>${connected ? gameButton('sync',id,'刷新',row.busy)+'<details><summary aria-label="账号操作">⋯</summary>'+gameButton('unlink',id,'解除连接',row.busy)+'</details>'
      : gameOrigin() ? gameButton('start',id,id==='steam'?'在浏览器登录 Steam':'用米游社扫码',row.busy||!!row.ticket)+
        (row.message&&!row.ticket?gameButton('sync',id,'重试同步',row.busy):'') : ''}</div></div>
    ${row.image?`<img class="game-qr" alt="用米游社应用扫码并确认登录" src="data:image/png;base64,${row.image}">`:''}
    <p class="sub" role="status">${esc(row.message || (row.busy?'正在同步…':connected?(id==='steam'?'上次同步 ':'角色列表更新 ')+new Date(data.updated).toLocaleString():''))}</p>
    ${row.ticket&&id==='miyoushe'?'<time data-qr-expiry="'+row.deadline+'"></time>':''}${row.ticket?gameButton('cancel',id,'取消本次等待'):''}${content}${profile}${id==='miyoushe'?hoyoRecovery(row):''}</section>`;
}
const achievementsByGame=new Map();
const gameAchievementSummaries=new Map();
let achievementScan=null;
const achievementScanFailed=new Set();
let achievementScanMessage='';
const gameStatuses={backlog:'想玩',playing:'在玩',completed:'已完成',paused:'暂停游玩',dropped:'已放弃'};
const localGamePlatforms=['PC','Switch','PlayStation','Xbox','Mobile','Other'];
let gameSort='recent',gameLimit=24,libraryObserver,gameQuery='',gameStatus='',gameGrid=true;
const gameKey=game=>game.platform?game.id:'steam-'+game.id;
const gameDetails=game=>state.gameNotes[gameKey(game)]||{status:'backlog',rating:0,note:'',words:[]};
function maskedAccount(value){
 const id=String(value??'');
 if(!id)return '';
 return `<button class="account-mask" data-account-id="${esc(id)}" aria-label="显示或隐藏账号">${esc(id.slice(0,3))}••••${esc(id.slice(-2))}</button>`;
}
const gameCovers=new Map();
const gameCoverRequests=new Map();
const missingGameCovers=new Set();
const gameCoverRetries=new Set();
const visibleGameCovers=new Set();
let gameCoverObserver;
const gameCacheKey='kotobloom.games.cache';
let gameCacheLoaded=false, gameCacheTimer;

function restoreGameCache(){
 if(gameCacheLoaded)return;
 gameCacheLoaded=true;
 try{
  const cache=JSON.parse(localStorage.getItem(gameCacheKey)||'null');
  if(cache?.version!==1||!gameOrigin()||cache.origin!==gameOrigin())return;
  for(const id of Object.keys(gamePlatforms)){
   const snapshot=cache.snapshots?.[id];
   if(snapshot?.linked===true)gameState(id).snapshot=snapshot;
  }
  if(!gameState('steam').snapshot?.linked)return;
  for(const [id,result] of cache.achievements||[])achievementsByGame.set(id,result);
  for(const [id,summary] of cache.summaries||[])gameAchievementSummaries.set(id,summary);
  for(const [key,cover] of cache.art||[]){
   if(typeof key==='string'&&/^(wide|poster):[0-9]+$/.test(key)&&
      /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(cover?.url))gameCovers.set(key,cover);
  }
 }catch{}
}

function saveGameCache(){
 clearTimeout(gameCacheTimer);
 const origin=gameOrigin();
 if(!origin)return;
 const snapshots=Object.fromEntries(Object.keys(gamePlatforms).flatMap(id=>{
  const info=gameState(id).snapshot;
  return info?.linked?[[id,info]]:[];
 }));
 const snapshot={version:1,origin,snapshots,
  achievements:[...achievementsByGame].slice(-20),summaries:[...gameAchievementSummaries].slice(-300),
  art:[...gameCovers].slice(-24)};
 for(;;){
  try{
   const text=JSON.stringify(snapshot);
   if(text.length>1_300_000&&(snapshot.art.length||snapshot.achievements.length))throw new Error('Cache budget');
   localStorage.setItem(gameCacheKey,text);
   return;
  }catch{
   if(snapshot.art.length)snapshot.art.shift();
   else if(snapshot.achievements.length)snapshot.achievements.shift();
   else return;
  }
 }
}

function clearSteamGameData(){
 steamDataGeneration++;
 achievementsByGame.clear();
 gameAchievementSummaries.clear();
 achievementScanFailed.clear();
 achievementScanMessage='';
 achievementScan=null;
 gameCovers.clear();
 missingGameCovers.clear();
 gameCoverRetries.clear();
}

function loadVisibleGameCovers(){
 if(route!=='games')return;
 for(const tile of visibleGameCovers){
  if(gameCoverRequests.size>=4)break;
  visibleGameCovers.delete(tile);
  if(!tile.isConnected)continue;
  const id=Number(tile.dataset.coverId);
  const variant=tile.dataset.coverVariant, key=variant+':'+id;
  if(gameCovers.has(key)||gameCoverRequests.has(key)||missingGameCovers.has(key))continue;
  const epoch=steamDataGeneration;
  const request=gameCall('steam','cover',{appid:id,variant}).then(value=>{
   if(epoch!==steamDataGeneration||typeof value.image!=='string'||value.image.length>350000||!/^[A-Za-z0-9+/=]+$/.test(value.image))return;
   const image={url:'data:image/jpeg;base64,'+value.image,layout:value.layout==='poster'?'poster':'wide'};
   gameCovers.set(key,image);
   clearTimeout(gameCacheTimer);gameCacheTimer=setTimeout(saveGameCache,600);
   for(const node of document.querySelectorAll('[data-cover-id="'+id+'"][data-cover-variant="'+variant+'"]'))applyGameCover(node,image);
   if(gameCovers.size>48)gameCovers.delete(gameCovers.keys().next().value);
  }).catch(error=>{
   if(epoch!==steamDataGeneration)return;
   if(error.code===404||gameCoverRetries.has(key)){missingGameCovers.add(key);return;}
   gameCoverRetries.add(key);
   setTimeout(()=>{if(epoch===steamDataGeneration&&route==='games')observeGameCovers();},1500);
  }).finally(()=>{
   gameCoverRequests.delete(key);
   loadVisibleGameCovers();
  });
  gameCoverRequests.set(key,request);
 }
}

function applyGameCover(tile,image){
 tile.style.backgroundImage='url('+image.url+')';
 tile.dataset.art=image.layout;
}
function observeGameCovers(){
 gameCoverObserver?.disconnect();
 visibleGameCovers.clear();
 gameCoverObserver=new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries){
   if(isIntersecting&&target.isConnected)visibleGameCovers.add(target);
   else visibleGameCovers.delete(target);
  }
  loadVisibleGameCovers();
 },{rootMargin:'120px'});
 for(const tile of document.querySelectorAll(':is(.recent-strip,.game-list,.game-detail-hero) [data-cover-id]')){
  const image=gameCovers.get(tile.dataset.coverVariant+':'+tile.dataset.coverId);
  if(image)applyGameCover(tile,image);
  else if(gameOrigin())gameCoverObserver.observe(tile);
 }
}
function gameArt(game,variant='wide'){
 return `<span class="game-cover" ${game.platform?'':`data-cover-id="${Number(game.id)}" data-cover-variant="${variant}"`} aria-hidden="true" style="--h:${materialHue(game.id)}">${icon('gamepad',28)}</span>`;
}
function steamShelf(data){
 const view=gameShelfResults(data);
 return `<div class="game-heading"><h2>游戏库 <small data-game-count>${view.count}</small></h2>
 <button class="small-link" data-local-game-add>添加本地游戏</button></div>
 <div class="game-library-filters">
  <input type="search" data-game-search aria-label="搜索游戏" placeholder="搜索游戏或平台" value="${esc(gameQuery)}">
  <select data-game-status aria-label="游玩状态"><option value="">全部状态</option>
   ${Object.entries(gameStatuses).map(([key,label])=>`<option value="${key}" ${key===gameStatus?'selected':''}>${label}</option>`).join('')}</select>
  <button class="small-link" data-game-grid aria-pressed="${gameGrid}">${gameGrid?'列表视图':'海报视图'}</button>
 </div><div class="room-tabs">${Object.entries({recent:'最近',time:'时长',rate:'成就率',unfinished:'未全成就',name:'名称'}).map(([k,v])=>`<button data-sort-games="${k}" aria-pressed="${gameSort===k}">${v}</button>`).join('')}</div>
 <div class="game-achievement-scan" data-achievement-scan>${gameScanMarkup(data)}</div>
 <div id="game-library-results">${view.html}</div>
 <div data-game-library-connection>${gameLibraryConnection(data)}</div>`;
}

function gameLibraryConnection(data){
 if(!data?.linked)return '<button class="small-link" data-room-view="accounts">账号与同步</button>';
 return data.visible?'':'<p class="sub">在 Steam 隐私设置中公开游戏详情后刷新。</p>';
}
function gameAchievementProgress(game){
 if(game.platform)return null;
 return gameAchievementSummaries.get(game.id)||achievementsByGame.get(game.id);
}

const scansAchievements=()=>gameSort==='unfinished'||gameSort==='rate';
function gameScanMarkup(data){
 if(!scansAchievements()||!data?.visible||!data.games?.length)return '';
 const checked=data.games.filter(game=>gameAchievementProgress(game)).length;
 const failed=data.games.filter(game=>achievementScanFailed.has(game.id)&&!gameAchievementProgress(game)).length;
 return `<span role="status">${achievementScan?'正在检查成就 · ':''}已检查 ${checked} / ${data.games.length}${failed?' · 暂未读取 '+failed+' 款':''}</span>
 ${achievementScanMessage?`<span>${esc(achievementScanMessage)}</span>`:''}
 ${!achievementScan&&(failed||achievementScanMessage)?'<button class="small-link" data-retry-achievements>重试读取</button>':''}`;
}
function updateGameScan(){
 const panel=$('[data-achievement-scan]');
 if(panel)panel.innerHTML=gameScanMarkup(gameState('steam').snapshot);
}
async function scanGameAchievements(){
 if(route!=='games'||gameView!=='library'||!scansAchievements()||achievementScan||achievementScanMessage)return;
 const games=gameState('steam').snapshot?.games||[];
 const queue=games.filter(game=>!gameAchievementProgress(game)&&!achievementScanFailed.has(game.id))
  .sort((a,b)=>(b.recent||0)-(a.recent||0)||(b.minutes||0)-(a.minutes||0));
 if(!queue.length)return;
 const scan={epoch:steamDataGeneration};
 achievementScan=scan;
 updateGameScan();
 try{
  for(let start=0;start<queue.length;start+=6){
   if(scan!==achievementScan||route!=='games'||gameView!=='library'||!scansAchievements())break;
   const appids=queue.slice(start,start+6).map(game=>game.id);
   const result=await gameCall('steam','achievement-summary',{appids});
   if(scan!==achievementScan||scan.epoch!==steamDataGeneration)return;
   if(!Array.isArray(result.games))throw new Error('同步服务未返回成就进度。');
   for(const id of appids){
    const summary=result.games.find(game=>game.id===id);
    if(Number.isInteger(summary?.total)&&Number.isInteger(summary.done))gameAchievementSummaries.set(id,summary);
    else achievementScanFailed.add(id);
   }
   saveGameCache();
   if(route==='games'&&gameView==='library'&&scansAchievements())syncGameShelf();
  }
 }catch(error){
  if(scan===achievementScan)achievementScanMessage=error.message;
 }finally{
  if(scan===achievementScan){
   achievementScan=null;
   updateGameScan();
  }
 }
}

function gameShelfResults(data){
 let list=[...(data?.visible?data.games||[]:[]),...state.localGames];
 const query=gameQuery.trim().toLocaleLowerCase();
 const pct=g=>{const a=gameAchievementProgress(g);return a?.total?a.done/a.total:-1;};
 if(query)list=list.filter(g=>[g.name,g.platform||'Steam'].some(value=>value.toLocaleLowerCase().includes(query)));
 if(gameStatus)list=list.filter(g=>gameDetails(g).status===gameStatus);
 if(gameSort==='unfinished')list=list.filter(g=>pct(g)>=0&&pct(g)<1);
 list.sort((a,b)=>gameSort==='name'?a.name.localeCompare(b.name):gameSort==='recent'?
  (b.lastPlayed||0)-(a.lastPlayed||0)||(b.recent||0)-(a.recent||0):
  gameSort==='time'?(b.minutes||0)-(a.minutes||0):pct(b)-pct(a));
 const empty=gameSort==='unfinished'&&data?.visible&&data.games?.length
  ?'已检查的游戏中暂无符合条件的记录。':'没有符合条件的游戏。';
 return {count:list.length,html:`${list.length?'':`<p class="sub">${empty}</p>`}
 <ul class="game-list" data-layout="${gameGrid?'grid':'list'}">${list.slice(0,gameLimit).map(g=>{
  const progress=gameAchievementProgress(g);
  return `<li>
  <button class="game-library-cover" data-game-detail="${gameKey(g)}" aria-label="${esc(g.name)}">${gameArt(g,gameGrid?'poster':'wide')}</button>
  <div class="game-tile-copy"><button class="small-link game-library-title" data-game-detail="${gameKey(g)}">${esc(g.name)}</button>
  <small>${g.platform||'Steam'} · ${formatFood((g.minutes||0)/60)} 小时</small>
  ${g.platform?`<small>${gameStatuses[gameDetails(g).status]}</small>`:
   `<button class="game-tile-achievements" data-game-detail="${gameKey(g)}" aria-label="${esc(g.name)}的成就">
    ${progress?.total?`<progress value="${progress.done}" max="${progress.total}"></progress><span>${progress.done} / ${progress.total}</span>`:
    `<span>${progress?'无 Steam 成就':'查看成就'}</span>`}</button>`}</div>
 </li>`;}).join('')}</ul>${list.length>gameLimit?'<button data-more-games>更多游戏</button>':''}`};
}
function syncGameShelf(){
 const results=$('#game-library-results');
 if(!results)return;
 const view=gameShelfResults(gameState('steam').snapshot);
 $('[data-game-count]').textContent=view.count;
 if(results.gameShelfHtml!==view.html){
  results.gameShelfHtml=view.html;
  results.innerHTML=view.html;
  observeGameCovers();
  observeGameLibraryPage();
 }
 updateGameScan();
 void scanGameAchievements();
}

function findGame(key){
 return state.localGames.find(game=>game.id===key)||gameState('steam').snapshot?.games?.find(game=>gameKey(game)===key);
}

function editLocalGame(game){
 const title=game?'编辑本地游戏':'添加本地游戏';
 dialog(`<h2>${title}</h2><form id="local-game-form">
  <label for="local-game-name">游戏名称</label><input id="local-game-name" required maxlength="120" value="${esc(game?.name||'')}">
  <label for="local-game-platform">平台</label><select id="local-game-platform">${localGamePlatforms.map(platform=>
  `<option ${platform===game?.platform?'selected':''}>${platform}</option>`).join('')}</select>
  <label for="local-game-minutes">累计游玩分钟</label><input id="local-game-minutes" type="number" inputmode="numeric" min="0" max="600000" step="1" value="${game?.minutes??0}">
  <label for="local-game-lang">游玩语言</label><select id="local-game-lang" aria-label="游玩语言">
    ${[['','未指定'],['ja','日语'],['en','英语'],['other','其他']].map(([lang,label])=>`<option value="${lang}" ${lang===game?.lang?'selected':''}>${label}</option>`).join('')}</select>
  <button class="btn full" type="submit">保存游戏</button></form>`);
 $('#local-game-form').onsubmit=event=>{
  event.preventDefault();
  const name=$('#local-game-name').value.trim();
  if(!name)return;
  if(!game&&state.localGames.length>=250)return toast('本地游戏库已满。');
  const id=game?.id||'local-'+crypto.randomUUID();
  const minutes=$('#local-game-minutes').valueAsNumber||0,lang=$('#local-game-lang').value;
  const entry={id,name,platform:$('#local-game-platform').value,minutes,...(lang?{lang}:{})};
  const games=game?state.localGames.map(item=>item.id===id?entry:item):[...state.localGames,entry];
  if(!updateLearning({localGames:games}))return;
  closeDialog();drawGames();openGameDetails(id);
 };
}

function gameAchievementsMarkup(result,filter,limit){
 if(!result)return '';
 if(!result.total)return '<p class="sub">Steam 显示此游戏没有成就。</p>';
 const badges=result.allBadges||result.badges||[];
 const visible=badges.filter(badge=>filter==='all'||(badge.achieved??true)===(filter==='done'));
 return `<p class="sub">${result.done} / ${result.total}</p><ul class="game-detail-achievements">
   ${visible.slice(0,limit).map(badge=>`<li data-achieved="${badge.achieved!==false}"><strong>${esc(badge.name)}</strong>
   <small>${badge.achieved===false?'未解锁':'已解锁'}${badge.percent!=null?' · 全球 '+formatFood(badge.percent)+'%':''}</small>
   ${badge.description?`<p>${esc(badge.description)}</p>`:''}</li>`).join('')}</ul>
   ${visible.length?'':'<p class="sub">当前筛选下没有成就条目。</p>'}
   ${visible.length>limit?'<button class="small-link" data-more-badges>显示更多成就</button>':''}`;
}

function hasGameNoteCapacity(key){
 if(Object.hasOwn(state.gameNotes,key)||Object.keys(state.gameNotes).length<500)return true;
 toast('游戏笔记已达 500 项上限。');
 return false;
}

function openGameDetails(key){
 const game=findGame(key);
 if(!game)return;
 const details=gameDetails(game), cached=achievementsByGame.get(game.id);
 dialog(`<div class="game-detail-hero">${gameArt(game)}<div><h2>${esc(game.name)}</h2><p>${game.platform||'Steam'}${game.platform?` · 总计 ${formatFood((game.minutes||0)/60)} h`:` · 总计 ${formatFood(game.minutes/60)} h · 近两周 ${formatFood(game.recent/60)} h`}</p></div></div>
 ${game.platform?'':`<section class="game-achievements-section"><h3>Steam 成就</h3>
   <div class="row wrap"><label>显示<select id="game-achievement-filter"><option value="all">全部</option><option value="done">已解锁</option><option value="locked">未解锁</option></select></label>
   <button class="small-link" data-refresh-game-achievements>刷新成就</button></div>
   <p class="sub" id="game-achievement-status" role="status"></p><div id="game-detail-achievements"></div></section>`}
 <form id="game-details-form"><div class="game-detail-fields">
  <label>游玩状态<select name="status">${Object.entries(gameStatuses).map(([k,label])=>
   `<option value="${k}" ${details.status===k?'selected':''}>${label}</option>`).join('')}</select></label>
  <label>我的评分<select name="rating"><option value="0">未评分</option>${Array.from({length:10},(_,index)=>
   `<option ${details.rating===index+1?'selected':''}>${index+1}</option>`).join('')}</select></label>
 </div><label for="game-note">游玩笔记</label><textarea id="game-note" name="note" maxlength="2400">${esc(details.note)}</textarea>
 <button class="btn secondary" type="submit">保存笔记</button>
 ${game.platform?'<button type="button" class="small-link" data-edit-local-game>编辑游戏</button>':''}</form>
 <section><h3>游戏生词</h3><ul>${details.words.map(id=>state.custom.find(word=>word.id===id)).filter(Boolean)
   .map(word=>`<li><span lang="${word.lang}">${esc(word.word)}</span> · ${esc(word.meaning)}</li>`).join('')}</ul>
  <form id="game-word-form"><div class="game-detail-fields"><label>单词<input name="term" maxlength="120" required></label>
   <label>语言<select name="lang"><option value="ja">日语</option><option value="en">英语</option></select></label></div>
   <label>释义<input name="meaning" maxlength="500" required></label><button class="btn secondary" type="submit">加入自建词库</button></form></section>`);
 observeGameCovers();
 const form=$('#game-details-form');
 const saveDetails=()=>{
  const {status,rating,note}=form.elements;
  return {...gameDetails(game),status:status.value,rating:Number(rating.value),note:note.value.trim()};
 };
 form.onsubmit=event=>{
  event.preventDefault();
  if(!hasGameNoteCapacity(key))return;
  if(updateLearning({gameNotes:{...state.gameNotes,[key]:saveDetails()}})){drawGames();toast('游戏笔记已保存。');}
 };
 form.querySelector('[data-edit-local-game]')?.addEventListener('click',()=>{closeDialog();editLocalGame(game);});
 $('#game-word-form').onsubmit=event=>{
  event.preventDefault();
  const data=new FormData(event.currentTarget),word=data.get('term').trim(),meaning=data.get('meaning').trim();
  if(!word||!meaning||!hasGameNoteCapacity(key))return;
  const info=saveDetails();
  if(state.custom.length>=5000||info.words.length>=50)return toast('生词记录已满。');
  const id='custom-'+crypto.randomUUID();
  const card={id,word,meaning,lang:data.get('lang'),source:game.name,example:'',translation:''};
  if(updateLearning({custom:[...state.custom,card],saved:{...state.saved,[id]:true},
    gameNotes:{...state.gameNotes,[key]:{...info,words:[...info.words,id]}}})){
    closeDialog();openGameDetails(key);toast('已加入自建词库。');
  }
 };
 if(game.platform)return;
 const filter=$('#game-achievement-filter'), result=$('#game-detail-achievements');
 const button=$('[data-refresh-game-achievements]'), status=$('#game-achievement-status');
 let limit=80;
 const draw=()=>{result.innerHTML=gameAchievementsMarkup(achievementsByGame.get(game.id),filter.value,limit);};
 filter.onchange=()=>{limit=80;draw();};
 result.onclick=event=>{if(event.target.closest('[data-more-badges]')){limit+=80;draw();}};
 const refresh=async()=>{
  const epoch=steamDataGeneration;
  button.disabled=true;
  status.textContent='正在从 Steam 读取成就…';
  try{
   const data=await gameCall('steam','achievements',{appid:game.id});
   if(epoch!==steamDataGeneration)return;
   achievementsByGame.set(game.id,data);
   gameAchievementSummaries.set(game.id,{done:data.done,total:data.total});
   achievementScanFailed.delete(game.id);
   saveGameCache();syncGameShelf();
   status.textContent='';draw();
  }catch(error){status.textContent=error.message;}
  finally{button.disabled=false;}
 };
 button.onclick=refresh;
 draw();
 if(!cached||cached.total>(cached.allBadges||[]).length)void refresh();
}
function roleHud(a){
 const fullAt=a.notesUpdated+a.recoverySeconds*1000;
 const forwarded=a.notesSource==='hutao';
 const notesLabel=forwarded?'胡桃转发':a.notesStatus?'上次读取':'便笺更新';
 return `<article class="role-hud genshin-role"><header><h3>${esc(a.name)}</h3><small>${esc(a.server)}${Number.isFinite(a.level)?' · Lv.'+a.level:''} · UID ${maskedAccount(a.uid)}</small></header>
  <div class="genshin-role-panels"><section><h4>实时便笺</h4>
   ${a.resin==null?'':`<div class="genshin-resin"><b>${a.resin} <span>/ ${a.capacity}</span></b><small>原粹树脂</small>
   <progress value="${a.resin}" max="${a.capacity}" aria-label="上次同步的原粹树脂"></progress></div>
   ${a.recoverySeconds>0?`<p>预计回满 · ${esc(new Date(fullAt).toLocaleString([],{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}))}</p>`:''}
   ${a.expeditions!=null?`<p>探索派遣 · ${a.expeditions} 支${a.finished==null?'':' · 已完成 '+a.finished}</p>`:''}
   ${a.tasksDone==null?'':'<p>每日委托 · '+a.tasksDone+' / '+a.tasksTotal+'</p>'}
   ${gameUpdated(notesLabel,a.notesUpdated)}`}
   ${!forwarded&&(a.notesStatus||a.resin==null)?`<p class="sub">${hoyoStatusLabel(a.notesStatus,'实时便笺')}</p>`:''}</section>
   <section><h4>角色战绩</h4>
   ${a.abyss==null?'':`<p class="genshin-stats">深渊 ${esc(a.abyss)} · 角色 ${a.characters} · 成就 ${a.achievements}</p>${gameUpdated(a.statsStatus?'上次读取':'战绩更新',a.statsUpdated)}`}
   ${a.statsStatus||a.abyss==null?`<p class="sub">${hoyoStatusLabel(a.statsStatus,'角色战绩')}</p>`:''}</section></div>
  ${hoyoActionNeeded(a)?'<button class="small-link" data-room-view="accounts">查看授权选项</button>':''}</article>`;
}

function genshinRoom(){
 const row=gameState('miyoushe'), snapshot=row.snapshot;
 return `<div class="genshin-room"><div class="game-heading"><div><h2>原神</h2><p class="sub">${snapshot?.linked?'米游社已绑定':'通过米游社同步角色'}</p></div>
 <div class="actions">${snapshot?.linked?gameButton('sync','miyoushe','刷新原神',row.busy):'<button class="small-link" data-room-view="accounts">连接米游社</button>'}
 ${gameButton('official','miyoushe','打开米游社官方工具')}</div></div>
 ${snapshot?.linked?(snapshot.accounts||[]).map(roleHud).join('')||'<p>这个账号下暂无可读取的原神角色。</p>':''}</div>`;
}

function retainGenshinReadings(previous, current){
 if(!previous?.linked||!current.linked)return current;
 const groups=[
  ['notesStatus','notesUpdated','resin','capacity','expeditions','finished','tasksDone','tasksTotal','recoverySeconds','notesSource'],
  ['statsStatus','statsUpdated','achievements','abyss','characters']
 ];
 for(const role of current.accounts||[]){
  const old=previous.accounts?.find(account=>account.uid===role.uid);
  if(!old)continue;
  for(const [status,time,...fields] of groups){
   if(role[status]&&!role[time]&&old[time]){
    for(const field of [time,...fields])if(old[field]!=null)role[field]=old[field];
   }
  }
 }
 return current;
}
function gameOverview(){
 const steam=gameState('steam').snapshot,hoyo=gameState('miyoushe').snapshot;
 const games=steam?.games||[], local=state.localGames;
 const rare=[...achievementsByGame.values()].reduce((n,a)=>n+(a.badges||[]).filter(b=>b.percent!=null&&b.percent<10).length,0);
 const recent=games.filter(g=>g.recent>0).sort((a,b)=>b.recent-a.recent);
 const minutes=recent.reduce((n,g)=>n+g.recent,0);
 const start=new Date();start.setDate(start.getDate()-13);
 const learned=Object.entries(state.studyLog).filter(([key])=>key>=Core.day(start)&&key<=Core.day()).reduce((n,[,v])=>n+v.ms/60000,0);
 const level=1+Math.floor(games.reduce((sum,g)=>sum+g.minutes,0)/6000);
 const focus=[...local,...recent].find(game=>gameDetails(game).status==='playing')||recent[0];
 const pending=Math.max(0,state.goal-(state.daily[Core.day()]||0));
 return `<div class="arcade-grid"><section class="player-id glass-hero"><div class="avatar-ring">${icon('star',30)}</div><h2>${esc(steam?.nickname||'玩家卡')}</h2>${steam?.visible?'<details><summary class="sticker">Lv.'+level+'</summary>从 Lv.1 起，每累计 100 小时游戏时长升一级。</details>':''}${steam?.linked?maskedAccount(steam.account):''}<div class="game-totals">${steam?.visible? `<span><b>${games.length+local.length}</b>游戏数</span><span><b>${formatFood(minutes/60)} h</b>近两周</span><span><b>${[...achievementsByGame.values()].reduce((n,a)=>n+a.done,0)}</b>已读取成就</span><span><b>${rare}</b>稀有成就</span>`:local.length?`<span><b>${local.length}</b>${localeText('本地游戏','Local games','ローカルゲーム')}</span><span><b>${formatFood(local.reduce((sum,game)=>sum+(game.minutes||0),0)/60)} h</b>${localeText('记录时长','Logged playtime','記録したプレイ時間')}</span>`:'<p>'+localeText('Steam 游戏详情待同步','Steam details awaiting sync','Steam のゲーム情報は未同期です')+'</p>'}</div>
 ${focus?`<button class="small-link" data-game-detail="${gameKey(focus)}">${localeText('正在玩','Playing','プレイ中')} · ${esc(focus.name)}</button>`:''}
 ${Object.keys(gamePlatforms).map(id=>`<small class="platform-dot" data-linked="${!!gameState(id).snapshot?.linked}">${gamePlatforms[id]} · ${gameState(id).snapshot?.linked?'已连接':'待连接'}</small>`).join('')}
 <h3>学习 × 游戏</h3><small>近两周学习 ${studyDuration(learned*60000)}${steam?.visible?' · 游戏 '+formatFood(minutes/60)+' 小时':''}</small>${steam?.visible&&minutes+learned?`<div class="game-balance" role="img" aria-label="学习与游戏时长比例" style="--study-part:${100*learned/(minutes+learned)}%"></div>`:''}<button class="small-link" data-action="nav" data-value="home">${pending?'今日委托 · 再练 '+pending+' 项':'今日目标已完成'}</button></section>
 <section class="recent-games"><h2>最近在玩 <small class="kana">RECENT</small></h2><div class="recent-strip">${recent.slice(0,3).map((g,i)=>`<button class="${i===0?'recent-game-feature':''}" data-game-detail="${gameKey(g)}">${gameArt(g)}<small>近两周 ${formatFood(g.recent/60)} h</small><strong>${esc(g.name)}</strong>${achievementsByGame.get(g.id)?.total?`<progress value="${achievementsByGame.get(g.id).done}" max="${achievementsByGame.get(g.id).total}"></progress>`: ''}</button>`).join('')||'<p>还没有可显示的近期游戏。</p>'}</div><button class="small-link" data-room-view="library">查看游戏库</button></section>
 <section class="game-notes"><h2>原神</h2><p>${hoyo?.linked?(hoyo.accounts?.length||0)+' 个米游社角色':'连接米游社，同步角色'}</p>
 <button class="small-link" data-room-view="genshin">查看原神面板</button></section></div>`;
}
function renderGameRoom(paired) {
 switch(gameView){
  case 'accounts':
   return `<div class="account-steps"><section><h2>① 配对服务</h2>${paired?esc(new URL(gameOrigin()).hostname)+' '+gameButton('config','','同步设置'):'<p>配对后可连接 Steam 与米游社。</p>'+gameButton('config','','配对同步服务')}</section>${Object.keys(gamePlatforms).map(platformView).join('')}</div>`;
  case 'library': return steamShelf(gameState('steam').snapshot);
  case 'genshin': return genshinRoom();
  case 'trophies':
   return `<h2>成就 <small>TROPHY</small></h2>${[...achievementsByGame].map(([id,a])=>`<section><h3>${esc(gameState('steam').snapshot?.games?.find(g=>g.id===id)?.name||id)} · ${a.done} / ${a.total}</h3><div class="badge-wall">${(a.badges||[]).map(b=>`<details class="trophy" data-rare="${b.percent!=null&&b.percent<10}"><summary>${icon('star',22)}${esc(b.name)}${b.unlocked&&Date.now()/1000-b.unlocked<7*86400?' <small>NEW</small>':''}</summary><p>${b.unlocked?esc(new Date(b.unlocked*1000).toLocaleDateString()):'已解锁'}${b.percent!=null?' · 全球 '+formatFood(b.percent)+'%':''}</p></details>`).join('')}</div></section>`).join('')||(gameState('steam').snapshot?.linked?'<button class="small-link" data-room-view="library">从游戏库选择游戏，读取成就</button>':'<p>连接 Steam 后，在游戏库选择游戏读取成就。</p><button class="small-link" data-room-view="accounts">账号与同步</button>')}`;
  default:
   return paired||state.localGames.length?gameOverview():`<section class="arcade-empty"><div class="arcade-machine" aria-hidden="true"><b>INSERT COIN</b><i></i></div><h2>放課後ゲーセン</h2>${gameButton('config','','配对同步服务')} <button class="small-link" data-room-view="library">打开本地游戏库</button><details><summary>如何连接</summary><p>先输入自己的同步服务地址和配对密钥，再使用 Steam 登录或米游社扫码。</p></details></section>`;
 }
}
function drawGames(){
 if(route!=='games')return;
 maskGameAccounts();
 const rows=Object.values(gameRows);
 const offline=!gameOrigin();
 const syncing=rows.some(r=>r.busy);
 const status=syncing?'正在同步…':'';
 const messages=!offline&&gameView!=='accounts'?Object.keys(gamePlatforms).filter(id=>gameState(id).message)
  .map(id=>`<p role="status">${esc(gameState(id).message)} ${gameButton('sync',id,'重试同步',gameState(id).busy)}</p>`).join(''):'';
 const current=$('.game-hub[data-game-view=library]');
 if(gameView==='library'&&current){
  current.dataset.syncing=String(syncing);
  $('[data-game-sync-status]').textContent=status;
  $('[data-game-sync-messages]').innerHTML=messages;
  $('[data-game-library-connection]').innerHTML=gameLibraryConnection(gameState('steam').snapshot);
  syncGameShelf();
  return;
 }
 libraryObserver?.disconnect();
 $('#main').innerHTML=`<div class="game-hub" data-game-view="${gameView}" data-syncing="${syncing}"><h1 class="page-title">游戏 <small class="kana">ゲーム</small></h1><div role="status" data-game-sync-status>${status}</div>${renderGameRoom(!offline)}<div data-game-sync-messages>${messages}</div></div>`;
 observeGameCovers();updateQrTime();observeGameLibraryPage();
 void scanGameAchievements();
}
function observeGameLibraryPage(){
 libraryObserver?.disconnect();
 const more=$('[data-more-games]');
 if(!more)return;
 libraryObserver=new IntersectionObserver(entries=>{
  if(entries[0].isIntersecting&&more.isConnected){gameLimit+=24;syncGameShelf();}
 });
 libraryObserver.observe(more);
}
function searchGameLibrary(event){
 if(event.isComposing||!event.target.matches('[data-game-search]'))return;
 const query=event.target.value.slice(0,100);
 if(query===gameQuery)return;
 gameQuery=query;gameLimit=24;syncGameShelf();
}
document.addEventListener('input',searchGameLibrary);
document.addEventListener('compositionend',searchGameLibrary);
document.addEventListener('change',event=>{
 if(!event.target.matches('[data-game-status]'))return;
 gameStatus=event.target.value;gameLimit=24;syncGameShelf();
});
document.addEventListener('click',e=>{
 if(e.target.closest('[data-retry-achievements]')){
  achievementScanFailed.clear();achievementScanMessage='';void scanGameAchievements();return;
 }
 const game=e.target.closest('[data-game-detail],[data-local-game-add],[data-game-grid]');
 if(game?.dataset.gameDetail)return openGameDetails(game.dataset.gameDetail);
 if(game?.hasAttribute('data-local-game-add'))return editLocalGame(null);
 if(game?.hasAttribute('data-game-grid')){
  gameGrid=!gameGrid;
  game.setAttribute('aria-pressed',String(gameGrid));
  game.textContent=gameGrid?'列表视图':'海报视图';
  syncGameShelf();return;
 }
 const b=e.target.closest('[data-sort-games],[data-more-games],[data-account-id]');if(!b)return;
 if(b.hasAttribute('data-account-id')){
  if(b.textContent.includes('••••')){window.Android?.privateGameScreen?.(true);b.textContent=b.dataset.accountId;}
  else maskGameAccounts();
  return;
 }
 if(b.hasAttribute('data-more-games'))gameLimit+=24;
 else{
  gameSort=b.dataset.sortGames;gameLimit=24;
  for(const option of document.querySelectorAll('[data-sort-games]'))option.setAttribute('aria-pressed',String(option===b));
 }
 syncGameShelf();
});


let qrClock;
function updateQrTime(){
 clearTimeout(qrClock);
 const clock=document.querySelector('[data-qr-expiry]');
 if(!clock)return;
 const seconds=Math.max(0,Math.ceil((Number(clock.dataset.qrExpiry)-Date.now())/1000));
 clock.textContent='二维码有效期 '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
 if(seconds)qrClock=setTimeout(updateQrTime,1000);
}
function maskGameAccounts(){
 for(const b of document.querySelectorAll('[data-account-id]'))b.textContent=b.dataset.accountId.slice(0,3)+'••••'+b.dataset.accountId.slice(-2);
 window.Android?.privateGameScreen?.(false);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)maskGameAccounts();});
function renderGames() {
  restoreGameCache();
  drawGames();
  if(gameOrigin())for(const id of Object.keys(gamePlatforms)){
    const row=gameState(id);
    if(!row.busy&&!row.ticket&&Date.now()-row.lastTry>300000)gameAction(id,'sync');
  }
}
function forgetGameTicket(row) {
  clearTimeout(row.pollTimer);
  row.ticket=null;row.image='';
}
async function pollGame(id,row,epoch){
  const ticket=row.ticket;
  if(!ticket)return;
  try {
    const result=await gameCall(id,'poll',{ticket});
    if(gameEpoch!==epoch||row.ticket!==ticket)return;
    if(result.linked){forgetGameTicket(row);return gameAction(id,'sync');}
    if(Date.now()>=row.deadline)throw new Error('登录已过期，请重新连接。');
    row.pollTimer=setTimeout(()=>pollGame(id,row,epoch),2800);
  }catch(error){
    if(gameEpoch!==epoch||row.ticket!==ticket)return;
    forgetGameTicket(row);row.message=error.message;drawGames();
  }
}
async function gameAction(id,action) {
  const row=gameState(id), epoch=gameEpoch;
  if(row.busy)return;
  row.busy=true;row.message='';row.lastTry=Date.now();drawGames();
  try {
    const value=await gameCall(id,action);
    if(epoch!==gameEpoch)return;
    if(action==='start'){
      row.ticket=value.ticket;row.deadline=Date.now()+180000;
      if(id==='steam'){Android.gameBrowser(value.url);row.message='登录 Steam 后返回这里。';}
      else{row.image=value.image;row.message=row.snapshot?.linked?'用同一米游社账号扫码确认。扫码完成之前，原绑定仍有效。':'用另一台设备打开米游社扫码确认。';}
      row.pollTimer=setTimeout(()=>pollGame(id,row,epoch),2000);
    }else{
      if(id==='steam'&&(!value.linked||row.snapshot?.account&&row.snapshot.account!==value.account))clearSteamGameData();
      row.snapshot=id==='miyoushe'&&action==='sync'?retainGenshinReadings(row.snapshot,value):value;
      if(action==='unlink'){forgetGameTicket(row);row.message='已解除连接。';}
      saveGameCache();
    }
  }catch(error){
    if(epoch===gameEpoch){
      row.message=error.message;
      if(error.code===401){
        if(id==='steam')clearSteamGameData();
        row.snapshot=null;saveGameCache();
      }
    }
  }
  finally{if(epoch===gameEpoch){row.busy=false;drawGames();}}
}
function configureGames() {
  if(!window.Android?.pairGames)return toast('请在 Android 客户端配对游戏服务。');
  dialog(`<h2>配对游戏同步服务</h2><form id="game-config">
    <label for="game-origin">自己的 HTTPS 服务地址</label><input type="url" id="game-origin" required value="${esc(gameOrigin())}" placeholder="https://games.example.com">
    <label for="game-token">服务配对密钥</label><input type="password" autocomplete="off" id="game-token" required minlength="32" maxlength="128">
    <button class="btn" type="submit">保存并连接</button></form>`);
  $('#game-config').onsubmit=e=>{
    e.preventDefault();
    const error=Android.pairGames($('#game-origin').value.trim(),$('#game-token').value.trim());
    if(error)return toast(error);
    configuredGameOrigin=undefined;
    gameEpoch++;clearSteamGameData();gameLimit=24;
    clearTimeout(gameCacheTimer);
    try{localStorage.removeItem(gameCacheKey);}catch{}
    for(const id of Object.keys(gameRows)){forgetGameTicket(gameRows[id]);delete gameRows[id];}
    gameView='accounts';closeDialog();renderGames();syncRoomNavigation();
  };
}
document.addEventListener('click',async event=>{
  const b=event.target.closest('[data-game-action]');
  if(!b)return;
  const id=b.dataset.platform,action=b.dataset.gameAction;
  if(action==='config')configureGames();
  else if(action==='official')window.Android?.openMiyousheTools?.();
  else if(action==='unlink')confirmDialog('解除账号连接？','同步服务会移除此平台的绑定信息。',()=>gameAction(id,action));
  else if(action==='cancel'){
    const row=gameState(id), ticket=row.ticket, epoch=gameEpoch;
    forgetGameTicket(row);
    row.busy=true; row.message=''; drawGames();
    try { await gameCall(id,'cancel',{ticket}); }
    catch(error){if(error.code!==410)row.message=error.message;}
    finally {
      row.busy=false;
      if(epoch===gameEpoch){
        if(row.message)drawGames();
        else await gameAction(id,'sync');
      }
    }
  }
  else if(id in gamePlatforms)gameAction(id,action);
});
