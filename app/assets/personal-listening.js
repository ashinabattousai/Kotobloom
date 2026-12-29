'use strict';

let personalDb,personalItems=null,personalSession=null,personalDraft=null,personalRequest=null;
let personalSerial=0,personalImporting=false,personalMessage='',personalRelink=null;
const personalRoute='personal-listening';
const usesAndroidPersonal=()=>typeof Android!=='undefined'&&typeof Android.pickPersonalFile==='function';

function personalDatabase(){
 if(!personalDb)personalDb=new Promise((resolve,reject)=>{
   const scope=activeCloudUid?'.cloud.'+activeCloudUid:activePreviewAccount?'.account-preview.'+activePreviewAccount:'';
   const name='kotobloom.personal-listening'+scope;
   const request=indexedDB.open(name,2);
   request.onupgradeneeded=event=>{
     if(event.oldVersion<1)request.result.createObjectStore('materials',{keyPath:'id'});
     request.result.createObjectStore('recovery');
   };
   request.onsuccess=()=>resolve(request.result);
   request.onerror=()=>reject(request.error);
 }).catch(error=>{personalDb=null;throw error;});
 return personalDb;
}

async function personalRecords(){
 const db=await personalDatabase();
 return new Promise((resolve,reject)=>{
   const request=db.transaction('materials').objectStore('materials').getAll();
   request.onsuccess=()=>resolve(request.result.sort((a,b)=>b.created-a.created));
   request.onerror=()=>reject(request.error);
 });
}

async function writePersonal(material,remove=false){
 const db=await personalDatabase();
 return new Promise((resolve,reject)=>{
   const transaction=db.transaction('materials','readwrite');
   transaction.oncomplete=resolve;
   transaction.onabort=()=>reject(transaction.error);
   const store=transaction.objectStore('materials');
   if(remove)store.delete(material.id);else store.put(material);
 });
}

function personalClock(milliseconds){
 const seconds=Math.floor(Math.max(0,milliseconds)/1000),minutes=Math.floor(seconds/60);
 return minutes+':'+String(seconds%60).padStart(2,'0');
}

function personalCueList(session){
 const cues=session.material.cues;
 return cues.map((cue,index)=>{
   const marked=session.material.marked.includes(index);
   if(session.onlyMarked&&!marked)return '';
   return `<button class="personal-cue" data-action="personal-cue" data-value="${index}" ${session.current===index?'aria-current="true"':''}>
     <time>${personalClock(cue.start+session.material.offset)}</time>
     <span lang="${session.material.lang}">${esc(cue.text)}</span>
     ${marked?icon('star',16):''}</button>`;
 }).join('')||'<p class="sub personal-no-cues">在播放区收藏一句后，这里会显示该句。</p>';
}

