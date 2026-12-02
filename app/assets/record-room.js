'use strict';

const recordRoom={
 catalog:new Map(), queue:[], recent:[], track:'', speed:0, at:0, received:0, duration:0,
 loading:false, repeat:0, shuffle:false, sleepRemaining:0, sleepAfterTrack:false, rate:1, a:-1, b:-1, mode:'play', lines:[], active:-1, frame:0,
 count:72, query:'', filter:'all', group:'', sort:'added', preview:null, view:null, lastError:''
};
const recordsAvailable=()=>typeof Android!=='undefined'&&typeof Android.musicCommand==='function';
const recordSleepLabel=room=>room.sleepAfterTrack?localeText('播完本首后停止','Stop after this track','この曲の終了後に停止'):
 room.sleepRemaining?localeText('睡眠定时 · '+Math.ceil(room.sleepRemaining/60000)+' 分钟',
  'Sleep timer · '+Math.ceil(room.sleepRemaining/60000)+' min','スリープタイマー · '+Math.ceil(room.sleepRemaining/60000)+' 分'):
 localeText('睡眠定时','Sleep timer','スリープタイマー');
const roomPlaybackActions=new Set(['toggle','play','playFavorite','playOrdered','select','seek','previous',
 'next','repeat','shuffle','rate','loopA','loopB','loopClear','sleep']);
const recordCommand=(action,value='',at=0)=>{
 if(lanView.mode==='guest'&&roomPlaybackActions.has(action))return toast('当前由房主控制播放。');
 Android.musicCommand(action,value,Math.round(at));
};
const recordClock=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
const recordTime=()=>Math.max(0,Math.min(recordRoom.duration||Infinity,recordRoom.at+
 (recordRoom.speed?Math.min(200,Math.max(0,performance.now()-recordRoom.received))*recordRoom.rate:0)));
const recordWide=matchMedia('(min-width: 651px)');
const recordReducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const recordCover=id=>'/record-cover/'+encodeURIComponent(id)+'.jpg'+(recordOnline.art.has(id)?'?online=1':'');
const recordSong=()=>recordRoom.catalog.get(recordRoom.track);

function recordButton(action,label,glyph,additional=''){
 return '<button type="button" class="record-icon '+additional+'" data-record-action="'+action+'" aria-label="'+label+'" title="'+label+'">'+glyph+'</button>';
}

function recordArtwork(id,className=''){
 return '<span class="record-art '+className+'"><i aria-hidden="true">♪</i>'+
  (id?'<img src="'+recordCover(id)+'" alt="" decoding="async">':'')+'</span>';
}

function renderRecordRoom(){
 const room=recordRoom;
 $('#main').innerHTML=`<section class="record-room" data-record-mode="${room.mode}" data-room-role="${esc(lanView.mode)}">
  <header class="record-header">
   ${renderMediaStages('music')}
   <h1 lang="ja">夕暮れレコード</h1>
   <div class="record-top-actions" role="group" aria-label="音乐导航">
    <button type="button" data-record-action="player">正在播放</button><button type="button" data-record-action="library">曲库</button>
    ${recordCanOnline()?'<button type="button" data-record-action="online">在线音源</button>':''}
    ${phase6Available()?`<button type="button" data-phase6="room">${lanView.mode==='host'?'一起听 · 房主':lanView.mode==='guest'?'一起听 · 已加入':'一起听'}</button>`:''}
    <button type="button" data-record-action="practice">歌词练习</button><button type="button" class="record-import" data-record-action="import">导入歌曲</button>
   </div>
  </header>
  <div class="record-body">
   <div class="record-stage" aria-label="正在播放"></div>
   <section class="record-lyrics" aria-label="同步歌词"></section>
   <section class="record-online-view" hidden></section>
   <section class="record-library" aria-label="曲库" hidden>
    <div class="record-filters">
     <input type="search" enterkeyhint="search" maxlength="100" autocomplete="off" aria-label="搜索本地歌曲" placeholder="搜索歌曲、歌手或专辑" value="${esc(room.query)}">
     <div role="group" aria-label="曲库视图">${[['all','全部'],['favorites','收藏'],['album','专辑'],['artist','歌手'],['recent','最近播放'],['queue','队列']].map(([id,label])=>`<button type="button" data-record-action="filter" data-record-id="${id}" aria-pressed="${room.filter===id}">${label}</button>`).join('')}</div>
     <div class="record-library-selects" hidden></div>
    </div>
    <div class="record-list"></div>
   </section>
  </div>
 </section>`;
 const root=$('.record-room');
 room.view={root,stage:root.querySelector('.record-stage'),lyrics:root.querySelector('.record-lyrics'),
  library:root.querySelector('.record-library'),list:root.querySelector('.record-list'),online:root.querySelector('.record-online-view')};
 const input=root.querySelector('input[type=search]');
 input.oninput=()=>{room.query=input.value;room.count=72;renderRecordList();};
 root.addEventListener('error',event=>{if(event.target.tagName==='IMG')event.target.hidden=true;},true);
 renderRecordStage();
 renderRecordLines();
 updateRecordMode();
 updateRecordControls();
 recordCommand('catalog');
 recordCommand('snapshot');
 if(recordCanOnline())recordCommand('onlineStatus');
}

