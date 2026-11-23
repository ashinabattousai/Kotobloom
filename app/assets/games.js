'use strict';

const gamePlatforms = {steam:'Steam',miyoushe:'米游社 · 原神'};
const gameRequests=requestQueue(60000);
const gameRows = {};
let gameSerial=0, gameEpoch=0, gamePage=0;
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
function platformView(id) {
  const row=gameState(id), data=row.snapshot;
  const connected=data?.linked;
  let content='';
  if (connected && id==='steam') {
    const games=data.games || [];
    gamePage=Math.min(gamePage,Math.max(0,Math.ceil(games.length/20)-1));
    content=`<p class="sub">Steam ID · ${esc(data.account)}</p>`;
    if (!data.visible) content+='<p>Steam 未返回游戏详情。请检查游戏详情的可见性后刷新。</p>';
    else if (!games.length) content+='<p>游戏库目前为空。</p>';
    else {
      content+=`<h3>我的游戏库 <small>${games.length} 款</small></h3>
        <ul class="game-list">${games.slice(gamePage*20,(gamePage+1)*20).map(g=>`<li>
        <div><strong>${esc(g.name)}</strong><small>累计 ${formatFood(g.minutes/60)} 小时${g.recent?' · 近两周 '+formatFood(g.recent/60)+' 小时':''}</small></div>
        <button class="small-link" data-game-app="${Number(g.id)}">成就</button></li>`).join('')}</ul>`;
      if(games.length>20)content+=`<div class="game-pages">${gameButton('prev',id,'上一页',!gamePage)} ${gamePage+1} / ${Math.ceil(games.length/20)} ${gameButton('next',id,'下一页',(gamePage+1)*20>=games.length)}</div>`;
    }
  } else if(connected){
    content=(data.accounts||[]).map(a=>`<div class="game-role"><h3>${esc(a.name)}</h3><p class="sub">${esc(a.server)} · UID ${esc(a.uid)} · 冒险等阶 ${esc(a.level)}</p>
      <p>${a.resin==null?'实时便笺暂不可读':'树脂 '+esc(a.resin)+' / '+esc(a.capacity)+' · 派遣 '+esc(a.expeditions)+' 支'+gameUpdated('便笺更新',a.notesUpdated)}</p>
      <p>${a.abyss==null?'角色战绩暂不可读':'角色 '+esc(a.characters)+' · 成就 '+esc(a.achievements)+' · 深渊 '+esc(a.abyss)+gameUpdated('战绩更新',a.statsUpdated)}</p></div>`).join('') || '<p>此米游社账号下没有找到原神角色。</p>';
  }
  return `<section class="game-platform"><div class="game-heading"><h2>${gamePlatforms[id]}</h2>
    <div>${connected ? gameButton('sync',id,'刷新',row.busy)+gameButton('unlink',id,'解除连接',row.busy)
      : gameOrigin() ? gameButton('start',id,'连接账号',row.busy||!!row.ticket)+
        (row.message&&!row.ticket?gameButton('sync',id,'重试同步',row.busy):'') : ''}</div></div>
    ${row.image?`<img class="game-qr" alt="用米游社应用扫码并确认登录" src="data:image/png;base64,${row.image}">`:''}
    <p class="sub" role="status">${esc(row.message || (row.busy?'正在同步…':connected?(id==='steam'?'上次同步 ':'角色列表更新 ')+new Date(data.updated).toLocaleString():''))}</p>
    ${row.ticket?gameButton('cancel',id,'取消本次等待'):''}${content}</section>`;
}
function drawGames() {
  if(route!=='games')return;
  $('#main').innerHTML=`<div class="game-hub"><div class="game-heading"><h1 class="page-title">游戏</h1>
    ${gameButton('config','',gameOrigin()?'同步设置':'配对同步服务')}</div>
    ${Object.keys(gamePlatforms).map(platformView).join('')}</div>`;
}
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
      else{row.image=value.image;row.message='用另一台设备打开米游社扫码确认。';}
      row.pollTimer=setTimeout(()=>pollGame(id,row,epoch),2000);
    }else{
      row.snapshot=value;
      if(action==='unlink'){forgetGameTicket(row);row.message='已解除连接。';}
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
    gameEpoch++;gamePage=0;
    for(const id of Object.keys(gameRows)){forgetGameTicket(gameRows[id]);delete gameRows[id];}
    closeDialog();renderGames();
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
      if(epoch===gameEpoch&&b.isConnected)toast('已解锁 '+result.done+' / '+result.total+' 项成就。');
    }catch(error){if(b.isConnected)toast(error.message);}
    finally{b.disabled=false;}
  }else if(action==='config')configureGames();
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
  else if(action==='prev'||action==='next'){gamePage+=action==='prev'?-1:1;drawGames();}
  else if(id in gamePlatforms)gameAction(id,action);
});