let pendingAudio=null,musicFilter='all',subtitleTarget=null,personalLoad=null;
function discardPendingAudio(){
 if(pendingAudio?.id&&usesAndroidPersonal())Android.forgetPersonalAudio(pendingAudio.id);
 pendingAudio=null;
}
function albumSleeve(material){
 return `<div class="album-art" style="--h:${materialHue(material.title)}"><i class="vinyl"></i><div class="album-sleeve">${material.cover?'<img alt="" src="'+esc(material.cover)+'">':cassetteArt()}${material.needsAudio?'<span class="missing-audio sticker">待关联音频</span>':''}</div></div>`;
}
function personalShelf(items){
 return `<div class="tape-shelf">${items.map(m=>`<article class="personal-material" style="--h:${materialHue(m.title)}"><button class="personal-open" data-action="personal-open" data-value="${esc(m.id)}">${cassetteArt()}<strong>${esc(m.title)}</strong><small>${m.needsAudio?'待关联音频 · ':''}${m.cues.filter(c=>c.end<=m.position-m.offset).length} / ${m.cues.length} 句</small><progress max="${m.duration||m.cues.at(-1)?.end||1}" value="${m.position}"></progress></button><details><summary aria-label="材料管理">⋯</summary><button data-pick-sleeve="${esc(m.id)}">更换封面</button><button data-add-subtitle="${esc(m.id)}">${m.cues.length?'更换字幕':'添加字幕'}</button><button data-relink-tape="${esc(m.id)}">重新关联音频</button><button data-action="personal-remove" data-value="${esc(m.id)}">移除</button></details></article>`).join('')}<button class="import-tile" data-room-view="import">${icon('plus')}导入音频与字幕</button></div>`;
}
function musicLibrary(view){
 if(view==='saved'){
  const groups=personalItems.filter(m=>m.marked.length);
  return '<h2>收藏句</h2>'+ (groups.length?'<button class="btn secondary" data-music-review>把收藏句做成复习</button>':'')+ (groups.map(m=>`<section><h3>${esc(m.title)}</h3>${m.marked.map(i=>`<button class="personal-cue" data-music-saved="${esc(m.id)}" data-index="${i}"><time>${personalClock(m.cues[i].start)}</time>${esc(m.cues[i].text)}${state.showChinese&&m.cues[i].translation?'<small>'+esc(m.cues[i].translation)+'</small>':''} ${icon('play',18)}</button>`).join('')}</section>`).join('')||'在字幕旁点星标，即可收藏本句。');
 }
 if(view==='shelf')return `<h2>テープ棚</h2><div class="room-tabs">${Object.entries({all:'全部',ja:'日语',en:'英语',done:'已完成'}).map(([k,v])=>`<button data-music-filter="${k}" aria-pressed="${musicFilter===k}">${v}</button>`).join('')}</div>${personalShelf(personalItems.filter(m=>musicFilter==='all'||musicFilter===m.lang||musicFilter==='done'&&m.completed))}`;
 return '';
}
async function sampleWave(blob){
 if(!blob||blob.size>64*1024*1024)return null;
 const context=new AudioContext();
 try{
  const audio=await context.decodeAudioData(await blob.arrayBuffer());
  const channel=audio.getChannelData(0);
  return Array.from({length:200},(_,i)=>{
   let peak=0;const end=Math.floor((i+1)*channel.length/200);
   for(let j=Math.floor(i*channel.length/200);j<end;j+=8)peak=Math.max(peak,Math.abs(channel[j]));
   return Math.round(255*peak);
  });
 }finally{await context.close();}
}
function waveDisplay(material){
 if(!material.wave?.length)return '';
 return `<svg class="audio-wave" viewBox="0 0 200 74" preserveAspectRatio="none" aria-hidden="true">${material.wave.filter((_,i)=>i%2===0).map((v,i)=>{const h=Math.max(2,v/255*72);return `<rect x="${i*2}" y="${(74-h)/2}" width="1.4" height="${h}" rx=".7"/>`;}).join('')}</svg>`;
}
document.addEventListener('click',event=>{
 const b=event.target.closest('[data-music-filter],[data-music-saved],[data-jump-cue],[data-music-mode],[data-import-finish]');
 if(!b||route!==personalRoute)return;
 if(b.hasAttribute('data-import-finish')){
  if(!pendingAudio||personalImporting)return;
  const audio=pendingAudio;pendingAudio=null;
  return addPersonalAudio(audio,personalDraft||{lang:$('#personal-language').value,cues:[]});
 }
 if(b.dataset.musicFilter){musicFilter=b.dataset.musicFilter;return renderPersonalListening();}
 if(b.dataset.musicSaved){
  const m=personalItems.find(i=>i.id===b.dataset.musicSaved);
  if(!m||m.needsAudio)return toast('请先重新关联音频。');
  closePersonalPlayer();musicView='playing';openPersonalPlayer(m);
  personalSession.initialCue=Number(b.dataset.index);syncRoomNavigation();return;
 }
 const session=personalSession;if(!session)return;
 if(b.dataset.musicMode){pausePersonal();stopMusicShadow(session);session.mode=b.dataset.musicMode;session.onlyMarked=session.mode==='marked';session.lastWords=null;return renderPersonalPlayer();}
 const index=Math.max(0,Math.min(session.material.cues.length-1,(session.current<0&&Number(b.dataset.jumpCue)>0?-1:Math.max(0,session.current))+Number(b.dataset.jumpCue)));
 playPersonalCue(index);
});
function playPersonalCue(index){
 const s=personalSession,c=s?.material.cues[index];if(!s?.ready||!c)return;
 const start=Math.max(0,c.start+s.material.offset),end=Math.min(s.duration,c.end+s.material.offset);
 if(end<=start)return toast('这句超出音频范围，请调整字幕时间。');
 s.requested=index;seekPersonal(start,end,true);
}


