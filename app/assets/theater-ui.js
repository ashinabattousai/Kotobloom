'use strict';

const theater={tab:'sources',library:[],active:null,position:0,duration:0,playing:false,wantsPlay:false,foreground:!document.hidden,
 ready:false,error:'',width:0,height:0,main:[],secondary:[],offset:0,secondaryOffset:0,translation:'show',
 panel:true,fullscreen:false,windowedScroll:0,marked:[],onlyMarked:false,query:'',page:0,loop:null,selected:-1,
 token:'',layout:'',pendingLookup:null,video:null,artifacts:[],savedAt:0};
let theaterSerial=0,theaterDb,theaterResize=null,theaterLibraryRequested=false;
const theaterCallbacks=new Map();
const theaterRates=[.5,.75,1,1.25,1.5,1.75,2,2.5,3];
const theaterPrefsKey='kotobloom.theater.playback';
function theaterSeconds(value){return Math.min(300,Math.max(0,Math.round(Number(value)||0)));}
function saveTheaterSettings(){
 const {rate,fit,opening,ending,autoNext}=theater;
 try{localStorage.setItem(theaterPrefsKey,JSON.stringify({rate,fit,opening,ending,autoNext}));}catch{}
}
let savedPlayback;
try{savedPlayback=JSON.parse(localStorage.getItem(theaterPrefsKey));}catch{}
Object.assign(theater,{
 rate:theaterRates.includes(savedPlayback?.rate)?savedPlayback.rate:1,
 fit:['fill','16:9','4:3','21:9'].includes(savedPlayback?.fit)?savedPlayback.fit:'contain',
 opening:theaterSeconds(savedPlayback?.opening),ending:theaterSeconds(savedPlayback?.ending),
 autoNext:savedPlayback?.autoNext!==false
});
const theaterNative=()=>typeof Android!=='undefined'&&typeof Android.theaterCommand==='function';

function theaterSend(action,data={},token=theater.token||'video-0'){
 if(theaterNative())Android.theaterCommand(action,JSON.stringify(data),token);
}

function theaterRequest(action,data={}){
 const token='video-'+(++theaterSerial);
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{theaterCallbacks.delete(token);reject(Error('放映室请求超时。'));},action==='pick'?300000:45000);
  theaterCallbacks.set(token,value=>{
   clearTimeout(timer);theaterCallbacks.delete(token);
   if(value.error)reject(Error(value.error));else resolve(value);
  });
  try{theaterSend(action,data,token);}catch(error){clearTimeout(timer);theaterCallbacks.delete(token);reject(error);}
 });
}

function receiveTheaterResult(value){theaterCallbacks.get(value.token)?.(value);}

function mediaStage(){
 try{return localStorage.getItem('kotobloom.media.stage')==='theater'?'theater':'music';}
 catch{return 'music';}
}

function renderMediaStages(active){
 return `<div class="media-stages" role="group" aria-label="影音舞台">
  <button type="button" data-action="nav" data-value="music" aria-pressed="${active==='music'}">唱片室</button>
  <button type="button" data-action="nav" data-value="theater" aria-pressed="${active==='theater'}">放映室</button></div>`;
}

