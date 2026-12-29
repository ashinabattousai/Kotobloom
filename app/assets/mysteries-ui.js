/* Scene and ritual UI, independent of the study route stack. */
const MysteryUI=(()=>{
'use strict';
 const M=Mysteries;
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 const names='愚者 魔术师 女祭司 女皇 皇帝 教皇 恋人 战车 力量 隐者 命运之轮 正义 倒吊人 死神 节制 恶魔 高塔 星星 月亮 太阳 审判 世界'.split(' ');
 const roman='0 I II III IV V VI VII VIII IX X XI XII XIII XIV XV XVI XVII XVIII XIX XX XXI'.split(' ');
 const constellations=[
   [0,'灰雾深处的一盏孤灯。青铜长桌的尽头，留着最高的那把椅子。'],
   [11,'镜面映出一枚绿宝石。它的另一面，记录着舞会散场后每个人的表情。'],
   [12,'船长室的舷窗沾满盐霜。一只倒扣的酒杯压住暴风海上的航线。'],
   [19,'白银城的孩子用闪电计时。第一次看见日出时，他忘了数下一道闪电。'],
   [21,'礼帽下是一张陌生的面孔。通往故乡的路，又回到了最初的石阶。'],
   [1,'公寓里的小说还差一章。笔尖一停，墙上就悄悄多了一扇门。'],
   [18,'地下室里的人偶穿着新裙子。药师把最后一只空瓶放回柜中。'],
   [9,'星辉落在船帆上。海图的边缘挤满了只有窥秘人能读懂的批注。'],
   [17,'午夜诗人留下半首诗。最后一行的墨水还没干，窗外已响起了钟声。'],
   [20,'法庭的灯熄了。小个子的仲裁人收起卷宗，走进东区的细雨。']
 ];
 const messages=[
  '从第一步开始。把昨天没读完的那一页翻开。','试着用三个新词，写一句自己的话。',
  '闭上眼，先听一次原声，再读字幕。','找出一句描写色彩或食物的话，慢慢朗读。',
  '把容易混淆的词整理成一组。','用自己的话解释一条语法。',
  '写两句意思相近、语气不同的话。','完成一小组限时练习。',
  '再试一次上次卡住的长句。','留出安静的五分钟，只读一段原文。',
  '让一枚硬币替你选一道练习。','把译文和原句放在一起，找一处差异。',
  '换个方向，把译文译回原文。','从收藏中挑出一个已经熟悉的词，试着默写。',
  '听一句，读一句，停一拍。','找出那个总想跳过的词，今天只记这一个。',
  '把最长的一句拆开，先找主干。','录一段跟读，听听自己的进步。',
  '记下一个听不清的音，再核对原句。','把今天最喜欢的一句大声念出来。',
  '复习到期的词，再给自己一次机会。','合上书，凭记忆复述刚读过的故事。'
 ];
 const alchemy=['M4 13Q12 3 20 13Q12 21 4 13M12 8V4M9 13a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
 'M6 20V10a6 6 0 0 1 12 0v10H6M9 20V9l6-3v14M11 14h.1',
 'M12 4v4l-4 5 6 1-1 6M4 12h4M16 12h4M8 4l8 16',
 'M12 20V5m-4 3 4-4 4 4M4 11q8 15 16 0M4 16l-1-6 6 2m6 0 6-2-1 6',
 'M4 10q8-13 16 0-8 13-16 0M12 6l3 4-3 4-3-4zM8 17l4 3 4-3',
 'M3 15q5-4 9 0t9 0M3 19q5-4 9 0t9 0M14 3 6 11h6l-2 4 8-8h-6z',
 'M12 4v16M4 12h16M7 7l10 10M17 7 7 17M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
 'M6 20h12L15 9l2-5-4 2-1-3-1 3-4-2 2 5zM8 10h8M12 14v4',
 'M12 3 9 8l3 10 3-10zM5 13h14M12 18v3M9 20h6',
 'M15 4a8 8 0 1 0 5 11q-11 3-5-11M17 7v6m-3-3h6',
 'M4 16Q5 3 18 5L8 12M18 5 6 20M8 18h11M13 14v6',
 'M6 20q-4-6 3-12l1 4q4-4 2-9 10 9 5 17zM10 19l3-5 1 5',
 'M3 17 12 4l9 13zM3 8h18l-9 13zM12 10v5',
 'M15 3a9 9 0 1 0 6 12A9 9 0 0 1 15 3M12 9q-5 6 0 6t0-6',
 'M12 21V5m0 10Q4 15 4 8q8 0 8 7M12 18q8 0 8-7-8 0-8 7M9 6l3-3 3 3',
 'M6 6h12v12H6zM9 3v18M15 3v18M3 9h18M3 15h18',
 'M3 5l9 15 9-15-9 7zM8 5l4 7 4-7M5 18h14',
 'M12 4v16M8 20h8M4 8l8-2 8 2M6 8l-3 7h6L6 8m12 0-3 7h6z',
 'M4 7l5 4 3-7 3 7 5-4-3 10H7zM7 20h10M6 14h12',
 'M4 12h4m8 0h4M12 4v4m0 8v4M6 6l3 3m6 6 3 3M6 18l3-3m6-6 3-3M7 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0',
 'M12 3 9 9l-6 3 6 3 3 6 3-6 6-3-6-3zM12 9v6M9 12h6',
 'M5 12a7 7 0 1 1 2 5l-3 1 1-6 4 3-2 2M12 8v4l3 2'];
 const glyph=(i=0)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${alchemy[i]}"/></svg>`;
 const eye=`<svg viewBox="0 0 66 66" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="33" cy="33" r="31"/><circle cx="33" cy="33" r="26" stroke-dasharray="1 3"/><path d="M5 33 33 5l28 28-28 28zM8 33q25-27 50 0-25 27-50 0ZM33 2v16m0 30v16M2 33h9m44 0h9"/><circle cx="33" cy="33" r="10"/><circle cx="33" cy="33" r="4" fill="currentColor"/></svg>`;
 // Quill, codex, teacup, gramophone and a six-sided die.
 const marks=[
  'M3 21 15 9M6 18c-1-8 5-14 15-16l-2 8-5 2h4q-3 6-12 6ZM4 22h10',
  'M12 6q-5-3-10-1v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14M6 4v8l2-2 2 2V5',
  'M3 10h14v2c0 10-14 10-14 0zM17 11q5-2 5 1t-6 4M3 21h15M7 7c-3-3 3-3 1-6M12 7c-2-2 3-3 1-5',
  'M9 10 18 2q-1 5 3 9l-11 2ZM9 11q-5 0-4 5M3 17h18v4H3zM9 15h8M16 5l3 4',
  'm12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M12 7h.2M6 12h.2M9 16h.2M15 17h.2M18 12h.2'
 ];
 const sectionMark=i=>`<path class="lm-symbol" display="none" d="${marks[i]}"/>`;
 const file=i=>'media/lotm/'+i+'.webp';
 const button=(id,title,cls='',attrs='')=>`<button type="button" class="${cls}" data-mystery="${id}" ${attrs}>${title}</button>`;
 const coin=`<span class="lm-coin" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="m4 8 3 3 2-5 3 5 3-5 2 5 3-3-2 7H6zM7 18h10M12 4v3M10.5 5.5h3"/></svg></span>`;
 const watchIcon=`<svg class="lm-pocket" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 20 24"><circle cx="10" cy="14" r="8"/><circle cx="10" cy="3.3" r="2.5"/><path d="M10 9v5l3 2M6 5h8"/></svg>`;
 const monocle=`<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" aria-hidden="true"><g stroke-width="2.2"><circle cx="45" cy="40" r="25"/><circle cx="45" cy="40" r="22" stroke-width=".7"/><path d="m35 39 12-13m-8 18 7-8" stroke-width="1.4"/><circle cx="68" cy="56" r="3"/></g><path d="M70 58Q82 87 57 83T28 77" stroke-width="2" stroke-dasharray="2 1.5"/></svg>`;
 const sceneNames={books:['贝克兰德','私人藏书室'],food:['廷根','莫雷蒂家'],music:['贝克兰德','皇家歌剧院'],games:['源堡','灰雾之上']};
 const active=()=>document.body.dataset.tapeTheme==='lotm';
 let journal,storageKey,damaged=false,timer,dialog,view,trail=[],selected=0;
 function read(){
   const key=learningKey+'.mysteries.1';
   if(storageKey!==key){
     storageKey=key;damaged=false;
     try{journal=M.restore(JSON.parse(localStorage.getItem(key)))}
     catch{journal=M.restore();damaged=true}
   }
   return journal;
 }
 function write(next){
   try{
     if(damaged)throw Error();
     localStorage.setItem(storageKey,JSON.stringify(next));journal=next;
     refresh();
     return true;
   }catch{
     const message='无法保存仪式记录，请检查本机存储。';
     if(dialog?.open)dialog.querySelector('[role=status]').textContent=message;
     else toast(message);
     return false;
   }
 }
 function schedule(){
   clearTimeout(timer);
   if(!active()||document.hidden)return;
   const now=new Date(),next=new Date(now);
   if(now.getDay()===1&&now.getHours()<15)next.setHours(15,0,0,0);
   else next.setHours(24,0,0,0);
   timer=setTimeout(calendarChange,Math.max(100,next-now+80));
 }
 function calendarChange(){
   schedule();
   if(!active()||document.hidden)return;
   refresh();
   if(dialog?.open&&['hall','week','clock'].includes(view))paint();
 }
 let cardBack;
 function sync(tape){
   if(tape==='lotm'){read();schedule()}
   else {cardBack=null;clearTimeout(timer);if(dialog?.open)close()}
 }
 const monogram=`<span class="lm-crest">${eye}</span>`;
 const rotate=M.rotation();
 let scene='home',illustration,card,context='';
 function sceneCard(id){
   scene=id;
   illustration=rotate(id);
   return miniature(illustration);
 }
 function miniature(i){
   // Only the common reverse is warmed. If the user taps sooner, the
   // entrance starts angled towards the already visible front.
   if(!cardBack&&!reduced.matches){
     cardBack=new Image();
     cardBack.fetchPriority='low';
     cardBack.src=file('back');
     cardBack.decode().catch(()=>{});
   }
   return button('card',`<span class="lm-picture"><img src="${file(i)}" alt="" width="450" height="800" decoding="async" draggable="false"></span>`,
     'lm-mini',`data-i="${i}" aria-label="翻看${names[i]}牌" aria-haspopup="dialog"`);
 }
 function moon(now){
   const age=(((now-Date.UTC(2000,0,6,18,14))/86400000/29.53059%1)+1)%1;
   const k=Math.cos(age*2*Math.PI);
   const phase=['新月','蛾眉月','上弦月','盈凸月','满月','亏凸月','下弦月','残月'][Math.round(age*8)%8];
   return `<svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor"><circle cx="16" cy="16" r="14"/><path fill="currentColor" stroke="none" transform="${age>.5?'translate(32 0) scale(-1 1)':''}" d="M16 4A12 12 0 0 1 16 28A${Math.abs(12*k)} 12 0 0 ${k>0?0:1} 16 4Z"/></svg>${phase}`;
 }
 function mast(practice){
   const company=state.nickname?esc(state.nickname)+'，今天':'黑荆棘安保公司';
   return `<section class="home-study lm-mast" aria-label="继续学习">
     <div class="lm-scene">
       <div class="lm-dateline">
         <h1 data-user-copy>${company}</h1>
         <button type="button" data-mystery="clock" aria-label="查看怀表和今日便笺" class="lm-date" data-lm-date>${dateText()}</button>
       </div>
       ${practice}
     </div>
     ${sceneCard('home')}
   </section><div class="lm-journal">
     ${button('path',rankText(),'lm-rank')}
     ${button('week',invitation(),'lm-letter')}
     ${button('coin',coin+'<span>抛金镑</span>','lm-toss','aria-label="抛金镑随机选练习"')}
     ${button('hall',monogram+'<span>灰雾之上</span>'+icon('arrow',16),'lm-hall','aria-label="进入灰雾之上"')}
   </div>`;
 }
 function startLabel(kind){
   const labels={'开始练习':['Start','練習開始'],'继续练习':['Resume','続ける'],
     '继续播放':['Play','再生'],'继续阅读':['Read on','続きを読む']};
   return `<b class="lm-start">${localeText(kind,...labels[kind])}${icon('arrow',20)}</b>`;
 }
 function dateText(){
   const d=new Date();
   return `${watchIcon}<time>${d.getMonth()+1} 月 ${d.getDate()} 日</time><span>${moon(d)}</span>`;
 }
 function invitation(){
   const fresh=read().seenWeek!==M.week(state).id;
   return `<i class="lm-wax ${fresh?'unread':''}" aria-hidden="true"><svg viewBox="0 0 36 32" fill="none" stroke="currentColor" stroke-width="1.25"><path d="M2 5h32v23H2zM2 6l16 11L34 6M2 28l12-13m8 0 12 13"/><path d="M5 8V3h26v5"/><circle cx="18" cy="16" r="5" class="lm-postmark"/><path d="M18 13v6m-3-3h6"/></svg></i><span>${fresh?'塔罗会来信':'塔罗会纪要'}</span>`;
 }
 function rankText(){
   const l=M.level(state,read());
   return `${glyph(journal.path)}<span><b>序列 ${l.sequence} · ${l.name}</b>
   <small>${l.ready?'可晋升':l.sequence?'魔药消化 '+l.percent+'%':'仪式完成'}</small><i style="--fill:${l.percent}%"></i></span>`;
 }
 function refresh(){
   if(!active())return;
   for(const [selector,draw] of [['.lm-rank',rankText],['.lm-letter',invitation],['[data-lm-date]',dateText]]){
     const el=document.querySelector(selector);
     if(el)el.innerHTML=draw();
   }
 }
 function banner(id){
   if(!active())return '';
   const [place,name]=sceneNames[id];
   const action=id==='games'?button('hall',monogram+'塔罗会','lm-book'):
     id==='books'?button('book',coin+' 随机选书','lm-book'):'';
   return `<div class="lm-banner lm-${id}"><div><strong>${name}</strong><small>${place}</small>${action}</div>${sceneCard(id)}</div>`;
 }
 function contents(){
   const j=read(), l=M.level(state,j);
   return `<div class="lm-sanctum">
     <div class="lm-horizon"><h2>灰雾之上</h2></div>
     ${miniature(illustration??rotate(scene))}
    </div><div class="lm-menu">
    ${button('path',glyph(j.path)+`<span>非凡途径<small>序列 ${l.sequence} · ${l.name}${l.ready?' · 可晋升':''}</small></span>`)}
    ${button('week',invitation())}
    ${button('clock',watchIcon+'<span>黄铜怀表<small>廷根的便笺</small></span>')}
    ${button('stars',glyph(20)+'<span>深红星辰<small>十席见闻</small></span>')}
    </div>`;
 }
 function paths(){
   const j=read(),l=M.level(state,j),rank=9-l.sequence,track=M.paths[j.path];
   return `<section class="lm-path-top"><div class="lm-vial" style="--fill:${l.percent}%">${glyph(j.path)}</div>
     <div><small>${track[9]}途径　/　序列 ${l.sequence}</small><h2>${l.name}</h2>
     <p>魔药消化 ${l.percent}%　·　${l.points} 点学识</p>
     ${l.sequence?button('promote',l.ready?'晋升 · '+track[rank+1]:`距「${track[rank+1]}」还差 ${l.next-l.points} 点`,'lm-gold',l.ready?'':'disabled'):'<p>你已经抵达序列 0。</p>'}</div></section>
     <div class="lm-scroll">
     <ol class="lm-ladder">${track.map((name,i)=>`<li ${i===rank?'aria-current="step"':''} class="${i<rank?'done':''}"><small>${9-i}</small>${name}</li>`).join('')}</ol>
     <p class="lm-note">每次练习得 1 点，每天有效学习每满一分钟得 1 点，打卡得 5 点。沿用已记录的学习成果，切换途径保留各自的晋升记录。</p>
     <h3>选择途径</h3><div class="lm-routes">${M.paths.map((p,i)=>button('route',glyph(i)+`<span>${p[9]}<small>序列 ${9-j.ranks[i]} · ${p[j.ranks[i]]}</small></span>`,'',`aria-pressed="${i===j.path}" data-i="${i}"`)).join('')}</div>
     </div>`;
 }
 function meeting(){
   const w=M.week(state),repeat=read().seenWeek===w.id;
   const start=new Date(w.begin+'T00:00:00'),end=new Date(w.id+'T00:00:00');
   const inWeek=t=>t>=start&&t<end;
   const words=Object.values(state.progress).filter(x=>inWeek(x.lastReview)).length;
   const books=Object.values(state.books).filter(x=>inWeek(x.updatedAt)).length;
   return `<section class="lm-paper">
    <div class="lm-seal">${eye}</div><small>${w.id}　/　星期一　15:00</small>
    <h2>${repeat?'塔罗会纪要':'来自灰雾的请柬'}</h2>
    <p>长桌旁为你留了一把高背椅。</p>
    <h3>${w.begin.replaceAll('-','.')} — ${w.end.replaceAll('-','.')}</h3>
    <dl>${[['练习次数',w.tasks],['有效学习',w.minutes+' 分钟'],['打卡天数',w.days+' 天'],['上周最后复习的词卡',words+' 张'],['上周最后阅读的书',books+' 本']].map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    ${repeat?'':button('sign','签收本周纪要','lm-gold')}
    <small>每周一 15:00 更新，按设备当地时间计算。</small></section>`;
 }
 function stars(){
   const [i,story]=constellations[selected];
   return `<div class="lm-stars">${constellations.map(([n],k)=>button('star',`<i></i>${names[n]}`,'',`data-i="${k}" aria-pressed="${selected===k}"`)).join('')}</div>
   <div class="lm-letterbox">${miniature(i)}<div><h2>${names[i]}</h2><p>${story}</p></div></div>`;
 }
 const notes={
   books:'愿你从书页的缝隙里，找到通往另一座城市的门。',
   food:'煤气灯还亮着。今晚的餐桌旁，记得为自己留一个位置。',
   music:'幕布升起之前，先听一听黑暗里的第一声琴弦。',
   games:'长桌旁又亮起一颗深红星辰。轮到你了。',
   hall:'雾气之中，一枚古老的印记浮现在长桌上。'
 };
 function viewer(){
   const story=context==='stars'?constellations[selected][1]:notes[context]||messages[card];
   const foil='<span class="lm-foil-cut" aria-hidden="true"><i class="lm-foil"></i></span>';
   return `<div class="lm-view">
    <button type="button" data-mystery="flip" class="lm-card" aria-label="${names[card]}，翻至牌背" aria-pressed="false">
     <span class="lm-tilt"><span class="lm-turner${cardBack?.complete&&cardBack.naturalWidth?' has-back':''}">
      <span class="lm-side"><img draggable="false" decoding="sync" alt="${names[card]}" src="${file(card)}" width="450" height="800">${foil}</span>
      <span class="lm-side lm-back"><img draggable="false" decoding="sync" alt="全知之眼" src="${file('back')}" width="450" height="800">${foil}</span>
     </span></span>
    </button>
    <div class="lm-caption"><h2><em>${roman[card]}</em>${names[card]}</h2><p>${story}</p><small>轻点翻面<span> · 滑动看反光</span></small></div>
   </div>`;
 }
 const find=selector=>dialog.querySelector(selector);
 // Cache geometry per gesture. Move only the card and its light layers,
 // at most once per frame. Nothing ticks while the card rests.
 function bindCard(b){
   const tilt=b.querySelector('.lm-tilt'),shine=b.querySelectorAll('.lm-foil');
   let bounds,raf=0,pointer,startX,startY,x,y,dragged=false,handled=false;
   const moved=e=>Math.hypot(e.clientX-startX,e.clientY-startY)>6;
   function flip(){
     const back=b.getAttribute('aria-pressed')!=='true';
     b.classList.add('touched');
     b.setAttribute('aria-pressed',String(back));
     b.setAttribute('aria-label',names[card]+(back?'，翻至正面':'，翻至牌背'));
   }
   function move(e){
     if(e.pointerId!==pointer&&(!e.isPrimary||e.pointerType!=='mouse'||pointer!=null))return;
     if(pointer!=null&&!dragged){
       if(!moved(e))return;
       dragged=true;
     }
     if(reduced.matches)return;
     bounds??=b.getBoundingClientRect();
     const clamp=n=>Math.min(1,Math.max(-1,n));
     x=clamp(2*(e.clientX-bounds.left)/bounds.width-1);
     y=clamp(2*(e.clientY-bounds.top)/bounds.height-1);
     if(!raf)raf=requestAnimationFrame(()=>{
       raf=0;
       if(!b.isConnected||reduced.matches)return;
       if(!tilt.style.transform)b.classList.add('tracking');
       tilt.style.transform=`rotateY(${x*19}deg) rotateX(${y*-13}deg)`;
       const back=b.getAttribute('aria-pressed')==='true';
       shine[Number(back)].style.transform=`translate3d(${(back?-1:1)*(x*24+y*8)}%,0,0)`;
     });
   }
   function rest(){
     cancelAnimationFrame(raf);raf=0;
     pointer=null;bounds=null;
     tilt.style.transform='';
     for(const layer of shine)layer.style.transform='';
     b.classList.remove('tracking');
   }
   b.addEventListener('pointerdown',e=>{
     if(!e.isPrimary||e.button!==0)return;
     handled=dragged=false;pointer=e.pointerId;startX=e.clientX;startY=e.clientY;
     b.setPointerCapture(pointer);
     bounds=b.getBoundingClientRect();
   });
   b.addEventListener('pointermove',move);
   b.addEventListener('pointerleave',()=>{if(pointer==null)rest()});
   // A fast flick can suppress Chromium's next compatibility click. Resolve
   // the touch on release and ignore its optional click, keeping keyboard activation.
   b.addEventListener('pointerup',e=>{
     if(e.pointerId!==pointer)return;
     const touch=e.pointerType==='touch';
     dragged=dragged||moved(e);
     handled=touch||dragged;
     rest();
     if(touch&&!dragged)flip();
   });
   for(const type of ['pointercancel','lostpointercapture']){
     b.addEventListener(type,e=>{if(e.pointerId===pointer)rest()});
   }
   b.addEventListener('click',e=>{
     if(handled&&e.detail){handled=false;return}
     flip();
   });
   return rest;
 }
 let releaseCard;
 function release(){
   releaseCard?.();releaseCard=null;
 }
 function clock(){
   const d=new Date();
   const notes=[
     '还剩六便士。买一条黑麦面包，路上别忘了给梅丽莎带颗糖。',
     '周一，下午三点。把窗帘拉好，留一把椅子给远方的朋友。',
     '旧书商送来一页日记。最后一行竟是熟悉的方块字。',
     '窗台的乌鸦叼走了一片镜片。奇怪，昨天它明明只有两只眼睛。',
     '廷根站的旧车票夹在书里。背面有一行铅笔字，记得回家吃饭。',
     '今晚练习灵摆。先合上书，再试着想起今天读过的第一句话。',
     '茶壶旁放着一枚修好的齿轮。怀表终于又开始走了。'
   ];
   const dial=Array.from({length:12},(_,i)=>`<text x="${100+68*Math.sin(Math.PI*i/6)}" y="${105-68*Math.cos(Math.PI*i/6)}">${roman[i||12]}</text>`).join('');
   return `<section class="lm-paper"><button type="button" data-mystery="secret" class="lm-watch" aria-label="查看怀表背面"><svg viewBox="0 0 200 200" aria-hidden="true" text-anchor="middle">
     <circle cx="100" cy="100" r="95" stroke-width="6" stroke="#ad8547" fill="#201a19"/>
     <circle cx="100" cy="100" r="85" stroke-width="5" stroke="#eac789" stroke-dasharray="1.5 7.4" fill="none"/>
     <circle cx="100" cy="100" r="55" stroke="#ac834e" fill="none"/>${dial}
     <g transform="rotate(${30*d.getHours()+.5*d.getMinutes()+d.getSeconds()/120} 100 100)"><path d="M100 111V62" stroke="#f2d38f" stroke-width="5" class="lm-hour"/></g>
     <g transform="rotate(${6*d.getMinutes()+.1*d.getSeconds()} 100 100)"><path d="M100 110V48" stroke="#fde7b3" stroke-width="3" class="lm-minute"/></g>
     <g transform="rotate(${6*d.getSeconds()} 100 100)"><path d="M100 118V24" stroke="#dc6259" stroke-width="1.5" class="lm-second"/></g>
     <circle cx="100" cy="100" r="4" fill="#eac789"/></svg></button>
     <h2>廷根的便笺</h2><p>${notes[d.getDay()]}</p>
     <small>轻触表盘，翻到背面。</small></section>`;
 }
 // Interaction feedback belongs to the pressed control. Avoid a second
 // composited layer and a synchronous layout read on every navigation.
  const panels={clock,hall:contents,path:paths,week:meeting,stars,card:viewer};
 const titles={clock:'黄铜怀表',hall:'塔罗会',path:'非凡途径',week:'周一聚会',stars:'深红星辰',card:'星象'};
 function paint(restore){
   release();
   dialog.dataset.panel=view;
   dialog.innerHTML=`<div class="lm-head">${trail.length?button('back',icon('back',18),'','aria-label="返回"'):'<span class="lm-spacer" aria-hidden="true"></span>'}<b>${view==='card'?(context==='home'?'黑荆棘安保公司':sceneNames[context]?.[1]||'灰雾之上'):titles[view]}</b>${button('close',icon('close',18),'','aria-label="关闭"')}</div>
    <div role="status" aria-live="polite"></div><div class="lm-body">${panels[view]()}</div>`;
   dialog.scrollTop=restore?.top||0;
   let focus=restore?.focus&&find(restore.focus);
   if(view==='card')releaseCard=bindCard(find('.lm-card'));
   (focus||find('[data-mystery=close]')).focus({preventScroll:true});
 }
 function open(page='hall'){
   if(!active())return;
   if(!dialog){
     dialog=document.createElement('dialog');
     dialog.id='lotm';
     dialog.setAttribute('aria-label','诡秘之主 · 灰雾之上');
     dialog.addEventListener('cancel',e=>{e.preventDefault();back()});
     document.body.append(dialog);
   }
   let restore;
   if(!dialog.open){
     trail=[];
     dialog.showModal();
     document.body.classList.add('lm-open');
     window.Android?.setMysteryOverlay?.(true);
     if(route==='rhine')layoutRhineRoom();
   }else if(view!==page){
     const prior=trail.findIndex(entry=>entry.page===page);
     if(prior>=0){
       restore=trail[prior];
       trail.length=prior;
     }else{
       const b=dialog.contains(document.activeElement)&&document.activeElement.closest('[data-mystery]');
       const focus=b?`[data-mystery="${b.dataset.mystery}"]${b.dataset.i===undefined?'':'[data-i="'+b.dataset.i+'"]'}`:null;
       trail.push({page:view,top:dialog.scrollTop,focus});
     }
   }
   view=page;paint(restore);
 }
 function close(){
   release();dialog.close();dialog.replaceChildren();
   document.body.classList.remove('lm-open');
   window.Android?.setMysteryOverlay?.(false);
   if(route==='rhine')layoutRhineRoom();
   view=null;trail=[];
 }
 function back(){
   if(!dialog?.open)return false;
   if(trail.length){
     const previous=trail.pop();
     view=previous.page;paint(previous);
   }
   else close();
   return true;
 }
 function toss(b,book){
   if(b.disabled)return;
   const pick=list=>list[Math.floor(Math.random()*list.length)];
   const buttons=[...document.querySelectorAll('[data-action="today-words"],[data-action="today-reading"],[data-action="typing-quick-start"]')];
   const target=pick(buttons);
   const done=()=>{
     b.disabled=false;
     if(!b.isConnected||!active())return;
     if(!book){target?.click();return}
     const added=onlineShelfIds().map(onlineShelfBook).filter(Boolean);
     const works=webMode?added.filter(x=>x.web&&x.bid):[...readingBooks,...state.localBooks,...added.filter(x=>!x.web)];
     if(!works.length){toast('书架上暂时没有可抽取的书。');return}
     const work=pick(works);
     if(findReadingBook(work.id))openBook(null,findReadingBook(work.id));
     else openOnlineShelfBook(work.id);
   };
   b.disabled=true;
   if(reduced.matches)return done();
   b.querySelector('.lm-coin').animate([{transform:'none'},{transform:'translateY(-21px) rotateY(540deg)',offset:.44},{transform:'rotateY(1080deg)'}],{duration:530,easing:'ease-in-out'}).finished.then(done,()=>{b.disabled=false});
 }
 document.addEventListener('click',e=>{
   if(!active())return;
   const b=e.target.closest('[data-mystery]');
   if(!b||b.disabled)return;
   const id=b.dataset.mystery,i=Number(b.dataset.i);
   if(id==='close')return close();
   if(id==='back')return back();
   if(id==='coin'||id==='book')return toss(b,id==='book');
   if(id==='sign'){
     if(write({...read(),seenWeek:M.week(state).id}))paint();
     return;
   }
   if(id==='card'){
     card=i;context=view||scene;
     return open('card');
   }
   if(id==='secret'){
     if(b.classList.toggle('turned')){
       b.innerHTML=monocle;
       find('.lm-paper h2').textContent='一枚单片眼镜';
       find('.lm-paper p').textContent='表盖上多了一道不属于你的指纹。再看一眼，秒针似乎倒退了一格。';
       find('.lm-paper small').textContent='再轻触一次，合上表盖。';
       b.setAttribute('aria-label','回到表盘');
     }else paint();
     return;
   }
   if(id==='star'){
     selected=i;paint({top:dialog.scrollTop,focus:`[data-mystery=star][data-i="${i}"]`});return;
   }
   if(id==='route'){
     if(write({...read(),path:i}))paint();
     return;
   }
   if(id==='promote'){
     const next=M.promote(state,read());
     if(next===journal||!write(next))return;
     paint();
     find('.lm-path-top').classList.add('ascending');
     find('[role=status]').textContent='晋升成功 · 序列 '+M.level(state,next).sequence;
     return;
   }
   if(Object.hasOwn(panels,id))open(id);
 });
 document.addEventListener('visibilitychange',calendarChange);
 reduced.addEventListener('change',()=>{
   if(view==='card')releaseCard?.();
 });
 function syncPlayerMark(brand){
   const mark=brand.querySelector('.lm-mini');
   if(!active()||(route!=='rhine'&&route!=='music')){mark?.remove();return}
   if(!mark)brand.insertAdjacentHTML('afterbegin',sceneCard('music'));
 }
 return {open,back,sync,mast,startLabel,banner,refresh,monogram,sectionMark,syncPlayerMark};
})();
