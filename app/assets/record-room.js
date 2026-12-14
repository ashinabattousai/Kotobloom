'use strict';

const recordRoom={
 catalog:new Map(), queue:[], recent:[], track:'', speed:0, at:0, received:0, duration:0,
 loading:false, repeat:0, shuffle:false, sleepRemaining:0, sleepAfterTrack:false, rate:1, a:-1, b:-1, mode:'library', lines:[], active:-1, frame:0,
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
 if(action==='next'||action==='previous')recordRoom.turnDirection=action==='previous'?-1:1;
 Android.musicCommand(action,value,Math.round(at));
};
const recordClock=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
const recordTime=()=>Math.max(0,Math.min(recordRoom.duration||Infinity,recordRoom.at+
 (recordRoom.speed?Math.min(200,Math.max(0,performance.now()-recordRoom.received))*recordRoom.rate:0)));
const recordWide=matchMedia('(min-width: 600px)');
const recordCompact=matchMedia('(orientation: landscape) and (max-height: 500px)');
const recordReducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const recordCover=id=>'/record-cover/'+encodeURIComponent(id)+'.jpg'+(recordOnline.art.has(id)?'?online=1':'');
const recordSong=()=>recordRoom.catalog.get(recordRoom.track);
const sirenShelf={rows:null,loading:false,pending:'',error:''};

function recordButton(action,label,glyph,additional=''){
 return '<button type="button" class="record-icon '+additional+'" data-record-action="'+action+'" aria-label="'+label+'" title="'+label+'">'+glyph+'</button>';
}

function recordArtwork(id,className=''){
 const img=id?'<img src="'+recordCover(id)+'" alt="" decoding="async">':'';
 if(className!=='record-album')return '<span class="record-art '+className+'"><i aria-hidden="true">♪</i>'+img+'</span>';
 const song=recordSong();
 return `<span class="record-art record-album"><span class="record-case-scene" aria-hidden="true"></span><span class="sleeve-front"><b>${esc(song?.title||'')}</b>${img}</span><span class="jewel-solid">
  <span class="jewel-reverse" aria-hidden="true"><small>KOTOBLOOM / 曲目档案</small><strong>${esc(song?.title||'')}</strong><span>${esc(song?.artist||'')}</span><em>${recordClock(song?.duration||0)}</em></span>
  <span class="case-tray" aria-hidden="true"></span><span class="case-spine" aria-hidden="true">放課後テープ</span>
  <i aria-hidden="true">♪</i>${img}<span class="disc-hub" aria-hidden="true"></span>
  <span class="jewel-lid" aria-hidden="true"><span class="jewel-print">${img}<b>${esc(song?.title||'')}</b></span><span class="jewel-insert"><small>放課後テープ</small><strong>${esc(song?.album||song?.title||'')}</strong><span>${esc(song?.artist||'')}</span></span></span>
 </span><small class="case-guide" aria-hidden="true">拖动翻看 · 点按开合</small></span>`;

}

