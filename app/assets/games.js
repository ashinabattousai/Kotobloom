'use strict';

const gameRequests=requestQueue(60000);
let gameSerial=0, gameEpoch=0, steamDataGeneration=0;
const newSteamGameState=()=>({snapshot:null, message:'', busy:false, lastTry:0, ticket:null});
let steamGame=newSteamGameState();
let configuredGameOrigin;
function gameOrigin() { return configuredGameOrigin ??= window.Android?.gameOrigin?.() || ''; }

function gameCall(action, params={}) {
  return new Promise((resolve,reject)=>{
    if (!window.Android?.gameCall) return reject(new Error('账号连接需要 Android 客户端。'));
    const key='game-'+(++gameSerial);
    const sent=gameRequests.send(key,value=>{
      if(value.error)reject(Object.assign(new Error(value.error),{code:value.code}));
      else resolve(value);
    },{error:'服务响应超时，请重试。'},()=>Android.gameCall(key,'steam/'+action,JSON.stringify(params)));
    if(!sent)reject(new Error('无法发送游戏同步请求，请重试。'));
  });
}
function receiveGameResult(value) {
  gameRequests.receive(value?.id,value);
}
function gameButton(action,label,disabled=false) {
  return `<button class="small-link" data-game-action="${action}" ${disabled?'disabled':''}>${label}</button>`;
}
function steamAccountView() {
  const row=steamGame, data=row.snapshot;
  const connected=data?.linked;
  const content=connected?'<p>账号已连接</p>':'';
  const profile=connected?'<p>'+esc(data.nickname||'Steam')+' · '+maskedAccount(data.account)+'</p>':'';
  return `<section class="game-platform"><div class="game-heading"><h2>② Steam</h2>
    <div>${connected ? gameButton('sync','刷新',row.busy)+'<details><summary aria-label="账号操作">⋯</summary>'+gameButton('unlink','解除连接',row.busy)+'</details>'
      : gameOrigin() ? gameButton('start','在浏览器登录 Steam',row.busy||!!row.ticket)+
        (row.message&&!row.ticket?gameButton('sync','重试同步',row.busy):'') : ''}</div></div>
    <p class="sub" role="status">${esc(row.message || (row.busy?'正在同步…':connected?'上次同步 '+new Date(data.updated).toLocaleString():''))}</p>
    ${row.ticket?gameButton('cancel','取消本次等待'):''}${content}${profile}</section>`;
}
const achievementsByGame=new Map();
const gameAchievementSummaries=new Map();
const gameAchievementRequests=new Map();
let trophyGameId=null,trophyGameQuery='';
let achievementScan=null;
const achievementScanFailed=new Map();
const achievementFailures=new Map([['private','游戏资料设为私密'],['denied','Steam 拒绝读取'],['timeout','成就读取超时']]);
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
  if(cache.snapshots?.steam?.linked===true){
   steamGame.snapshot=cache.snapshots.steam;
   for(const [id,result] of cache.achievements||[])achievementsByGame.set(id,result);
   for(const [id,summary] of cache.summaries||[])gameAchievementSummaries.set(id,summary);
   for(const [key,cover] of cache.art||[]){
    if(typeof key==='string'&&/^(wide|poster):[0-9]+$/.test(key)&&
       /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(cover?.url))gameCovers.set(key,cover);
   }
  }
  if(Object.keys(cache.snapshots||{}).some(id=>id!=='steam'))saveGameCache();
 }catch{}
}

