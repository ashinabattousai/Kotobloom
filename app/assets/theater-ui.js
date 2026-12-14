'use strict';

const theater={tab:'sources',library:[],active:null,position:0,duration:0,playing:false,wantsPlay:false,foreground:!document.hidden,
 ready:false,error:'',width:0,height:0,main:[],secondary:[],offset:0,secondaryOffset:0,translation:'show',
 panel:true,fullscreen:false,windowedScroll:0,marked:[],onlyMarked:false,query:'',page:0,loop:null,selected:-1,
 token:'',layout:'',pendingLookup:null,video:null,artifacts:[],tracks:[],savedAt:0,sourceCatalog:null};
let theaterSerial=0,theaterDb,theaterResize=null,theaterLibraryRequested=false;
const theaterCallbacks=new Map();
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
 if(!theater.active)return;
 if(theater.dirtyTracks){
  theater.dirtyTracks=false;
  theaterRecord(theater.active.id,{position:theater.position,main:theater.main,secondary:theater.secondary,
   offset:theater.offset,secondaryOffset:theater.secondaryOffset,marked:theater.marked});
 }else{
  theaterRecord(theater.active.id,{position:theater.position});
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
 saveTheaterPosition();
 if(theater.video){theater.video.pause();theater.video.removeAttribute('src');theater.video.load();theater.video=null;}
 theater.active=record;theater.token='video-'+(++theaterSerial);
 const token=theater.token;
 Object.assign(theater,{ready:false,playing:false,wantsPlay:false,position:0,duration:0,width:0,height:0,
  main:[],secondary:[],offset:0,secondaryOffset:0,marked:[],selected:-1,loop:null,loopMode:'',abStart:null,tracks:[],
  tab:'screen',pendingLookup:null,error:'',page:0,query:'',onlyMarked:false,savedAt:Date.now(),dirtyTracks:false});
 if(navigate)nav('theater');else renderTheater();
 const saved=await theaterRecord(record.id);
 if(token!==theater.token||route!=='theater')return;
 theater.position=Math.max(0,Math.round(at??saved?.position??0));
 for(const key of ['main','secondary','offset','secondaryOffset','marked']){
  if(saved?.[key]!==undefined)theater[key]=saved[key];
 }
 renderTheater();
 if(theaterNative()){
  theaterSend('open',{id:record.id,at:theater.position},token);
  theaterSend('rate',{rate:theater.rate||1},token);
  if(record.kind!=='local'){
   theaterRequest('subtitles',{id:record.id}).then(result=>{
    if(token!==theater.token)return;
    theater.tracks=result.tracks;
    renderTheater();
   }).catch(()=>{});
  }
 }else if(record.url)openTheaterBrowser(record.url,theater.position,token);
 else {theater.error='当前预览没有关联的视频文件。';paintTheater();}
}

