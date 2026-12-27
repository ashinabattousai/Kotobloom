// Loaded only by the local theme preview. No Android bridge, network requests
// or writes to the app's music database. Speech and text come from the app.
(()=>{
 if(typeof Android!=='undefined'||!document.documentElement.dataset.mediaExamples)return;
 const base=document.documentElement.dataset.mediaExamples;
 const isolated=document.documentElement.hasAttribute('data-example-room');
 const tracks=[
  ['en-travel',9643,'dusk',[
   [0,'Excuse me, does this train go directly to the airport,','打扰一下，这班车直达机场吗，'],
   [3377,'or do I need to change somewhere?','还是我需要在哪里换乘？'],
   [5574,'My flight leaves at six,','我的航班六点起飞，'],
   [7259,'and I would like to arrive at least two hours early.','我想至少提前两小时到达。']]],
  ['ja-culture',12715,'coast',[
   [0,'短い旅行をきっかけに、','以一次短途旅行为契机，'],
   [2201,'その地域の暮らしに興味を持つようになりました。','我开始对那个地区的生活产生兴趣。'],
   [6010,'観光地を回るだけでは気づかなかったことも、','有些仅仅游览景点时没有注意到的事，'],
   [9532,'地元の人と話すうちに少しずつ見えてきました。','也在和当地人交谈的过程中逐渐明白了。']]],
  ['en-coffee',9685,'notebook',[[0,'Could I have a medium latte with oat milk, please?'],[2624,'I would also like to know'],[3602,'if you have any seats near a power outlet.'],[7378,'I need to work on my laptop for about an hour.']]],
  ['ja-reservation',12267,'wave',[[0,'来週の火曜日に予約している田中と申します。'],[4006,'急な用事が入ってしまったため、'],[6587,'できれば木曜日の午後に変更していただきたいのですが、'],[10779,'空きはありますでしょうか。']]],
  ['en-study',13696,'streets',[[0,'I used to memorize long lists of words,'],[2644,'but I often forgot them a few days later.'],[5470,'Now I learn a few useful expressions each day'],[8832,'and try to use them in short conversations.'],[11672,'This makes studying feel more practical.']]],
  ['ja-housing',12821,'current',[[0,'駅に近い部屋は便利ですが、'],[2644,'家賃が高い傾向にあります。'],[5334,'毎日の通勤時間だけでなく、'],[8012,'周辺の静かさや買い物のしやすさも考慮して決めたいと思っています。']]]
 ];
 const albums=['黄昏列车','海湾来信','街角咖啡','约定时间','放课后','搬家日记'];
 const songs=tracks.map(([id,duration,art,lines],index)=>{
  const lesson=LESSONS.find(l=>l.id===id);
  const sleeve=art==='streets'?'p5r-streets':art==='current'?'p3r-current':'theater-'+art;
  return {id,title:lesson.title,duration,artist:lesson.lang==='en'?'英语朗读':'日语朗读',album:albums[index],kind:'local',
   url:'lesson-audio/'+id+'.ogg',cover:index<2?base+id+'.png':'media/'+sleeve+'.svg',lines};
 });
 let audio=null,track='',rate=1,repeat=0,shuffle=false,a=-1,b=-1,queue=songs.map(s=>s.id),recent=[];
 let deadline=0,alarm=0,stopAtEnd=false;
 const get=id=>songs.find(s=>s.id===id);
 const catalog=()=>receiveRecordEvent('musicCatalog',{songs});
 function snapshot(){
  receiveRecordEvent('musicState',{id:track,duration:get(track)?.duration||0,position:Math.round((audio?.currentTime||0)*1000),
   playing:!!audio&&!audio.paused&&!audio.ended,queue:queue.slice(),recent:recent.slice(),rate,repeat,shuffle,a,b,
   sleepRemaining:Math.max(0,deadline-Date.now()),sleepAfterTrack:stopAtEnd});
 }
 function lyrics(id){
  const lines=get(id)?.lines||[];
  const lrc=n=>lines.filter(l=>l[n]).map(l=>'[00:'+(l[0]/1000).toFixed(3).padStart(6,'0')+']'+l[n]).join('\n');
  receiveRecordEvent('musicLyrics',{id,text:JSON.stringify({text:lrc(1),translation:lrc(2)})});
 }
 function start(){
  if(!audio)return;
  theater.video?.pause();
  const current=audio;
  current.play().catch(error=>{
   if(audio===current&&error.name!=='AbortError')toast('浏览器未能播放这段音频。');
  });
 }
 function load(id,play=true){
  const song=get(id);if(!song)return;
  if(audio){audio.pause();audio.removeAttribute('src');audio.load()}
  track=id;a=b=-1;
  if(!queue.includes(id))queue.push(id);
  const player=audio=new Audio(song.url);
  player.playbackRate=rate;
  player.onloadedmetadata=()=>{
   if(player!==audio||!Number.isFinite(player.duration))return;
   song.duration=Math.round(player.duration*1000);snapshot();
  };
  player.onpause=player.ontimeupdate=player.onplay=()=>{
   if(player!==audio)return;
   if(a>=0&&b>a&&player.currentTime*1000>=b)player.currentTime=a/1000;
   snapshot();
  };
  player.onplaying=()=>{
   if(player!==audio)return;
   recent=[id,...recent.filter(k=>k!==id)];snapshot();
  };
  player.onended=()=>{
   if(audio!==player)return;
   if(stopAtEnd){stopAtEnd=false;snapshot();return}
   if(repeat===2){player.currentTime=0;start()}
   else if(repeat||queue.indexOf(id)<queue.length-1)step(1);
   else snapshot();
  };
  snapshot();if(play)start();
 }
 function step(by){
  if(!queue.length)return;
  const diff=shuffle&&queue.length>1?1+Math.floor(Math.random()*(queue.length-1)):by;
  load(queue[(queue.indexOf(track)+diff+queue.length)%queue.length]);
 }
 function pick(){
  const chooser=document.createElement('input');
  chooser.type='file';chooser.accept='audio/*';chooser.multiple=true;
  chooser.onchange=()=>{
   for(const file of chooser.files){
    const id='local-'+crypto.randomUUID();
    songs.unshift({id,title:file.name,kind:'local',artist:'本地试听',album:'',cover:'media/theater-wave.svg',duration:0,url:URL.createObjectURL(file)});
    queue.push(id);
   }
   catalog();snapshot();
  };
  chooser.click();
 }
 function musicCommand(action,value,at){
  const id=value||track;
  switch(action){
   case 'catalog':return catalog();
   case 'snapshot':return snapshot();
   case 'lyrics':return lyrics(id);
   case 'import':return pick();
   case 'playOrdered':{const order=JSON.parse(value);queue=order.tracks.slice();return load(order.selected)}
   case 'play':case 'playFavorite':queue=songs.filter(s=>action==='play'||s.favorite).map(s=>s.id);return load(id);
   case 'select':return load(id);
   case 'previous':return step(-1);
   case 'next':return step(1);
   case 'toggle':if(!audio)return load(queue[0]);if(audio.paused)start();else audio.pause();break;
   case 'rate':rate=at/1000;if(audio)audio.playbackRate=rate;break;
   case 'repeat':repeat=(repeat+1)%3;break;
   case 'shuffle':shuffle=!shuffle;break;
   case 'seek':if(audio)audio.currentTime=at/1000;break;
   case 'favorite':if(get(id)){get(id).favorite=!get(id).favorite;catalog()}break;
   case 'queueAdd':if(!queue.includes(id))queue.push(id);break;
   case 'queueMove':case 'queueNext':
    if(id!==track||action==='queueMove'){
     queue=queue.filter(key=>key!==id);queue.splice(action==='queueNext'?queue.indexOf(track)+1:at,0,id);
    }break;
   case 'queueClear':queue=track?[track]:[];break;
   case 'remove':case 'queueRemove':{
    queue=queue.filter(key=>key!==id);
    if(id===track){
     if(queue.length)load(queue[0],!audio?.paused);
     else{audio?.pause();audio=null;track=''}
    }
    if(action==='remove'&&get(id)){
     const song=get(id);if(song.url.startsWith('blob:'))URL.revokeObjectURL(song.url);
     songs.splice(songs.indexOf(song),1);catalog();
    }break;
   }
   case 'loopA':a=at;b=-1;break;
   case 'loopB':if(at>a)b=at;break;
   case 'loopClear':a=b=-1;break;
   case 'sleep':
    clearTimeout(alarm);stopAtEnd=at<0;deadline=at>0?Date.now()+at*60000:0;
    if(deadline)alarm=setTimeout(()=>{audio?.pause();deadline=0;snapshot()},at*60000);
    break;
   default:toast('此操作需要在 Android 版中使用。');return;
  }
  snapshot();
 }
 recordRoom.demo={musicCommand,cover:id=>get(id)?.cover||'media/theater-wave.svg'};
 const positions=new Map();
 const features=songs.slice(0,2).map((s,i)=>{
  const main=s.lines.map(([start,text,translation],index)=>({start,end:s.lines[index+1]?.[0]||s.duration,text,translation}));
  positions.set(s.id,{main,secondary:main.map(c=>({...c,text:c.translation}))});
  return {id:s.id,kind:'local',title:i?'灯塔与海湾':'黄昏列车',hint:s.title,language:i?'日语':'英语',
   url:base+s.id+'.mp4',art:base+s.id+'.png',duration:s.duration};
 });
 theater.library=features.slice();
 theater.tab='library';
 theater.demo={
  position(id,value){
   if(value===null)positions.delete(id);
   else if(value)positions.set(id,{...positions.get(id),...value});
   return positions.get(id);
  },
  shelf(){
   if(!theater.library.length)return '<p class="sample-empty">短片未能加载，仍可切换到唱片室试听。</p>';
   return '<div class="sample-films">'+theater.library.map((f,i)=>
    '<button class="sample-film" data-theater-action="open" data-value="'+i+'">'+
     '<img alt="" src="'+(f.art||'media/theater-notebook.svg')+'">'+
     '<span><strong data-user-copy>'+esc(f.title)+'</strong><small>'+esc(f.hint||'本地视频')+'</small></span>'+
     '<i>'+icon('play',24)+'</i>'+(f.language?'<time>'+f.language+' · '+recordClock(Math.round(f.duration/1000)*1000)+'</time>':'')+'</button>'
   ).join('')+'</div>';
  }
 };
 // The preview has no anime providers. Keep the real file picker and player.
 roomViews.theater=[['library','片库','tape'],['screen','放映','play']];
 if(!isolated)roomViews.theater.push(['import','本地文件','plus']);
 roomViews.record=[['library','曲库','star'],['player','正在播放','play']];
 document.documentElement.classList.add('has-media-samples');
 if(isolated){
  // Only the optional, separate WebView opens this document. Load the small
  // local clips as blobs so native range requests and media URLs are unnecessary.
  const params=new URLSearchParams(location.search);
  state.tapeTheme=params.get('theme')==='p3r'?'p3r':'p5r';
  state.theme=params.get('mode')==='dark'?'dark':'light';
  const bar=document.createElement('div');
  bar.id='example-bar';
  bar.innerHTML='<a href="/close" aria-label="关闭影音示例">‹ 退出示例</a>'+renderMediaStages('music');
  document.body.prepend(bar);
  const syncBar=()=>bar.querySelectorAll('button').forEach(button=>
    button.setAttribute('aria-pressed',button.dataset.value===route));
  new MutationObserver(syncBar).observe(document.body,{attributes:true,attributeFilter:['data-route']});
  document.addEventListener('click',e=>{
   const action=e.target.closest('[data-action]');
   if(action?.dataset.action==='nav'&&!['music','theater'].includes(action.dataset.value)){
    e.preventDefault();e.stopImmediatePropagation();return;
   }
   if(action&&action.dataset.action==='app-back'){
    e.stopImmediatePropagation();
    if(route!=='theater'||!backTheater())location.assign('/close');
   }
  },true);
  const loadLocal=async row=>{
   try{
    const response=await fetch(row.url);
    if(!response.ok)return null;
    const clip=await response.blob();
    if(!clip.size)return null;
    row.url=URL.createObjectURL(clip);
    return row;
   }catch{return null}
  };
  const total=songs.length+features.length;
  Promise.all([Promise.all(songs.map(loadLocal)),Promise.all(features.map(loadLocal))]).then(([sound,film])=>{
   songs.splice(0,songs.length,...sound.filter(Boolean));
   queue=songs.map(s=>s.id);
   theater.library=film.filter(Boolean);
   nav(songs.length?'music':'theater');
   syncBar();document.documentElement.classList.add('examples-ready');
   if(songs.length+theater.library.length<total)toast('部分示例未能加载。');
  });
 }
 new MutationObserver(()=>{if(route!=='music')audio?.pause()}).observe(document.body,{attributes:true,attributeFilter:['data-route']});
 document.addEventListener('play',e=>{if(e.target===theater.video)audio?.pause()},true);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)audio?.pause()});
 document.addEventListener('click',e=>{
  if(!e.target.closest('[data-record-action="player"]')||track||!songs.length)return;
  load(songs[0].id,false);
 },true);
})();