function renderRecordStage(){
 const room=recordRoom, view=room.view, song=recordSong();
 if(!view?.stage.isConnected)return;
 if(!song){
  view.root.style.removeProperty('--record-cover');
  view.root.style.removeProperty('--record-poster');
  view.slider=view.time=null;
  view.stage.innerHTML=`<div class="record-empty">${recordArtwork('')}<h2>${room.catalog.size?'选一首歌':'把喜欢的歌放进来'}</h2><button type="button" class="record-import" data-record-action="${room.catalog.size?'library':'import'}">${room.catalog.size?'打开曲库':'从设备导入'}</button></div>`;
  return;
 }
 view.stage.innerHTML=`<div class="record-deck">
  ${recordArtwork(song.id,'record-album')}
  <div class="record-info"><div><h2 data-user-copy>${esc(song.title)}</h2>${song.artist||song.album?`<p data-user-copy>${esc([song.artist,song.album].filter(Boolean).join(' · '))}</p>`:''}</div>
   <p class="record-substitute" ${room.substitute?'':'hidden'}>替补音源 · ${esc(room.substitute||'')}</p>
   ${recordButton('favorite',song.favorite?'取消收藏':'收藏歌曲',icon('star',22),'record-favorite')}
  </div>
  <div class="record-progress"><input type="range" aria-label="播放进度" min="0" max="${room.duration||1}" value="${Math.round(recordTime())}"><div><time class="record-current-time">${recordClock(recordTime())}</time><time class="record-duration">${recordClock(room.duration)}</time></div></div>
  <div class="record-controls">
   ${recordButton('repeat','循环方式','↻','record-repeat')}
   ${recordButton('previous','上一首','⏮')}
   ${recordButton('toggle','播放',icon('play',26),'record-play')}
   ${recordButton('next','下一首','⏭')}
   ${recordButton('lyrics','歌词',icon('book',23),'record-show-lyrics')}
  </div>
  <div class="record-utility">
   ${recordCanOnline()&&song.kind!=='local'?'<button type="button" data-record-action="cacheTrack">缓存本曲</button>':''}
   <button type="button" data-record-action="focus">沉浸歌词</button>
   <button type="button" class="record-shuffle" data-record-action="shuffle" aria-pressed="${room.shuffle}">随机播放</button>
   <button type="button" class="record-sleep" data-record-action="sleepMenu">${recordSleepLabel(room)}</button>
   <button type="button" class="record-remove" data-record-action="remove">移出曲库</button>
  </div>
  <details class="record-practice-panel" ${room.mode==='practicePlay'?'open':''}><summary>练歌工具</summary>
  <div class="record-practice-tools">
   <label>倍速<select class="record-rate">${[.6,.8,1,1.2].map(speed=>`<option value="${speed}" ${room.rate===speed?'selected':''}>${speed}×</option>`).join('')}</select></label>
   <button type="button" data-record-action="loopA">设 A 点</button><button type="button" data-record-action="loopB">设 B 点</button>
   <button type="button" data-record-action="loopLine">循环本句</button><button type="button" data-record-action="loopClear">清除循环</button>
   <output class="record-practice-loop" data-user-copy></output>
  </div></details>
 </div>`;
 const cover=view.stage.querySelector('.record-album img');
 const selectColor=()=>{
  if(cover!==view.stage.querySelector('.record-album img')||!cover.naturalWidth)return;
  try{
   const canvas=document.createElement('canvas');canvas.width=canvas.height=6;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});
   ctx.drawImage(cover,0,0,6,6);
   const data=ctx.getImageData(0,0,6,6).data,rgb=[0,0,0];let weight=0;
   for(let i=0;i<data.length;i+=4){
    const w=1+Math.max(...data.slice(i,i+3))-Math.min(...data.slice(i,i+3));
    for(let c=0;c<3;c++)rgb[c]+=data[i+c]*w;
    weight+=w;
   }
   view.root.style.setProperty('--record-cover',rgb.map(v=>Math.round(v/weight)).join(' '));
  }catch{}
 };
 view.root.style.removeProperty('--record-cover');
 view.root.style.setProperty('--record-poster','url("'+recordCover(song.id)+'")');
 view.stage.querySelector('.record-rate').onchange=event=>recordCommand('rate','',Number(event.target.value)*1000);
 updateRecordCache();
 if(cover.complete)selectColor();else cover.addEventListener('load',selectColor,{once:true});
 const slider=view.stage.querySelector('.record-progress input');
 view.slider=slider;
 view.time=view.stage.querySelector('.record-current-time');
 slider.oninput=()=>{room.preview=slider.valueAsNumber;paintRecordFrame();};
 slider.onchange=()=>seekRecord(slider.valueAsNumber);
 slider.onpointercancel=()=>{room.preview=null;paintRecordFrame();};
}