function saveGameCache(){
 clearTimeout(gameCacheTimer);
 const origin=gameOrigin();
 if(!origin)return;
 const snapshots=steamGame.snapshot?.linked?{steam:steamGame.snapshot}:{};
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
 gameAchievementRequests.clear();
 trophyGameId=null;
 trophyGameQuery='';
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
  const request=gameCall('cover',{appid:id,variant}).then(value=>{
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
 const id=game.platform?game.steamAppId:game.id;
 return gameAchievementSummaries.get(id)||achievementsByGame.get(id);
}

function visibleSteamGames(games){
 const candidates=new Map(games.map(game=>[String(game.id),game]));
 const visible=new Map();
 for(const tile of document.querySelectorAll('#game-library-results .game-library-cover')){
  const rect=tile.getBoundingClientRect(),key=tile.dataset.gameDetail;
  if(rect.bottom<=0||rect.top>=innerHeight||rect.right<=0||rect.left>=innerWidth)continue;
  const game=candidates.get(key.replace(/^steam-/,''))||candidates.get(String(findGame(key)?.steamAppId));
  if(game)visible.set(game.id,game);
 }
 return [...visible.values()];
}

function gameScanMarkup(data){
 if(!data?.visible||!data.games?.length)return '';
 const checked=data.games.filter(game=>gameAchievementProgress(game)).length;
 const failed=data.games.filter(game=>achievementScanFailed.has(game.id)).length;
 return `<span role="status">${achievementScan?`本次同步 ${achievementScan.processed} / ${achievementScan.total} · `:''}已检查 ${checked} / ${data.games.length}${failed?' · 暂未读取 '+failed+' 款':''}</span>
 ${achievementScanMessage?`<span>${esc(achievementScanMessage)}</span>`:''}
 ${achievementScan?'<button class="small-link" data-stop-achievements>停止</button>':
 '<button class="small-link" data-sync-visible-achievements>同步当前屏成就</button> <button class="small-link" data-sync-achievements>同步全部成就</button>' }`;
}
function updateGameScan(){
 const panel=$('[data-achievement-scan]');
 if(panel)panel.innerHTML=gameScanMarkup(steamGame.snapshot);
}
async function scanGameAchievements(visibleOnly=false){
 if(route!=='games'||gameView!=='library'||achievementScan||achievementScanMessage)return;
 const games=steamGame.snapshot?.games||[];
 const selected=visibleOnly?visibleSteamGames(games):games;
 const queue=selected.slice()
  .sort((a,b)=>(b.recent||0)-(a.recent||0)||(b.minutes||0)-(a.minutes||0));
 if(!queue.length){if(visibleOnly)toast('当前屏没有待查的 Steam 游戏。');return;}
 const scan={epoch:steamDataGeneration,processed:0,total:queue.length};
 achievementScan=scan;
 updateGameScan();
 try{
  for(let start=0;start<queue.length;start+=6){
   if(scan!==achievementScan||route!=='games'||gameView!=='library')break;
   const appids=queue.slice(start,start+6).map(game=>game.id);
   const result=await gameCall('achievement-summary',{appids});
   if(scan!==achievementScan||scan.epoch!==steamDataGeneration)return;
   if(!Array.isArray(result.games))throw new Error('同步服务未返回成就进度。');
   for(const id of appids){
    const summary=result.games.find(game=>game.id===id);
    if(Number.isInteger(summary?.total)&&Number.isInteger(summary.done))gameAchievementSummaries.set(id,summary);
    else achievementScanFailed.set(id,achievementFailures.get(summary?.reason)||'成就暂未读取');
   }
   scan.processed+=appids.length;
   saveGameCache();
   if(route==='games'&&gameView==='library')syncGameShelf();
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
    `<span>${progress?'无 Steam 成就':achievementScanFailed.has(g.id)?'':'查看成就'}</span>`}${achievementScanFailed.has(g.id)?`<small>${esc(achievementScanFailed.get(g.id))}</small>`:''}</button>`}</div>
 </li>`;}).join('')}</ul>${list.length>gameLimit?'<button data-more-games>更多游戏</button>':''}`};
}
function syncGameShelf(){
 const results=$('#game-library-results');
 if(!results)return;
 const view=gameShelfResults(steamGame.snapshot);
 $('[data-game-count]').textContent=view.count;
 if(results.gameShelfHtml!==view.html){
  results.gameShelfHtml=view.html;
  results.innerHTML=view.html;
  observeGameCovers();
  observeGameLibraryPage();
 }
 updateGameScan();
}

function findGame(key){
 return state.localGames.find(game=>game.id===key)||steamGame.snapshot?.games?.find(game=>gameKey(game)===key);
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
  <label for="local-game-steam">关联 Steam 应用编号（可选）</label><input id="local-game-steam" type="number" min="1" max="4294967295" step="1" value="${game?.steamAppId??''}">
  <p class="sub">关联后可在本地游戏详情查看 Steam 成就。笔记、游玩状态和本地时长仍按当前条目保存。</p>
  <button class="btn full" type="submit">保存游戏</button></form>`);
 $('#local-game-form').onsubmit=event=>{
  event.preventDefault();
  const name=$('#local-game-name').value.trim();
  if(!name)return;
  if(!game&&state.localGames.length>=250)return toast('本地游戏库已满。');
  const id=game?.id||'local-'+crypto.randomUUID();
  const minutes=$('#local-game-minutes').valueAsNumber||0,lang=$('#local-game-lang').value;
  const steamAppId=$('#local-game-steam').valueAsNumber;
  if(steamAppId&&state.localGames.some(item=>item.id!==id&&item.steamAppId===steamAppId))
    return toast('这个 Steam 编号已经与另一条本地游戏关联。');
  const entry={id,name,platform:$('#local-game-platform').value,minutes,...(lang?{lang}:{}),
    ...(Number.isSafeInteger(steamAppId)&&steamAppId>0&&steamAppId<2**32?{steamAppId}:{})};
  const saveGame=()=>{
   const games=game?state.localGames.map(item=>item.id===id?entry:item):[...state.localGames,entry];
   if(!updateLearning({localGames:games}))return;
   closeDialog();drawGames();openGameDetails(id);
  };
  if(entry.steamAppId&&entry.steamAppId!==game?.steamAppId){
   const related=steamGame.snapshot?.games?.find(item=>item.id===entry.steamAppId);
   return confirmDialog('关联 Steam 游戏？',related?.name||'Steam AppID '+entry.steamAppId,saveGame);
  }
  saveGame();
 };
}