function theaterRecordDb(){
 theaterDb??=new Promise((resolve,reject)=>{
  const request=indexedDB.open('kotobloom.theater',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('positions');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 }).catch(error=>{theaterDb=null;throw error;});
 return theaterDb;
}

async function theaterRecord(id,value){
 if(theater.demo)return theater.demo.position(id,value);
 try{
  const db=await theaterRecordDb();
  return await new Promise((resolve,reject)=>{
   const tr=db.transaction('positions',value===undefined?'readonly':'readwrite');
   const store=tr.objectStore('positions');
   const request=value===null?store.delete(id):store.get(id);
   if(value&&typeof value==='object')request.onsuccess=()=>store.put({...request.result,...value},id);
   tr.oncomplete=()=>resolve(request.result);
   tr.onabort=()=>reject(tr.error);
  });
 }catch{return null;}
}

function saveTheaterPosition(){
 if(!theater.active||!theater.token||cinema.privateMode)return;
 if(theater.active.kind==='anime'){
  if(!theater.ready&&!theater.dirtyTracks)return;
  if(theater.ready)onAnimeProgress(theater.active,theater.ended?theater.duration:theater.position,theater.duration);
 }
 if(theater.dirtyTracks){
  theater.dirtyTracks=false;
  theaterRecord(theater.active.id,{position:theater.position,main:theater.main,secondary:theater.secondary,
   offset:theater.offset,secondaryOffset:theater.secondaryOffset,marked:theater.marked});
 }else{
  theaterRecord(theater.active.id,{position:theater.ended?0:theater.position});
 }
 theater.savedAt=Date.now();
}

async function loadTheaterLibrary(){
 if(!theaterNative()||theaterLibraryRequested)return;
 theaterLibraryRequested=true;
 try{
  theater.library=(await theaterRequest('library')).items;
  if(route==='theater'&&theater.tab!=='sources')renderTheater();
 }catch(error){if(route==='theater')toast(error.message);}
 finally{theaterLibraryRequested=false;}
}

function leaveTheater(){
 if(theater.tab==='sources'&&anime.fetching===anime.serial){
  anime.serial++;anime.fetching=0;anime.view='home';
 }
 cinemaStop();
 saveTheaterPosition();
 if(theaterNative())theaterSend('leave');
 if(theater.video)theater.video.pause();
 theater.playing=theater.wantsPlay=false;
 theater.token='';theater.layout='';theater.pendingLookup=null;theater.fullscreen=false;
 theaterResize?.disconnect();
 document.body.classList.remove('theater-native','theater-immersive');
 document.documentElement.classList.remove('theater-underlay');
}

async function openTheaterItem(record,at=null){
 const navigate=route!=='theater';
 const reuse=!cinema.privateMode&&!theater.error;
 saveTheaterPosition();
 if(theater.video){theater.video.pause();theater.video.removeAttribute('src');theater.video.load();theater.video=null;}
 cinemaStop();
 const anime=record.kind==='anime';
 if((theater.active?.kind==='anime')!==anime)theater.panel=!anime;
 theater.pendingSeek=null;
 theater.active=record;theater.token='video-'+(++theaterSerial);
 const token=theater.token;
 Object.assign(theater,{ready:false,playing:false,wantsPlay:false,position:0,duration:0,width:0,height:0,
  ended:false,buffering:false,phase:anime?'connecting':'',openedAt:performance.now(),skipOpening:false,advancing:false,
  main:[],secondary:[],offset:0,secondaryOffset:0,marked:[],selected:-1,loop:null,loopMode:'',abStart:null,
  tab:'screen',pendingLookup:null,error:'',page:0,query:'',onlyMarked:false,savedAt:Date.now(),dirtyTracks:false});
 if(navigate)nav('theater');else renderTheater();
 if(anime&&!theater.fullscreen)window.scrollTo({top:0,behavior:'instant'});
 const saved=cinema.privateMode?null:await theaterRecord(record.id);
 if(token!==theater.token||route!=='theater'||theater.tab!=='screen')return;
 theater.position=Math.max(0,Math.round(at??(cinema.resume?saved?.position:0)??0));
 theater.skipOpening=anime&&theater.position===0;
 for(const key of ['main','secondary','offset','secondaryOffset','marked']){
  if(saved?.[key]!==undefined)theater[key]=saved[key];
 }
 if(!anime||theater.main.length||theater.secondary.length||theater.marked.length||theater.offset||theater.secondaryOffset)renderTheater();
 if(theaterNative()){
  theaterSend('open',{id:record.id,at:theater.position,reuse},token);
  theaterSend('rate',{rate:theater.rate||1},token);
  cinemaApply();
  if(anime)theaterSend('play',{value:true},token);
 }else if(record.url)openTheaterBrowser(record.url,theater.position,token);
 else {theater.error='当前预览没有关联的视频文件。';paintTheater();}
}

function openTheaterBrowser(url,at,token){
 const video=document.createElement('video');
 video.playsInline=true;video.disablePictureInPicture=true;video.disableRemotePlayback=true;
 video.playbackRate=theater.rate;video.style.objectFit=theater.fit;
 video.preload='auto';video.setAttribute('aria-label','视频画面');
 theater.video=video;
 const update=()=>{
  if(theater.token!==token||theater.video!==video)return;
  if(Number.isFinite(video.duration)){
   theater.position=Math.round(video.currentTime*1000);
   theater.duration=Math.round(video.duration*1000);
   theater.ready=true;
  }
  theater.playing=!video.paused&&!video.ended;
  if(video.ended&&!theater.loop)theater.wantsPlay=false;
  if(theater.loop&&theater.position>=theater.loop.end)video.currentTime=theater.loop.start/1000;
  updateTheaterEpisode(video.ended);
  paintTheater();
 };
 for(const type of ['timeupdate','playing','pause','ended','seeked'])video.addEventListener(type,update);
 video.addEventListener('loadedmetadata',()=>{
  if(theater.token!==token)return;
  theater.width=video.videoWidth;theater.height=video.videoHeight;
  video.currentTime=Math.min(Math.max(0,video.duration-.1),at/1000);
  update();
  if(theater.active.kind==='anime')toggleTheater(true);
 });
 video.addEventListener('error',()=>{if(theater.token===token){theater.error='浏览器无法解码这个视频。';paintTheater();}});
 $('#theater-stage')?.prepend(video);
 video.src=url;
}

function syncTheaterPlayback(){
 if(theaterNative())return;
 const video=theater.video;
 if(!video)return;
 const run=theaterCanPlay({visible:route==='theater'&&theater.tab==='screen',foreground:theater.foreground,
  wantsPlay:theater.wantsPlay,lookup:!!theater.pendingLookup,ready:theater.ready});
 if(run){if(video.paused)video.play().catch(()=>toast('点按播放可继续视频。'));}
 else if(!video.paused)video.pause();
}

function bindTheaterSeek(slider){
 // Android range controls may lose :active as the finger moves outside the thumb.
 let pointer=null;
 function preview(event){
  const rect=slider.getBoundingClientRect(),pad=7;
  const fraction=Math.max(0,Math.min(1,(event.clientX-rect.left-pad)/Math.max(1,rect.width-2*pad)));
  slider.value=Math.round(fraction*theater.duration);
  slider.oninput();
 }
 slider.oninput=()=>{
  const at=Number(slider.value);
  $('#theater-position').textContent=personalClock(at)+' / '+personalClock(theater.duration);
  slider.style.setProperty('--played',100*at/theater.duration+'%');
  if(cinemaActive())cinemaHud(personalClock(at)+' / '+personalClock(theater.duration));
 };
 slider.onchange=()=>{if(pointer===null)seekTheater(Number(slider.value));};
 slider.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||slider.disabled)return;
  e.preventDefault();pointer=e.pointerId;slider.setPointerCapture(pointer);
  slider.classList.add('scrubbing');clearTimeout(cinemaState.hide);preview(e);
 };
 slider.onpointermove=e=>{if(e.pointerId===pointer)preview(e);};
 function finish(e){
  if(e.pointerId!==pointer)return;
  if(e.type==='pointerup')preview(e);
  pointer=null;slider.classList.remove('scrubbing');
  if(e.type==='pointerup')seekTheater(Number(slider.value));else paintTheater();
  if(cinemaActive())cinemaReveal();
 }
 slider.onpointerup=slider.onpointercancel=slider.onlostpointercapture=finish;
}
function receiveTheaterState(value){
 if(route!=='theater'||value.token!==theater.token)return;
 // Ignore earlier ticks and earlier completions until the latest request settles.
 if(theater.pendingSeek&&!value.error){
  const pending=theater.pendingSeek;
  if(value.seekSerial!=null){
   if(value.seekSerial!==pending.serial)return;
  }else if(Math.abs(value.position-pending.at)>1500&&performance.now()-pending.start<5000)return;
 }
 if(value.error||!value.seeking)theater.pendingSeek=null;
 if(value.error&&theater.active?.kind==='anime')lastDirectory=null;
 Object.assign(theater,{phase:value.phase||'',position:value.position,duration:value.duration,ready:value.ready,
  playing:value.playing,wantsPlay:value.desired,error:value.error,width:value.width,height:value.height,buffering:value.buffering});
 if(value.status==='rateUnavailable'){
  theater.rate=1;
  saveTheaterSettings();
  if($('.c-speed'))$('.c-speed').textContent='1×';
  if($('#theater-rate')){
   $('#theater-rate').value='1';
   if(cinemaActive())cinemaRefreshSettings();
  }
  toast('当前视频不支持此倍速，已切换到正常速度。');
 }
 if(!value.seeking)updateTheaterEpisode(value.status==='ended');
 paintTheater();
}