function seekRecord(at){
 const room=recordRoom;
 room.preview=null;
 room.at=at;room.received=performance.now();
 recordCommand('seek','',at);
 paintRecordFrame();
}

function renderRecordLines(){
 const room=recordRoom, view=room.view;
 if(!view?.lyrics.isConnected)return;
 const roman=localStorage.getItem('kotobloom.record.roman')==='true';
 const romanControl=room.lines.some(line=>line.romanization)?'<button type="button" data-record-action="roman" aria-pressed="'+roman+'">罗马音</button>':'';
 const tools=room.track?`<button type="button" data-record-action="lookup" ${room.lines.length?'':'hidden'}>查词</button><button type="button" data-record-action="attach">${room.lines.length?'更换歌词':'添加歌词'}</button>${romanControl}`:'';
 view.lyrics.innerHTML='<div class="record-lyric-tools">'+tools+'</div>';
 const viewport=document.createElement('div');
 viewport.className='record-lyric-scroll';
 viewport.tabIndex=0;
 if(room.lines.length){
  viewport.innerHTML=room.lines.map((line,i)=>`<button type="button" class="record-line" data-record-action="line" data-record-id="${i}">
    ${roman&&line.romanization?'<small class="record-roman" data-user-copy>'+esc(line.romanization)+'</small>':''}
    <span data-user-copy>${line.words.length?line.words.map(word=>`<b>${esc(word.text)}</b>`).join(''):esc(line.text)}</span>
    ${line.translation?`<small data-user-copy>${esc(line.translation)}</small>`:''}</button>`).join('');
 }else{
  viewport.innerHTML='<p class="record-lyric-empty">'+(room.track?'添加 LRC 后，歌词会随音乐滚动。':'')+'</p>';
 }
 bindRecordLinePress(viewport);
 view.lyrics.append(viewport);
 view.viewport=viewport;
 view.lineElements=viewport.querySelectorAll('.record-line');
 view.words=null;
 room.active=-1;
}

function recordLibrarySongs(q=recordRoom.query.trim().toLocaleLowerCase()){
 const room=recordRoom, {filter,group,sort}=room;
 const ids=filter==='queue'?room.queue:filter==='recent'?room.recent:null;
 let source=ids?ids.map(id=>room.catalog.get(id)).filter(Boolean):[...room.catalog.values()];
 if(filter==='favorites')source=source.filter(song=>song.favorite);
 if(group&&(filter==='artist'||filter==='album'))source=source.filter(song=>(song[filter]||'-')===group);
 if(q)source=source.filter(song=>[song.title,song.artist,song.album].some(value=>value.toLocaleLowerCase().includes(q)));
 if(sort!=='added'&&filter!=='queue'){
  source.sort((a,b)=>sort==='duration'?b.duration-a.duration:(a[sort]||'').localeCompare(b[sort]||''));
 }
 return source;
}