function gameAchievementsMarkup(result,filter,limit){
 if(!result)return '';
 if(!result.total)return '<p class="sub">Steam 显示此游戏没有成就。</p>';
 const badges=result.allBadges||result.badges||[];
 const visible=badges.filter(badge=>filter==='all'||(badge.achieved??true)===(filter==='done'));
 return `<p class="sub">${result.done} / ${result.total}</p><ul class="game-detail-achievements">
   ${visible.slice(0,limit).map(badge=>`<li data-achieved="${badge.achieved!==false}"><strong>${esc(badge.name)}</strong>
   <small>${badge.achieved===false?'未解锁':'已解锁'}${badge.unlocked>0?' · '+esc(new Date(badge.unlocked*1000).toLocaleDateString()):''}${badge.percent!=null?' · 全球 '+formatFood(badge.percent)+'%':''}</small>
   ${badge.description?`<p>${esc(badge.description)}</p>`:''}</li>`).join('')}</ul>
   ${visible.length?'':'<p class="sub">当前筛选下没有成就条目。</p>'}
   ${visible.length>limit?'<button class="small-link" data-more-badges>显示更多成就</button>':''}`;
}

function gameAchievementControls(){
 return `<div class="row wrap"><label>显示<select data-achievement-filter><option value="all">全部</option><option value="done">已解锁</option><option value="locked">未解锁</option></select></label>
   <button class="small-link" data-refresh-game-achievements>刷新成就</button></div>
   <p class="sub" data-achievement-status role="status"></p><div data-achievement-results></div>`;
}