function advanceTheaterEpisode(){
 if(theater.advancing||!hasNextAnimeEpisode())return;
 theater.advancing=true;
 const token=theater.token;
 toggleTheater(false);
 Promise.resolve(playNextAnimeEpisode()).catch(error=>toast(error.message))
  .finally(()=>{if(token===theater.token)theater.advancing=false;});
}

function updateTheaterEpisode(ended){
 const state=theater;
 if(!state.ready||state.tab!=='screen'||state.loop||state.ended||state.advancing)return;
 const anime=state.active?.kind==='anime';
 if(anime&&state.skipOpening&&state.duration>0){
  state.skipOpening=false;
  if(state.opening>0&&state.opening*1000<state.duration)seekTheater(state.opening*1000);
 }
 const skipCredits=anime&&state.ending>0&&state.playing&&state.duration>state.ending*1000
  &&state.position>=state.duration-state.ending*1000;
 if(!ended&&!skipCredits)return;
 if(skipCredits&&!ended)toggleTheater(false);
 state.ended=true;
 saveTheaterPosition();
 if(anime&&state.autoNext&&(state.foreground||cinema.background||theater.pip))advanceTheaterEpisode();
}

function theaterControls(){
 const anime=theater.active.kind==='anime';
 if(anime)return cinemaControls();
 const tools=`<button class="small-link" data-theater-action="previous">上一句</button>
   <button class="small-link" data-theater-action="next">下一句</button>
   <button class="small-link" data-theater-action="loop">单句循环</button>
   <button class="small-link" data-theater-action="ab">设 A 点</button>
   <button class="small-link" data-theater-action="capture">截本句卡</button>
   <label class="theater-rate">倍速 <select id="theater-rate" aria-label="播放倍速">
    ${theaterRates.map(rate=>`<option value="${rate}" ${rate===(theater.rate||1)?'selected':''}>${rate}×</option>`).join('')}
   </select></label>
   <label class="theater-rate">画面 <select id="theater-fit" aria-label="画面比例">
    ${['16:9','4:3','21:9'].map(v=>`<option value="${v}" ${theater.fit===v?'selected':''}>${v}</option>`).join('')}
    <option value="contain" ${theater.fit==='contain'?'selected':''}>原比例</option>
    <option value="fill" ${theater.fit==='fill'?'selected':''}>拉伸铺满</option>
   </select></label>
   `;
 return `<div class="theater-transport">
  <div class="row wrap theater-playbar">
   <button class="small-link" data-theater-action="jump" data-value="-10" aria-label="后退 10 秒">−10s</button>
   <button class="btn" data-theater-action="toggle">播放</button>
   <button class="small-link" data-theater-action="jump" data-value="10" aria-label="前进 10 秒">+10s</button>
   ${theater.fullscreen?`<details class="theater-playback-tools"><summary aria-label="播放选项">播放选项</summary>
    <div class="row wrap">${tools}</div></details>`:tools}</div>
  <div class="theater-position"><input type="range" min="0" max="${theater.duration||1}" value="${theater.position}" id="theater-seek" aria-label="播放进度">
    <time id="theater-position">${personalClock(theater.position)} / ${personalClock(theater.duration)}</time></div>
 </div>`;
}

function theaterTrackButtons(){
 const state=theater;
 return `<details class="theater-track-controls"><summary>字幕轨与校时</summary><div class="row wrap">
  <button class="small-link" data-theater-action="pick" data-value="main">导入主字幕</button>
  <button class="small-link" data-theater-action="pick" data-value="secondary">导入副字幕</button>
  <button class="small-link" data-theater-action="translation">副字幕 · ${{show:'显示',blur:'遮罩',hide:'隐藏'}[state.translation]}</button>
 </div>
 <div class="theater-offsets">
  <label>主字幕偏移 · 秒 <input id="theater-offset" type="number" step=".1" min="-300" max="300" value="${state.offset/1000}"></label>
  <label>副字幕偏移 · 秒 <input id="theater-secondary-offset" type="number" step=".1" min="-300" max="300" value="${state.secondaryOffset/1000}"></label>
 </div></details>`;
}