function renderRecordRoom(){
 const room=recordRoom;
 $('#main').innerHTML=`<section class="record-room" data-record-mode="${room.mode}" data-room-role="${esc(lanView.mode)}">
  <header class="record-header">
   <button class="record-back-sleeve" data-record-action="player">‹ 返回唱片</button>
   ${renderMediaStages('music')}
   <h1>唱片室</h1>
   <button class="record-header-import" data-record-action="import">导入歌曲</button>
   ${['host','guest'].includes(lanView.mode)?`<button class="record-role" data-phase6="room">一起听 · ${lanView.mode==='host'?'房主':'已加入'}</button>`:''}
   <details class="record-menu record-room-menu"><summary aria-label="唱片室选项">⋯</summary><div>
    ${phase6Available()?`<button type="button" data-phase6="room">${lanView.mode==='host'?'一起听 · 房主':lanView.mode==='guest'?'一起听 · 已加入':'一起听'}</button>`:''}
    <button type="button" data-record-action="import">导入歌曲</button>
   </div></details>
  </header>
  <div class="record-body">
   <div class="record-stage" aria-label="正在播放"></div>
   <div role="group" class="record-tabs" aria-label="唱片档案">${[['lines','歌词'],['details','详情'],['queue','队列']].map(([id,label])=>`<button type="button" data-record-action="panel" data-record-id="${id}">${label}</button>`).join('')}</div>
   <div class="record-file-panel"></div>
   <aside class="lyric-jacket" aria-hidden="true"></aside>
   <section class="record-lyrics" aria-label="同步歌词"></section>
   <section class="record-online-view" hidden></section>
   <section class="record-library" aria-label="曲库" hidden>
    <div class="library-mast">
     <div class="archive-scene" aria-hidden="true"></div>
     <div class="archive-caption"><h2>我的曲库</h2><span class="library-total"></span></div>
     <div class="archive-sources" role="group" aria-label="曲库来源">
      <button type="button" data-record-action="localShelf">我的曲库</button>
      ${recordCanOnline()&&Android.musicOnlineVersion()>=4?'<button type="button" data-record-action="sirenShelf">塞壬唱片</button>':''}
     </div>
    </div>
    <div class="record-filters">
     <input type="search" enterkeyhint="search" maxlength="100" autocomplete="off" aria-label="搜索本地歌曲" placeholder="搜索歌曲、歌手或专辑" value="${esc(room.query)}">
     <div role="group" aria-label="曲库视图">${[['all','全部'],['favorites','收藏'],['album','专辑'],['artist','歌手'],['recent','最近播放']].map(([id,label])=>`<button type="button" data-record-action="filter" data-record-id="${id}" aria-pressed="${room.filter===id}">${label}</button>`).join('')}</div>
     <div class="record-library-selects" hidden></div>
    </div>
    <section class="album-browser" aria-label="按专辑浏览" hidden></section>
    <div class="track-list-heading"><h3>全部曲目</h3><span></span></div>
    <div class="record-list"></div>
   </section>
  </div>
 </section>`;
 const root=$('.record-room');
 room.view={root,stage:root.querySelector('.record-stage'),lyrics:root.querySelector('.record-lyrics'),
  library:root.querySelector('.record-library'),list:root.querySelector('.record-list'),online:root.querySelector('.record-online-view')};
 const input=root.querySelector('input[type=search]');
 const archiveScene=root.querySelector('.archive-scene');
 room.view.list.addEventListener('scroll',()=> {
  if (rhineSceneModule && activeRhineScene.host === archiveScene)
   rhineSceneModule.then(scene=>scene.updateRhineScene(archiveScene,{scroll:room.view.list.scrollTop/48})).catch(()=>{});
 },{passive:true});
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
  view.slider=view.time=null;
  view.root.removeAttribute('data-track');
  view.stage.innerHTML=`<div class="record-empty">${recordArtwork('')}<h2>${room.catalog.size?'选一首歌':'把喜欢的歌放进来'}</h2><button type="button" class="record-import" data-record-action="${room.catalog.size?'library':'import'}">${room.catalog.size?'打开曲库':'从设备导入'}</button></div>`;
  return;
 }
 view.root.setAttribute('data-track','');
 const jacket=view.root.querySelector('.lyric-jacket');
 jacket.innerHTML=recordArtwork(song.id,'lyric-jacket-art')+'<small>TRACK '+String([...room.catalog.keys()].indexOf(song.id)+1).padStart(2,'0')+'</small><strong data-user-copy>'+esc(song.album||song.title)+'</strong><span data-user-copy>'+esc(song.artist||'')+'</span>';
 view.stage.innerHTML=`<div class="record-deck">
  ${recordArtwork(song.id,'record-album')}
  <div class="record-info"><div><small class="record-track-no">TRACK RECORD <b>／</b> 音轨 ${String([...room.catalog.keys()].indexOf(song.id)+1).padStart(2,'0')}</small><h2><button type="button" data-record-action="details" data-user-copy>${esc(song.title)}</button></h2>${song.artist||song.album?`<p data-user-copy>${esc([song.artist,song.album].filter(Boolean).join(' · '))}</p>`:''}</div>
   <p class="record-substitute" ${room.substitute?'':'hidden'}>替补音源 · ${esc(room.substitute||'')}</p>
   ${recordButton('favorite',song.favorite?'取消收藏':'收藏歌曲',icon('star',22),'record-favorite')}
  </div>
  <dl class="record-archive-fields">${recordFields(song)}</dl>
  <div class="record-transport"><span class="record-bar-title" data-user-copy>${esc(song.title)}</span><div class="record-progress"><input type="range" aria-label="播放进度" min="0" max="${room.duration||1}" value="${Math.round(recordTime())}"><div><time class="record-current-time">${recordClock(recordTime())}</time><time class="record-duration">${recordClock(room.duration)}</time></div></div>
  <div class="record-controls">
   ${recordButton('lookup','查词','查词','record-direct-lookup')}
   ${recordButton('repeat','循环方式','↻','record-repeat')}
   ${recordButton('previous','上一首','⏮')}
   ${recordButton('toggle','播放',icon('play',26),'record-play')}
   ${recordButton('next','下一首','⏭')}
   ${recordButton('lyrics','歌词',icon('book',23),'record-show-lyrics')}
   ${recordButton('tools','歌词工具','⋯','record-direct-tools')}
  </div>
  <button class="record-bar-queue" data-record-action="showQueue">队列</button></div>
  <div class="record-shortcuts"><button data-record-action="shuffle" aria-pressed="${room.shuffle}">随机</button><button data-record-action="sleepMenu">睡眠</button><button data-record-action="showQueue">队列</button></div>
  <details class="record-menu record-track-menu"><summary aria-label="歌曲选项">⋯ <span>更多</span></summary><div>
  <div class="record-utility">
   ${recordCanOnline()&&song.kind!=='local'?'<button type="button" data-record-action="cacheTrack">缓存本曲</button>':''}
   <button type="button" data-record-action="focus">${room.mode==='focus'?'退出沉浸歌词':'沉浸歌词'}</button>
   <button type="button" class="record-shuffle" data-record-action="shuffle" aria-pressed="${room.shuffle}">随机播放</button>
   <button type="button" class="record-sleep" data-record-action="sleepMenu">${recordSleepLabel(room)}</button>
   <button type="button" data-record-action="showQueue">播放队列</button>
  </div>
  <details class="record-practice-panel" ${room.mode==='practicePlay'?'open':''}><summary>练歌工具</summary>
  <div class="record-practice-tools">
   <label>倍速<select class="record-rate">${[.6,.8,1,1.2].map(speed=>`<option value="${speed}" ${room.rate===speed?'selected':''}>${speed}×</option>`).join('')}</select></label>
   <button type="button" data-record-action="loopA">设 A 点</button><button type="button" data-record-action="loopB">设 B 点</button>
   <button type="button" data-record-action="loopLine">循环本句</button><button type="button" data-record-action="loopClear">清除循环</button>
   <output class="record-practice-loop" data-user-copy></output>
  </div></details>
  <button type="button" class="record-remove" data-record-action="remove">移出曲库</button>
  </div></details>
 </div>`;
 syncRecordPanel();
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
   const color=rgb.map(v=>v/weight), luma=color[0]*.2126+color[1]*.7152+color[2]*.0722;
   const target=luma<50?90:luma>204?166:luma;
   view.root.style.setProperty('--record-cover',color.map(v=>Math.round(Math.max(0,Math.min(255,v+target-luma)))).join(' '));
   view.root.style.setProperty('--record-poster','url("'+recordCover(song.id)+'")');
  }catch{}
 };
 view.root.style.removeProperty('--record-cover');
 view.root.style.removeProperty('--record-poster');
 const sleeve=cover.closest('.record-album');
 sleeve.tabIndex=0;sleeve.setAttribute('role','button');
 sleeve.ondragstart=event=>event.preventDefault();
 function labelCase(){
  const lyrics=room.mode!=='play';
  sleeve.setAttribute('aria-label',lyrics?'返回唱片':!recordWide.matches?'打开同步歌词':'唱片盒 · '+(sleeve.classList.contains('case-open')?'合上':'打开')+'，左右拖动翻看，上滑看歌词');
  sleeve.setAttribute('aria-pressed',String(sleeve.classList.contains('case-open')));
 }
 sleeve.refreshCaseLabel=labelCase;labelCase();
 const flip=()=>{room.panel='lines';recordMode(room.mode==='play'?'lyrics':'play');};
 const open=()=>{
  if(room.mode!=='play'||!recordWide.matches)return flip();
  if(sleeve.querySelector('.record-case-scene').classList.contains('scene-ready')){
   yaw+=180;pose(yaw,pitch);return;
  }
  sleeve.classList.toggle('case-open');labelCase();
 };
 let gesture=null,suppressTap=false,yaw=-18,pitch=8;
 const pose=(x,y)=>{
  const host=sleeve.querySelector('.record-case-scene');
  if(host.classList.contains('scene-ready'))rhineSceneModule.then(scene=>scene.updateRhineScene(host,{yaw:x*Math.PI/180,pitch:y*Math.PI/180}));
  sleeve.style.setProperty('--jewel-yaw',x+'deg');
  sleeve.style.setProperty('--jewel-pitch',y+'deg');
  sleeve.style.setProperty('--case-offset',Math.cos(x*Math.PI/180)*21+'%');
 };
 function release(){gesture=null;sleeve.classList.remove('case-drag');}
 sleeve.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary)return;
  gesture={x:e.clientX,y:e.clientY,yaw,pitch,axis:''};suppressTap=false;
  sleeve.setPointerCapture(e.pointerId);sleeve.classList.add('case-drag');
 };
 sleeve.onpointermove=e=>{
  if(!gesture)return;
  const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
  if(!gesture.axis&&Math.max(Math.abs(dx),Math.abs(dy))>7)gesture.axis=Math.abs(dx)>Math.abs(dy)?'turn':'lift';
  if(gesture.axis==='turn'&&room.mode==='play'){
   yaw=gesture.yaw+dx*180/Math.max(92,sleeve.clientWidth*.8);
   pitch=Math.max(-26,Math.min(26,gesture.pitch-dy*.16));pose(yaw,pitch);
  }else if(gesture.axis==='lift'&&!recordReducedMotion.matches){
   sleeve.style.translate='0 '+Math.max(-30,Math.min(30,dy*.24))+'px';
  }
 };
 sleeve.onpointerup=e=>{
  if(!gesture)return;
  const dy=e.clientY-gesture.y,axis=gesture.axis;
  release();sleeve.style.translate='';suppressTap=!!axis;
  if(axis==='lift'&&((room.mode==='play'&&dy < -38)||(room.mode==='lyrics'&&dy>38)))flip();
 };
 sleeve.onpointercancel=()=>{release();suppressTap=true;sleeve.style.translate='';};
 sleeve.onclick=()=>{if(!suppressTap)open();suppressTap=false;};
 sleeve.onkeydown=e=>{
  if(['Enter',' '].includes(e.key)){e.preventDefault();open();}
  if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();yaw+=e.key==='ArrowRight'?32:-32;pose(yaw,pitch);}
  if(e.key==='ArrowUp'){e.preventDefault();flip();}
 };
 view.stage.querySelector('.record-rate').onchange=event=>recordCommand('rate','',Number(event.target.value)*1000);
 updateRecordCache();
 if(cover.complete)selectColor();else cover.addEventListener('load',selectColor,{once:true});
 requestAnimationFrame(syncRhineScene);
 const slider=view.stage.querySelector('.record-progress input');
 view.slider=slider;
 view.progressStamp=-Infinity;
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
 view.lyrics.innerHTML='<div class="record-lyric-tools"><button type="button" data-record-action="follow" hidden>回到当前句</button>'+(tools?'<details class="record-menu"><summary aria-label="歌词工具">⋯</summary><div>'+tools+'</div></details>':'')+'</div>';
 view.follow=view.lyrics.querySelector('[data-record-action=follow]');
 resetRecordFollow(view);
 const hasTranslation=room.lines.some(line=>line.translation);
 if(hasTranslation){
  const enabled=localStorage.getItem('kotobloom.record.translation')!=='off';
  view.lyrics.dataset.translation=enabled?'on':'off';
  const switcher=document.createElement('button');
  switcher.type='button';switcher.className='lyric-language';switcher.dataset.recordAction='translation';
  switcher.setAttribute('aria-pressed',String(enabled));switcher.textContent='译文';
  view.lyrics.querySelector('.record-lyric-tools').prepend(switcher);
 }
 const viewport=document.createElement('div');
 viewport.className='record-lyric-scroll';
 viewport.tabIndex=0;
 if(room.lines.length){
  viewport.innerHTML=room.lines.map((line,i)=>`<button type="button" class="record-line" data-record-action="line" data-record-id="${i}">
    ${roman&&line.romanization?'<small class="record-roman" data-user-copy>'+esc(line.romanization)+'</small>':''}
    <span data-user-copy>${line.words.length?line.words.map(word=>`<b>${esc(word.text)}</b>`).join(''):esc(line.text)}</span>
    ${line.translation?`<small class="lyric-translation" data-user-copy>${esc(line.translation)}</small>`:''}</button>`).join('');
 }else{
  viewport.innerHTML=room.track?'<div class="record-lyric-empty">这首歌还没有歌词<button class="small-link" data-record-action="attach">添加 LRC</button></div>':'';
 }
 const browse=()=>{
  if(!room.lines.length)return;
  viewport.scrollTo({top:viewport.scrollTop,behavior:'instant'});
  view.browse={until:performance.now()+4000,index:room.active};
  viewport.classList.add('is-browsing');
  clearTimeout(view.showFollow);
  view.showFollow=setTimeout(()=>{if(view.browse)view.follow.hidden=false;},600);
  clearTimeout(view.followTimer);
  view.followTimer=setTimeout(()=>{if(view.viewport===viewport)paintRecordFrame();},4000);
 };
 viewport.addEventListener('wheel',browse,{passive:true});
 viewport.addEventListener('touchmove',browse,{passive:true});
 viewport.addEventListener('pointerdown',event=>{if(event.target===viewport&&event.pointerType==='mouse')browse();});
 viewport.addEventListener('keydown',event=>{if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key)&&event.target===viewport)browse();});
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
 if(q)source=source.filter(song=>[song.title,song.artist,song.album].some(value=>String(value||'').toLocaleLowerCase().includes(q)));
 if(sort!=='added'&&filter!=='queue'){
  source.sort((a,b)=>sort==='duration'?b.duration-a.duration:(a[sort]||'').localeCompare(b[sort]||''));
 }
 return source;
}

