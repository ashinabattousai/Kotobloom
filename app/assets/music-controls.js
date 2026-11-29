'use strict';

function musicWaveControls(s){
 const pins=s.material.marked.map(i=>'<button class="cue-pin" data-cue-pin="'+i+'" aria-label="收藏句 '+(i+1)+'"></button>').join('');
 return '<div class="wave-lane">'+waveDisplay(s.material)+'<i class="loop-region" hidden></i><div class="cue-pins">'+pins+'</div><input aria-label="音频进度" type="range" id="personal-position" min="0" step="10" value="0"></div><output id="personal-clock"></output><div class="room-tabs"><button data-music-control="a">设 A 点</button><button data-music-control="b">设 B 点</button><button data-music-control="clear">清除循环</button><button data-music-control="speed">'+(s.rate||1)+'×</button></div>';
}
function musicLearningControls(s){
 return '<div class="room-tabs"><button data-music-control="ruby" aria-pressed="'+!!s.ruby+'">振假名</button><button data-music-control="translation" aria-pressed="'+!!s.translation+'">译文</button><button data-music-control="words">本句查词</button></div><div class="music-words"></div>'+(s.mode==='shadow'?'<div class="shadow-compare"><button class="btn" data-music-control="record">录制本句</button><button data-music-control="take" hidden>听我的录音</button><output role="status"></output></div>':'');
}
let musicDictionary;
async function showMusicWords(s,index){
 const target=document.querySelector('.music-words'), cue=s.material.cues[index];
 if(!target)return;
 if(!cue){target.replaceChildren();return;}
 try{await loadStudyVocabulary();}
 catch{
  if(target.isConnected&&s===personalSession&&s.current===index)target.textContent='词库读取失败，请重试。';
  return;
 }
 if(!target.isConnected||s!==personalSession||s.current!==index)return;
 if(!musicDictionary){
  musicDictionary=new Map();
  for(const w of studyWordMap.values())musicDictionary.set(w.lang+'|'+lookupNorm(w.word),w);
 }
 const segments=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter(s.material.lang,{granularity:'word'}).segment(cue.text)].map(v=>v.segment):cue.text.split(/(\s+)/);
 target.innerHTML=segments.map(token=>{
  const w=musicDictionary.get(s.material.lang+'|'+lookupNorm(token));
  if(!w)return esc(token);
  const label=s.ruby&&w.reading&&s.material.lang==='ja'?'<ruby>'+esc(token)+'<rt>'+esc(w.reading)+'</rt></ruby>':esc(token);
  return '<button data-action="word-detail" data-value="'+esc(w.id)+'">'+label+'</button>';
 }).join('')+(s.translation&&state.showChinese?'<p>'+esc(cue.translation||'该字幕未附译文')+'</p>':'');
}
function musicTimeline(s){
 const lane=document.querySelector('.wave-lane');
 if(!lane||!s.duration)return;
 lane.style.setProperty('--played',(s.position/s.duration*100)+'%');
 const region=lane.querySelector('.loop-region');
 region.hidden=s.b==null;
 if(!region.hidden){region.style.left=(100*s.a/s.duration)+'%';region.style.width=(100*(s.b-s.a)/s.duration)+'%';}
 for(const pin of lane.querySelectorAll('.cue-pin')){
  const cue=s.material.cues[Number(pin.dataset.cuePin)];
  pin.style.left=Math.min(99,Math.max(0,100*(cue.start+s.material.offset)/s.duration))+'%';
 }
 const cue=s.material.cues[s.current];
 if(cue){
  const progress=Math.max(0,Math.min(1,(s.position-s.material.offset-cue.start)/(cue.end-cue.start)));
  document.querySelector('.personal-current').style.setProperty('--fill',(100*progress)+'%');
 }
 if(s.words&&s.lastWords!==s.current){s.lastWords=s.current;showMusicWords(s,s.current).catch(()=>toast('无法读取本地词库。'));}
}
const musicRates=[0.6,0.8,1,1.2];
function setMusicRate(session,index){
 session.rate=musicRates[index];
 if(session.audio)session.audio.playbackRate=session.rate;
 else window.Android?.personalSpeed?.(session.token,session.rate);
 document.querySelector('[data-music-control="speed"]').textContent=session.rate+'×';
}
function bindMusicRate(session){
 const speed=document.querySelector('[data-music-control="speed"]');
 let hold;
 const cancel=()=>clearTimeout(hold);
 const show=()=>{
  if(!session.ready)return;
  cancel();
  dialog('<h2>播放倍速</h2><label for="music-rate">0.6× – 1.2×</label><input id="music-rate" type="range" min="0" max="3" step="1" value="'+musicRates.indexOf(session.rate||1)+'"><output id="music-rate-value">'+(session.rate||1)+'×</output>');
  document.querySelector('#music-rate').oninput=e=>{
   setMusicRate(session,e.target.valueAsNumber);
   document.querySelector('#music-rate-value').textContent=session.rate+'×';
  };
 };
 speed.onpointerdown=()=>{hold=setTimeout(show,550);};
 speed.onpointerup=speed.onpointercancel=speed.onpointerleave=cancel;
 speed.oncontextmenu=e=>{e.preventDefault();show();};
 speed.onkeydown=e=>{if(e.key==='ArrowDown'){e.preventDefault();show();}};
}
function togglePhoneLyrics(session,open){
 const layout=document.querySelector('.personal-layout');
 session.lyricsOpen=open;
 layout.dataset.lyricsOpen=String(open);
 layout.querySelector('.lyrics-handle').setAttribute('aria-expanded',String(open));
 if(open)layout.querySelector('.personal-subtitles').scrollIntoView({block:'nearest'});
}
function bindPhoneLyrics(session){
 const current=document.querySelector('.personal-current');
 let start=null;
 current.addEventListener('touchstart',e=>{start=e.touches[0].clientY;},{passive:true});
 current.addEventListener('touchend',e=>{
  if(start!=null&&start-e.changedTouches[0].clientY>35&&matchMedia('(max-width:560px)').matches)togglePhoneLyrics(session,true);
  start=null;
 },{passive:true});
}
function bindMusicWave(s){
 const slider=document.querySelector('#personal-position');
 let timer,start=null;
 const time=e=>Math.round(s.duration*Math.max(0,Math.min(1,(e.clientX-slider.getBoundingClientRect().left)/slider.clientWidth)));
 slider.addEventListener('pointerdown',e=>{
  const at=time(e);timer=setTimeout(()=>{start=at;s.a=at;s.b=null;toast('拖到 B 点后松开');},450);
 });
 slider.addEventListener('pointerup',e=>{
  clearTimeout(timer);
  if(start!=null){const at=time(e);if(Math.abs(at-start)>150){s.a=Math.min(at,start);s.b=Math.max(at,start);seekPersonal(s.a,s.b,true);}start=null;}
 });
 slider.addEventListener('pointercancel',()=>{clearTimeout(timer);start=null;});
}
function musicMini(){
 const el=document.querySelector('#music-mini'),s=personalSession;
 el.toggleAttribute('data-playing',!!s?.playing);
 el.hidden=route==='music'||!s?.mini||(route===personalRoute&&musicView==='playing')||!!document.querySelector('#modal[open]')||document.body.classList.contains('in-reader');
 if(el.hidden)return;
 const index=findPersonalCue(s.material.cues,s.position-s.material.offset);
 el.querySelector('.mini-art').classList.toggle('spinning',s.playing);
 el.querySelector('strong').textContent=Array.from(s.material.cues[index]?.text||s.material.title).slice(0,12).join('');
 el.querySelector('[data-mini=play]').textContent=s.playing?'暂停':'播放';
}
function stopMusicShadow(s){
 if(s?.takePending){window.Android?.cancelLessonTake?.();s.takePending=null;}
}
function musicRecording(result){
 const s=personalSession;
 if(!s||s.takePending!==result.token)return false;
 const box=document.querySelector('.shadow-compare');
 if(result.status==='started'){s.takeStart=performance.now();if(box)box.querySelector('.btn').textContent='完成录音';}
 else{
  s.takePending=null;
  if(result.status==='ready'){
   s.take=result.token;window.Android?.analyzeMusicTake?.(s.take);
   const duration=Math.max(1,performance.now()-s.takeStart);
   const ref=s.takeLength;
   s.takeMessage='示范 '+(ref/1000).toFixed(1)+' 秒 · 录音约 '+(duration/1000).toFixed(1)+' 秒 · 时长吻合 '+Math.round(100*Math.min(ref,duration)/Math.max(ref,duration))+'%';
  }else{s.takeMessage=result.error||'录音已中断';}
  if(box){box.querySelector('output').textContent=s.takeMessage;box.querySelector('.btn').textContent='录制本句';box.querySelector('[data-music-control=take]').hidden=!s.take;}
 }
 return true;
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-mini],[data-music-control],[data-cue-pin]'),s=personalSession;
 if(!b||!s)return;
 if(b.dataset.mini){
  if(b.dataset.mini==='return'){musicView='playing';nav('music-practice');}
  if(b.dataset.mini==='play'){if(s.playing)pausePersonal();else seekPersonal(s.position,s.b??s.stop,true);}
  if(b.dataset.mini==='next')playPersonalCue(Math.min(s.material.cues.length-1,Math.max(-1,findPersonalCue(s.material.cues,s.position-s.material.offset))+1));
  if(b.dataset.mini==='close')closePersonalPlayer();
  return;
 }
 if(b.hasAttribute('data-cue-pin'))return playPersonalCue(Number(b.dataset.cuePin));
 const control=b.dataset.musicControl;
 if(control==='lyrics')return togglePhoneLyrics(s,!s.lyricsOpen);
 if(['words','ruby','translation'].includes(control)){
  s.words=true;if(control!=='words'){s[control]=!s[control];b.setAttribute('aria-pressed',s[control]);}
  return showMusicWords(s,s.current).catch(()=>toast('无法读取本地词库。'));
 }
 if(!s.ready)return;
 if(control==='speed'){
  setMusicRate(s,(musicRates.indexOf(s.rate||1)+1)%musicRates.length);
 }
 if(control==='a'){s.a=s.position;s.b=null;toast('已设置 A 点');}
 if(control==='b'){if(s.a==null||s.position<=s.a)return toast('请在 A 点之后设置 B 点');s.b=s.position;seekPersonal(s.a,s.b,true);}
 if(control==='clear'){s.a=s.b=null;if(s.ready)seekPersonal(s.position,null,s.playing);}
 if(control==='record'){
  if(!window.Android?.startLessonTake)return toast('请在 Android 版录制跟读');
  if(s.takePending){Android.finishLessonTake(s.takePending);return;}
  const cue=s.material.cues[s.current];if(!cue)return toast('请先选择一句字幕');
  pausePersonal();s.takeCue=s.current;s.takeLength=cue.end-cue.start;s.takePending='take-'+String(Date.now()).slice(-12);Android.startLessonTake(s.takePending);
 }
 if(control==='take'&&s.take){pausePersonal();playRecording(s.take);}
 musicTimeline(s);
});