function toggleTheaterFullscreen(){
 cinemaState.drawer=false;
 if(!theater.fullscreen)theater.windowedScroll=window.scrollY;
 theater.fullscreen=!theater.fullscreen;
 renderTheater();
 window.scrollTo({top:theater.fullscreen?0:theater.windowedScroll,behavior:'instant'});
 layoutTheater();
}

function renderTheater(){
 theaterResize?.disconnect();
 const state=theater;
 const visual=state.active&&state.tab==='screen';
 const anime=visual&&state.active.kind==='anime';
 if(visual&&!state.token){openTheaterItem(state.active,state.ended?0:state.position);return;}
 document.body.classList.toggle('watching-anime',!!anime);
 document.body.classList.toggle('theater-native',!!visual&&theaterNative());
 document.documentElement.classList.toggle('theater-underlay',!!visual&&theaterNative());
 document.body.classList.toggle('theater-immersive',!!visual&&state.fullscreen);
 $('#main').innerHTML=`<section class="theater-room">
   ${anime||state.tab==='sources'?'':`<header class="theater-header">
     <button class="icon-btn" data-action="app-back" aria-label="返回">${icon('back',20)}</button>
     <h1>${state.tab==='sources'?'番剧':state.tab==='library'?'我的片库':'放映'}</h1>
     ${state.tab==='library'?`<small>${state.library.length} 部</small>`:''}
   </header>`}
   ${state.tab==='sources'?'<div id="theater-source-panel"></div>':state.tab==='library'||!visual?theaterLibraryMarkup():
    `<section aria-label="视频播放" class="${anime?'cinema-screen':''}">
     ${anime?'<div class="c-scenery" aria-hidden="true"></div>':''}
     <div class="theater-film-head row between wrap" data-anime="${anime}">
      ${anime?`<button class="icon-btn" data-action="app-back" aria-label="返回选集">${icon('back',20)}</button>`:''}
      <h2 data-user-copy>${anime&&state.active.label?`${esc(state.active.detail.title)} <span>${esc(state.active.label)}</span>`:esc(state.active.title)}</h2>
      ${anime?cinemaHeader():`<div class="row wrap"><button class="small-link" data-theater-action="panel" aria-pressed="${state.panel}">台词栏</button>
       <button class="small-link" data-theater-action="fullscreen">${state.fullscreen?'退出全屏':'全屏'}</button></div>`}
     </div>
     <div class="theater-columns" data-rail="${state.panel&&!state.fullscreen}">
      <div class="theater-player" data-anime="${state.active.kind==='anime'}">
       <div id="theater-stage">${anime?cinemaIntro(state.active.detail?.title||state.active.title,[state.active.label,state.active.detail?.name].filter(Boolean).join(' · '),'正在连接片源'):''}<div id="cinema-danmaku"></div><output id="cinema-hud" hidden></output><p id="theater-note" class="sub" role="status"></p><div id="theater-overlay" class="theater-subtitles" data-translation="${state.translation}"></div></div>
       ${theaterControls()}
       ${anime?'':theaterTrackButtons()}
      </div>
      ${anime?cinemaSidebar():''}
      ${state.panel&&!state.fullscreen?`<aside class="theater-rail"><div class="row between"><h3>台词</h3>
       <button class="small-link" data-theater-action="marked" aria-pressed="${state.onlyMarked}">只看标星</button></div>
       <input type="search" id="theater-search" aria-label="搜索台词" placeholder="搜索台词" value="${esc(state.query)}">
       <div id="theater-transcript" class="theater-transcript" data-translation="${state.translation}"></div></aside>`:''}
     </div></section>`}
   <input id="theater-file" type="file" hidden>
 </section>`;
 syncRoomNavigation();
 if(state.tab==='sources')return renderTheaterSources();
 if(!visual){if(theaterNative()&&!state.library.length&&!state.libraryPainted){state.libraryPainted=true;loadTheaterLibrary();}return;}
 if(anime)cinemaBind();
 if(state.video)$('#theater-stage').prepend(state.video);
 bindTheaterSeek($('#theater-seek'));
 const search=$('#theater-search');
 if(search)search.oninput=()=>{state.query=search.value;state.page=0;renderTheaterTranscript();};
 state.layout='';state.overlayKey='';
 theaterResize=new ResizeObserver(layoutTheater);
 theaterResize.observe($('#theater-stage'));
 renderTheaterTranscript();paintTheater();layoutTheater();
}

function theaterLibraryMarkup(){
 if(theater.demo)return theater.demo.shelf();
 return theater.library.length?`<div class="theater-library">${theater.library.map((item,index)=>`<article class="theater-library-row">
  <button class="small-link" data-theater-action="open" data-value="${index}" data-user-copy>${esc(item.title)}</button>
  <button class="small-link" data-theater-action="remove" data-value="${index}" aria-label="移出片库">移出</button></article>`).join('')}</div>`:
 '<section class="empty theater-empty"><h2>片库</h2><p>导入本机视频，或到「番剧」选集播放。</p></section>';
}

