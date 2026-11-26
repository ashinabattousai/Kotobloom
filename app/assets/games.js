'use strict';

const gamePlatforms = {steam:'Steam',miyoushe:'米游社 · 原神'};
const gameRequests=requestQueue(60000);
const gameRows = {};
let gameSerial=0, gameEpoch=0;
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
let gameSort='recent',gameLimit=24,libraryObserver;
function maskedAccount(value){
 const id=String(value??'');
 if(!id)return '';
 return `<button class="account-mask" data-account-id="${esc(id)}" aria-label="显示或隐藏账号">${esc(id.slice(0,3))}••••${esc(id.slice(-2))}</button>`;
}
const gameCovers=new Map();
function loadRecentCovers(){
 const epoch=gameEpoch;
 for(const tile of document.querySelectorAll('.recent-strip [data-cover-id]')){
  const id=Number(tile.dataset.coverId);
  if(gameCovers.has(id))continue;
  gameCovers.set(id,null);
  gameCall('steam','cover',{appid:id}).then(value=>{
   if(epoch!==gameEpoch||typeof value.image!=='string'||value.image.length>350000||!/^[A-Za-z0-9+/=]+$/.test(value.image))return;
   const image='data:image/jpeg;base64,'+value.image;
   gameCovers.set(id,image);
   for(const node of document.querySelectorAll('[data-cover-id="'+id+'"]'))node.style.backgroundImage='linear-gradient(0deg,#10162be8,transparent),url('+image+')';
   if(gameCovers.size>24)gameCovers.delete(gameCovers.keys().next().value);
  }).catch(()=>{});
 }
}
function gameArt(game){
 return `<span class="game-cover" data-cover-id="${Number(game.id)}" aria-hidden="true" style="--h:${materialHue(game.id)};${gameCovers.get(game.id)?'background-image:linear-gradient(0deg,#10162be8,transparent),url('+gameCovers.get(game.id)+')':''}">${icon('spark',28)}</span>`;
}
function steamShelf(data){
 if(!data?.linked)return '<p>连接 Steam 后查看游戏库。</p>';
 if(!data.visible)return '<h2>游戏库</h2><p>在 Steam 的「编辑个人资料 → 隐私设置」中公开游戏详情，再点刷新。</p>';
 let list=[...(data.games||[])];
 const pct=g=>{const a=achievementsByGame.get(g.id);return a?.total?a.done/a.total:-1;};
 if(gameSort==='unfinished')list=list.filter(g=>pct(g)>=0&&pct(g)<1);
 list.sort((a,b)=>gameSort==='name'?a.name.localeCompare(b.name):gameSort==='recent'?b.recent-a.recent:gameSort==='time'?b.minutes-a.minutes:pct(b)-pct(a));
 const max=list.reduce((n,g)=>Math.max(n,g.minutes),1);
 return `<h2>游戏库 <small>${list.length}</small></h2><div class="room-tabs">${Object.entries({recent:'最近',time:'时长',rate:'已读成就率',unfinished:'未全成就',name:'名称'}).map(([k,v])=>`<button data-sort-games="${k}" aria-pressed="${gameSort===k}">${v}</button>`).join('')}</div>
 <ul class="game-list">${list.slice(0,gameLimit).map(g=>`<li>${gameArt(g)}<div><strong>${esc(g.name)}</strong><small>${formatFood(g.minutes/60)} 小时</small><progress max="${max}" value="${g.minutes}"></progress></div><button class="small-link" data-game-app="${Number(g.id)}">${pct(g)<0?'成就':Math.round(pct(g)*100)+'%'}</button></li>`).join('')}</ul>
 ${list.length>gameLimit?'<button data-more-games>更多游戏</button>':''}`;
}
function roleHud(a){
 const percent=a.capacity?Math.min(100,100*a.resin/a.capacity):0;
 return `<article class="role-hud"><h3>${esc(a.name)}</h3><small>${esc(a.server)} · UID ${maskedAccount(a.uid)}</small>
 ${a.resin==null?`<p>${hoyoStatusLabel(a.notesStatus,'实时便笺')}</p>`:`<div class="resin-ring" data-full="${a.resin>=180}" style="--goal:${percent}%"><b>${a.resin} / ${a.capacity}</b><small>树脂</small></div>${a.resin>=180?'<p class="sticker">树脂即将回满</p>':''}
 ${a.recoverySeconds>0?`<p>还需 ${Math.floor(a.recoverySeconds/3600)} 小时 ${Math.floor(a.recoverySeconds%3600/60)} 分 · 预计 ${new Date(a.notesUpdated+a.recoverySeconds*1000).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})} 回满</p>`:''}<div class="dispatch-dots" aria-hidden="true">${Array.from({length:5},(_,n)=>'<i class="'+(n<(a.finished||0)?'finished':n<a.expeditions?'away':'')+'"></i>').join('')}</div><p>探索派遣 · ${a.expeditions} 支${a.finished==null?'':' · 已完成 '+a.finished}</p>${a.tasksDone==null?'':'<p>每日委托 · '+a.tasksDone+' / '+a.tasksTotal+'</p>'}${gameUpdated('便笺更新',a.notesUpdated)}`}
 <p>${a.abyss==null?hoyoStatusLabel(a.statsStatus,'角色战绩'):`深渊 ${esc(a.abyss)} · 角色 ${a.characters} · 成就 ${a.achievements}`}</p>${gameUpdated('战绩更新',a.statsUpdated)}${hoyoActionNeeded(a)?'<button class="small-link" data-room-view="accounts">查看授权选项</button>':''}</article>`;
}
function gameOverview(){
 const steam=gameState('steam').snapshot,hoyo=gameState('miyoushe').snapshot;
 const games=steam?.games||[], recent=games.filter(g=>g.recent>0).sort((a,b)=>b.recent-a.recent);
 const minutes=recent.reduce((n,g)=>n+g.recent,0);
 const start=new Date();start.setDate(start.getDate()-13);
 const learned=Object.entries(state.studyLog).filter(([key])=>key>=Core.day(start)&&key<=Core.day()).reduce((n,[,v])=>n+v.ms/60000,0);
 const level=1+Math.floor(games.reduce((sum,g)=>sum+g.minutes,0)/6000);
 const pending=Math.max(0,state.goal-(state.daily[Core.day()]||0));
 return `<div class="arcade-grid"><section class="player-id glass-hero"><div class="avatar-ring">${icon('star',30)}</div><h2>${esc(steam?.nickname||'玩家卡')}</h2>${steam?.visible?'<details><summary class="sticker">Lv.'+level+'</summary>从 Lv.1 起，每累计 100 小时游戏时长升一级。</details>':''}${steam?.linked?maskedAccount(steam.account):''}<div class="game-totals">${steam?.visible? `<span><b>${games.length}</b>游戏数</span><span><b>${formatFood(minutes/60)} h</b>近两周</span><span><b>${[...achievementsByGame.values()].reduce((n,a)=>n+a.done,0)}</b>已读取成就</span>`:'<p>Steam 游戏详情待同步</p>'}</div>
 ${Object.keys(gamePlatforms).map(id=>`<small class="platform-dot" data-linked="${!!gameState(id).snapshot?.linked}">${gamePlatforms[id]} · ${gameState(id).snapshot?.linked?'已连接':'待连接'}</small>`).join('')}
 <h3>学习 × 游戏</h3><small>近两周学习 ${studyDuration(learned*60000)}${steam?.visible?' · 游戏 '+formatFood(minutes/60)+' 小时':''}</small>${steam?.visible&&minutes+learned?`<div class="game-balance" role="img" aria-label="学习与游戏时长比例" style="--study-part:${100*learned/(minutes+learned)}%"></div>`:''}<button class="small-link" data-action="nav" data-value="home">${pending?'今日委托 · 再练 '+pending+' 项':'今日目标已完成'}</button></section>
 <section class="recent-games"><h2>最近在玩 <small class="kana">RECENT</small></h2><div class="recent-strip">${recent.slice(0,3).map(g=>`<button data-game-app="${g.id}">${gameArt(g)}<small>近两周 ${formatFood(g.recent/60)} h</small><strong>${esc(g.name)}</strong>${achievementsByGame.get(g.id)?.total?`<progress value="${achievementsByGame.get(g.id).done}" max="${achievementsByGame.get(g.id).total}"></progress>`: ''}</button>`).join('')||'<p>还没有可显示的近期游戏。</p>'}</div><button class="small-link" data-room-view="library">查看游戏库</button></section>
 <section class="game-notes"><h2>实时便笺</h2>${hoyo?.linked?(hoyo.accounts||[]).map(roleHud).join('')||'<p>账号下没有原神角色。</p>':'<button class="small-link" data-room-view="accounts">连接米游社，查看树脂和派遣</button>'}</section></div>`;
}
function renderGameRoom(paired) {
 switch(gameView){
  case 'accounts':
   return `<div class="account-steps"><section><h2>① 配对服务</h2>${paired?esc(new URL(gameOrigin()).hostname)+' '+gameButton('config','','同步设置'):'<p>配对后可连接 Steam 与米游社。</p>'+gameButton('config','','配对同步服务')}</section>${Object.keys(gamePlatforms).map(platformView).join('')}</div>`;
  case 'library': {
   const steam=gameState('steam').snapshot;
   return steam?.linked?steamShelf(steam):`<section class="glass-card"><h2>游戏库</h2><p>${paired?'连接 Steam 后查看游戏与时长。':'配对同步服务并连接 Steam 后，游戏会出现在这里。'}</p><button class="small-link" data-room-view="accounts">账号与同步</button></section>`;
  }
  case 'trophies':
   return `<h2>成就 <small>TROPHY</small></h2>${[...achievementsByGame].map(([id,a])=>`<section><h3>${esc(gameState('steam').snapshot?.games?.find(g=>g.id===id)?.name||id)} · ${a.done} / ${a.total}</h3><div class="badge-wall">${(a.badges||[]).map(b=>`<details class="trophy" data-rare="${b.percent!=null&&b.percent<10}"><summary>${icon('star',22)}${esc(b.name)}${b.unlocked&&Date.now()/1000-b.unlocked<7*86400?' <small>NEW</small>':''}</summary><p>${b.unlocked?esc(new Date(b.unlocked*1000).toLocaleDateString()):'已解锁'}${b.percent!=null?' · 全球 '+formatFood(b.percent)+'%':''}</p></details>`).join('')}</div></section>`).join('')||(gameState('steam').snapshot?.linked?'<button class="small-link" data-room-view="library">从游戏库选择游戏，读取成就</button>':'<p>连接 Steam 后，在游戏库选择游戏读取成就。</p><button class="small-link" data-room-view="accounts">账号与同步</button>')}`;
  default:
   return paired?gameOverview():`<section class="arcade-empty"><div class="arcade-machine" aria-hidden="true"><b>INSERT COIN</b><i></i></div><h2>放課後ゲーセン</h2>${gameButton('config','','配对同步服务')}<details><summary>如何连接</summary><p>先输入自己的同步服务地址和配对密钥，再使用 Steam 登录或米游社扫码。</p></details></section>`;
 }
}
function drawGames(){
 if(route!=='games')return;
 maskGameAccounts();libraryObserver?.disconnect();
 const rows=Object.values(gameRows);
 const offline=!gameOrigin();
 const body=renderGameRoom(!offline);
 $('#main').innerHTML=`<div class="game-hub" data-syncing="${rows.some(r=>r.busy)}"><h1 class="page-title">游戏 <small class="kana">ゲーム</small></h1><div role="status">${rows.some(r=>r.busy)?'正在同步…':''}</div>${body}${!offline&&gameView!=='accounts'?Object.keys(gamePlatforms).filter(id=>gameState(id).message).map(id=>`<p role="status">${esc(gameState(id).message)} ${gameButton('sync',id,'重试同步',gameState(id).busy)}</p>`).join(''):''}</div>`;
 loadRecentCovers();updateQrTime();
 const more=$('[data-more-games]');
 if(more){libraryObserver=new IntersectionObserver(entries=>{if(entries[0].isIntersecting&&more.isConnected){gameLimit+=24;drawGames();}});libraryObserver.observe(more);}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-sort-games],[data-more-games],[data-account-id]');if(!b)return;
 if(b.hasAttribute('data-account-id')){
  if(b.textContent.includes('••••')){window.Android?.privateGameScreen?.(true);b.textContent=b.dataset.accountId;}
  else maskGameAccounts();
  return;
 }
 if(b.hasAttribute('data-more-games'))gameLimit+=24;
 else{gameSort=b.dataset.sortGames;gameLimit=24;}
 drawGames();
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
      row.snapshot=value;
      if(action==='unlink'){if(id==='steam')achievementsByGame.clear();forgetGameTicket(row);row.message='已解除连接。';}
    }
  }catch(error){if(epoch===gameEpoch){row.message=error.message;if(error.code===401)row.snapshot=null;}}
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
    gameEpoch++;achievementsByGame.clear();gameCovers.clear();gameLimit=24;
    for(const id of Object.keys(gameRows)){forgetGameTicket(gameRows[id]);delete gameRows[id];}
    gameView='accounts';closeDialog();renderGames();syncRoomNavigation();
  };
}
document.addEventListener('click',async event=>{
  const b=event.target.closest('[data-game-action],[data-game-app]');
  if(!b)return;
  const id=b.dataset.platform,action=b.dataset.gameAction;
  if(b.dataset.gameApp){
    const epoch=gameEpoch; b.disabled=true;
    try {
      const result=await gameCall('steam','achievements',{appid:Number(b.dataset.gameApp)});
      if(epoch===gameEpoch&&b.isConnected){achievementsByGame.set(Number(b.dataset.gameApp),result);gameView='trophies';drawGames();syncRoomNavigation();}
    }catch(error){if(b.isConnected)toast(error.message);}
    finally{b.disabled=false;}
  }else if(action==='config')configureGames();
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