function renderRecordLibraryFilters(){
 const {view,filter,group,sort,catalog}=recordRoom;
 if(!view?.library.isConnected)return;
 const target=view.library.querySelector('.record-library-selects');
 const groupKey=filter==='album'||filter==='artist'?filter:null;
 const groups=groupKey?[...new Set([...catalog.values()].map(song=>song[groupKey]||'-'))].sort((a,b)=>a.localeCompare(b)):[];
 const option=(key,label,selected)=>`<option value="${esc(key)}" ${key===selected?'selected':''}>${esc(label)}</option>`;
 target.hidden=filter==='queue'&&recordRoom.queue.length<=1;
 target.innerHTML=filter==='queue'?(recordRoom.queue.length>1
  ?'<button type="button" class="small-link" data-record-action="queueClear">'+localeText('清空后续队列','Clear queued tracks','以降のキューを消去')+'</button>':''):`
 ${groupKey?`<select data-record-group aria-label="${filter==='album'?'选择专辑':'选择歌手'}">${option('','全部',group)}
 ${groups.map(key=>option(key,key==='-'?localeText('未知','Unknown','不明'):key,group)).join('')}</select>`:''}
 <select data-record-sort aria-label="歌曲排序">${[['added','默认顺序'],['title','歌名'],['artist','歌手'],['album','专辑'],['duration','时长']].map(([key,label])=>option(key,label,sort)).join('')}</select>`;
 target.querySelector('[data-record-group]')?.addEventListener('change',event=>{
  recordRoom.group=event.target.value;recordRoom.count=72;renderRecordList();
 });
 target.querySelector('[data-record-sort]')?.addEventListener('change',event=>{
  recordRoom.sort=event.target.value;recordRoom.count=72;renderRecordList();
 });
}

function renderRecordList(){
 const room=recordRoom, view=room.view;
 if(!view?.list.isConnected)return;
 const q=room.query.trim().toLocaleLowerCase();
 const source=recordLibrarySongs(q), shown=source.slice(0,room.count);
 view.list.innerHTML=shown.map(song=>`<div class="record-entry ${song.id===room.track?'selected':''}">
   <button type="button" class="record-entry-main" data-record-action="select" data-record-id="${esc(song.id)}">
    ${recordArtwork(song.id,'record-thumb').replace('decoding','loading="lazy" decoding')}
    <span data-user-copy><strong>${esc(song.title)}</strong>${song.artist||song.album?`<small>${esc([song.artist,song.album].filter(Boolean).join(' · '))}</small>`:''}</span>
    ${song.duration?`<time>${recordClock(song.duration)}</time>`:''}
   </button>
   ${room.track&&(song.id!==room.track||room.filter==='queue')?`<details class="record-queue-actions"><summary aria-label="播放队列操作">⋯</summary>
     ${(room.filter==='queue'?(song.id===room.track?[['queueRemove','从队列移除']]:[['queueNext','下一首播放'],['queueRemove','从队列移除']]):
     [['queueNext','下一首播放'],['queueAdd','加入队列']]).map(([action,label])=>`<button type="button" data-record-action="${action}" data-record-id="${esc(song.id)}">${label}</button>`).join('')}
   </details>`:''}
   <button type="button" class="record-icon record-row-favorite" data-record-action="favorite" data-record-id="${esc(song.id)}" aria-pressed="${song.favorite}" aria-label="${song.favorite?'取消收藏':'收藏歌曲'}">${icon('star',21)}</button>
  </div>`).join('')+(source.length>shown.length?'<button type="button" class="record-more" data-record-action="more">显示更多</button>':'');
 if(!source.length)view.list.innerHTML='<p class="record-list-empty">'+(q?'没有匹配的歌曲。':room.filter==='favorites'?'还没有收藏的歌曲。':room.filter==='queue'?'选一首歌开始播放。':'还没有导入歌曲。')+'</p>';
}

function updateRecordMode(){
 const {view,mode}=recordRoom;
 if(!view?.root.isConnected)return;
 view.root.dataset.recordMode=mode;
 view.library.hidden=mode!=='library';
 view.online.hidden=mode!=='online'&&mode!=='practice';
 const current=mode==='practicePlay'?'practice':['lyrics','focus','play'].includes(mode)?'player':mode;
 for(const button of view.root.querySelectorAll('.record-top-actions button')) {
  if(button.dataset.recordAction===current)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
 }
 if(mode==='library'){renderRecordLibraryFilters();renderRecordList();}
 renderRecordOnline();
 recordRoom.active=-1;
 if(view.viewport)for(const line of view.viewport.querySelectorAll('.is-current'))line.classList.remove('is-current');
 paintRecordFrame();
}