function receiveMusicTakeInfo(value){
 const s=personalSession;
 const box=document.querySelector('.shadow-compare');
 if(!s||s.take!==value.token||!box||!(value.duration>0))return;
 const cue=s.material.cues[s.takeCue];
 if(!cue)return;
 const ref=cue.end-cue.start,ms=value.duration,wave=s.material.wave;
 const reference=wave?.slice(Math.floor(200*Math.max(0,cue.start+s.material.offset)/s.duration),Math.ceil(200*Math.max(0,cue.end+s.material.offset)/s.duration));
 const bars=points=>points?.length?'<svg viewBox="0 0 '+points.length+' 30" preserveAspectRatio="none" aria-hidden="true">'+points.map((v,i)=>'<rect x="'+i+'" y="'+(15-v/17)+'" width=".8" height="'+Math.max(1,v/8.5)+'"/>').join('')+'</svg>':'';
 box.querySelector('output').innerHTML='<span>示范 '+(ref/1000).toFixed(1)+' 秒</span>'+bars(reference)+'<span>我的 '+(ms/1000).toFixed(1)+' 秒</span>'+bars(value.wave)+'<b>时长吻合 '+Math.round(100*Math.min(ref,ms)/Math.max(ref,ms))+'%</b>';
}
let musicCoverPick=null;
async function applyMusicCover(material,image){
 if(!image||!isCoverImage(image)||!personalItems?.includes(material))return;
 const old=material.cover;material.cover=image;
 try{await writePersonal(material);if(route===personalRoute)renderPersonalListening();}
 catch{material.cover=old;toast('封面保存失败。');}
}
function receiveMusicCover(result){
 if(!musicCoverPick||musicCoverPick.token!==result.token)return false;
 const material=musicCoverPick.material;musicCoverPick=null;
 if(result.error)toast(result.error);else applyMusicCover(material,result.image);
 return true;
}
document.addEventListener('click',event=>{
 const b=event.target.closest('[data-pick-sleeve],[data-relink-tape],[data-add-subtitle]');if(!b)return;
 const m=personalItems?.find(item=>item.id===(b.dataset.pickSleeve||b.dataset.relinkTape||b.dataset.addSubtitle));if(!m)return;
 if(b.hasAttribute('data-add-subtitle')){
  if(personalImporting||personalRequest)return;
  const launch=()=>{subtitleTarget=m;pickPersonalFile('subtitle');};
  if(m.marked.length)return confirmDialog('更换字幕？','收藏句的时间和索引来自旧字幕，更换后会清空此材料的收藏。',launch);
  return launch();
 }
 if(b.hasAttribute('data-relink-tape')){
  if(personalImporting||personalRequest)return;
  personalRelink=m;return pickPersonalFile('audio');
 }
 if(window.Android?.pickCover){const token='music-cover-'+(++personalSerial);musicCoverPick={token,material:m};Android.pickCover(token);return;}
 const input=document.createElement('input');input.type='file';input.accept='image/jpeg,image/png,image/webp';
 input.onchange=async()=>{if(input.files[0])try{await applyMusicCover(m,await localCoverImage(input.files[0]));}catch{toast('请选择 16 MB 以内的 JPEG、PNG 或 WebP 图片。');}};
 input.click();
});