function renderPersonalListening(){
 if(personalSession&&(!audioFromMusic||musicView==='playing'))return renderPersonalPlayer();
 if(personalItems===null){
   $('#main').innerHTML='<h1 class="page-title">我的听力材料</h1><div class="music-skeleton" role="status" aria-label="正在读取本机材料"><i></i><i></i><i></i></div>';
   personalLoad??=personalRecords().then(items=>{personalItems=items;}).catch(()=>{
     personalItems=[];personalMessage='暂时无法读取本机材料。';
   }).finally(()=>{personalLoad=null;if(route===personalRoute)renderPersonalListening();});
   return;
 }
 if(audioFromMusic&&['shelf','saved'].includes(musicView)){
   $('#main').innerHTML='<div class="personal-listening"><h1>夕暮れレコード</h1>'+musicLibrary(musicView)+'</div>';return;
 }
 if(audioFromMusic&&musicView==='playing'&&personalItems.length&&!personalSession&&!personalItems[0].needsAudio)return openPersonalPlayer(personalItems[0]);
 $('#main').innerHTML=`<div class="personal-listening">
   ${audioFromMusic?(recordsAvailable()?'<button class="small-link" data-action="nav" data-value="music">返回音乐</button><button class="small-link" data-online-action="import">导入歌单</button>':''):`<button class="small-link" data-action="personal-back">${icon('back',18)} 练习</button>`}
   ${audioFromMusic&&!recordsAvailable()?renderMediaStages('music')+MysteryUI.banner('music'):''}
   <h1 class="page-title">${audioFromMusic?'磁带精听室':'我的听力材料'}</h1>
   ${audioFromMusic&&musicView==='playing'&&!personalItems.length?`<section class="empty-tape">${cassetteArt()}<h2>まだテープが空っぽだよ</h2><button class="btn" data-room-view="import">导入第一份音频</button></section>`:''}
   <details class="personal-import" ${audioFromMusic&&musicView==='playing'&&!personalItems.length?'hidden':''} ${!personalItems.length||personalDraft||personalRequest||personalImporting?'open':musicView==='import'?'open':''}>
     <summary>${icon('plus',17)} 导入音频与字幕</summary>
     ${pendingAudio?'<div class="import-cover-preview">'+albumSleeve({title:pendingAudio.name})+'<strong>'+esc(pendingAudio.name)+'</strong></div>':''}
     <div class="personal-import-fields">
       <div><label for="personal-language">字幕语言</label><select id="personal-language">
         <option value="ja" ${(personalDraft?.lang||state.lang)==='ja'?'selected':''}>日语</option>
         <option value="en" ${(personalDraft?.lang||state.lang)==='en'?'selected':''}>英语</option>
       </select></div>
       <div class="personal-import-actions">
         <button class="btn" data-action="personal-file" data-value="audio" ${personalRequest||personalImporting?'disabled':''}>① ${pendingAudio?esc(pendingAudio.name):'选择音频'}</button>
         <button class="btn secondary" data-action="personal-file" data-value="subtitle" ${personalRequest||personalImporting?'disabled':''}>② ${personalDraft?'更换字幕':'选择字幕（可跳过）'}</button>
         ${pendingAudio?'<button class="btn" data-import-finish>完成导入</button>':''}
       </div>
     </div>
     <p class="sub">${personalDraft?`${esc(personalDraft.name)} · ${personalDraft.cues.length} 句`:'字幕支持 SRT、WebVTT、ASS 和 SSA。'}</p>
     <p class="sub">请保留原音频文件。</p>
     <input id="personal-subtitle-file" type="file" accept=".srt,.vtt,.ass,.ssa" hidden>
     <input id="personal-audio-file" type="file" accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac" hidden>
   </details>
   <p id="personal-import-status" class="status" role="status">${esc(personalMessage)}</p>
   <section class="personal-materials" aria-label="已导入材料">
     ${personalItems.map(material=>`<div class="personal-material">
       <button data-action="personal-open" data-value="${esc(material.id)}" class="personal-open">
         ${icon('headphones',22)}<span><strong>${esc(material.title)}</strong>
         <small>${material.lang==='ja'?'日语':'英语'} · ${material.cues.length} 句${material.needsAudio?' · 待关联音频':''}${material.position>0?' · 续听 '+personalClock(material.position):''}</small></span>${icon('arrow',17)}
       </button>
       <button class="icon-btn" data-action="personal-remove" data-value="${esc(material.id)}" aria-label="移除 ${esc(material.title)}">${icon('close',18)}</button>
     </div>`).join('')}
   </section>
 </div>`;
 $('#personal-language').onchange=event=>{if(personalDraft)personalDraft.lang=event.target.value;};
 for(const kind of ['audio','subtitle'])$('#personal-'+kind+'-file').onchange=event=>{
   const file=event.target.files[0];if(file)receiveBrowserPersonal(kind,file,$('#personal-language').value);
 };
}