function readGameAchievements(id){
 const pending=gameAchievementRequests.get(id);
 if(pending)return pending;
 const epoch=steamDataGeneration;
 const request=gameCall('achievements',{appid:id}).then(data=>{
  if(epoch!==steamDataGeneration)return;
  achievementsByGame.set(id,data);
  gameAchievementSummaries.set(id,{done:data.done,total:data.total});
  achievementScanFailed.delete(id);
  saveGameCache();syncGameShelf();
 }).finally(()=>{
  if(gameAchievementRequests.get(id)===request)gameAchievementRequests.delete(id);
 });
 gameAchievementRequests.set(id,request);
 return request;
}

function bindGameAchievementPanel(section,id){
 const filter=section.querySelector('[data-achievement-filter]');
 const result=section.querySelector('[data-achievement-results]');
 const button=section.querySelector('[data-refresh-game-achievements]');
 const status=section.querySelector('[data-achievement-status]');
 const cached=achievementsByGame.get(id);
 let limit=80;
 const draw=()=>{result.innerHTML=gameAchievementsMarkup(achievementsByGame.get(id),filter.value,limit);};
 filter.onchange=()=>{limit=80;draw();};
 result.onclick=event=>{if(event.target.closest('[data-more-badges]')){limit+=80;draw();}};
 const refresh=async()=>{
  button.disabled=true;
  status.textContent='正在从 Steam 读取成就…';
  try{
   await readGameAchievements(id);
   status.textContent='';draw();
  }catch(error){status.textContent=error.message;}
  finally{button.disabled=false;}
 };
 button.onclick=refresh;
 draw();
 if(!cached||cached.total>(cached.allBadges||[]).length)void refresh();
}

function hasGameNoteCapacity(key){
 if(Object.hasOwn(state.gameNotes,key)||Object.keys(state.gameNotes).length<500)return true;
 toast('游戏笔记已达 500 项上限。');
 return false;
}