function recordMode(mode){
 recordRoom.mode=mode;
 updateRecordMode();
 if(route==='music')window.scrollTo(0,0);
}

function updateRecordControls(){
 const room=recordRoom, view=room.view;
 if(view?.stage.isConnected&&recordSong()){
  const btn=view.stage.querySelector('[data-record-action=toggle]');
  if(btn){
   btn.innerHTML=room.loading?'<span class="record-loading" aria-hidden="true">· · ·</span>':room.speed?'Ⅱ':icon('play',26);
   btn.setAttribute('aria-label',room.loading||room.speed?'暂停':'播放');
   btn.title=btn.getAttribute('aria-label');
  }
  const repeat=view.stage.querySelector('.record-repeat');
  if(repeat){
   repeat.textContent=room.repeat===2?'↻¹':'↻';
   repeat.setAttribute('aria-pressed',String(!!room.repeat));
   repeat.setAttribute('aria-label',['循环关闭','列表循环','单曲循环'][room.repeat]);
  }
  const favorite=view.stage.querySelector('.record-favorite');
  if(favorite){
   const selected=recordSong().favorite;
   favorite.setAttribute('aria-pressed',String(selected));
   const label=selected?'取消收藏':'收藏歌曲';
   favorite.setAttribute('aria-label',label);
   favorite.title=label;
  }
  const duration=view.stage.querySelector('.record-duration');
  if(duration)duration.textContent=recordClock(room.duration);
  const slider=view.stage.querySelector('.record-progress input');
  if(slider){slider.max=Math.max(1,room.duration);slider.disabled=!room.duration;}
  const rate=view.stage.querySelector('.record-rate');
  if(rate&&Number(rate.value)!==room.rate)rate.value=room.rate;
  const loop=view.stage.querySelector('.record-practice-loop');
  if(loop)loop.textContent=room.a>=0?'A '+recordClock(room.a)+(room.b>=0?'  ·  B '+recordClock(room.b):''):'';
  const b=view.stage.querySelector('[data-record-action=loopB]');
  if(b)b.disabled=room.a<0;
 }
 syncRecordMini();
 paintRecordFrame();
}

function paintRecordFrame(){
 const room=recordRoom, view=room.view;
 if(room.frame){cancelAnimationFrame(room.frame);room.frame=0;}
 if(route!=='music'||document.hidden||!view?.root.isConnected||['library','practice','online'].includes(room.mode)||!room.track)return;
 const at=room.preview??recordTime();
 if(view.slider){
  const ms=Math.round(at);
  if(room.preview===null&&view.slider.valueAsNumber!==ms)view.slider.value=ms;
  const label=recordClock(at);
  if(view.time.textContent!==label)view.time.textContent=label;
 }
 if(view.viewport&&(recordWide.matches||['lyrics','focus','practicePlay'].includes(room.mode))){
  const index=recordLineAt(room.lines,at);
  if(room.active!==index){
   view.lineElements[room.active]?.classList.remove('is-current');
   const line=view.lineElements[index];
   if(line){
    line.classList.add('is-current');
    const panel=view.viewport.getBoundingClientRect(), box=line.getBoundingClientRect();
    const top=view.viewport.scrollTop+box.top-panel.top-(panel.height-box.height)*.4;
    view.viewport.scrollTo({top,behavior:room.preview!==null||recordReducedMotion.matches?'instant':'smooth'});
   }
   view.words=line?.querySelectorAll('b')||null;
   view.wordProgress=[];
   room.active=index;
  }
  if(view.words?.length){
   const line=room.lines[index], next=room.lines[index+1]?.at||line.at+4000;
   for(let i=0;i<line.words.length;i++){
    const progress=recordWordProgress(line,i,at,next);
    if(view.wordProgress[i]!==progress){
     view.wordProgress[i]=progress;
     view.words[i].style.setProperty('--record-word',progress+'%');
    }
   }
  }
 }
 if(room.speed&&room.preview===null)room.frame=requestAnimationFrame(paintRecordFrame);
}