function renderPersonalPlayer(){
 const session=personalSession;
 const {material}=session;
 session.lastWords=null;
 $('#main').innerHTML=`<div class="personal-listening ${audioFromMusic?'music-room':''}">
   <button class="small-link" data-action="personal-back">${icon('back',18)} 我的听力材料</button>
   <h1 class="page-title">${esc(material.title)}</h1>
   <div class="personal-layout" data-mode="${session.mode||'sentence'}" data-lyrics-open="${!!session.lyricsOpen}">
     <section class="personal-player" style="--sleeve-hue:${materialHue(material.title)}" aria-label="播放与校时">
       ${albumSleeve(material)}<p class="kana">NOW PLAYING · ${material.lang==='ja'?'日语':'英语'} · ${material.cues.length} 句</p><div class="room-tabs">${Object.entries({sentence:'逐句暂停',shadow:'跟读',blind:'盲听',marked:'只听收藏'}).map(([k,v])=>`<button data-music-mode="${k}" aria-pressed="${(session.mode||'sentence')===k}">${v}</button>`).join('')}</div><div class="personal-current" lang="${material.lang}"></div><button class="small-link lyrics-handle" data-music-control="lyrics" aria-expanded="${!!session.lyricsOpen}" aria-controls="personal-lyrics">完整字幕 ${icon('arrow',15)}</button>
       <div class="personal-transport">
         <button class="btn" data-action="personal-play">播放</button>
         <button class="btn secondary" data-action="personal-mark" aria-pressed="false">收藏本句</button>
         <button class="small-link" data-action="tape-mine-listening">收进磁带词卡</button>
       </div>
       <div class="room-tabs">${[[-1,'上一句'],[0,'重播本句'],[1,'下一句']].map(([v,n])=>`<button data-jump-cue="${v}">${n}</button>`).join('')}</div>${musicWaveControls(session)}
       <p id="personal-play-status" class="status" role="status"></p>
       <div class="audio-recovery" hidden><button class="small-link" data-action="personal-retry">重试打开音频</button><button class="small-link" data-relink-tape="${esc(material.id)}">重新关联音频</button></div>
       <details class="personal-timing"><summary>字幕校时</summary>
         <div class="personal-adjust">
           <button class="btn secondary" data-action="personal-adjust" data-value="-250" aria-label="字幕提前 0.25 秒">−0.25 秒</button>
           <input id="personal-offset" type="number" inputmode="decimal" min="-300" max="300" step="0.01" aria-label="字幕偏移秒数" value="${(material.offset/1000).toFixed(2)}">
           <button class="btn secondary" data-action="personal-adjust" data-value="250" aria-label="字幕延后 0.25 秒">+0.25 秒</button>
           <button class="small-link" data-action="personal-adjust" data-value="0">恢复原时间</button>
         </div>
         <p class="sub">正值让字幕延后，负值让字幕提前。</p>
       </details>
     </section>
     <section class="personal-subtitles" id="personal-lyrics" aria-labelledby="personal-subtitle-title">
       <div class="personal-subtitle-head"><h2 id="personal-subtitle-title">字幕</h2>
         <button class="small-link" data-action="personal-marked" aria-pressed="${session.onlyMarked}">只看收藏</button>
       </div>
       ${musicLearningControls(session)}<p class="sub">点一句，播放对应片段。</p>
       ${!material.cues.length?`<p>导入字幕后可逐句练习。</p><button class="small-link" data-add-subtitle="${esc(material.id)}">添加字幕</button>`:''}<div id="personal-cue-list">${personalCueList(session)}</div>
     </section>
  ${audioFromMusic?'<section class="player-shelf"><h2>テープ棚</h2>'+personalShelf((personalItems||[]).slice(0,3))+'</section>':''}
   </div>
 </div>`;
 bindMusicWave(session);bindMusicRate(session);bindPhoneLyrics(session);
 const slider=$('#personal-position');
 slider.oninput=()=>{
   session.scrubbing=true;
   $('#personal-clock').textContent=personalClock(Number(slider.value))+' / '+personalClock(session.duration);
 };
 slider.onchange=()=>{
   session.scrubbing=false;
   session.requested=null;
   seekPersonal(session.b!=null?session.a:Number(slider.value),session.b??null,session.playing);
 };
 slider.onpointercancel=()=>{session.scrubbing=false;paintPersonalPlayer();};
 $('#personal-offset').onchange=event=>{
   const seconds=event.target.valueAsNumber;
   setPersonalOffset(session,Number.isFinite(seconds)?Math.round(seconds*1000):material.offset);
 };
 paintPersonalPlayer();
}

function findPersonalCue(cues,time){
 let left=0,right=cues.length;
 while(left<right){
   const middle=(left+right)>>1;
   if(cues[middle].start<=time)left=middle+1;else right=middle;
 }
 for(let index=left-1;index>=0;index--){
   if(cues[index].end>time)return index;
 }
 return -1;
}