function layoutTheater(){
 const stage=$('#theater-stage');
 if(!stage||route!=='theater'||!theaterNative())return;
 const r=stage.getBoundingClientRect(),scale=devicePixelRatio||1;

 // Keep the decoded frame in the stage even with vertical or ultrawide source material.
 const ratio=({'16:9':16/9,'4:3':4/3,'21:9':21/9})[theater.fit]|| (theater.fit==='fill'&&r.height>0?r.width/r.height:theater.width>0&&theater.height>0?theater.width/theater.height:16/9);
 const width=Math.min(r.width,r.height*ratio),height=Math.min(r.height,r.width/ratio);
 const data={x:Math.round((r.left+(r.width-width)/2)*scale),y:Math.round((r.top+(r.height-height)/2)*scale),
  width:Math.round(width*scale),height:Math.round(height*scale)};
 const key=JSON.stringify(data);
 if(key!==theater.layout){
  theater.layout=key;
  // Leave a transparent window for the native SurfaceView.
  const art=$('.c-scenery');
  if(art&&!theater.fullscreen){
   const box=art.getBoundingClientRect();
   const l=r.left-box.left,t=r.top-box.top,b=t+r.height,end=l+r.width;
   const radius=parseFloat(getComputedStyle(stage).borderTopLeftRadius)||0;
   const corner=(x,dir)=>Array.from({length:9},(_,i)=>{
    const angle=(dir>0?i:8-i)*Math.PI/16;
    return [x+dir*radius*(1-Math.cos(angle)),t+radius*(1-Math.sin(angle))];
   });
   const hole=[...corner(l,1),...corner(end,-1),[end,b],[l,b],[l,t+radius]];
   const clip=`polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,${hole.map(([x,y])=>x+'px '+y+'px').join(',')})`;
   if(art.dataset.clip!==clip){art.dataset.clip=clip;art.style.clipPath=clip;}
  }
  stage.style.setProperty('--film-x',(r.width-width)/2+'px');
  stage.style.setProperty('--film-y',(r.height-height)/2+'px');
  theaterSend('layout',data);
 }
}

function currentTheaterCue(){
 return theaterCueIndex(theater.main,theater.position-theater.offset);
}

function paintTheater(){
 const view=$('#theater-overlay');
 if(route!=='theater'||!view)return;
 const state=theater;
 if(state.active?.kind==='anime')cinemaTick();
 const index=currentTheaterCue(),cue=state.main[index];
 const secondary=state.secondary[theaterCueIndex(state.secondary,state.position-state.secondaryOffset)];
 const text=secondary?.text||cue?.translation||'';
 const key=JSON.stringify([cue?.text,index,text,state.translation]);
 if(key!==state.overlayKey){
  state.overlayKey=key;
  view.dataset.translation=state.translation;
  view.innerHTML=`${cue?`<div class="theater-primary">${theaterWords(cue.text,index)}</div>`:''}
   ${text&&state.translation!=='hide'?`<div class="theater-secondary" data-user-copy tabindex="${state.translation==='blur'?'0':'-1'}">${esc(text)}</div>`:''}`;
 }
 const button=$('[data-theater-action=toggle]');
 const label=state.error?'重试':state.ended?'重播':state.ready&&state.wantsPlay?'暂停':'播放';
 if(button.classList.contains('c-play')){
  if(button.getAttribute('aria-label')!==label){
   button.setAttribute('aria-label',label);button.title=label;
   button.innerHTML=cinemaIcon(state.error||state.ended?'refresh':state.ready&&state.wantsPlay?'pause':'play',24);
  }
 }else button.textContent=label;
 button.disabled=!state.ready&&!state.error;
 for(const jump of document.querySelectorAll('[data-theater-action=jump]'))jump.disabled=!state.ready||!state.duration;
 const slider=$('#theater-seek');
 slider.max=state.duration||1;
 slider.disabled=!state.ready||!state.duration;
 if(!slider.classList.contains('scrubbing')){
  slider.style.setProperty('--played',state.duration?100*state.position/state.duration+'%':'0%');
  slider.value=state.duration?state.position:0;
  const clock=$('#theater-position'),time=personalClock(state.position)+' / '+(state.duration?personalClock(state.duration):'--:--');
  if(clock.textContent!==time)clock.textContent=time;
 }
 for(const control of document.querySelectorAll('[data-theater-action=previous],[data-theater-action=next],[data-theater-action=loop],[data-theater-action=capture]'))
  control.disabled=!state.ready||!state.main.length;
 const single=$('[data-theater-action=loop]'),ab=$('[data-theater-action=ab]');
 single?.setAttribute('aria-pressed',String(state.loopMode==='single'));
 if(ab){ab.disabled=!state.ready;
 ab.setAttribute('aria-pressed',String(state.loopMode==='ab'));
 ab.textContent=state.loopMode==='ab'?'取消 A–B':state.abStart===null?'设 A 点':'设 B 点';}
 const note=$('#theater-note');
 const message=(state.error&&!cinema.errors?'播放失败，请重试或切换线路。':state.error)||(!state.ready?'正在打开视频…':state.pendingSeek?'正在定位 '+personalClock(state.pendingSeek.at):state.buffering&&state.wantsPlay?'正在缓冲…':'');
 const visibleMessage=state.active?.kind==='anime'&&(state.error||state.phase)?'':message;
 if(note.textContent!==visibleMessage)note.textContent=visibleMessage;
 const list=$('#theater-transcript');
 if(list&&state.lastPaintedCue!==index){
  list.querySelector('[aria-current=true]')?.removeAttribute('aria-current');
  list.querySelector('[data-theater-cue="'+index+'"]')?.setAttribute('aria-current','true');
  state.lastPaintedCue=index;
 }
 if(Date.now()-state.savedAt>2000&&state.ready)saveTheaterPosition();
 layoutTheater();
}