function openTheaterBrowser(url,at,token){
 const video=document.createElement('video');
 video.playsInline=true;video.disablePictureInPicture=true;video.disableRemotePlayback=true;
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
  if(video.ended)theater.wantsPlay=false;
  if(theater.loop&&theater.position>=theater.loop.end)video.currentTime=theater.loop.start/1000;
  paintTheater();
 };
 for(const type of ['timeupdate','playing','pause','ended','seeked'])video.addEventListener(type,update);
 video.addEventListener('loadedmetadata',()=>{
  if(theater.token!==token)return;
  theater.width=video.videoWidth;theater.height=video.videoHeight;
  video.currentTime=Math.min(Math.max(0,video.duration-.1),at/1000);
  update();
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

function receiveTheaterState(value){
 if(route!=='theater'||value.token!==theater.token)return;
 Object.assign(theater,{position:value.position,duration:value.duration,ready:value.ready,
  playing:value.playing,wantsPlay:value.desired,error:value.error,width:value.width,height:value.height});
 paintTheater();
}

function theaterControls(){
 const tools=`<button class="small-link" data-theater-action="loop">单句循环</button>
   <button class="small-link" data-theater-action="ab">设 A 点</button>
   <button class="small-link" data-theater-action="capture">截本句卡</button>
   <label class="theater-rate">倍速 <select id="theater-rate" aria-label="播放倍速">
    ${[.5,.75,1,1.25,1.5,2].map(rate=>`<option value="${rate}" ${rate===(theater.rate||1)?'selected':''}>${rate}×</option>`).join('')}
   </select></label>`;
 return `<div class="theater-transport">
  <div class="row wrap"><button class="small-link" data-theater-action="previous">上一句</button>
   <button class="btn" data-theater-action="toggle">播放</button>
   <button class="small-link" data-theater-action="next">下一句</button>
   ${theater.fullscreen?`<details class="theater-playback-tools"><summary>播放选项</summary>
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
 ${state.tracks.length?`<div class="row wrap">${state.tracks.map((track,index)=>
  `<span class="theater-track"><span data-user-copy>${esc(track.label)}</span><button class="small-link" data-theater-action="remote-subtitle" data-value="main:${index}">主轨</button>
  <button class="small-link" data-theater-action="remote-subtitle" data-value="secondary:${index}">副轨</button></span>`).join('')}</div>`:''}
 <div class="theater-offsets">
  <label>主字幕偏移 · 秒 <input id="theater-offset" type="number" step=".1" min="-300" max="300" value="${state.offset/1000}"></label>
  <label>副字幕偏移 · 秒 <input id="theater-secondary-offset" type="number" step=".1" min="-300" max="300" value="${state.secondaryOffset/1000}"></label>
 </div></details>`;
}

function toggleTheaterFullscreen(){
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
 if(visual&&!state.token){openTheaterItem(state.active,state.position);return;}
 document.body.classList.toggle('theater-native',!!visual&&theaterNative());
 document.documentElement.classList.toggle('theater-underlay',!!visual&&theaterNative());
 document.body.classList.toggle('theater-immersive',!!visual&&state.fullscreen);
 $('#main').innerHTML=`<section class="theater-room">
   <header class="theater-header">
     <button class="icon-btn" data-action="app-back" aria-label="返回">${icon('back',20)}</button>
     <h1>${state.tab==='sources'?'在线片源':state.tab==='library'?'我的片库':'放映'}</h1>
     ${state.tab==='library'?`<small>${state.library.length} 部</small>`:''}
   </header>
   ${state.tab==='sources'?'<div id="theater-source-panel"></div>':state.tab==='library'||!visual?theaterLibraryMarkup():
    `<section aria-label="视频播放">
     <div class="theater-film-head row between wrap"><h2 data-user-copy>${esc(state.active.title)}</h2>
      <div class="row wrap"><button class="small-link" data-theater-action="panel" aria-pressed="${state.panel}">台词栏</button>
       <button class="small-link" data-theater-action="fullscreen">${state.fullscreen?'退出全屏':'全屏'}</button></div>
     </div>
     <div class="theater-columns" data-rail="${state.panel&&!state.fullscreen}">
      <div class="theater-player">
       <div id="theater-stage"><div id="theater-overlay" class="theater-subtitles" data-translation="${state.translation}"></div></div>
       ${theaterControls()}
       <p id="theater-note" class="sub" role="status"></p>
       ${theaterTrackButtons()}
      </div>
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
 if(state.video)$('#theater-stage').prepend(state.video);
 const seek=$('#theater-seek');
 seek.oninput=()=>{$('#theater-position').textContent=personalClock(Number(seek.value))+' / '+personalClock(state.duration);};
 seek.onchange=()=>seekTheater(Number(seek.value));
 const search=$('#theater-search');
 if(search)search.oninput=()=>{state.query=search.value;state.page=0;renderTheaterTranscript();};
 state.layout='';state.overlayKey='';
 theaterResize=new ResizeObserver(layoutTheater);
 theaterResize.observe($('#theater-stage'));
 renderTheaterTranscript();paintTheater();layoutTheater();
}

function theaterLibraryMarkup(){
 return theater.library.length?`<div class="theater-library">${theater.library.map((item,index)=>`<article class="theater-library-row">
  <button class="small-link" data-theater-action="open" data-value="${index}" data-user-copy>${esc(item.title)}</button>
  <button class="small-link" data-theater-action="remove" data-value="${index}" aria-label="移出片库">移出</button></article>`).join('')}</div>`:
 '<section class="empty theater-empty"><h2>片库</h2><p>导入本机视频，或从「来源」选择一部影片。</p></section>';
}

function layoutTheater(){
 const stage=$('#theater-stage');
 if(!stage||route!=='theater'||!theaterNative())return;
 const r=stage.getBoundingClientRect(),scale=devicePixelRatio||1;

 // Keep the decoded frame in the stage even with vertical or ultrawide source material.
 const ratio=theater.width>0&&theater.height>0?theater.width/theater.height:16/9;
 const width=Math.min(r.width,r.height*ratio),height=Math.min(r.height,r.width/ratio);
 const data={x:Math.round((r.left+(r.width-width)/2)*scale),y:Math.round((r.top+(r.height-height)/2)*scale),
  width:Math.round(width*scale),height:Math.round(height*scale)};
 const key=JSON.stringify(data);
 if(key!==theater.layout){theater.layout=key;theaterSend('layout',data);}
}

function currentTheaterCue(){
 return theaterCueIndex(theater.main,theater.position-theater.offset);
}

function paintTheater(){
 const view=$('#theater-overlay');
 if(route!=='theater'||!view)return;
 const state=theater;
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
 button.textContent=state.playing?'暂停':'播放';
 button.disabled=!state.ready;
 const slider=$('#theater-seek');
 slider.max=state.duration||1;
 slider.disabled=!state.ready;
 if(document.activeElement!==slider){
  slider.value=state.position;
  $('#theater-position').textContent=personalClock(state.position)+' / '+personalClock(state.duration);
 }
 for(const control of document.querySelectorAll('[data-theater-action=previous],[data-theater-action=next],[data-theater-action=loop],[data-theater-action=capture]'))
  control.disabled=!state.ready||!state.main.length;
 const single=$('[data-theater-action=loop]'),ab=$('[data-theater-action=ab]');
 single.setAttribute('aria-pressed',String(state.loopMode==='single'));
 ab.disabled=!state.ready;
 ab.setAttribute('aria-pressed',String(state.loopMode==='ab'));
 ab.textContent=state.loopMode==='ab'?'取消 A–B':state.abStart===null?'设 A 点':'设 B 点';
 $('#theater-note').textContent=state.error||(!state.ready?'正在打开视频…':'');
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
 if(!theater.ready)return;
 theater.position=Math.max(0,Math.min(Math.round(at),theater.duration));
 if(theaterNative())theaterSend('seek',{at:theater.position});
 else if(theater.video)theater.video.currentTime=theater.position/1000;
 paintTheater();
}

function toggleTheater(value=!theater.wantsPlay){
 if(!theater.ready)return;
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
   if(kind==='plugin'){
    if(route==='theater')showTheaterPluginTrust(result);
    else theaterSend('pluginDiscard',{ticket:result.ticket});
   }else if(kind==='video'){
    if(!theater.library.some(row=>row.id===result.id))theater.library.push(result);
    if(route==='theater')openTheaterItem(result);
   }else if(route==='theater'&&theater.active)await applyTheaterSubtitles(kind,result.text,token);
  }catch(error){toast(error.message);}
  return;
 }
 if(kind==='plugin')return toast('插件请在 Android 应用中导入。');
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
 if(theater.fullscreen){toggleTheaterFullscreen();return true;}
 if(theater.tab==='sources'&&theaterSources.selected){
  if(theaterSources.stack.length){
   theaterSources.stack.pop();theaterSources.offset=0;readTheaterSource();
  }else{
   theaterSources.serial++;theaterSources.selected=null;theaterSources.busy=false;renderTheaterSources();
  }
  return true;
 }
 if(theater.tab!=='library'){showTheaterTab('library');return true;}
 return false;
}

function showTheaterTab(tab){
 if(!['screen','library','sources'].includes(tab))return;
 if(tab!=='screen'&&theater.active){
  toggleTheater(false);saveTheaterPosition();
  if(theaterNative())theaterSend('layout',{width:0,height:0});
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
  case 'toggle':return toggleTheater();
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
  case 'remote-subtitle':{
   const [kind,i]=value.split(':');
   const track=state.tracks[Number(i)],token=state.token;
   if(!track)return;
   theaterRequest('subtitle',{id:state.active.id,key:track.key})
    .then(result=>applyTheaterSubtitles(kind,result.text,token)).catch(error=>toast(error.message));
   return;
  }
 }
});

document.addEventListener('change',event=>{
 const id=event.target.id;
 if(id==='theater-rate'){
  theater.rate=Number(event.target.value);
  if(theaterNative())theaterSend('rate',{rate:theater.rate});
  else if(theater.video)theater.video.playbackRate=theater.rate;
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