function paintPersonalPlayer(){
 const session=personalSession;
 if(!session||route!==personalRoute||!$('#personal-position'))return;
 const {material}=session;
 const index=session.requested??findPersonalCue(material.cues,session.position-material.offset);
 const cue=material.cues[index];
 const caption=cue?.text||(material.cues.length
   ?localeText('点一句字幕开始练习。','Select a subtitle to practise.','字幕を選択して練習を開始します。')
   :localeText('这份材料还没有字幕。','This material has no subtitles yet.','この教材にはまだ字幕がありません。'));
 const current=$('.personal-current');
 if(current.textContent!==caption){
   current.textContent=caption;
   current.lang=cue?material.lang:interfaceLang();
 }
 const deck=$('.personal-player');
 deck.classList.toggle('disc-playing',session.playing);
 const disc=deck.querySelector('.vinyl');
 if(!session.vinyl||session.vinyl.effect.target!==disc){
  session.vinyl?.cancel();
  session.vinyl=disc.animate([{transform:'rotate(0deg)'},{transform:'rotate(360deg)'}],{duration:8000,iterations:Infinity});
  session.vinyl.pause();
  session.animating=false;
 }
 const animate=!matchMedia('(prefers-reduced-motion:reduce)').matches&&!document.body.classList.contains('reduce-transparency');
 const spinning=animate&&session.playing;
 if(session.animating!==spinning){
   session.animating=spinning;
   cancelAnimationFrame(session.coast);
   if(spinning){session.vinyl.updatePlaybackRate(1);session.vinyl.play();}
   else if(animate&&session.vinyl.playState==='running'){
     const started=performance.now();
     const slow=now=>{
       const rate=Math.max(0,1-(now-started)/600);
       if(rate){session.vinyl.updatePlaybackRate(rate);session.coast=requestAnimationFrame(slow);}
       else session.vinyl.pause();
     };
     session.coast=requestAnimationFrame(slow);
   }else session.vinyl.pause();
 }
 const player=$('[data-action=personal-play]');
 player.textContent=session.playing?'暂停':'播放音频';
 player.disabled=!session.ready;
 const slider=$('#personal-position');
 slider.max=session.duration||1;
 slider.disabled=!session.ready;
 if(!session.scrubbing){
   slider.value=session.position;
   $('#personal-clock').textContent=personalClock(session.position)+' / '+personalClock(session.duration);
 }
 deck.classList.toggle('audio-unavailable',!!session.error);
 const status=session.error||(session.ready?'':'正在打开音频…');
 if($('#personal-play-status').textContent!==status)$('#personal-play-status').textContent=status;
 $('.audio-recovery').hidden=!session.error;
 const marked=material.marked.includes(index);
 const mark=$('[data-action=personal-mark]');
 mark.disabled=index<0;
 const mine=$('[data-action=tape-mine-listening]');
 if(mine)mine.disabled=!cue;
 mark.textContent=marked?'已收藏':'收藏本句';
 mark.setAttribute('aria-pressed',String(marked));
 const list=$('#personal-cue-list');
 const active=list.querySelector('[aria-current]');
 if(active?.dataset.value!==String(index)){
   active?.removeAttribute('aria-current');
   const next=list.querySelector(`[data-value="${index}"]`);
   if(active)active.classList.toggle('heard',Number(active.dataset.value)<index);
   if(next){
     next.setAttribute('aria-current','true');
     if(session.playing&&list.scrollHeight>list.clientHeight){
       const delta=next.getBoundingClientRect().top-list.getBoundingClientRect().top;
       if(delta<0||delta+next.offsetHeight>list.clientHeight)list.scrollTop+=delta-list.clientHeight/3;
     }
   }
 }
 session.current=index;
 musicTimeline(session);
 if(!session.scrubbing&&cue)$('#personal-clock').textContent=personalClock(session.position)+' · 第 '+(index+1)+' / '+material.cues.length+' 句 · '+personalClock(session.duration);
}

function rememberPersonal(session=personalSession){
 if(!session)return;
 session.material.position=session.position;
 writePersonal(session.material).catch(()=>toast('未能保存这次听力的位置。'));
}