function renderAlbumBrowser(){
 const {view,catalog,filter,group,query}=recordRoom;
 const browser=view.library.querySelector('.album-browser');
 browser.toggleAttribute('data-albums',filter==='album');
 browser.hidden=!!query.trim()||!!group||!['all','album'].includes(filter)||!catalog.size;
 if(browser.hidden)return;
 const albums=new Map();
 for(const song of catalog.values()){
  if(!song.album)continue;
  const album=albums.get(song.album);
  if(album)album.count++;
  else albums.set(song.album,{song,count:1});
 }
 if(!albums.size){browser.hidden=true;return;}
 const limit=filter==='all'?8:recordRoom.count;
 browser.innerHTML='<div class="album-browser-head"><h3>专辑</h3>'+(albums.size>limit&&filter==='all'?'<button data-record-action="filter" data-record-id="album">所有专辑 →</button>':'')+'</div><div class="album-rack">'+[...albums.values()].slice(0,limit).map(({song,count})=>
  `<button type="button" class="album-jacket" data-record-action="albumOpen" data-record-id="${esc(song.album)}">${recordArtwork(song.id,'album-art').replace('decoding','loading="lazy" decoding')}<strong data-user-copy>${esc(song.album)}</strong><small>${count} 首</small></button>`).join('')+'</div>'+(filter==='album'&&albums.size>limit?'<button data-record-action="more">更多专辑</button>':'');
}