function openGameDetails(key){
 const game=findGame(key);
 if(!game)return;
 const details=gameDetails(game);
 const steamId=game.platform?game.steamAppId:game.id;
 dialog(`<div class="game-detail-hero">${gameArt(game)}<div><h2>${esc(game.name)}</h2><p>${game.platform||'Steam'}${game.platform?` · 总计 ${formatFood((game.minutes||0)/60)} h`:` · 总计 ${formatFood(game.minutes/60)} h · 近两周 ${formatFood(game.recent/60)} h`}</p></div></div>
 ${steamId?`<section class="game-achievements-section"><h3>Steam 成就</h3>${gameAchievementControls()}</section>`:''}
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
 if(steamId)bindGameAchievementPanel($('#modal .game-achievements-section'),steamId);
}

function trophyRoom(data){
 const games=data?.visible?data.games||[]:[];
 if(!games.length)return `<h2>成就</h2>${gameLibraryConnection(data)||'<p class="sub">Steam 游戏库暂无游戏。</p>'}`;
 return `<h2>成就</h2><div class="game-trophy-picker">
   <input type="search" data-trophy-search aria-label="搜索游戏" placeholder="搜索游戏">
   <select data-trophy-game aria-label="选择游戏"></select>
 </div><section class="game-trophy-results" data-trophy-results></section>`;
}

function bindTrophyRoom(){
 const select=$('[data-trophy-game]');
 if(!select)return;
 const search=$('[data-trophy-search]'), panel=$('[data-trophy-results]');
 const games=steamGame.snapshot.games;
 search.value=trophyGameQuery;
 if(!games.some(game=>game.id===trophyGameId))trophyGameId=null;
 const updateOptions=()=>{
  trophyGameQuery=search.value;
  const query=trophyGameQuery.trim().toLocaleLowerCase();
  const options=games.filter(game=>game.id===trophyGameId||game.name.toLocaleLowerCase().includes(query));
  select.innerHTML=`<option value="">${options.length?'选择游戏':'没有匹配的游戏'}</option>${
    options.map(game=>`<option value="${Number(game.id)}">${esc(game.name)}</option>`).join('')}`;
  select.value=trophyGameId??'';
 };
 const showSelection=()=>{
  const game=games.find(entry=>entry.id===trophyGameId);
  panel.innerHTML=game?`<h3>${esc(game.name)}</h3>${gameAchievementControls()}`:'';
  if(game)bindGameAchievementPanel(panel,game.id);
 };
 search.oninput=event=>{if(!event.isComposing)updateOptions();};
 search.oncompositionend=updateOptions;
 select.onchange=()=>{
  trophyGameId=select.value?Number(select.value):null;
  updateOptions();showSelection();
 };
 updateOptions();showSelection();
}

function gameOverview(){
 const steam=steamGame.snapshot;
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
 <small class="platform-dot" data-linked="${!!steam?.linked}">Steam · ${steam?.linked?'已连接':'待连接'}</small>
 <h3>学习 × 游戏</h3><small>近两周学习 ${studyDuration(learned*60000)}${steam?.visible?' · 游戏 '+formatFood(minutes/60)+' 小时':''}</small>${steam?.visible&&minutes+learned?`<div class="game-balance" role="img" aria-label="学习与游戏时长比例" style="--study-part:${100*learned/(minutes+learned)}%"></div>`:''}<button class="small-link" data-action="nav" data-value="home">${pending?'今日委托 · 再练 '+pending+' 项':'今日目标已完成'}</button></section>
 <section class="recent-games"><h2>最近在玩 <small class="kana">RECENT</small></h2><div class="recent-strip">${recent.slice(0,3).map((g,i)=>`<button class="${i===0?'recent-game-feature':''}" data-game-detail="${gameKey(g)}">${gameArt(g)}<small>近两周 ${formatFood(g.recent/60)} h</small><strong>${esc(g.name)}</strong>${achievementsByGame.get(g.id)?.total?`<progress value="${achievementsByGame.get(g.id).done}" max="${achievementsByGame.get(g.id).total}"></progress>`: ''}</button>`).join('')||'<p>还没有可显示的近期游戏。</p>'}</div><button class="small-link" data-room-view="library">查看游戏库</button></section>
 </div>`;
}
function renderGameRoom(paired) {
 switch(gameView){
  case 'accounts':
   return `<div class="account-steps"><section><h2>① 配对服务</h2>${paired?esc(new URL(gameOrigin()).hostname)+' '+gameButton('config','同步设置'):'<p>配对后可连接 Steam。</p>'+gameButton('config','配对同步服务')}</section>${steamAccountView()}</div>`;
  case 'library': return steamShelf(steamGame.snapshot);
  case 'trophies': return trophyRoom(steamGame.snapshot);
  default:
   return paired||state.localGames.length?gameOverview():`<section class="arcade-empty">${state.tapeTheme==='lotm'?'<div class="lm-game-seal" aria-hidden="true"></div><h2>灰雾档案室</h2>':'<div class="arcade-machine" aria-hidden="true"><b>INSERT COIN</b><i></i></div><h2>放課後ゲーセン</h2>'}${gameButton('config','配对同步服务')} <button class="small-link" data-room-view="library">打开本地游戏库</button><details><summary>如何连接</summary><p>先输入自己的同步服务地址和配对密钥，再使用 Steam 登录。</p></details></section>`;
 }
}
function drawGames(){
 if(route!=='games')return;
 maskGameAccounts();
 const offline=!gameOrigin();
 const syncing=steamGame.busy;
 const status=syncing?'正在同步…':'';
 const messages=!offline&&gameView!=='accounts'&&steamGame.message
  ?`<p role="status">${esc(steamGame.message)} ${gameButton('sync','重试同步',syncing)}</p>`:'';
 const current=$('.game-hub[data-game-view=library]');
 if(gameView==='library'&&current){
  current.dataset.syncing=String(syncing);
  $('[data-game-sync-status]').textContent=status;
  $('[data-game-sync-messages]').innerHTML=messages;
  $('[data-game-library-connection]').innerHTML=gameLibraryConnection(steamGame.snapshot);
  syncGameShelf();
  return;
 }
 libraryObserver?.disconnect();
 $('#main').innerHTML=`${MysteryUI.banner('games')}<div class="game-hub" data-game-view="${gameView}" data-syncing="${syncing}"><h1 class="page-title">游戏 <small class="kana">ゲーム</small></h1><div role="status" data-game-sync-status>${status}</div>${renderGameRoom(!offline)}<div data-game-sync-messages>${messages}</div></div>`;
 if(gameView==='trophies')bindTrophyRoom();
 observeGameCovers();observeGameLibraryPage();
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
 if(e.target.closest('[data-stop-achievements]')){
  achievementScan=null;
  updateGameScan();
  return;
 }
 if(e.target.closest('[data-sync-visible-achievements]')){
  achievementScanFailed.clear();achievementScanMessage='';void scanGameAchievements(true);return;
 }
 if(e.target.closest('[data-sync-achievements]')){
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


function maskGameAccounts(){
 for(const b of document.querySelectorAll('[data-account-id]'))b.textContent=b.dataset.accountId.slice(0,3)+'••••'+b.dataset.accountId.slice(-2);
 window.Android?.privateGameScreen?.(false);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)maskGameAccounts();});
function renderGames() {
  restoreGameCache();
  drawGames();
  if(gameOrigin()&&!steamGame.busy&&!steamGame.ticket&&Date.now()-steamGame.lastTry>300000)gameAction('sync');
}
function forgetGameTicket(row) {
  clearTimeout(row.pollTimer);
  row.ticket=null;
}
async function pollGame(row,epoch){
  const ticket=row.ticket;
  if(!ticket)return;
  try {
    const result=await gameCall('poll',{ticket});
    if(gameEpoch!==epoch||row.ticket!==ticket)return;
    if(result.linked){forgetGameTicket(row);return gameAction('sync');}
    if(Date.now()>=row.deadline)throw new Error('登录已过期，请重新连接。');
    row.pollTimer=setTimeout(()=>pollGame(row,epoch),2800);
  }catch(error){
    if(gameEpoch!==epoch||row.ticket!==ticket)return;
    forgetGameTicket(row);row.message=error.message;drawGames();
  }
}
async function gameAction(action) {
  const row=steamGame, epoch=gameEpoch;
  if(row.busy)return;
  row.busy=true;row.message='';row.lastTry=Date.now();drawGames();
  try {
    const value=await gameCall(action);
    if(epoch!==gameEpoch)return;
    if(action==='start'){
      row.ticket=value.ticket;row.deadline=Date.now()+180000;
      Android.gameBrowser(value.url);row.message='登录 Steam 后返回这里。';
      row.pollTimer=setTimeout(()=>pollGame(row,epoch),2000);
    }else{
      if(!value.linked||row.snapshot?.account&&row.snapshot.account!==value.account)clearSteamGameData();
      row.snapshot=value;
      if(action==='unlink'){forgetGameTicket(row);row.message='已解除连接。';}
      saveGameCache();
    }
  }catch(error){
    if(epoch===gameEpoch){
      row.message=error.message;
      if(error.code===401){
        clearSteamGameData();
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
    forgetGameTicket(steamGame);steamGame=newSteamGameState();
    gameView='accounts';closeDialog();renderGames();syncRoomNavigation();
  };
}
document.addEventListener('click',async event=>{
  const b=event.target.closest('[data-game-action]');
  if(!b)return;
  const action=b.dataset.gameAction;
  if(action==='config')configureGames();
  else if(action==='unlink')confirmDialog('解除账号连接？','同步服务会移除 Steam 绑定。',()=>gameAction(action));
  else if(action==='cancel'){
    const row=steamGame, ticket=row.ticket, epoch=gameEpoch;
    forgetGameTicket(row);
    row.busy=true; row.message=''; drawGames();
    try { await gameCall('cancel',{ticket}); }
    catch(error){if(error.code!==410)row.message=error.message;}
    finally {
      row.busy=false;
      if(epoch===gameEpoch){
        if(row.message)drawGames();
        else await gameAction('sync');
      }
    }
  }
  else gameAction(action);
});
