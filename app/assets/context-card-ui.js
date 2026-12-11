'use strict';

let tapeView='all',tapeDraft=null,tapeSaving=false,tapeLibraryOpen=false;
let tapeMissingMedia=new Set();
let tapeClipDb,tapeBridgeSerial=0,tapePrune=Promise.resolve();
const tapePending=new Map();
const hasNativeTapeMedia=()=>typeof Android!=='undefined'&&typeof Android.captureCardAudio==='function';

function requestTapeMedia(method,...args){
 return new Promise((resolve,reject)=>{
  const token='tape-'+(++tapeBridgeSerial);
  const finish=value=>{
   clearTimeout(timer);tapePending.delete(token);
   if(value.error)reject(Error(value.error));else resolve(value);
  };
  const timer=setTimeout(()=>finish({error:'词卡媒体处理超时，请重试。'}),120000);
  tapePending.set(token,finish);
  try{Android[method](...args,token);}catch{finish({error:'无法处理词卡媒体。'});}
 });
}

function tapeMediaEvent(value){tapePending.get(value.token)?.(value);}

function tapeMediaDatabase(){
 tapeClipDb??=new Promise((resolve,reject)=>{
  const request=indexedDB.open('kotobloom.card-media',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('clips');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 }).catch(error=>{tapeClipDb=null;throw error;});
 return tapeClipDb;
}

async function tapeMediaRead(name){
 const db=await tapeMediaDatabase();
 return new Promise((resolve,reject)=>{
  const request=db.transaction('clips').objectStore('clips').get(name);
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 });
}

async function tapeMediaWrite(write){
 const db=await tapeMediaDatabase();
 return new Promise((resolve,reject)=>{
  const transaction=db.transaction('clips','readwrite');
  transaction.oncomplete=resolve;
  transaction.onabort=()=>reject(transaction.error);
  write(transaction.objectStore('clips'));
 });
}

async function captureTapeAudio(material,range){
 if(hasNativeTapeMedia()){
  const result=await requestTapeMedia('captureCardAudio',material.audioId||material.id,range.startMs,range.endMs);
  if(!TapeCards.audioPattern.test(result.name))throw Error('原声片段格式无效。');
  return result.name;
 }
 if(!material.blob)throw Error('请先重新关联原音频。');
 const context=new AudioContext();
 try{
  const audio=await context.decodeAudioData(await material.blob.arrayBuffer());
  const start=Math.ceil(audio.sampleRate*range.startMs/1000);
  const end=Math.min(audio.length,Math.ceil(audio.sampleRate*range.endMs/1000));
  if(end<=start)throw Error('字幕区间没有可用音频。');
  const count=audio.numberOfChannels;
  const length=44+(end-start)*count*2;
  if(length>8*1024*1024)throw Error('原声片段太大。');
  const bytes=new ArrayBuffer(length),header=new DataView(bytes);
  for(const [offset,text] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']]){
   for(let i=0;i<text.length;i++)header.setUint8(offset+i,text.charCodeAt(i));
  }
  header.setUint32(4,bytes.byteLength-8,true);
  header.setUint32(16,16,true);header.setUint16(20,1,true);header.setUint16(22,count,true);
  header.setUint32(24,audio.sampleRate,true);header.setUint32(28,audio.sampleRate*count*2,true);
  header.setUint16(32,count*2,true);header.setUint16(34,16,true);header.setUint32(40,bytes.byteLength-44,true);
  const channels=Array.from({length:count},(_,index)=>audio.getChannelData(index));
  let offset=44;
  for(let frame=start;frame<end;frame++){
   for(const channel of channels){
    const sample=Math.max(-1,Math.min(1,channel[frame]));
    header.setInt16(offset,Math.trunc(sample*(sample<0?32768:32767)),true);
    offset+=2;
   }
  }
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  const name='clip-'+hash+'.wav';
  await tapeMediaWrite(store=>store.put(new Blob([bytes],{type:'audio/wav'}),name));
  return name;
 }finally{await context.close();}
}

function releaseTapeMedia(candidates){
 // The preview APK shares attachment files across its local account records.
 if(accountPreview)return tapePrune;
 if(!candidates.length)return tapePrune;
 tapePrune=tapePrune.then(()=>pruneTapeMedia(candidates));
 return tapePrune;
}

async function pruneTapeMedia(candidates){
 if(!candidates.length)return;
 try{
  const recoveries=await Promise.all([readLearningRecovery(),readLearningRecovery(syncRecoverySlot)]);
  const accountRecords=[];
  if(cloudAccount){
   for(let index=0;index<localStorage.length;index++){
    const key=localStorage.key(index);
    if(key!==learningKey&&(key===guestLearningKey||key?.startsWith(cloudLearningKey('')))){
     accountRecords.push(JSON.parse(localStorage.getItem(key)));
    }
   }
  }
  const keep=TapeCards.mediaRefs(state,...accountRecords,...recoveries.filter(Boolean).map(recovery=>JSON.parse(recovery.raw)));
  const names=[...new Set(candidates)].filter(name=>TapeCards.mediaPattern.test(name)&&!keep.includes(name));
  if(!names.length)return;
  if(hasNativeTapeMedia())await requestTapeMedia('removeCardMedia',JSON.stringify(names),JSON.stringify(keep));
  else await tapeMediaWrite(store=>names.forEach(name=>store.delete(name)));
 }catch{
  toast('部分词卡原声未能清理。');
 }
}

function tapeBookDraft(){
 if(route!=='book'||!bookPeek||!currentBook)return;
 const {segment,dictionaries}=bookPeek;
 const ref={kind:'book',mediaId:currentBook.id,itemTitle:currentBook.title,page:bookPage,
  paragraph:segment.paragraph,from:segment.from};
 const paragraphs=bookSegments.map(parts=>parts.map(part=>part.text).join(''));
 const position=paragraphs.slice(0,segment.paragraph).reduce((sum,line)=>sum+line.length+1,0)+segment.from;
 const sentences=[...paragraphs.join('\n').matchAll(/[^。！？!?\n]+(?:[。！？!?]+[」』）】”’]*)?/gu)];
 const active=Math.max(0,sentences.findIndex(item=>item.index<=position&&item.index+item[0].length>position));
 const definitions=(dictionaries||[]).filter(row=>row.definition);
 return {ref,lang:'ja',word:segment.text,reading:segment.reading||'',meaning:bookMeaning(segment)||'',
  definitions,sentences:sentences.map(item=>({text:item[0].trim()})),first:active,last:active,
  fallback:contextSentence(bookSegments[segment.paragraph],segment)};
}

function tapeListeningDraft(){
 const session=personalSession;
 if(route!==personalRoute||!session)return;
 const material=session.material;
 const cue=session.requested??findPersonalCue(material.cues,session.position-material.offset);
 if(!material.cues[cue])return;
 pausePersonal();
 return {ref:{kind:'listening',mediaId:material.id,itemTitle:material.title,cue},lang:material.lang,
  word:material.cues[cue].text.slice(0,120),reading:'',meaning:'',material,sentences:material.cues,
  first:cue,last:cue,duration:session.ready?session.duration:material.duration||2147483647,
  hasAudio:session.ready&&!material.needsAudio,session};
}

function tapeDraftRange(draft,first=draft.first,last=draft.last){
 return draft.material?TapeCards.clipRange(draft.sentences,first,last,draft.material.offset,draft.duration):null;
}

function tapeDraftText(draft){
 const rows=draft.sentences.slice(draft.first,draft.last+1);
 return {example:(rows.map(row=>row.text).join('\n')||draft.fallback||'').slice(0,2000),
  translation:rows.map(row=>row.translation).filter(Boolean).join('\n').slice(0,2000)};
}

function paintTapeDraft(){
 const draft=tapeDraft,form=$('#tape-card-form');
 if(!draft||!form)return;
 const text=tapeDraftText(draft),range=tapeDraftRange(draft);
 $('#tape-draft-context').textContent=text.example;
 $('#tape-draft-translation').textContent=text.translation;
 const [prev,next]=form.querySelectorAll('[data-tape-expand]');
 prev.disabled=tapeSaving||draft.first<=0||!!draft.material&&!tapeDraftRange(draft,draft.first-1,draft.last);
 next.disabled=tapeSaving||draft.last>=draft.sentences.length-1||!!draft.material&&!tapeDraftRange(draft,draft.first,draft.last+1);
 const preview=$('#tape-draft-preview');
 if(preview){preview.disabled=!range||!draft.hasAudio||tapeSaving;preview.textContent=range?'试听原声 · '+((range.endMs-range.startMs)/1000).toFixed(1)+' 秒':'试听原声';}
 form.querySelector('[type=submit]').disabled=tapeSaving||!!draft.material&&!range;
 $('#tape-range-status').textContent=draft.material&&!range?'字幕区间超出媒体范围，或超过 20 秒。':'';
}

function showTapeDraft(draft){
 if(!draft||tapeSaving||backupBusy)return;
 tapeDraft=draft;
 dialog(`<h2>收进磁带词卡</h2><p class="sub" data-user-copy>${esc(draft.ref.itemTitle)}</p>
  <form id="tape-card-form">
   <label for="tape-word">单词或短句</label><input id="tape-word" maxlength="120" required value="${esc(draft.word)}">
   <label for="tape-reading">读音</label><input id="tape-reading" maxlength="200" value="${esc(draft.reading)}">
   ${draft.definitions?.length?`<label for="tape-dictionary">释义来源</label><select id="tape-dictionary"><option value="">本机释义</option>${draft.definitions.map((row,index)=>`<option value="${index}" data-user-copy>${esc(row.title)} · ${esc(row.word)}</option>`).join('')}</select>`:''}
   <label for="tape-meaning">释义</label><textarea id="tape-meaning" maxlength="2000">${esc(draft.meaning)}</textarea>
   <blockquote class="tape-context" id="tape-draft-context" lang="${draft.lang}"></blockquote>
   <p class="sub tape-context" id="tape-draft-translation" data-user-copy></p>
   <div class="row wrap tape-tools">
    <button type="button" class="small-link" data-tape-expand="before">加前一句</button>
    <button type="button" class="small-link" data-tape-expand="after">加后一句</button>
    <button type="button" class="small-link" id="tape-draft-reset">只用本句</button>
    ${draft.session?`<button type="button" class="small-link" id="tape-draft-preview">试听原声</button>`:''}
   </div>
   ${draft.ref.kind==='video'?(draft.videoToken&&!draft.hasAudio?'<p class="sub">在线影片可保存当前画面与出处。</p>':''):draft.material&&!draft.hasAudio?'<p class="sub">原音频尚未就绪，这张卡可先保存字幕和出处。</p>':''}
   <p class="sub" id="tape-range-status" role="status"></p>
   <p class="sub" role="status" id="tape-save-status"></p>
   <button class="btn" type="submit">收进磁带词卡</button>
  </form>`);
 const form=$('#tape-card-form'),initial=draft.first;
 for(const button of form.querySelectorAll('[data-tape-expand]'))button.onclick=()=>{
  if(button.dataset.tapeExpand==='before')draft.first--;else draft.last++;
  paintTapeDraft();
 };
 $('#tape-draft-reset').onclick=()=>{draft.first=draft.last=initial;paintTapeDraft();};
 const choice=$('#tape-dictionary');
 if(choice)choice.onchange=()=>{
  const row=choice.value===''?null:draft.definitions[Number(choice.value)];
  $('#tape-reading').value=row?.reading||draft.reading;
  $('#tape-meaning').value=(row?.definition||draft.meaning).slice(0,2000);
 };
 const preview=$('#tape-draft-preview');
 if(preview)preview.onclick=()=>{
  if(personalSession!==draft.session)return;
  const span=tapeDraftRange(draft);
  if(span){draft.previewing=true;seekPersonal(span.startMs,span.endMs,true);}
 };
 form.onsubmit=event=>{event.preventDefault();saveTapeDraft(draft,form);};
 paintTapeDraft();
}

async function saveTapeDraft(draft,form){
 if(tapeSaving||backupBusy||tapeDraft!==draft)return;
 if(state.custom.length>=5000)return toast('自建词卡已满。');
 const word=$('#tape-word').value.trim();
 if(!word)return;
 const row=$('#tape-dictionary')?.value;
 const definition=row===undefined||row===''?null:draft.definitions[Number(row)];
 const reading=$('#tape-reading').value.trim();
 const pitch=definition?.pitch?.filter(item=>accentKana(item.reading||reading)===accentKana(reading))
  .flatMap(item=>item.positions.split(',').map(Number));
 const range=tapeDraftRange(draft);
 if(draft.material&&!range)return;
 const sourceRef={...draft.ref,...range};
 const card={id:'custom-tape-'+crypto.randomUUID(),word,reading,lang:draft.lang,meaning:$('#tape-meaning').value.trim(),
  ...tapeDraftText(draft),sourceRef,pitch,dictTitle:definition?.title||'',createdAt:Date.now()};
 tapeSaving=true;
 paintTapeDraft();
 const status=form.querySelector('#tape-save-status');
 let stored=false,mediaNote='';
 try{
  if(draft.ref.kind==='video'&&draft.videoToken){
   await tapePrune;
   status.textContent='正在保存画面与原声…';
   const at=Math.max(0,Math.min(draft.duration-1,draft.videoFrame));
   const result=await requestTapeMedia('captureVideoCard',draft.videoToken,range.startMs,range.endMs,at);
   if(TapeCards.audioPattern.test(result.audio)){
    card.audioClip=result.audio;
    card.audioDurationMs=range.endMs-range.startMs;
   }
   if(TapeCards.imagePattern.test(result.image))card.imageSnap=result.image;
   if(!card.imageSnap)mediaNote=' 画面未能保存。';
   else if(draft.hasAudio&&!card.audioClip)mediaNote=' 原声未能保存。';
  }else if(draft.hasAudio){
   await tapePrune;
   if(draft.previewing)pausePersonal();
   status.textContent='正在保存原声…';
   if(draft.ref.kind==='music'){
    const result=await requestTapeMedia('captureMusicCardAudio',draft.ref.mediaId,range.startMs,range.endMs);
    if(!TapeCards.audioPattern.test(result.name))throw Error('原声片段格式无效。');
    card.audioClip=result.name;
   }else card.audioClip=await captureTapeAudio(draft.material,range);
   card.audioDurationMs=range.endMs-range.startMs;
  }
  if(!form.isConnected||!$('#modal').open)return;
  stored=updateLearning({custom:[...state.custom,card],saved:{...state.saved,[card.id]:true}});
  if(!stored)return;
  closeDialog();
  toast('已收进磁带词卡。'+mediaNote);
 }catch(error){
  if(form.isConnected)status.textContent=error.message||'制卡失败，请重试。';
 }finally{
  const media=TapeCards.mediaRefs({custom:[card]});
  if(!stored&&media.length)await releaseTapeMedia(media);
  tapeSaving=false;
  if(form.isConnected)paintTapeDraft();
 }
}

function tapeSourceLabel(card){
 const source=card.sourceRef;
 return source.itemTitle+(source.kind==='book'?' · 第 '+(source.page+1)+' 页':' · '+personalClock(source.startMs));
}

function tapeAudioButton(card){
 return card.audioClip?`<button class="small-link" data-action="tape-audio" data-value="${esc(card.id)}">${icon('play',16)} 原声</button>`:'';
}

function tapeSnapshot(card){
 return TapeCards.imagePattern.test(card.imageSnap)&&!tapeMissingMedia.has(card.imageSnap)?
  `<img class="tape-snapshot" src="/card-media/${card.imageSnap}" alt="影片截图" loading="lazy">`:'';
}

function tapeCardRow(card){
 return `<article class="tape-card-row">
  <div><button class="tape-card-word" data-action="word-detail" data-value="${esc(card.id)}" lang="${card.lang}">${esc(card.word)}</button>
  ${card.reading?`<small lang="${card.lang}">${esc(card.reading)}</small>`:''}
  <p class="sub" data-user-copy>${esc(tapeSourceLabel(card))}</p><p lang="${card.lang}" class="tape-context">${esc(card.example)}</p></div>
  ${tapeSnapshot(card)}
  ${tapeMissingMedia.has(card.audioClip)||tapeMissingMedia.has(card.imageSnap)?'<p class="sub">部分媒体文件已找不到</p>':''}
  <div class="row wrap tape-tools">${tapeAudioButton(card)}
   <button class="small-link" data-action="tape-jump" data-value="${esc(card.id)}">回到原处</button></div>
 </article>`;
}

async function refreshTapeMediaStatus(){
 try{
  const refs=TapeCards.mediaRefs(state);
  let available=[];
  if(refs.length){
   if(hasNativeTapeMedia())available=(await requestTapeMedia('availableCardMedia',JSON.stringify(refs))).available;
   else {
    const db=await tapeMediaDatabase();
    available=await new Promise((resolve,reject)=>{
     const request=db.transaction('clips').objectStore('clips').getAllKeys();
     request.onsuccess=()=>resolve(request.result);
     request.onerror=()=>reject(request.error);
    });
   }
  }
  const present=new Set(available);
  const missing=new Set(refs.filter(name=>!present.has(name)));
  const changed=missing.size!==tapeMissingMedia.size||[...missing].some(name=>!tapeMissingMedia.has(name));
  tapeMissingMedia=missing;
  if(changed)tapeLibraryResults();
 }catch{}
}

function tapeNeedsAttention(card){
 return (state.progress[card.id]?.lapses||0)>=4||!card.meaning||tapeMissingMedia.has(card.audioClip)||tapeMissingMedia.has(card.imageSnap);
}

function tapeLibraryResults(){
 const target=$('#tape-library-list');
 if(!target)return;
 const query=$('#tape-library-search').value.trim().toLowerCase();
 let cards=state.custom.filter(card=>card.sourceRef).slice().sort((a,b)=>b.createdAt-a.createdAt);
 const difficult=cards.filter(tapeNeedsAttention).length;
 const tabs=$('#tape-library-tabs');
 tabs.innerHTML=[['all','全部词卡'],['source','按作品出处'],['hard','卡片整理'+(difficult?' · '+difficult:'')]].map(([id,label])=>
  `<button class="small-link" aria-pressed="${tapeView===id}" data-action="tape-view" data-value="${id}">${label}</button>`).join('');
 if(tapeView==='hard')cards=cards.filter(tapeNeedsAttention);
 cards=cards.filter(card=>[card.word,card.reading,card.meaning,card.example,card.sourceRef.itemTitle].join(' ').toLowerCase().includes(query));
 if(!cards.length){target.innerHTML='<p class="empty">'+(query?'没有找到相关词卡。':tapeView==='hard'?'没有需要整理的词卡。':'在小说释义或听力字幕旁，点「收进磁带词卡」。')+'</p>';return;}
 if(tapeView!=='source'){target.innerHTML=cards.map(tapeCardRow).join('');return;}
 const groups=TapeCards.groupCards(cards,state.progress);
 target.innerHTML=groups.map(group=>`<section class="tape-work">
  <div class="row between wrap"><div><h2 data-user-copy>${esc(group.title)}</h2><small class="sub">待复习 ${group.due.length} / 共 ${group.cards.length} 张</small></div>
   <button class="btn secondary" data-action="tape-review-work" data-value="${esc(group.id)}" ${group.due.length?'':'disabled'}>只练这部</button></div>
  ${group.cards.map(tapeCardRow).join('')}</section>`).join('');
}

function renderTapeLibrary(){
 $('#main').innerHTML=`<div class="library-detail tape-library">
  <button class="small-link library-back" data-action="nav" data-value="words">${icon('back',18)} 资料库</button>
  <h1 class="page-title">磁带词卡 <small class="kana" lang="ja">単語帳</small></h1>
  ${phase6Available()?'<details class="tape-export-menu"><summary>更多</summary><button class="small-link" data-phase6="anki-library">导出到 Anki</button></details>':''}
  <div class="row wrap tape-tools" id="tape-library-tabs" role="group" aria-label="词卡视图"></div>
  <input type="search" id="tape-library-search" aria-label="搜索磁带词卡" placeholder="搜索词语、原句或作品名">
  <div id="tape-library-list"></div></div>`;
 $('#tape-library-search').oninput=tapeLibraryResults;
 tapeLibraryResults();
 refreshTapeMediaStatus();
}

let tapePlaying=null,tapePlaybackSerial=0;
function stopTapeAudio(){
 tapePlaybackSerial++;
 if(!tapePlaying)return;
 const {player,url}=tapePlaying;
 tapePlaying=null;
 player.pause();player.removeAttribute('src');player.load();
 if(url)URL.revokeObjectURL(url);
}

async function playTapeAudio(card){
 if(!card?.audioClip)return;
 if(tapePlaying?.id===card.id){stopTapeAudio();return;}
 stopAudio();
 pausePersonal();
 const serial=++tapePlaybackSerial;
 try{
  let url='',source='/card-media/'+card.audioClip;
  if(!hasNativeTapeMedia()){
   const clip=await tapeMediaRead(card.audioClip);
   if(!clip)throw Error('原声文件已找不到，可回到原处。');
   if(serial!==tapePlaybackSerial)return;
   url=source=URL.createObjectURL(clip);
  }
  const player=new Audio(source);
  tapePlaying={player,url,id:card.id};
  player.onended=()=>{if(tapePlaying?.player===player)stopTapeAudio();};
  await player.play();
 }catch{
  if(serial!==tapePlaybackSerial)return;
  stopTapeAudio();toast('原声无法播放，可回到原处。');
 }
}

async function jumpTapeSource(card){
 if(!card?.sourceRef)return;
 const source=card.sourceRef;
 if($('#modal').open)closeDialog();
 if(source.kind==='video')return openTheaterSource(card);
 if(source.kind==='music'){
  if(!recordsAvailable())return toast('请在 Android 唱片室打开歌曲。');
  nav('music',false,true);
  recordMode('play');
  if(recordRoom.track===source.mediaId&&!recordRoom.loading&&recordRoom.duration>0)
   recordCommand('seek','',source.startMs);
  else {
   recordTapeJump={id:source.mediaId,at:source.startMs};
   recordCommand('playOrdered',JSON.stringify({tracks:[source.mediaId],selected:source.mediaId}));
  }
  return;
 }
 if(source.kind==='book')return openBookSource({bookSource:{book:source.mediaId,page:source.page,paragraph:source.paragraph,from:source.from}});
 try{
  const navigation=navigationVersion;
  const records=personalItems||await personalRecords();
  if(navigationVersion!==navigation)return;
  const material=records.find(item=>item.id===source.mediaId);
  if(!material)return toast('这份听力材料已不在本机。');
  closePersonalPlayer();
  personalItems=records;
  musicView='playing';
  nav('personal-listening');
  if(personalSession?.material!==material)openPersonalPlayer(material);
  if(material.needsAudio)return toast('请先重新关联原音频。');
  const position={startMs:source.startMs,endMs:source.endMs};
  if(personalSession?.ready)seekPersonal(position.startMs,position.endMs,false);
  else if(personalSession)personalSession.tapePosition=position;
 }catch{toast('暂时无法打开原听力。');}
}

function tapeDefinition(card){
 const reading=card.reading||'';
 const pitch=card.lang==='ja'&&/^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(reading)?(card.pitch||[]).filter(value=>value<=accentMorae(reading).length):[];
 return `<div class="tape-definition">${reading?`<p class="reading" lang="${card.lang}">${esc(reading)}</p>`:''}
  <p class="tape-context" data-user-copy>${esc(card.meaning||'尚未填写释义。')}</p>
  ${card.dictTitle?`<small class="sub" data-user-copy>${esc(card.dictTitle)}</small>`:''}
  ${pitch.length?pitch.map(value=>accentDiagram(reading,value)).join(''):wordAccent(card)}
  ${card.translation?`<p class="tape-context" data-user-copy>${esc(card.translation)}</p>`:''}</div>`;
}

function renderTapeReview(card,ratings){
 $('#main').innerHTML=`<div class="row between"><button class="small-link" data-action="end-review">${icon('back',16)} 结束本轮</button><span class="pill">${review.index+1} / ${review.ids.length}</span></div>
  <section class="card review tape-review">
   <p class="sub" data-user-copy>${esc(tapeSourceLabel(card))}</p>
   <h1 class="word" lang="${card.lang}">${esc(card.word)}</h1>
   <blockquote class="tape-context" lang="${card.lang}">${esc(card.example)}</blockquote>
   ${review.revealed?tapeSnapshot(card)+tapeDefinition(card):''}
   <div class="row wrap tape-tools">${tapeAudioButton(card)}<button class="small-link" data-action="tape-jump" data-value="${esc(card.id)}">回到原处</button></div>
  </section>
  ${review.revealed?`<div class="ratings">${ratings.map(([value,label,interval])=>`<button data-action="rate" data-value="${value}">${label}<small>${interval}</small></button>`).join('')}</div>`:
  '<button class="btn full" data-action="reveal">显示答案</button>'}`;
 if(review.revealed)hydrateWordAccent($('#main'),card);
 else if(card.audioClip&&state.tapeAutoplay&&review.tapeAutoIndex!==review.index){
  review.tapeAutoIndex=review.index;
  playTapeAudio(card);
 }
}

function showTapeCard(card){
 dialog(`<h2 lang="${card.lang}">${esc(card.word)}</h2><p class="sub" data-user-copy>${esc(tapeSourceLabel(card))}</p>
  <blockquote class="tape-context" lang="${card.lang}">${esc(card.example)}</blockquote>${tapeSnapshot(card)}${tapeDefinition(card)}
  <div class="row wrap tape-tools">${tapeAudioButton(card)}<button class="small-link" data-action="tape-jump" data-value="${esc(card.id)}">回到原处</button>
  <button class="btn" data-action="word-practice" data-value="${esc(card.id)}">练这张卡</button></div>
  ${phase6Available()?`<button class="small-link" data-phase6="anki-card" data-value="${esc(card.id)}">导出到 Anki</button>`:''}
  <button class="small-link" data-action="delete-word" data-value="${esc(card.id)}">删除词卡</button>`);
 hydrateWordAccent($('#modal'),card);
}

document.querySelector('#modal').addEventListener('close',()=>{
 if(!$('#modal').open){
  if(tapeDraft?.previewing&&personalSession===tapeDraft.session)pausePersonal();
  tapeDraft=null;
 }
});

document.addEventListener('click',event=>{
 const button=event.target.closest('[data-action]');
 if(!button||button.disabled)return;
 const {action,value}=button.dataset;
 if(action==='tape-mine-book')return showTapeDraft(tapeBookDraft());
 if(action==='tape-mine-listening')return showTapeDraft(tapeListeningDraft());
 if(action==='tape-library'){
  tapeLibraryOpen=true;catalogOverview=false;review=null;tapeView='all';
  return nav('words');
 }
 if(action==='tape-view'){
  tapeView=value;tapeLibraryResults();
  $('#tape-library-tabs [aria-pressed=true]')?.focus({preventScroll:true});
  return;
 }
 if(action==='tape-review-work'){
  const group=TapeCards.groupCards(state.custom,state.progress).find(group=>group.id===value);
  if(!group?.due.length)return;
  const cards=group.due.slice(0,state.goal);
  tapeLibraryOpen=true;catalogOverview=false;
  review={ids:cards.map(card=>card.id),cards,index:0,revealed:false};
  return nav('words');
 }
 if(action==='tape-audio')return playTapeAudio(state.custom.find(card=>card.id===value));
 if(action==='tape-jump')return jumpTapeSource(state.custom.find(card=>card.id===value));
});