function syncRecordMini(){
 const mini=$('#record-mini'),song=recordSong();
 if(!mini)return;
 mini.toggleAttribute('data-playing',!!recordRoom.speed);
 mini.hidden=!song||route==='music'||$('#modal').open||document.body.classList.contains('in-reader');
 if(mini.hidden)return;
 if(mini.dataset.track!==song.id){
  mini.dataset.track=song.id;
  mini.querySelector('.record-mini-title').innerHTML=recordArtwork(song.id,'record-thumb')+'<strong data-user-copy>'+esc(song.title)+'</strong>';
 }
 const toggle=mini.querySelector('[data-record-action=toggle]');
 toggle.innerHTML=recordRoom.speed?'Ⅱ':icon('play',18);
 toggle.setAttribute('aria-label',recordRoom.speed?'暂停':'播放');
}

function receiveRecordEvent(name,data){
 const room=recordRoom;
 if(name==='musicNotice'){toast(data.text);return;}
 if(name==='musicLyrics'){
  if(data.id!==room.track)return;
  room.lines=parseRecordLyrics(data.text);
  renderRecordLines();paintRecordFrame();
  return;
 }
 if(name==='musicCatalog'){
  const current=recordSong();
  room.catalog=new Map(data.songs.map(song=>[song.id,song]));
  if(route==='music'){
   if(!current||!room.view?.stage.querySelector('.record-deck'))renderRecordStage();
   if(room.mode==='library'){renderRecordLibraryFilters();renderRecordList();}
   if(room.mode==='practice')renderRecordOnline();
  }
  updateRecordControls();
  return;
 }
 if(typeof data.sessionId==='string'&&Number.isSafeInteger(data.sequence)){
  if(room.sessionId===data.sessionId&&data.sequence<=room.sequence)return;
  room.sessionId=data.sessionId;
  room.sequence=data.sequence;
 }
 const changed=room.track!==data.id;
 room.track=data.id;
 room.at=data.position;
 room.received=performance.now();
 room.duration=data.duration;
 room.speed=(data.state?data.state==='playing':data.playing)?1:0;
 room.loading=data.state?['resolving','buffering'].includes(data.state):data.loading;
 room.substitute=data.substitute||'';
 const fallbackLabel=room.view?.stage.querySelector('.record-substitute');
 if(fallbackLabel){fallbackLabel.hidden=!room.substitute;fallbackLabel.textContent=room.substitute?'替补音源 · '+room.substitute:'';}
 if(recordTapeJump?.id===room.track&&!room.loading&&room.duration>0){
  const jump=recordTapeJump;recordTapeJump=null;
  recordCommand('seek','',jump.at);
 }
 room.repeat=data.repeat;
 room.shuffle=!!data.shuffle;
 room.sleepRemaining=data.sleepRemaining||0;
 room.sleepAfterTrack=data.sleepAfterTrack===true;
 const shuffle=room.view?.stage.querySelector('.record-shuffle');
 shuffle?.setAttribute('aria-pressed',String(room.shuffle));
 const timer=room.view?.stage.querySelector('.record-sleep');
 if(timer)timer.textContent=recordSleepLabel(room);
 room.rate=data.rate||1;
 room.a=data.a??-1;
 room.b=data.b??-1;
 if(data.queue){
  const changedLength=room.queue.length!==data.queue.length;
  room.queue=data.queue;
  if(changedLength&&room.mode==='library'&&room.filter==='queue')renderRecordLibraryFilters();
 }
 if(data.recent)room.recent=data.recent;
 if(changed){
  room.preview=null;room.lines=[];
  if(room.track){
   recordCommand('lyrics',room.track);
   if(recordCanOnline())recordCommand('onlineArt',room.track);
  }
  if(route==='music'){renderRecordStage();renderRecordLines();}
 }
 if(route==='music'&&room.mode==='library'&&(changed||data.queue))renderRecordList();
 if(data.error&&room.lastError!==data.error)toast(data.error);
 room.lastError=data.error;
 updateRecordControls();
}