function savedMusicCueId(material,index){
 const cue=material.cues[index];
 let hash=2166136261;
 for(const ch of cue.text)hash=Math.imul(hash^ch.codePointAt(0),16777619);
 return 'music-'+material.id.slice(0,60)+'-'+index+'-'+(hash>>>0).toString(36);
}
function resolveMusicReview(id){
 const suffix=id.match(/-(\d+)-[0-9a-z]+$/);
 if(!suffix)return null;
 const index=Number(suffix[1]);
 const material=personalItems?.find(m=>m.cues[index]&&savedMusicCueId(m,index)===id);
 if(!material)return null;
 const cue=material.cues[index];
 return {id,title:material.title+' · 第 '+(index+1)+' 句',lang:material.lang,
  word:cue.text,reference:state.showChinese?cue.translation:'',referenceLang:'zh-CN',musicSource:{material,index}};
}
function openMusicCue({material,index}){
 if(material.needsAudio){musicView='shelf';nav('music-practice');return toast('请先重新关联音频。');}
 closePersonalPlayer();
 musicView='playing';nav('music-practice');
 if(personalSession?.material!==material){closePersonalPlayer();openPersonalPlayer(material);}
 if(personalSession.ready)playPersonalCue(index);else personalSession.initialCue=index;
}
document.addEventListener('click',e=>{
 if(!e.target.closest('[data-music-review]')||route!==personalRoute)return;
 const previous=state.skillProgress.listen,next={...previous};
 for(const material of personalItems)for(const i of material.marked){
  const id=savedMusicCueId(material,i);
  next[id]??={due:Date.now(),step:0,reviews:0,attempts:0};
 }
 state.skillProgress.listen=next;
 if(!save()){state.skillProgress.listen=previous;return;}
 reviewSkill='listen';skillCardId='';skillAnswerVisible=false;
 returnRoutes['skill-review']='music';returnScrolls['skill-review']=0;
 nav('skill-review');
});
