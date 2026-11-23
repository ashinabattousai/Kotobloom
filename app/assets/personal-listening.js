'use strict';

let personalDb,personalItems=null,personalSession=null,personalDraft=null,personalRequest=null;
let personalSerial=0,personalImporting=false,personalMessage='',personalRelink=null;
const personalRoute='personal-listening';
const usesAndroidPersonal=()=>typeof Android!=='undefined'&&typeof Android.pickPersonalFile==='function';

function personalDatabase(){
 if(!personalDb)personalDb=new Promise((resolve,reject)=>{
   const request=indexedDB.open('kotobloom.personal-listening',2);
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

function renderPersonalListening(){
 if(personalSession)return renderPersonalPlayer();
 if(personalItems===null){
   $('#main').innerHTML='<h1 class="page-title">我的听力材料</h1><p class="sub" role="status">正在读取本机材料…</p>';
   personalRecords().then(items=>{personalItems=items;}).catch(()=>{
     personalItems=[];personalMessage='暂时无法读取本机材料。';
   }).finally(()=>{if(route===personalRoute&&!personalSession)renderPersonalListening();});
   return;
 }
 $('#main').innerHTML=`<div class="personal-listening">
   ${audioFromMusic?'':`<button class="small-link" data-action="personal-back">${icon('back',18)} 练习</button>`}
   <h1 class="page-title">${audioFromMusic?'音乐与听力':'我的听力材料'}</h1>
   <details class="personal-import" ${!personalItems.length||personalDraft||personalRequest||personalImporting?'open':''}>
     <summary>${icon('plus',17)} 导入音频与字幕</summary>
     <div class="personal-import-fields">
       <div><label for="personal-language">字幕语言</label><select id="personal-language">
         <option value="ja" ${(personalDraft?.lang||state.lang)==='ja'?'selected':''}>日语</option>
         <option value="en" ${(personalDraft?.lang||state.lang)==='en'?'selected':''}>英语</option>
       </select></div>
       <div class="personal-import-actions">
         <button class="btn secondary" data-action="personal-file" data-value="subtitle" ${personalRequest||personalImporting?'disabled':''}>
           ${personalDraft?'更换字幕':'选择字幕'}</button>
         <button class="btn" data-action="personal-file" data-value="audio" ${!personalDraft||personalRequest||personalImporting?'disabled':''}>选择音频并导入</button>
       </div>
     </div>
     <p class="sub">${personalDraft?`${esc(personalDraft.name)} · ${personalDraft.cues.length} 句`:'先选字幕（SRT 或 VTT）。'}</p>
     <p class="sub">请保留原音频文件。</p>
     <input id="personal-subtitle-file" type="file" accept=".srt,.vtt" hidden>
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
 $('#main').innerHTML=`<div class="personal-listening">
   <button class="small-link" data-action="personal-back">${icon('back',18)} 我的听力材料</button>
   <h1 class="page-title">${esc(material.title)}</h1>
   <div class="personal-layout">
     <section class="personal-player" aria-label="播放与校时">
       <div class="personal-current" lang="${material.lang}"></div>
       <div class="personal-transport">
         <button class="btn" data-action="personal-play">播放</button>
         <button class="btn secondary" data-action="personal-mark" aria-pressed="false">收藏本句</button>
       </div>
       <label for="personal-position">音频进度 <output id="personal-clock"></output></label>
       <input type="range" id="personal-position" min="0" step="10" value="0">
       <p id="personal-play-status" class="status" role="status"></p>
       <button class="small-link" data-action="personal-retry" hidden>重试打开音频</button>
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
     <section class="personal-subtitles" aria-labelledby="personal-subtitle-title">
       <div class="personal-subtitle-head"><h2 id="personal-subtitle-title">字幕</h2>
         <button class="small-link" data-action="personal-marked" aria-pressed="${session.onlyMarked}">只看收藏</button>
       </div>
       <p class="sub">点一句，播放对应片段。</p>
       <div id="personal-cue-list">${personalCueList(session)}</div>
     </section>
   </div>
 </div>`;
 const slider=$('#personal-position');
 slider.oninput=()=>{
   session.scrubbing=true;
   $('#personal-clock').textContent=personalClock(Number(slider.value))+' / '+personalClock(session.duration);
 };
 slider.onchange=()=>{
   session.scrubbing=false;
   session.requested=null;
   seekPersonal(Number(slider.value),null,session.playing);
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
 const caption=cue?.text||'点一句字幕开始练习。';
 const current=$('.personal-current');
 if(current.textContent!==caption){
   current.textContent=caption;
   current.lang=cue?material.lang:'zh-CN';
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
 const status=session.error||(session.ready?'':'正在打开音频…');
 if($('#personal-play-status').textContent!==status)$('#personal-play-status').textContent=status;
 $('[data-action=personal-retry]').hidden=!session.error;
 const marked=material.marked.includes(index);
 const mark=$('[data-action=personal-mark]');
 mark.disabled=index<0;
 mark.textContent=marked?'已收藏':'收藏本句';
 mark.setAttribute('aria-pressed',String(marked));
 const list=$('#personal-cue-list');
 const active=list.querySelector('[aria-current]');
 if(active?.dataset.value!==String(index)){
   active?.removeAttribute('aria-current');
   const next=list.querySelector(`[data-value="${index}"]`);
   if(next){
     next.setAttribute('aria-current','true');
     if(session.playing&&list.scrollHeight>list.clientHeight){
       const delta=next.getBoundingClientRect().top-list.getBoundingClientRect().top;
       if(delta<0||delta+next.offsetHeight>list.clientHeight)list.scrollTop+=delta-8;
     }
   }
 }
 session.current=index;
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
   session.duration=result.duration;
   session.position=result.position;
   session.playing=result.status==='playing';
   if(result.status==='ready'&&session.material.position>0){
     seekPersonal(Math.min(session.material.position,session.duration),null,false);
     return;
   }
   if(result.status==='paused'||result.status==='ended')rememberPersonal(session);
 }
 if(session.playing!==wasPlaying)syncStudyClock();
 paintPersonalPlayer();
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
   if(!player.paused&&session.stop!==null&&player.currentTime*1000>=session.stop)player.pause();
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
 personalSession=null;
 if(usesAndroidPersonal())Android.releasePersonalAudio();
 else if(session.audio){
   session.audio.pause();
   session.audio.removeAttribute('src');
   session.audio.load();
   URL.revokeObjectURL(session.url);
 }
}

function backPersonalListening(){
 if(personalSession){closePersonalPlayer();renderPersonalListening();}
 else nav(audioFromMusic?'home':'listen');
}

function leavePersonalListening(next){
 if(route===personalRoute&&next!==personalRoute){
   personalRequest=null;
   personalRelink=null;
   closePersonalPlayer();
 }
}

async function addPersonalAudio(audio,draft){
 const relink=personalRelink;
 personalRelink=null;
 if(!draft&&!relink){
   if(usesAndroidPersonal()&&audio.id)Android.forgetPersonalAudio(audio.id);
   return;
 }
 personalImporting=true;
 personalMessage='正在保存材料…';
 renderPersonalListening();
 const material=relink?{...relink,name:audio.name,audioId:audio.id,blob:audio.blob,needsAudio:false}:
   {...audio,title:audio.name.replace(/\.[^.]+$/,'').slice(0,120)||'个人音频',
   lang:draft.lang,cues:draft.cues,position:0,offset:0,marked:[],created:Date.now()};
 try{
   await writePersonal(material);
   if(relink){
     personalItems=personalItems.map(item=>item.id===material.id?material:item);
     personalMessage='已重新关联音频。';
   }else{
     personalItems.unshift(material);
     personalDraft=null;
     personalMessage='已导入 '+draft.cues.length+' 句字幕。';
   }
 }catch{
   if(usesAndroidPersonal())Android.forgetPersonalAudio(audio.id);
   personalMessage='材料保存失败，请检查设备存储再试。';
 }finally{
   personalImporting=false;
   if(route===personalRoute&&!personalSession)renderPersonalListening();
 }
}

function usePersonalSubtitles(name,text,lang){
 try{
   personalDraft={name,cues:parseStudySubtitles(text),lang};
   personalMessage='';
 }catch(error){personalMessage=error.message;}
 if(route===personalRoute&&!personalSession)renderPersonalListening();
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
 if(result.error){personalRelink=null;personalMessage=result.error;return renderPersonalListening();}
 personalMessage='';
 if(result.kind==='audio'&&result.id)return addPersonalAudio({id:result.id,name:result.name},personalDraft);
 if(result.kind==='subtitle'&&result.name)return usePersonalSubtitles(result.name,result.text,request.lang);
 personalRelink=null;
 renderPersonalListening();
}

function pickPersonalFile(kind){
 if(!usesAndroidPersonal())return $('#personal-'+kind+'-file').click();
 personalRequest={token:'pick-personal-'+(++personalSerial),lang:$('#personal-language').value};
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
   personalRelink=null;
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
   if(material)openPersonalPlayer(material);
   return;
 }
 if(action==='personal-remove'){
   const material=personalItems.find(item=>item.id===value);
   if(!material)return;
   return confirmDialog('移除这份听力材料？','此材料的字幕、收藏和进度会一并移除，原音频文件会保留。',async()=>{
     try{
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
   rememberPersonal();
 }
 if(action==='personal-marked'){
   session.onlyMarked=!session.onlyMarked;
   button.setAttribute('aria-pressed',String(session.onlyMarked));
   $('#personal-cue-list').innerHTML=personalCueList(session);
 }
 paintPersonalPlayer();
});

document.addEventListener('visibilitychange',()=>{if(document.hidden)pausePersonal();});