function receivePersonalPlayback(result){
 const session=personalSession;
 if(!session||session.token!==result.token)return;
 const wasPlaying=session.playing;
 if(result.status==='error'){
   session.error=result.error;
   session.playing=session.ready=false;
 }else{
   session.ready=true;
   session.duration=session.material.duration=result.duration;
   session.position=result.position;
   session.playing=result.status==='playing';
   if(result.status==='segmentEnd'||result.status==='ended'){
     if(session.b!=null){seekPersonal(session.a,session.b,true);return;}
     if(session.mode==='marked'){
       const next=session.material.marked.filter(i=>i>session.requested).sort((a,b)=>a-b)[0];
       if(next!=null){playPersonalCue(next);return;}
     }
     if(result.status==='ended')session.material.completed=true;
   }
   if(result.status==='ready'&&session.tapePosition){
     const target=session.tapePosition;
     delete session.tapePosition;
     seekPersonal(target.startMs,target.endMs,false);
     return;
   }
   if(result.status==='ready'&&session.initialCue!=null){
     const index=session.initialCue;delete session.initialCue;playPersonalCue(index);return;
   }
   if(result.status==='ready'&&session.material.position>0){
     seekPersonal(Math.min(session.material.position,session.duration),null,false);
     return;
   }
   if(['paused','ended','segmentEnd'].includes(result.status))rememberPersonal(session);
 }
 if(session.playing!==wasPlaying)syncStudyClock();
 musicMini();paintPersonalPlayer();
}

function openPersonalPlayer(material){
 const session={material,token:'personal-'+(++personalSerial),ready:false,playing:false,position:0,
   duration:0,current:-1,requested:null,stop:null,onlyMarked:false,error:''};
 personalSession=session;
 renderPersonalPlayer();
 if(usesAndroidPersonal()){
   Android.openPersonalAudio(material.audioId||material.id,session.token);
   return;
 }
 const player=new Audio();
 if(!material.blob){receivePersonalPlayback({token:session.token,status:'error',error:'音频需要重新关联。'});return;}
 const url=URL.createObjectURL(material.blob);
 session.audio=player;
 session.url=url;
 const state=status=>receivePersonalPlayback({token:session.token,status,
   duration:Math.round(player.duration*1000),position:Math.round(player.currentTime*1000)});
 player.addEventListener('loadedmetadata',()=>{
   if(Number.isFinite(player.duration)&&player.duration>0)state('ready');
   else receivePersonalPlayback({token:session.token,status:'error',error:'音频没有可用的时长。'});
 });
 player.addEventListener('timeupdate',()=>{
   if(!player.paused&&session.stop!==null&&player.currentTime*1000>=session.stop){session.stop=null;player.pause();state('segmentEnd');return;}
   if(!player.paused)state('playing');
 });
 player.addEventListener('playing',()=>state('playing'));
 player.addEventListener('pause',()=>{if(player.paused)state('paused');});
 player.addEventListener('ended',()=>state('ended'));
 player.addEventListener('error',()=>receivePersonalPlayback({token:session.token,status:'error',error:'无法播放这份音频。'}));
 player.src=url;
}

function seekPersonal(position,stop,play){
 const session=personalSession;
 if(!session?.ready)return;
 session.position=Math.max(0,Math.min(Math.round(position),session.duration));
 session.stop=stop;
 if(usesAndroidPersonal()){
   Android.seekPersonalAudio(session.token,session.position,stop??-1,play);
 }else{
   session.audio.pause();
   session.audio.currentTime=session.position/1000;
   if(play)session.audio.play().catch(()=>receivePersonalPlayback({token:session.token,status:'error',error:'无法开始播放。'}));
   else rememberPersonal();
 }
 paintPersonalPlayer();
}

function pausePersonal(){
 const session=personalSession;
 if(!session?.ready)return;
 if(usesAndroidPersonal())Android.pausePersonalAudio();
 else session.audio.pause();
}

function setPersonalOffset(session,offset){
 pausePersonal();
 session.requested=null;
 session.material.offset=Math.max(-300000,Math.min(300000,offset));
 $('#personal-offset').value=(session.material.offset/1000).toFixed(2);
 $('#personal-cue-list').innerHTML=personalCueList(session);
 rememberPersonal();
 paintPersonalPlayer();
}

function closePersonalPlayer(){
 const session=personalSession;
 if(!session)return;
 if(session.ready)rememberPersonal(session);
 cancelAnimationFrame(session.coast);session.vinyl?.cancel();stopMusicShadow(session);personalSession=null;musicMini();
 if(usesAndroidPersonal())Android.releasePersonalAudio();
 else if(session.audio){
   session.audio.pause();
   session.audio.removeAttribute('src');
   session.audio.load();
   URL.revokeObjectURL(session.url);
 }
}

function backPersonalListening(){
 if(personalSession){closePersonalPlayer();if(audioFromMusic)musicView='shelf';renderPersonalListening();syncRoomNavigation();}
 else nav(audioFromMusic?(recordsAvailable()?'music':'home'):'listen');
}