function theaterWords(text,index){
 const ja=/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text);
 const lang=ja?'ja':'en';
 const units=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter(lang,{granularity:'word'}).segment(text)]:
  [...text.matchAll(/\S+|\s+/g)].map(match=>({segment:match[0],index:match.index,isWordLike:!!match[0].trim()}));
 return units.map(({segment,index:from,isWordLike})=>isWordLike?
  `<button class="theater-word" type="button" data-theater-action="word" data-value="${index}:${from}" data-user-copy>${esc(segment)}</button>`
  :esc(segment)).join('');
}

function renderTheaterTranscript(){
 const target=$('#theater-transcript');
 if(!target)return;
 const {main,marked,onlyMarked,query}=theater;
 const indices=main.map((_,i)=>i).filter(i=>(!onlyMarked||marked.includes(i))&&
   (main[i].text+' '+(main[i].translation||'')).toLowerCase().includes(query.trim().toLowerCase()));
 const pages=Math.max(1,Math.ceil(indices.length/100));
 theater.page=Math.min(theater.page,pages-1);
 const old=target.scrollTop;
 target.innerHTML=indices.slice(theater.page*100,(theater.page+1)*100).map(i=>{
  const cue=main[i],translation=theater.secondary[theaterCueIndex(theater.secondary,cue.start+theater.offset-theater.secondaryOffset)]?.text||cue.translation;
  return `<article class="theater-cue" data-theater-cue="${i}" ${i===currentTheaterCue()?'aria-current="true"':''}>
   <div class="row between"><button class="small-link" data-theater-action="cue" data-value="${i}">${icon('play',14)} ${personalClock(cue.start)}</button>
    <button class="small-link" aria-pressed="${marked.includes(i)}" data-theater-action="mark" data-value="${i}" aria-label="标星台词">${icon('star',16)}</button></div>
   <p>${theaterWords(cue.text,i)}</p>${translation&&theater.translation!=='hide'?`<small class="theater-secondary" data-user-copy tabindex="${theater.translation==='blur'?'0':'-1'}">${esc(translation)}</small>`:''}</article>`;
 }).join('')||'<p class="sub">没有匹配的台词。</p>';
 if(pages>1)target.insertAdjacentHTML('beforeend',`<div class="row between">
  <button class="small-link" data-theater-action="page" data-value="-1" ${theater.page?'':'disabled'}>上一页</button>
  <span>${theater.page+1} / ${pages}</span>
  <button class="small-link" data-theater-action="page" data-value="1" ${theater.page+1<pages?'':'disabled'}>下一页</button></div>`);
 target.scrollTop=old;
}

function setTheaterLoop(loop,mode){
 theater.loop=loop;theater.loopMode=loop?mode:'';theater.abStart=null;
 if(theaterNative())theaterSend('loop',loop||{start:-1,end:-1});
 if(loop){seekTheater(loop.start);toggleTheater(true);}
 paintTheater();
}

function seekTheater(at){
 if(!theater.ready||!theater.duration)return;
 theater.ended=false;
 theater.position=Math.max(0,Math.min(Math.round(at),theater.duration));
 if(theaterNative()){
  const serial=theater.seekSerial=(theater.seekSerial||0)+1;
  theater.pendingSeek={serial,at:theater.position,start:performance.now()};
  theaterSend('seek',{at:theater.position,serial});
 }
 else if(theater.video)theater.video.currentTime=theater.position/1000;
 paintTheater();
}

function toggleTheater(value=!theater.wantsPlay){
 if(!theater.ready)return;
 if(value&&theater.ended){theater.ended=false;seekTheater(0);}
 theater.wantsPlay=value;
 if(theaterNative())theaterSend('play',{value});
 else syncTheaterPlayback();
 paintTheater();
}

function launchTheaterCue(index,play){
 const cue=theater.main[index],bounds=cue&&theaterCueBounds(cue,theater.offset,theater.duration);
 if(!bounds)return;
 theater.selected=index;
 seekTheater(bounds.start);
 if(play)toggleTheater(true);
}

function stopTheaterLookup(){
 if(!theater.pendingLookup)return;
 theater.pendingLookup=null;
 if(route==='theater'&&theater.tab==='screen'){
  if(theaterNative())theaterSend('lookup',{value:false});else syncTheaterPlayback();
 }
}

