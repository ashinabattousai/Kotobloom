/* Browser-only preview fixture. This file lives outside the Android asset tree. */
(()=>{
 const params=new URLSearchParams(location.search);
 const songs=[
  {id:'radio',title:'放課後のラジオ',artist:'夕暮れスタジオ',album:'放課後通信',duration:192000},
  {id:'hill',title:'夕焼けの坂道（Live at 夕暮れ Studio, 2024 Remaster）',artist:'夕暮れスタジオ',album:'帰り道',duration:245000},
  {id:'notebook',title:'ノートの余白',artist:'放課後テープ',album:'部室ノート',duration:148000},
  {id:'night',title:'終電のあとで',artist:'青葉アンサンブル',album:'夜間飛行',duration:214000},
  {id:'letter',title:'君への返信',artist:'夕暮れスタジオ',album:'放課後通信',duration:181000},
  {id:'sky',title:'空色の便箋',artist:'青葉アンサンブル',album:'夜間飛行',duration:202000},
  {id:'window',title:'西向きの窓',artist:'夕暮れスタジオ',album:'帰り道',duration:197000}
 ].map(song=>({...song,kind:'local',favorite:song.id==='night'}));
 if(params.get('state')==='empty')songs.length=0;
 let queue=songs.map(song=>song.id),index=params.get('state')==='no-art'?2:0,playing=false,pos=51000,stamp=performance.now(),repeat=0,shuffle=false,rate=1,timer=0,loopA=-1,loopB=-1;
 const lines=['カセットの音が、静かな部屋に広がる。','駅を出ると、夕暮れの風が吹いていた。','今日のことを少しずつ思い出す。','また明日、ここで会おう。','窓辺に小さな光が残る。','白いページに名前を書く。','教室の時計が少し遅れていた。','坂を下りて、駅へ歩こう。','ラジオから、あの歌が聞こえる。','夜の街に灯りがともる。','忘れものはないかな。','明日もここで待っている。'];
 const times=[46,50,54,58,62,66,70,74,78,82,86,90];
 const cue=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+(t%60).toFixed(2).padStart(5,'0');
 const translated=['磁带的声音在安静的房间里散开。','走出车站，黄昏的风吹了过来。','今天的事，一点一点涌上心头。','明天也在这里见吧。'];
 const lyrics=JSON.stringify({
  text:lines.map((line,i)=>{
   const halves=line.match(/^(.+?[、，])(.+)$/);
   return '['+cue(times[i])+']'+(halves?'<'+cue(times[i])+'>'+halves[1]+'<'+cue(times[i]+1.8)+'>'+halves[2]:line);
  }).join('\n'),
  translation:translated.map((line,i)=>'['+cue(times[i])+']'+line).join('\n')
 });
 let recent=songs[index]?[songs[index].id]:[];
 // A local synthesized phrase makes play/pause audible without shipping a recording.
 let audioContext=null,lastBeat=-1;
 document.addEventListener('click',event=>{
  if(!event.target.closest('[data-record-action="toggle"]'))return;
  audioContext??=new AudioContext();audioContext.resume().catch(()=>{});
 },true);
 function soundBeat(){
  if(!audioContext||audioContext.state!=='running')return;
  const beat=Math.floor(pos/450);
  if(beat===lastBeat)return;
  lastBeat=beat;
  const note=[0,4,7,11,9,7,4,2][(beat+index*2)%8];
  const oscillator=audioContext.createOscillator(),level=audioContext.createGain(),now=audioContext.currentTime;
  oscillator.frequency.value=220*2**(note/12);level.gain.setValueAtTime(.0001,now);
  level.gain.exponentialRampToValueAtTime(.055,now+.024);level.gain.exponentialRampToValueAtTime(.0001,now+.37);
  oscillator.connect(level).connect(audioContext.destination);oscillator.start(now);oscillator.stop(now+.38);
 }
 function snapshot(){
  receiveRecordEvent('musicState',{id:songs[index]?.id||'',duration:songs[index]?.duration||0,position:Math.round(pos),playing,repeat,shuffle,rate,queue:[...queue],recent:[...recent],sleepRemaining:timer,a:loopA,b:loopB});
 }
 function toggleTrack(i){index=i;recent=[songs[i].id,...recent.filter(id=>id!==songs[i].id)];pos=0;stamp=performance.now();}
 function step(delta){const i=queue.indexOf(songs[index]?.id);if(queue.length)toggleTrack(songs.findIndex(s=>s.id===queue[(i+delta+queue.length)%queue.length]));}
 function catalog(){receiveRecordEvent('musicCatalog',{songs:[...songs]});}
 function musicCommand(action,value,at){
  // Native notifications arrive after the command has returned.
  queueMicrotask(()=>{
   const song=songs[index];
   if(action==='lyrics'){receiveRecordEvent('musicLyrics',{id:value,text:value==='notebook'?'':lyrics});return;}
   if(action==='catalog'){catalog();return;}
   if(action==='onlineStatus'||action==='onlineArt')return;
   if(action==='toggle')playing=!playing;
   if(action==='next'||action==='previous')step(action==='next'?1:-1);
   if(action==='playOrdered'){
    const order=JSON.parse(value),i=songs.findIndex(s=>s.id===order.selected);
    if(i>=0){queue=order.tracks.filter(id=>songs.some(s=>s.id===id));toggleTrack(i);playing=true;}
   }
   if(['play','playFavorite'].includes(action)){queue=songs.filter(s=>action==='play'||s.favorite).map(s=>s.id);playing=true;}
   if(['select','play','playFavorite'].includes(action)){const i=songs.findIndex(s=>s.id===value);if(i>=0)toggleTrack(i);}
   if(action==='seek')pos=at;
   if(action==='repeat')repeat=(repeat+1)%3;
   if(action==='shuffle')shuffle=!shuffle;
   if(action==='rate')rate=at/1000;
   if(action==='sleep')timer=Math.max(0,at)*60000;
   if(action==='loopA')loopA=at;if(action==='loopB')loopB=at;if(action==='loopClear')loopA=loopB=-1;
   if(action==='favorite'){const item=songs.find(s=>s.id===value);if(item)item.favorite=!item.favorite;catalog();}
   if(action==='queueClear')queue=song?[song.id]:[];
   if(action==='queueMove'&&queue.includes(value)&&at>=0&&at<queue.length){queue.splice(queue.indexOf(value),1);queue.splice(at,0,value);}
   if(action==='queueRemove')queue=queue.filter(id=>id!==value);
   if(action==='queueAdd'&&!queue.includes(value))queue.push(value);
   if(action==='queueNext')queue=[song?.id,value,...queue.filter(id=>id!==song?.id&&id!==value)].filter(Boolean);
   if(action==='import'||action==='attach'){toast('浏览器预览使用示例曲库。设备文件由 Android 版读取。');return;}
   stamp=performance.now();snapshot();
  });
 }
 window.Android={loadSettings:()=>'{"providers":[]}',setTheme(){},stopSpeech(){},musicCommand,musicOnlineVersion:()=>1};
 window.addEventListener('load',()=>{
  state.theme=params.get('theme')||'light';state.tapeTheme=params.get('tape')||'studio';applyAppearance();
  const route=params.get('page')||'music';
  if(route==='books'){
   const count=Number(params.get('count')??1);
   if(count===0)readingBooks.splice(0);
   if(count>1&&readingBooks[0])for(let i=1;i<count;i++){const base=readingBooks[0];readingBooks.push({...base,id:'preview-book-'+i,title:['夜の手帳','放課後の窓','帰り道の記録','夏の図書室','空色のページ','風の便り'][(i-1)%6]});}
  }
  nav(route);
  if(route==='music'){recordMode(params.get('mode')||'library');if(params.get('autoplay')==='1'&&songs.length)musicCommand('toggle');}
  window.setInterval(()=>{if(!playing||!songs[index])return;const now=performance.now();pos+=(now-stamp)*rate;stamp=now;if(pos>=songs[index].duration)step(1);soundBeat();snapshot();},160);
 },{once:true});
})();