function leavePersonalListening(next){
 if(route===personalRoute&&next!==personalRoute){
   discardPendingAudio();personalDraft=null;
   personalRequest=null;
   personalRelink=subtitleTarget=null;
   stopMusicShadow(personalSession);
   if(audioFromMusic&&personalSession?.playing)personalSession.mini=true;else closePersonalPlayer();
 }
}

async function addPersonalAudio(audio,draft){
 const relink=personalRelink;
 personalRelink=null;
 if(!draft&&!relink){
   discardPendingAudio();pendingAudio=audio;renderPersonalListening();
   return;
 }
 if(pendingAudio&&pendingAudio.id!==audio.id)discardPendingAudio();
 personalImporting=true;
 personalMessage='正在保存材料…';
 renderPersonalListening();
 const material=relink?{...relink,name:audio.name,audioId:audio.id,blob:audio.blob,wave:audio.wave||null,needsAudio:false}:
   {...audio,title:audio.name.replace(/\.[^.]+$/,'').slice(0,120)||'个人音频',
   lang:draft.lang,cues:draft.cues,position:0,offset:0,marked:[],created:Date.now()};
 try{
   if(audio.blob)material.wave=await sampleWave(audio.blob).catch(()=>null);
   if(relink&&personalSession?.material.id===relink.id){closePersonalPlayer();material.position=relink.position;}
   await writePersonal(material);
   if(relink){
     if(usesAndroidPersonal()&&!relink.needsAudio)Android.forgetPersonalAudio(relink.audioId||relink.id);
     personalItems=personalItems.map(item=>item.id===material.id?material:item);
     personalMessage='已重新关联音频。';
   }else{
     if(audioFromMusic)closePersonalPlayer();personalItems.unshift(material);musicView='playing';syncRoomNavigation();
     personalDraft=null;
     personalMessage='已导入 '+draft.cues.length+' 句字幕。';
   }
 }catch{
   if(usesAndroidPersonal())Android.forgetPersonalAudio(audio.id);
   personalMessage='材料保存失败，请检查设备存储再试。';
 }finally{
   personalImporting=false;
   if(route===personalRoute)renderPersonalListening();
 }
}

async function usePersonalSubtitles(name,text,lang){
 const target=subtitleTarget;subtitleTarget=null;
 try{
   const cues=parseStudySubtitles(text);
   if(cues.length>4000)throw Error('听力材料最多支持 4,000 句字幕。');
   if(target){
     const next={...target,cues,marked:[]};
     await writePersonal(next);
     Object.assign(target,next);
     if(personalSession?.material===target){personalSession.requested=null;personalSession.current=-1;}
     toast('已保存 '+cues.length+' 句字幕。');
   }else personalDraft={name,cues,lang};
   personalMessage='';
 }catch(error){personalMessage=error.message;}
 if(route===personalRoute)renderPersonalListening();
}

async function receiveBrowserPersonal(kind,file,lang){
 if(kind==='audio'){
   if(file.size>100*1024*1024){personalRelink=null;personalMessage='浏览器音频超过 100 MB，请选择较小的文件。';return renderPersonalListening();}
   return addPersonalAudio({id:crypto.randomUUID(),name:file.name,blob:file},personalDraft);
 }
 if(file.size>1024*1024){personalMessage='字幕超过 1 MB。';return renderPersonalListening();}
 try{
   const bytes=new Uint8Array(await file.arrayBuffer());
   const encoding=bytes[0]===255&&bytes[1]===254?'utf-16le':bytes[0]===254&&bytes[1]===255?'utf-16be':'utf-8';
   usePersonalSubtitles(file.name,new TextDecoder(encoding).decode(bytes),lang);
 }catch{
   personalMessage='无法读取选中的字幕。';
   if(route===personalRoute)renderPersonalListening();
 }
}

function receivePersonalFile(result){
 const request=personalRequest;
 if(!request||result.token!==request.token){
   if(result.id&&usesAndroidPersonal())Android.forgetPersonalAudio(result.id);
   return;
 }
 personalRequest=null;
 if(result.error){personalRelink=subtitleTarget=null;personalMessage=result.error;return renderPersonalListening();}
 personalMessage='';
 if(result.kind==='audio'&&result.id)return addPersonalAudio({id:result.id,name:result.name,wave:Array.isArray(result.wave)?result.wave:null},personalDraft);
 if(result.kind==='subtitle'&&result.name)return usePersonalSubtitles(result.name,result.text,request.lang);
 personalRelink=subtitleTarget=null;
 renderPersonalListening();
}