async function theaterLookup(index,from=0){
 const cue=theater.main[index];
 if(!cue||!theater.active||!theater.ready)return;
 const line=cue.text.slice(from),lang=/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(line)?'ja':'en';
 const word=lang==='ja'?line.split(/[\p{Z}\p{P}]/u)[0].slice(0,18):line.match(/^[\p{L}'-]+/u)?.[0]||line.slice(0,120);
 const request={index,word:word||cue.text.slice(0,120),lang,meaning:'',definitions:[]};
 theater.pendingLookup=request;
 if(theaterNative())theaterSend('lookup',{value:true});else syncTheaterPlayback();
 const active=currentTheaterCue();
 if(active!==index)launchTheaterCue(index,false);
 dialog(`<h2 lang="${lang}">${esc(request.word)}</h2><p class="tape-context" data-user-copy>${esc(cue.text)}</p>
  <div id="theater-definitions" role="status">正在查询本机词典…</div>
  <button class="btn" data-theater-action="mine">收进磁带词卡</button>`);
 try{
  const items=await lookupAtPoint(line,lang,{token:word});
  if(theater.pendingLookup!==request||!$('#theater-definitions'))return;
  request.definitions=items.filter(item=>item.definition);
  const entry=request.definitions[0];
  if(entry){
   request.word=entry.word;request.reading=entry.reading||'';request.meaning=entry.definition||entry.meaning||'';
   $('#modal-title').textContent=request.word;
   $('#theater-definitions').innerHTML=`<p data-user-copy>${esc(request.reading)}</p><p class="tape-context" data-user-copy>${esc(request.meaning)}</p>`;
  }else $('#theater-definitions').textContent='本机词典暂无释义，可先收藏原句。';
 }catch{if(theater.pendingLookup===request&&$('#theater-definitions'))$('#theater-definitions').textContent='本机词典暂时无法读取。';}
}

function mineTheaterCue(){
 const lookup=theater.pendingLookup, state=theater;
 const active=lookup?.index??currentTheaterCue();
 const cue=state.main[active];
 if(!cue){toast('请先选一句台词。');return;}
 const index=state.secondary.length?theaterCueIndex(state.secondary,cue.start+state.offset-state.secondaryOffset):-1;
 const current={...cue,translation:state.secondary[index]?.text||cue.translation};
 const sentences=state.main.map((c,i)=>i===active?current:{...c,translation:
  state.secondary[theaterCueIndex(state.secondary,c.start+state.offset-state.secondaryOffset)]?.text||c.translation});
 const point=state.position-state.offset>=cue.start&&state.position-state.offset<cue.end?state.position:
  cue.start+state.offset+Math.min(200,(cue.end-cue.start)/2);
 showTapeDraft({ref:{kind:'video',mediaId:state.active.id,itemTitle:state.active.title,cue:active},
  lang:lookup?.lang??(/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(cue.text)?'ja':'en'),
  word:lookup?.word||cue.text.slice(0,120),reading:lookup?.reading||'',meaning:lookup?.meaning||'',definitions:lookup?.definitions||[],
  sentences,first:active,last:active,duration:state.duration,material:{offset:state.offset},
  videoToken:theaterNative()&&state.ready?state.token:'',videoFrame:Math.round(point),hasAudio:theaterNative()&&state.ready&&state.active.kind==='local'});
}

function decodeTheaterSubtitle(value){
 if(typeof value==='string')return value;
 const bytes=new Uint8Array(value);
 const encoding=bytes[0]===0xff&&bytes[1]===0xfe?'utf-16le':bytes[0]===0xfe&&bytes[1]===0xff?'utf-16be':'utf-8';
 return new TextDecoder(encoding).decode(bytes);
}

async function applyTheaterSubtitles(track,text,token=theater.token){
 if(token!==theater.token)return;
 const rows=groupSimultaneousCues(parseStudySubtitles(decodeTheaterSubtitle(text)));
 if(track==='main'){if(theater.loopMode==='single')setTheaterLoop(null,'');theater.main=rows;theater.marked=[];theater.selected=-1;theater.page=0;}
 else theater.secondary=rows;
 theater.dirtyTracks=true;
 saveTheaterPosition();
 renderTheater();
}

async function pickTheaterFile(kind){
 if(theaterNative()){
  try{
   const token=theater.token;
   const result=await theaterRequest('pick',{kind});
   if(result.cancelled)return;
   if(kind==='video'){
    if(!theater.library.some(row=>row.id===result.id))theater.library.push(result);
    if(route==='theater')openTheaterItem(result);
   }else if(route==='theater'&&theater.active)await applyTheaterSubtitles(kind,result.text,token);
  }catch(error){toast(error.message);}
  return;
 }
 const input=$('#theater-file');
 if(!input)return;
 const token=theater.token;
 input.accept=kind==='video'?'video/*':'.srt,.vtt,.ass,.ssa';
 input.onchange=async()=>{
  const file=input.files[0];if(!file)return;
  if(kind==='video'){
   const item={id:'web-video-'+crypto.randomUUID(),title:file.name,kind:'local',url:URL.createObjectURL(file)};
   theater.library.push(item);openTheaterItem(item);
  }else try{await applyTheaterSubtitles(kind,await file.arrayBuffer(),token);}
  catch(error){toast(error.message);}
 };
 input.click();
}

function backTheater(){
 if(theater.tab==='screen'&&theater.active?.kind==='anime'&&cinemaClosePane())return true;
 if(theater.fullscreen){toggleTheaterFullscreen();return true;}
 if(theater.tab==='sources')return backAnimeSources();
 if(theater.tab==='screen'&&theater.active?.kind==='anime'){showTheaterTab('sources');return true;}
 if(theater.tab!=='library'){showTheaterTab('library');return true;}
 return false;
}

function showTheaterTab(tab){
 if(!['screen','library','sources'].includes(tab))return;
 if(tab==='screen'&&!theater.active)tab=theater.demo?'library':'sources';
 if(tab!=='screen'&&theater.active&&theater.tab==='screen'){
  if(theater.active.kind==='anime')leaveTheater();
  else{
   toggleTheater(false);saveTheaterPosition();
   if(theaterNative())theaterSend('layout',{width:0,height:0});
  }
 }
 theater.tab=tab;theater.fullscreen=false;
 renderTheater();
 if(tab==='library')loadTheaterLibrary();
}

document.addEventListener('click',event=>{
 const button=event.target.closest('[data-theater-action]');
 if(!button||button.disabled||route!=='theater')return;
 const {theaterAction:action,value}=button.dataset;
 const state=theater,index=Number(value);
 switch(action){
  case 'tab':return showTheaterTab(value);
  case 'pick':return pickTheaterFile(value);
  case 'open':return openTheaterItem(state.library[index]);
  case 'remove':{
   const item=state.library[index];if(!item)return;
   return confirmDialog('从片库移除？','原视频文件会保留。',async()=>{
    try{
     if(state.active?.id===item.id){leaveTheater();state.active=null;}
     if(theaterNative())state.library=(await theaterRequest('remove',{id:item.id})).items;
     else{URL.revokeObjectURL(item.url);state.library=state.library.filter(row=>row.id!==item.id);}
     await theaterRecord(item.id,null);renderTheater();
    }catch(error){toast(error.message);}
   });
  }
  case 'toggle':return state.error?openTheaterItem(state.active):toggleTheater();
  case 'jump':return seekTheater(state.position+index*1000);
  case 'next-episode':return advanceTheaterEpisode();
  case 'panel':state.panel=!state.panel;return renderTheater();
  case 'fullscreen':return toggleTheaterFullscreen();
  case 'previous':return launchTheaterCue(Math.max(0,(currentTheaterCue()===-1?state.selected:currentTheaterCue())-1),true);
  case 'next':return launchTheaterCue(Math.min(state.main.length-1,(currentTheaterCue()===-1?state.selected:currentTheaterCue())+1),true);
  case 'cue':return launchTheaterCue(index,true);
  case 'mark':
   state.marked=state.marked.includes(index)?state.marked.filter(i=>i!==index):[...state.marked,index];
   state.dirtyTracks=true;saveTheaterPosition();return renderTheaterTranscript();
  case 'marked':
   state.onlyMarked=!state.onlyMarked;state.page=0;
   button.setAttribute('aria-pressed',String(state.onlyMarked));return renderTheaterTranscript();
  case 'page':state.page=Math.max(0,state.page+index);return renderTheaterTranscript();
  case 'loop':{
   if(!state.main.length)return;
   const cue=state.main[currentTheaterCue()]||state.main[state.selected]||state.main[0];
   return setTheaterLoop(state.loopMode==='single'?null:theaterCueBounds(cue,state.offset,state.duration),'single');
  }
  case 'ab':{
   if(state.loopMode==='ab')return setTheaterLoop(null,'');
   if(state.abStart===null){state.abStart=state.position;return paintTheater();}
   const start=Math.min(state.abStart,state.position),end=Math.max(state.abStart,state.position);
   if(end-start<300){toast('将播放进度移动至少 0.3 秒后再设 B 点。');return;}
   return setTheaterLoop({start,end},'ab');
  }
  case 'translation':
   state.translation={show:'blur',blur:'hide',hide:'show'}[state.translation];
   renderTheater();
   $('#theater-stage')?.closest('section')?.querySelector('.theater-track-controls')?.setAttribute('open','');
   return;
  case 'word':{
   const [cue,from]=value.split(':').map(Number);
   return theaterLookup(cue,from);
  }
  case 'capture':return theaterLookup(currentTheaterCue()>=0?currentTheaterCue():Math.max(0,state.selected));
  case 'mine':return mineTheaterCue();
 }
});

function setTheaterDisplay(key,value){
 if(key==='rate'){
  theater.rate=Number(value);saveTheaterSettings();
  if($('.c-speed'))$('.c-speed').textContent=theater.rate+'×';
  if(theater.tab==='screen')cinemaRate(theater.rate);
 }else if(key==='fit'){
  theater.fit=value;
  if(theater.video)theater.video.style.objectFit=theater.fit==='fill'?'fill':'contain';
  layoutTheater();saveTheaterSettings();
 }
}
document.addEventListener('change',event=>{
 const id=event.target.id;
 if(id==='theater-rate'||id==='theater-fit')setTheaterDisplay(id.slice(8),event.target.value);
 if(id==='theater-opening'||id==='theater-ending'){
  const field=id==='theater-opening'?'opening':'ending';
  theater[field]=theaterSeconds(event.target.value);
  event.target.value=theater[field];saveTheaterSettings();
 }
 if(id==='theater-auto-next'){
  theater.autoNext=event.target.checked;saveTheaterSettings();
 }
 if(id==='theater-offset'||id==='theater-secondary-offset'){
  const field=id==='theater-offset'?'offset':'secondaryOffset';
  theater[field]=Math.round(Math.min(300,Math.max(-300,Number(event.target.value)||0))*1000);
  if(field==='offset'&&theater.loopMode==='single')setTheaterLoop(null,'');
  theater.dirtyTracks=true;saveTheaterPosition();paintTheater();renderTheaterTranscript();
 }
});

document.querySelector('#modal').addEventListener('close',()=>{if(!$('#modal').open)stopTheaterLookup();});
document.addEventListener('visibilitychange',()=>{
 theater.foreground=!document.hidden;
 if(document.hidden&&route==='theater')saveTheaterPosition();
 syncTheaterPlayback();
});
window.addEventListener('scroll',layoutTheater,{passive:true});

async function openTheaterSource(card){
 const ref=card.sourceRef;
 if(!theater.library.some(row=>row.id===ref.mediaId)&&theaterNative()){
  try{theater.library=(await theaterRequest('library')).items;}catch(error){toast(error.message);return;}
 }
 const record=theater.library.find(row=>row.id===ref.mediaId);
 if(!record)return toast('原视频不在片库，请重新导入。');
 return openTheaterItem(record,ref.startMs);
}