function bindRecordLinePress(viewport){
 let gesture=null, suppress=false;
 const cancel=()=>{clearTimeout(gesture?.timer);gesture=null;};
 viewport.onpointerdown=event=>{
  if(event.button!==0)return;
  const button=event.target.closest('.record-line');
  cancel();suppress=false;
  if(!button)return;
  gesture={x:event.clientX,y:event.clientY,id:event.pointerId,timer:setTimeout(()=>{
   suppress=true;
   recordLookup(recordRoom.lines[Number(button.dataset.recordId)]);
  },480)};
 };
 viewport.onpointermove=event=>{
  if(gesture?.id===event.pointerId&&Math.hypot(gesture.x-event.clientX,gesture.y-event.clientY)>10)cancel();
 };
 viewport.onpointercancel=viewport.onpointerleave=viewport.onpointerup=cancel;
 viewport.oncontextmenu=event=>{if(event.target.closest('.record-line'))event.preventDefault();};
 viewport.addEventListener('click',event=>{
  if(suppress){suppress=false;event.preventDefault();event.stopPropagation();}
 },true);
}

let recordWordSerial=0,recordTapeDraft=null,recordTapeJump=null;
async function showRecordWord(word,lang,context){
 const output=$('.record-word-result');
 if(!output)return;
 const serial=++recordWordSerial;
 const current=()=>output.isConnected&&serial===recordWordSerial&&$('#modal').open;
 output.textContent='正在查词…';
 try{
  const imported=await window.UserDictionaries?.query(context,lang,true).catch(()=>null);
  if(!current())return;
  const definitions=(imported?.items||[]).filter(item=>item.definition);
  if(!definitions.length)await loadLookupResources();
  if(!current())return;
  const find=form=>{
   const term=lookupNorm(form);
   return lookupMatches(form).find(item=>item.lang===lang&&(lookupNorm(item.word)===term||lookupNorm(item.reading)===term));
  };
  const entry=definitions[0]||find(word)||Deinflect.candidates(word,lang).map(([form])=>find(form)).find(Boolean);
  const reading=entry?.reading||'',meaning=entry?.definition||entry?.meaning||entry?.englishMeaning||'';
  if(recordTapeDraft)Object.assign(recordTapeDraft,{word:entry?.word||word,reading,meaning,definitions});
  output.innerHTML=entry?`<strong>${esc(entry.word)}</strong> <span>${esc(reading)}</span><p>${esc(meaning)}</p>`:'<p>本地词库暂无这个词条。</p>';
 }catch{
  if(current())output.textContent='词库读取失败，点选词语重试。';
 }
}

function recordLookup(selected){
 const room=recordRoom;
 const line=selected||room.lines[recordLineAt(room.lines,recordTime())];
 if(!line){toast('播放到有歌词的位置后再查词。');return;}
 if(route!=='music')return;
 const isJapanese=/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(line.text);
 const lang=isJapanese?'ja':'en';
 const segments=typeof Intl.Segmenter==='function'
  ?[...new Intl.Segmenter(lang,{granularity:'word'}).segment(line.text)].filter(word=>word.isWordLike)
  :[...line.text.matchAll(/\S+/g)].map(match=>({segment:match[0],index:match.index}));
 const buttons=segments.slice(0,30).map(({segment,index})=>`<button type="button" class="btn secondary" data-record-action="word" data-record-id="${esc(segment)}" data-record-lang="${lang}" data-record-from="${index}">${esc(segment)}</button>`).join('');
 const song=recordSong();
 const cue=Math.max(0,room.lines.indexOf(line));
 const sentences=room.lines.map((item,i)=>({start:item.at,end:item.end??room.lines[i+1]?.at??item.at+3000,
  text:item.text,translation:item.translation}));
 recordTapeDraft=song?{ref:{kind:'music',mediaId:song.id,itemTitle:song.title,cue},lang,
  word:line.text.slice(0,120),reading:'',meaning:'',material:{id:song.id,offset:0},
  sentences,first:cue,last:cue,duration:room.duration||song.duration||2147483647}:null;
 dialog('<h2>歌词查词</h2><p class="record-lookup-context" data-user-copy>'+esc(line.text)+'</p><div class="row wrap">'+buttons+'</div><div class="record-word-result" aria-live="polite"></div><button type="button" class="btn" data-record-action="mine">收进磁带词卡</button>');
 syncRecordMini();
}