function pickPersonalFile(kind){
 if(!usesAndroidPersonal()){
   const input=$('#personal-'+kind+'-file')||document.createElement('input');
   if(!input.isConnected){
     document.querySelector('[data-tape-picker]')?.remove();
     input.type='file';input.accept=kind==='audio'?'audio/*':'.srt,.vtt,.ass,.ssa';input.hidden=true;
     input.dataset.tapePicker=kind;
     input.onchange=()=>{if(input.files[0])receiveBrowserPersonal(kind,input.files[0],personalRelink?.lang||subtitleTarget?.lang||state.lang);input.remove();};
     input.addEventListener('cancel',()=>{personalRelink=subtitleTarget=null;input.remove();},{once:true});
     document.body.append(input);
   }
   return input.click();
 }
 personalRequest={token:'pick-personal-'+(++personalSerial),lang:$('#personal-language')?.value||personalRelink?.lang||subtitleTarget?.lang||state.lang};
 personalMessage='正在选择文件…';
 renderPersonalListening();
 Android.pickPersonalFile(personalRequest.token,kind);
}

document.addEventListener('click',event=>{
 const button=event.target.closest('[data-action^="personal-"]');
 if(!button||button.disabled||route!==personalRoute)return;
 const {action,value}=button.dataset;
 const session=personalSession;
 if(action==='personal-back')return backPersonalListening();
 if(action==='personal-file'){
   personalRelink=subtitleTarget=null;
   return pickPersonalFile(value);
 }
 if(action==='personal-open'){
   const material=personalItems.find(item=>item.id===value);
   if(material?.needsAudio){
     if(personalRequest||personalImporting)return;
     return confirmDialog('重新关联音频？','请选择原来的音频文件。已恢复的字幕、收藏和播放位置会保留。',()=>{
       personalRelink=material;
       pickPersonalFile('audio');
     });
   }
   if(material){closePersonalPlayer();musicView='playing';openPersonalPlayer(material);syncRoomNavigation();}
   return;
 }
 if(action==='personal-remove'){
   const material=personalItems.find(item=>item.id===value);
   if(!material)return;
   return confirmDialog('移除这份听力材料？','此材料的字幕、收藏和进度会一并移除，原音频文件会保留。',async()=>{
     try{
       if(personalSession?.material.id===material.id)closePersonalPlayer();
       await writePersonal(material,true);
       personalItems=personalItems.filter(item=>item!==material);
       if(usesAndroidPersonal()&&!material.needsAudio)Android.forgetPersonalAudio(material.audioId||material.id);
       if(route===personalRoute)renderPersonalListening();
     }catch{toast('未能移除这份材料。');}
   });
 }
 if(!session)return;
 const {material}=session;
 if(action==='personal-retry'){
   closePersonalPlayer();
   return openPersonalPlayer(material);
 }
 if(action==='personal-play'){
   if(session.playing)return pausePersonal();
   session.requested=null;
   if(session.b!=null)return seekPersonal(session.a,session.b,true);
   if(material.cues.length){
     let i=Math.max(0,findPersonalCue(material.cues,session.position-material.offset));
     if(session.mode==='marked'){i=material.marked.find(n=>n>=i)??material.marked[0];if(i==null)return toast('先收藏一句字幕。');}
     if(session.mode!=='blind')return playPersonalCue(i);
   }
   return seekPersonal(session.position>=session.duration?0:session.position,null,true);
 }
 if(action==='personal-cue'){
   if(!session.ready)return toast('请等音频打开后再选句。');
   const index=Number(value),cue=material.cues[index];
   const start=Math.max(0,cue.start+material.offset),end=Math.min(session.duration,cue.end+material.offset);
   if(end<=start)return toast('这句超出音频范围，请调整字幕时间。');
   session.requested=index;
   return seekPersonal(start,end,true);
 }
 if(action==='personal-adjust')return setPersonalOffset(session,value==='0'?0:material.offset+Number(value));
 if(action==='personal-mark'){
   const index=session.current;
   material.marked=material.marked.includes(index)?material.marked.filter(item=>item!==index):[...material.marked,index];
   $('#personal-cue-list').innerHTML=personalCueList(session);
   rememberPersonal();return renderPersonalPlayer();
 }
 if(action==='personal-marked'){
   session.onlyMarked=!session.onlyMarked;
   button.setAttribute('aria-pressed',String(session.onlyMarked));
   $('#personal-cue-list').innerHTML=personalCueList(session);
 }
 paintPersonalPlayer();
});

document.addEventListener('visibilitychange',()=>{if(document.hidden)pausePersonal();});