function renderRecordLibraryFilters(){
 const {view,filter,group,sort,catalog}=recordRoom;
 if(!view?.library.isConnected)return;
 view.root.querySelector('.record-header h1').textContent='曲库 · '+catalog.size+' 首';
 view.library.querySelector('.library-total').textContent=catalog.size+' 首';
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

// Lazy-load the original Rhine meshes only inside the active music surface.
let rhineSceneModule;
let activeRhineScene = {};
function syncRhineScene() {
 const {mode, view} = recordRoom;
 if (route !== 'music' || !view?.root.isConnected || location.protocol === 'file:') return;
 const detail = (mode === 'play' || mode === 'lyrics') && recordWide.matches;
 const host = mode === 'library' ? view.library.querySelector('.archive-scene') :
  detail ? view.stage.querySelector('.record-case-scene') : null;
 if (!host?.clientWidth || !host.clientHeight) return;
 const cover = detail && recordSong() ? recordCover(recordSong().id) : '';
 const accent = getComputedStyle(host).color;
 const dark = document.body.dataset.theme === 'dark';
 if (activeRhineScene.host === host && activeRhineScene.cover === cover) {
  if(activeRhineScene.accent!==accent || activeRhineScene.dark!==dark){
   Object.assign(activeRhineScene,{accent,dark});
   rhineSceneModule?.then(scene => scene.updateRhineScene(host, {accent,dark})).catch(() => {});
  }
  return;
 }
 const request = {host, cover, accent, dark};
 activeRhineScene = request;
 rhineSceneModule ??= import('./vendor/rhine/scene.js');
 rhineSceneModule.then(scene => {
  if (activeRhineScene === request) return scene.showRhineScene(host, detail, cover, request.accent, request.dark);
 }).catch(() => {
  if (activeRhineScene === request) activeRhineScene = {};
 });
}

function renderRecordList(){
 const room=recordRoom, view=room.view;
 if(!view?.list.isConnected)return;
 const q=room.query.trim().toLocaleLowerCase();
 const siren=room.filter==='siren';
 view.library.dataset.source=siren?'siren':'local';
 const mast=view.library.querySelector('.library-mast');
 mast.querySelector('h2').textContent=siren?'塞壬唱片':'我的曲库';
 mast.querySelector('.library-total').textContent=siren?(sirenShelf.rows?sirenShelf.rows.length+' 首':'在线曲库'):room.catalog.size+' 首';
 for(const button of mast.querySelectorAll('button'))button.setAttribute('aria-pressed',String((button.dataset.recordAction==='sirenShelf')===siren));
 view.library.querySelector('.record-filters').hidden=!siren&&!room.catalog.size;
 syncRhineScene();
 if(siren){
  view.library.querySelector('.album-browser').hidden=true;
  const heading=view.library.querySelector('.track-list-heading');
  const rows=(sirenShelf.rows||[]).filter(song=>!q||(song.title+' '+song.artist).toLocaleLowerCase().includes(q));
  heading.hidden=!sirenShelf.rows;
  heading.querySelector('h3').textContent=q?'搜索结果':'全部曲目';
  heading.querySelector('span').textContent=rows.length+' 首';
  view.list.innerHTML=rows.slice(0,room.count).map(song=>`<div class="record-entry"><button type="button" class="record-entry-main" data-record-action="sirenTrack" data-record-id="${esc(song.cid)}"><span><strong data-user-copy>${esc(song.title)}</strong><small>${esc(song.artist)}</small></span><span aria-hidden="true">${sirenShelf.pending===song.cid?'…':'↗'}</span></button></div>`).join('')+(rows.length>room.count?'<button class="record-more" data-record-action="more">显示更多</button>':'');
  if(!rows.length)view.list.innerHTML=sirenShelf.error?'<button class="record-import" data-record-action="sirenShelf">重新加载曲库</button>':'<p class="record-list-empty" role="status">'+(sirenShelf.loading?'正在读取塞壬曲库…':'没有匹配的歌曲。')+'</p>';
  return;
 }
 const source=recordLibrarySongs(q), shown=source.slice(0,room.count);
 renderAlbumBrowser();
 const heading=view.library.querySelector('.track-list-heading');
 heading.hidden=!room.catalog.size;
 heading.querySelector('h3').textContent=q?'搜索结果':room.group||({favorites:'收藏曲目',recent:'最近播放'}[room.filter]||'全部曲目');
 heading.querySelector('span').textContent=source.length+' 首';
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
 if(!room.catalog.size){view.list.innerHTML='<div class="record-empty">'+recordArtwork('')+'<h2>把喜欢的歌放进来</h2><button class="record-import" data-record-action="import">从设备导入</button>'+'</div>';return;}
 if(!source.length)view.list.innerHTML='<p class="record-list-empty">'+(q?'没有匹配的歌曲。':room.filter==='favorites'?'还没有收藏的歌曲。':room.filter==='queue'?'选一首歌开始播放。':'还没有导入歌曲。')+'</p>';
}

function updateRecordMode(){
 const {view,mode}=recordRoom;
 if(!view?.root.isConnected)return;
 view.root.dataset.recordMode=mode;
 view.stage.querySelector('.record-album')?.refreshCaseLabel?.();
 view.root.querySelector('.record-header h1').textContent=mode==='library'?'曲库':mode==='lyrics'?'歌词':'唱片室';
 syncRecordPanel();
 view.library.hidden=mode!=='library';
 view.online.hidden=mode!=='online'&&mode!=='practice';
 if(mode==='library'){
  view.library.querySelector('.record-filters').hidden=!recordRoom.catalog.size;
  for(const button of view.library.querySelectorAll('[data-record-action=filter]')){
   button.setAttribute('aria-pressed',String(button.dataset.recordId===recordRoom.filter));
  }
  renderRecordLibraryFilters();renderRecordList();
 }
 renderRecordOnline();
 resetRecordFollow(view);
 measureRecordRoom();
 syncRecordMini();
 const lyricButton=view.stage.querySelector('.record-show-lyrics');
 if(lyricButton){
  const label=mode==='focus'?'退出沉浸歌词':mode==='lyrics'?'返回封面':'歌词';
  lyricButton.setAttribute('aria-pressed',String(mode==='lyrics'||mode==='focus'));
  lyricButton.setAttribute('aria-label',label);
  lyricButton.title=label;
 }
 const immersive=view.stage.querySelector('[data-record-action=focus]');
 if(immersive)immersive.textContent=mode==='focus'?'退出沉浸歌词':'沉浸歌词';
 recordRoom.active=-1;
 if(view.viewport)for(const line of view.viewport.querySelectorAll('.is-current'))line.classList.remove('is-current');
 paintRecordFrame();
}

function recordMode(mode){
 const view=recordRoom.view,previous=recordRoom.mode;
 const cover=view?.stage.querySelector('.record-album');
 const origin=cover?.getBoundingClientRect();
 const title=view?.stage.querySelector('.record-info h2');
 const titleOrigin=title?.getBoundingClientRect();
 if(mode==='focus'&&previous!=='focus')recordRoom.previousScroll=scrollY;
 recordRoom.mode=mode;
 updateRecordMode();
 if(route==='music')syncRoomNavigation();
 if(route==='music')window.scrollTo({top:previous==='focus'?recordRoom.previousScroll||0:0,behavior:'instant'});
 if(cover&&origin?.width&&['play','lyrics'].includes(previous)&&['play','lyrics'].includes(mode)&&previous!==mode){
  const reduced=recordReducedMotion.matches;
  for(const [element,before] of [[cover,origin],[title,titleOrigin]]){
   if(!element||!before?.width)continue;
   element.getAnimations().forEach(a=>a.cancel());
   const after=element.getBoundingClientRect();if(!after.width)continue;
   const from={transformOrigin:'0 0',translate:(before.x-after.x)+'px '+(before.y-after.y)+'px',scale:String(before.width/after.width)};
   element.animate(reduced?[{opacity:.5},{opacity:1}]:[from,{transformOrigin:'0 0',translate:'0 0',scale:'1'}],{duration:reduced?100:480,easing:'cubic-bezier(.18,.85,.25,1)'});
  }
  if(mode==='lyrics'&&view.viewport)view.viewport.animate(reduced?[{opacity:.4},{opacity:1}]:[{opacity:0,translate:'0 30px'},{opacity:0,offset:.24},{opacity:1,translate:'0 0'}],{duration:reduced?100:560,easing:'ease-out'});
 }
}

function bindQueueHandle(){
 const handle=document.querySelector('.record-sheet-handle'),sheet=handle.closest('dialog');
 sheet.style.removeProperty('--queue-height');
 let start=null,height=0,moved=false;
 handle.onpointerdown=e=>{start=e.clientY;height=sheet.offsetHeight;moved=false;handle.setPointerCapture(e.pointerId);};
 handle.onpointermove=e=>{
  if(start===null)return;
  const delta=start-e.clientY;
  if(Math.abs(delta)>5)moved=true;
  if(!recordReducedMotion.matches)sheet.style.setProperty('--queue-height',Math.min(innerHeight*.9,Math.max(100,height+delta))+'px');
 };
 handle.onpointerup=e=>{
  if(start===null)return;
  const next=height+start-e.clientY;start=null;
  if(moved&&next<innerHeight*.28){closeDialog();return;}
  if(moved)sheet.style.setProperty('--queue-height',next>innerHeight*.68?'90dvh':'55dvh');
 };
 handle.onpointercancel=()=>{start=null;sheet.style.removeProperty('--queue-height');};
 handle.onclick=()=>{if(!moved)sheet.style.setProperty('--queue-height',sheet.offsetHeight>innerHeight*.7?'55dvh':'90dvh');moved=false;};
}

function recordFields(song){
 return [['ARTIST','歌手',song.artist],['ALBUM','专辑',song.album],['TIME','时长',recordClock(song.duration||recordRoom.duration)],['SOURCE','来源',song.kind==='local'?'本地曲库':song.source||'在线音源']].map(([key,label,value])=>
  `<div><dt><span lang="en">${key}</span> ${label}</dt><dd data-user-copy>${esc(value||'—')}</dd></div>`).join('');
}

function syncRecordPanel(){
 const {view}=recordRoom,song=recordSong();
 if(!view?.root.isConnected||!song)return;
 const tab=recordRoom.panel||'lines';
 view.root.dataset.recordPanel=tab;
 for(const button of view.root.querySelectorAll('.record-tabs button'))button.setAttribute('aria-pressed',String(button.dataset.recordId===tab));
 const panel=view.root.querySelector('.record-file-panel');
 panel.innerHTML=tab==='details'?`<h2 data-user-copy>${esc(song.title)}</h2><dl>${recordFields(song)}</dl><button class="small-link" data-record-action="trackOptions">更多歌曲选项</button>`:tab==='queue'?'<div class="record-list"></div>':'';
 if(tab==='queue')renderRecordQueue();
}

function renderRecordQueue(){
 const lists=document.querySelectorAll('.record-queue-sheet .record-list,.record-file-panel .record-list');
 if(!lists.length)return;
 const {queue,catalog,track}=recordRoom;
 const songs=[...new Set([track,...queue])].map(id=>catalog.get(id)).filter(Boolean);
 for(const list of lists)list.innerHTML=songs.map(song=>`<div class="record-entry ${song.id===track?'selected':''}">
  ${song.id!==track?`<button type="button" class="queue-grip" aria-label="调整队列顺序" data-grip="${esc(song.id)}">≡</button>`:''}
  <button type="button" class="record-entry-main" data-record-action="queuePlay" data-record-id="${esc(song.id)}">
   ${recordArtwork(song.id,'record-thumb')}<span data-user-copy><strong>${esc(song.title)}</strong><small>${esc(song.artist||'')}</small></span>
  </button>
${song.id===track?'<small>正在播放</small>':`<button type="button" class="record-icon" data-record-action="queueRemove" data-record-id="${esc(song.id)}" aria-label="从队列移除">×</button>`}
 </div>`).join('')||'<p class="record-list-empty">播放队列为空。</p>';
 for(const list of lists){
  list.onpointerdown=e=>{const grip=e.target.closest('[data-grip]');if(grip)grip.setPointerCapture(e.pointerId);};
  list.onpointerup=e=>{
   const grip=e.target.closest('[data-grip]'),row=document.elementFromPoint(e.clientX,e.clientY)?.closest('.record-entry');
   const target=row?.querySelector('[data-grip]')?.dataset.grip;
   if(grip&&target&&target!==grip.dataset.grip)recordCommand('queueMove',grip.dataset.grip,queue.indexOf(target));
  };
  list.onkeydown=e=>{
   const grip=e.target.closest('[data-grip]');
   if(!grip||!['ArrowUp','ArrowDown'].includes(e.key))return;
   e.preventDefault();const i=songs.findIndex(s=>s.id===grip.dataset.grip);
   const next=songs[i+(e.key==='ArrowDown'?1:-1)];
   if(next&&next.id!==track)recordCommand('queueMove',grip.dataset.grip,queue.indexOf(next.id));
  };
 }
 const clear=$('.record-queue-sheet [data-record-action=queueClear]');
 if(clear)clear.hidden=songs.length<=1;
 const heading=$('.record-queue-sheet h2');
 if(heading)heading.textContent='播放队列 · '+songs.length+' 首';
}

function updateRecordControls(){
 const room=recordRoom, view=room.view;
 if(view?.stage.isConnected&&recordSong()){
  const btn=view.stage.querySelector('[data-record-action=toggle]');
  if(btn){
   view.root.dataset.playback=room.loading?'loading':room.speed?'playing':'paused';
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

function measureRecordRoom(){
 const root=recordRoom.view?.root;
 if(!root?.isConnected)return;
 syncRhineScene();
 root.style.setProperty('--record-top',Math.max(0,root.getBoundingClientRect().top+window.scrollY)+'px');
 const height=window.visualViewport?.height||innerHeight;
 root.style.setProperty('--record-viewport',height+'px');
 const font=parseFloat(getComputedStyle(document.documentElement).fontSize);
 const space=height-root.getBoundingClientRect().top-(document.querySelector('.glass-dock')?.offsetHeight||60)-28;
 root.toggleAttribute('data-small-fill',space<560||font>=25);
 root.toggleAttribute('data-short-fill',space<440||font>=31);
}
const recordChrome=new ResizeObserver(measureRecordRoom);
new MutationObserver(()=>{
 if(route==='music')requestAnimationFrame(measureRecordRoom);
}).observe(document.body,{attributes:true,attributeFilter:['data-theme','data-tape-theme']});
for(const id of ['header','app-sections','app-update-banner'])recordChrome.observe(document.getElementById(id));
window.addEventListener('resize',measureRecordRoom);
window.visualViewport?.addEventListener('resize',measureRecordRoom);

function resetRecordFollow(view){
 clearTimeout(view.followTimer);clearTimeout(view.showFollow);
 view.browse=null;
 if(view.follow)view.follow.hidden=true;
 view.viewport?.classList.remove('is-browsing');
}

function followRecordLine(view,line){
 if(!line)return;
 const panel=view.viewport.getBoundingClientRect(), box=line.getBoundingClientRect();
 const top=view.viewport.scrollTop+box.top-panel.top-panel.height*.32;
 view.viewport.scrollTo({top,behavior:recordRoom.preview!==null||recordReducedMotion.matches?'instant':'smooth'});
}

function paintRecordFrame(){
 const room=recordRoom, view=room.view;
 if(room.frame){cancelAnimationFrame(room.frame);room.frame=0;}
 if(route!=='music'||document.hidden||!view?.root.isConnected||['library','practice','online'].includes(room.mode)||!room.track)return;
 const at=room.preview??recordTime();
 if(view.slider){
  const ms=Math.round(at);
  const stamp=performance.now();
  if(room.preview!==null||!room.speed||stamp-view.progressStamp>=125){
   if(room.preview===null&&view.slider.valueAsNumber!==ms)view.slider.value=ms;
   view.slider.style.setProperty('--record-progress',Math.min(100,100*ms/(room.duration||1))+'%');
   view.progressStamp=stamp;
  }
  const label=recordClock(at);
  if(view.time.textContent!==label)view.time.textContent=label;
 }
 if(view.viewport&&((recordWide.matches&&!recordCompact.matches)||['lyrics','focus','practicePlay'].includes(room.mode))){
  const index=recordLineAt(room.lines,at);
  const resume=view.browse&&(performance.now()>=view.browse.until||index>=view.browse.index+2);
  if(resume)resetRecordFollow(view);
  if(room.active!==index){
   view.lineElements[room.active]?.classList.remove('is-current');
   const line=view.lineElements[index];
   line?.classList.add('is-current');
   if(!view.browse)followRecordLine(view,line);
   view.words=line?.querySelectorAll('b')||null;
   view.wordProgress=[];
   room.active=index;
  }else if(resume)followRecordLine(view,view.lineElements[index]);
  if(view.words?.length){
   const line=room.lines[index], next=room.lines[index+1]?.at||line.at+4000;
   for(let i=0;i<line.words.length;i++){
    const progress=recordWordProgress(line,i,at,next);
    if(view.wordProgress[i]!==progress){
     view.wordProgress[i]=progress;
     view.words[i].style.setProperty('--record-word',(recordReducedMotion.matches?(progress>0?100:0):progress)+'%');
    }
   }
  }
 }
 if(room.speed&&room.preview===null)room.frame=requestAnimationFrame(paintRecordFrame);
}

document.getElementById('record-mini').addEventListener('error',event=>{
 if(event.target.matches?.('.record-art img'))event.target.hidden=true;
},true);
function syncRecordMini(){
 const mini=$('#record-mini'),song=recordSong();
 if(!mini)return;
 mini.toggleAttribute('data-playing',!!recordRoom.speed);
 mini.hidden=!song||(route==='music'&&!['library','online','practice'].includes(recordRoom.mode))||$('#modal').open||document.body.classList.contains('in-reader');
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
  const manage=$('#modal[open] .rhine-source-sheet [data-action="rhine-manage-local"]');
  if(manage)manage.hidden=!rhineLocalSongs().length;
  if(route==='music'){
   if(!current||!room.view?.stage.querySelector('.record-deck'))renderRecordStage();
   if(room.mode==='library'){room.view.library.querySelector('.record-filters').hidden=!room.catalog.size;renderRecordLibraryFilters();renderRecordList();}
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
 const queueChanged=data.queue&&(room.queue.length!==data.queue.length||data.queue.some((id,i)=>id!==room.queue[i]));
 const recentChanged=data.recent&&(room.recent.length!==data.recent.length||data.recent.some((id,i)=>id!==room.recent[i]));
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
  if(route==='music'){
   const switching=!!room.view?.stage.querySelector('.record-album');
   renderRecordStage();renderRecordLines();
   const cover=room.view?.stage.querySelector('.record-album');
   if(switching&&cover&&room.mode==='play'&&!recordReducedMotion.matches){
    const direction=room.turnDirection||1;
    cover.animate([{translate:(direction*70)+'px 0',rotate:(direction*7)+'deg',opacity:.18},
     {translate:'0 0',rotate:'0deg',opacity:1}],{duration:440,easing:'cubic-bezier(.18,.78,.22,1)'});
   }
  }
  room.turnDirection=1;
 }
 if(route==='music'&&room.mode==='library'&&(changed||(queueChanged&&room.filter==='queue')||(recentChanged&&room.filter==='recent')))renderRecordList();
 if(queueChanged||changed)renderRecordQueue();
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
  const items=await lookupAtPoint(context,lang,{token:word});
  if(!current())return;
  const definitions=items.filter(item=>item.definition);
  const entry=definitions[0];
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

for(const query of [recordWide,recordCompact])query.addEventListener('change',()=>{if(recordsAvailable()&&route==='music')updateRecordMode();});
document.addEventListener('visibilitychange',()=>{if(recordsAvailable())paintRecordFrame();});
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-record-action]');
 if(!button||!recordsAvailable())return;
 const {recordAction:action,recordId:id,recordLang:lang}=button.dataset;
 const room=recordRoom;
 if(!['loopA','loopB','loopClear','loopLine','roman'].includes(action))button.closest('.record-menu')?.removeAttribute('open');
 switch(action){
  case 'localShelf':
  case 'sirenShelf':{
   room.filter=action==='sirenShelf'?'siren':'all';room.group='';room.query='';room.count=72;
   room.view.library.querySelector('input[type=search]').value='';
   if(room.filter==='siren'&&!sirenShelf.rows&&!sirenShelf.loading){
    sirenShelf.loading=true;sirenShelf.error='';recordCommand('sirenCatalog');
   }
   updateRecordMode();break;
  }
  case 'sirenTrack':
   if(sirenShelf.pending===id)break;
   sirenShelf.pending=id;renderRecordList();recordCommand('sirenResolve',id);break;
  case 'player': recordMode('play');break;
  case 'library': recordMode('library'); break;
  case 'online': recordMode('online');recordCommand('onlineStatus');break;
  case 'focus': recordMode(room.mode==='focus'?'play':'focus');break;
  case 'lyrics': room.panel='lines';recordMode(['lyrics','focus'].includes(room.mode)?'play':'lyrics'); break;
  case 'follow':
   resetRecordFollow(room.view);
   followRecordLine(room.view,room.view.lineElements[room.active]);
   break;
  case 'trackOptions':{
   const menu=room.view.stage.querySelector('.record-track-menu > div');
   dialog('<h2>歌曲选项</h2>'+menu.innerHTML);
   const rate=document.querySelector('#modal .record-rate');
   if(rate)rate.onchange=()=>recordCommand('rate','',Number(rate.value)*1000);
   break;
  }
  case 'details':
   if(recordWide.matches&&room.mode==='play'){room.panel='details';syncRecordPanel();}
   else if(recordSong())dialog('<h2 data-user-copy>'+esc(recordSong().title)+'</h2><dl class="record-detail-fields">'+recordFields(recordSong())+'</dl>');
   break;
  case 'panel': room.panel=id;syncRecordPanel();paintRecordFrame();break;
  case 'translation':{
   const enabled=button.getAttribute('aria-pressed')!=='true';
   localStorage.setItem('kotobloom.record.translation',enabled?'on':'off');
   button.setAttribute('aria-pressed',String(enabled));
   room.view.lyrics.dataset.translation=enabled?'on':'off';
   if(!room.view.browse)followRecordLine(room.view,room.view.lineElements[room.active]);
   break;
  }
  case 'tools':{
   const menu=room.view.lyrics.querySelector('details');
   if(menu)dialog('<h2>歌词工具</h2>'+menu.querySelector('div').innerHTML);
   break;
  }
  case 'showQueue':
   if(recordWide.matches&&!recordCompact.matches&&route==='music'&&room.mode==='play'){room.panel='queue';syncRecordPanel();break;}
   dialog('<section class="record-room record-queue-sheet"><button class="record-sheet-handle" aria-label="调整队列高度" type="button"></button><h2>播放队列</h2><button data-record-action="shuffle">随机</button><button class="small-link" type="button" data-record-action="queueClear">清空后续队列</button><div class="record-list"></div></section>');
   renderRecordQueue();
   bindQueueHandle();
   break;
  case 'queuePlay':
   recordCommand('select',id);
   closeDialog();
   break;
  case 'open': recordMode('play'); nav('music'); break;
  case 'practice':
   if(recordCanOnline())recordMode('practice');else nav('music-practice');
   break;
  case 'import': recordCommand('import'); recordMode('library'); break;
  case 'albumOpen':
  case 'filter':
   room.filter=action==='albumOpen'?'album':id;room.group=action==='albumOpen'?id:'';room.count=72;
   for(const filter of room.view.root.querySelectorAll('[data-record-action=filter]'))
    filter.setAttribute('aria-pressed',String(filter.dataset.recordId===room.filter));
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
   renderRecordLines();paintRecordFrame();
   room.view.lyrics.querySelector('.record-menu').open=true;
   room.view.lyrics.querySelector('[data-record-action=roman]').focus({preventScroll:true});
   break;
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