recordWide.addEventListener('change',()=>{if(recordsAvailable()&&route==='music')updateRecordMode();});
document.addEventListener('visibilitychange',()=>{if(recordsAvailable())paintRecordFrame();});
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-record-action]');
 if(!button||!recordsAvailable())return;
 const {recordAction:action,recordId:id,recordLang:lang}=button.dataset;
 const room=recordRoom;
 switch(action){
  case 'player': recordMode('play');break;
  case 'library': recordMode('library'); break;
  case 'online': recordMode('online');recordCommand('onlineStatus');break;
  case 'focus': recordMode(room.mode==='focus'?'play':'focus');break;
  case 'lyrics': recordMode(room.mode==='lyrics'?'play':'lyrics'); break;
  case 'open': recordMode('play'); nav('music'); break;
  case 'practice':
   if(recordCanOnline())recordMode('practice');else nav('music-practice');
   break;
  case 'import': recordCommand('import'); recordMode('library'); break;
  case 'filter':
   room.filter=id;room.group='';room.count=72;
   for(const filter of room.view.root.querySelectorAll('[data-record-action=filter]'))
    filter.setAttribute('aria-pressed',String(filter.dataset.recordId===id));
   renderRecordLibraryFilters();renderRecordList();break;
  case 'more': room.count+=72;renderRecordList();break;
  case 'select':
   if(room.filter==='queue')recordCommand('select',id);
   else if(room.query.trim()||room.sort!=='added'||!['all','favorites'].includes(room.filter)){
    recordCommand('playOrdered',JSON.stringify({tracks:recordLibrarySongs().map(song=>song.id),selected:id}));
   }else recordCommand(room.filter==='favorites'?'playFavorite':'play',id);
   recordMode('play');break;
  case 'favorite': recordCommand('favorite',id||room.track);break;
  case 'attach': recordCommand('attach',room.track);break;
  case 'mine': {
   const draft=recordTapeDraft;
   if(!draft)break;
   const view=$('.record-word-result');
   button.disabled=true;
   requestTapeMedia('musicCardInfo',draft.ref.mediaId).then(data=>{
    if(!view?.isConnected||!$('#modal').open||recordTapeDraft!==draft)return;
    showTapeDraft({...draft,hasAudio:data.available===true});
   }).catch(()=>{if(view?.isConnected&&$('#modal').open)showTapeDraft({...draft,hasAudio:false});});
   break;
  }
  case 'roman':
   localStorage.setItem('kotobloom.record.roman',String(button.getAttribute('aria-pressed')!=='true'));
   renderRecordLines();paintRecordFrame();break;
  case 'cacheTrack': recordCommand('musicCacheTrack',room.track);break;
  case 'loopA':
  case 'loopB': recordCommand(action,'',recordTime());break;
  case 'loopClear':recordCommand(action);break;
  case 'loopLine': {
   const i=recordLineAt(room.lines,recordTime()), cue=room.lines[i];
   if(!cue){toast('播放到有歌词的位置后再循环。');break;}
   recordCommand('loopA','',cue.at);
   recordCommand('loopB','',room.lines[i+1]?.at||room.duration||cue.at+3000);
   break;
  }
  case 'remove': {
   const id=room.track;
   confirmDialog('移出这首歌？','这会移除曲库中的歌曲和关联歌词，原音频文件会保留。',()=>recordCommand('remove',id));
   break;
  }
  case 'line': {
   const line=room.lines[Number(id)];if(line)seekRecord(line.at);break;
  }
  case 'lookup': recordLookup();break;
  case 'word': {
   const line=button.closest('#modal').querySelector('.record-lookup-context').textContent;
   showRecordWord(id,lang,line.slice(Number(button.dataset.recordFrom)));break;
  }
  case 'queueNext': case 'queueAdd': case 'queueRemove':
   button.closest('details')?.removeAttribute('open');
   recordCommand(action,id);break;
  case 'queueClear': recordCommand('queueClear');break;
  case 'sleepMenu':
   dialog('<h2>睡眠定时</h2><div class="row wrap">'+[0,-1,15,30,45,60].map(minutes=>
    `<button class="btn secondary" data-record-action="sleepSet" data-record-id="${minutes}">${minutes===-1?localeText('播完本首','After this track','この曲の終了後'):minutes?minutes+' 分钟':'关闭定时'}</button>`).join('')+'</div>');
   break;
  case 'sleepSet': recordCommand('sleep','',Number(id));closeDialog();break;
  case 'previous': case 'toggle': case 'next': case 'repeat': case 'shuffle': recordCommand(action);break;
 }
});
