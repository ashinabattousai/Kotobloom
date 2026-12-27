/* Two local interface themes. Motion shares the navigation spring and has no idle render loop. */
const PersonaUI=(()=>{
 'use strict';
 const enabled=t=>t==='p5r'||t==='p3r';
 const reduce=matchMedia('(prefers-reduced-motion:reduce)');
 const names={home:'STUDY',books:'READ',book:'READ','food-diary':'MEAL',music:'MUSIC',rhine:'MUSIC','personal-listening':'MUSIC',theater:'CINEMA',
  games:'PLAY',settings:'SET UP',words:'WORDS',listen:'LISTEN',chat:'TALK',typing:'TYPE',cover:'COVER'};
 const snap='cubic-bezier(.16,.86,.26,1)',flow='cubic-bezier(.2,.67,.26,1)';
 let tape='',red=false,depth,orbit,beam,ring,controller,press,impact;
 const feedback=new Set();
 function date(theme){
  if(!enabled(theme))return '';
  const now=new Date(),pad=n=>String(n).padStart(2,'0');
  const week=['SUN','MON','TUE','WED','THU','FRI','SAT'][now.getDay()];
  return `<time class="scene-date" datetime="${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}"><b>${pad(now.getMonth()+1)}</b><i>/</i><b>${pad(now.getDate())}</b><em>${week}</em></time>`;
 }
 // The optional local build displays personal still wallpapers independently
 // from animated lettering, light rays and controls. Only a choice index is saved.
 const wallpaperRoot=document.documentElement.dataset.personaWallpapers;
 const wallpapers={
  p5r:[['p5-time','Take Your Time','P5'],['p5-joker','Joker 与亚森','P5S'],
       ['p5-futaba','佐仓双叶','P5'],['p5-makoto','新岛真','P5']],
  p3r:[['p3-hero','结城理','P3R'],['p3-aigis','埃癸斯','P3R · Episode Aegis'],
       ['p3-party','特别课外活动部','P3R'],['p3-school','月光馆学园','P3R']]
 };
 function wallpaperUrl(id){
  return 'url("'+new URL(wallpaperRoot+id+'.jpg',document.baseURI).href+'")';
 }
 function current(theme){
  const choices=wallpapers[theme];
  return choices[state.personaCovers?.[theme]]||choices[0];
 }
 function syncArt(theme){
  if(!wallpaperRoot)return;
  const body=document.body;
  for(const id of Object.keys(wallpapers))body.style.setProperty('--poster-'+id,wallpaperUrl(current(id)[0]));
  if(!enabled(theme)){
   delete body.dataset.wallpaper;
   body.style.removeProperty('--music-art');
   return;
  }
  body.dataset.wallpaper=current(theme)[0];
  body.style.setProperty('--music-art',wallpaperUrl(theme==='p5r'?'p5-futaba':'p3-party'));
 }
 function wallpaperOptions(theme){
  if(!wallpaperRoot||!enabled(theme))return [];
  return wallpapers[theme].map(entry=>({label:entry[1]+' · '+entry[2],selected:entry===current(theme)}));
 }
 function wallpaperChoices(box,theme){
  const examples=document.documentElement.hasAttribute('data-has-examples')&&window.Android?.previewMediaExamples;
  box.classList.toggle('wallpaper-preview',Boolean(enabled(theme)&&(wallpaperRoot||examples)));
  if(!enabled(theme))return;
  if(wallpaperRoot)appendWallpaperPicker(box,theme);
  if(examples){
   const open=document.createElement('button');
   open.type='button';open.className='btn secondary media-examples';
   open.textContent=localeText('体验影音示例','Try the media samples','メディアのサンプルを試す');
   open.onclick=()=>Android.previewMediaExamples(theme,document.body.dataset.theme==='dark');
   box.append(open);
  }
 }
 function appendWallpaperPicker(box,theme){
  const choices=wallpapers[theme];
  const row=document.createElement('div');
  row.className='wallpaper-row';
  row.setAttribute('role','group');
  row.setAttribute('aria-label',localeText('主题壁纸','Theme wallpaper','テーマの壁紙'));
  const credit=document.createElement('small');
  credit.className='wallpaper-credit';
  credit.dataset.userCopy='';
  function select(){
   row.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',choices[i]===current(theme)));
   const [,name,source]=current(theme);
   box.querySelector('.tape-cover-content strong').textContent=name;
   box.querySelector('.tape-cover-content small').textContent=source;
   credit.textContent='© ATLUS  © SEGA';
  }
  for(const [index,[,name]] of choices.entries()){
   const button=document.createElement('button');
   button.type='button';
   button.dataset.wallpaperIndex=index;
   button.textContent=name;
   button.onclick=()=>{
    if(theme!==activeCoverTheme()||current(theme)===choices[index])return;
    if(!updateLearning({personaCovers:{...state.personaCovers,[theme]:index}}))return;
    syncArt(theme);
    select();
   };
   row.append(button);
  }
  const note=document.createElement('small');
  note.className='wallpaper-note';
  note.textContent=localeText('自选图片优先显示，恢复默认封面后可使用主题壁纸。','Restore the default cover to use theme wallpapers.','テーマ壁紙を使うには表紙を初期設定に戻してください。');
  box.append(row,credit,note);
  select();
 }
 function poster(){
  if(wallpaperRoot){
   return '<div class="persona-poster still-cover" aria-hidden="true"><div class="wallpaper-portrait"></div><img class="persona-photo" alt="" decoding="async"></div>';
  }
  return '<div class="persona-poster" aria-hidden="true"><div class="persona-piece"></div><div class="persona-details"></div><img class="persona-photo" alt="" decoding="async"></div>';
 }
 function lettering(theme){
  return enabled(theme)?'<span class="poster-type" lang="en" aria-hidden="true"><i>S</i><i>t</i><i>u</i><i>d</i><i>y</i><b>!</b></span>':'';
 }
 function animate(node,frames,duration,delay=0,group=feedback,easing=red?snap:flow){
  if(!node||reduce.matches||document.hidden)return;
  const animation=node.animate(frames,{duration,delay,fill:'backwards',easing});
  group.add(animation);
  animation.onfinish=animation.oncancel=()=>group.delete(animation);
  return animation;
 }

 // Shift two independent layers without measuring the rail or redrawing any canvas.
 // The Android release animation uses the same sampled positions as the thumb.
 function pose(x,power){
  const offset=(x-2)*3;
  return [
   'translate3d('+offset+'vw,'+(-power*1.8)+'vh,0) rotate('+(x*(red?13:24)+power*9)+'deg) scale('+(1+power*.12)+')',
   'translate3d('+(-offset*1.8)+'vw,'+(power*3.6)+'vh,0) skewX('+(-12+offset*.6)+'deg)'
  ];
 }
 function track(x,power){
  if(!depth||reduce.matches)return;
  const frame=pose(x,power);
  orbit.style.transform=frame[0];
  beam.style.transform=frame[1];
 }
 function coast(states,timing){
  if(!depth||reduce.matches)return [];
  const poses=states.map(([x,,pressure])=>pose(x,pressure));
  return [orbit,beam].map((node,index)=>node.animate(poses.map(frame=>({transform:frame[index]})),timing));
 }
 function handles(node){
  return Boolean(depth&&node&&!node.matches(':disabled,[aria-disabled=true]')&&
   !node.closest('.archive-stage,.album-rack,.in-reader,.theater-immersive,.watching-anime'));
 }
 function reset(){
  release(true);
  for(const a of feedback)a.cancel();
  feedback.clear();
  impact?.remove();impact=null;
 }
 function scene(theme){
  if(theme===tape){
   if(wallpaperRoot&&enabled(theme)&&document.body.dataset.wallpaper!==current(theme)[0])syncArt(theme);
   return;
  }
  document.querySelector('.persona-cut')?.remove();
  controller?.abort();
  reset();
  depth?.remove();depth=orbit=beam=ring=null;
  tape=theme;red=theme==='p5r';
  syncArt(theme);
  if(!enabled(theme))return;
  depth=document.createElement('div');
  depth.className='persona-depth';
  depth.setAttribute('aria-hidden','true');
  depth.innerHTML='<div class="persona-orbit"><i></i><b></b><em></em></div><div class="persona-ray"><i></i></div>';
  orbit=depth.firstElementChild;ring=orbit.firstElementChild;beam=depth.lastElementChild;
  document.querySelector('.ambient-scene').append(depth);
  controller=new AbortController();
  const opts={capture:true,passive:true,signal:controller.signal};
  document.addEventListener('pointerdown',e=>{
   if(e.button===0&&e.isPrimary)begin(e);
  },opts);
  document.addEventListener('pointermove',e=>{
   if(press&&press.id===e.pointerId&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>12)release(true);
  },opts);
  for(const type of ['pointerup','pointercancel']){
   document.addEventListener(type,e=>{if(press?.id===e.pointerId)release(type==='pointercancel')},opts);
  }
  document.addEventListener('click',e=>{
   if(e.detail===0&&e.isTrusted){begin(e);release(false)}
  },opts);
  // A focus change *between* controls must not cancel the new press.
  window.addEventListener('blur',reset,{signal:controller.signal});
  reduce.addEventListener('change',reset,opts);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)reset()},opts);
 }
 function begin(e){
  const node=e.target.closest('button,a[href],summary,#app-sections label,[role=button]');
  if(reduce.matches||!handles(node)||document.hidden)return;
  reset();
  const target=node.querySelector(':scope > .section-pair svg')||node;
  const key=e.type==='click';
  const box=key?node.getBoundingClientRect():null;
  const x=key?box.left+box.width/2:e.clientX,y=key?box.top+box.height/2:e.clientY;
  const pose=red?{scale:'.94',translate:'3px 3px',rotate:'-2deg'}:{scale:'.95',translate:'0 2px',rotate:'0deg'};
  const rest={scale:'1',translate:'0 0',rotate:'0deg'};
  const down=target.animate([rest,pose],{duration:red?72:105,easing:'ease-out',fill:'forwards'});
  node.classList.add('persona-pressed');
  press={target,node,down,x,y,id:e.pointerId,pose,rest};
  // The transient overlay follows the contact, including keyboard activation.
  impact=document.createElement('div');
  impact.className='persona-impact';impact.setAttribute('aria-hidden','true');
  impact.style.left=x+'px';impact.style.top=y+'px';
  impact.innerHTML='<i></i><b></b><em></em>';
  (node.closest('dialog[open]')||document.body).append(impact);
  animate(impact,[{scale:.25,opacity:0},{scale:1,opacity:1}],110);
  animate(beam.firstElementChild,[{translate:'-12% 0',opacity:.26},{translate:'3% 0',opacity:.93},{translate:'0 0',opacity:1}],red?250:420);
  if(node.classList.contains('typing-entry')){
   animate(node.parentNode.querySelector('.persona-piece'),red?
    [{scale:1},{scale:1.12,rotate:'-5deg'},{scale:1,rotate:'0deg'}]:
    [{translate:'0 0'},{translate:'0 -5%'},{translate:'0 0'}],red?240:500);
  }
 }
 function release(cancel){
  if(!press)return;
  const {target,node,down,pose,rest}=press;
  press=null;
  down.cancel();
  node.classList.remove('persona-pressed');
  if(cancel||reduce.matches||document.hidden){impact?.remove();impact=null;return}
  if(target.isConnected){
   const recoil=red?{scale:'1.05',rotate:'1.4deg',translate:'-1px -1px'}:{scale:'1.025',rotate:'0deg',translate:'0 -1px'};
   animate(target,[pose,{...recoil,offset:.58},rest],red?215:345);
  }
  const burst=impact;
  if(!burst)return;
  const duration=red?285:435;
  const a=animate(burst,[{opacity:1,scale:.68},{opacity:.94,scale:1,offset:.4},{opacity:0,scale:red?1.2:1.46}],duration);
  for(const [i,child] of Array.from(burst.children).entries()){
   const end=red?['-29px 12px','24px -16px','12px -13px'][i]:['0 0','0 0','12px -19px'][i];
   animate(child,[{scale:.32,translate:'0 0'},{scale:1,translate:end}],duration,i*13);
  }
  if(a)a.finished.then(()=>{burst.remove();if(impact===burst)impact=null},()=>burst.remove());
  else burst.remove();
 }

 // Both title sequences are interruptible. They only animate interface layers,
 // never a snapshot of the old page, the user's cover or the native player.
 function stageCut(word,back,play){
  let cut=document.querySelector('.persona-cut');
  const kind=red?'press':'tide';
  if(!cut){
   cut=document.createElement('div');
   cut.className='persona-cut';
   cut.setAttribute('aria-hidden','true');
   document.body.append(cut);
  }
  if(cut.dataset.kind!==kind){
   cut.dataset.kind=kind;
   cut.innerHTML=red?
    '<div class="ink-paper"></div><div class="ink-tape"></div><div class="ink-star"></div><strong></strong>':
    '<div class="tide-pool"></div><div class="tide-wave"></div><div class="tide-dial"></div><div class="tide-foam"></div><strong></strong>';
  }
  const title=cut.lastElementChild;
  if(red){
   // The two torn paper edges enter from opposite sides. Letters land on
   // alternating baselines, then the entire word peels away in reading order.
   const [paper,tape,star]=cut.children;
   const side=back?-1:1,ms=625;
   const slide=(node,dir,tilt,delay)=>play(node,[
    {transform:'translateX('+(-114*dir)+'%) rotate('+tilt+'deg)',easing:snap},
    {transform:'translateX('+(dir*2)+'%) rotate('+tilt+'deg)',offset:.29},
    {transform:'translateX('+(-dir*2)+'%) rotate('+tilt+'deg)',offset:.68,easing:'ease-in'},
    {transform:'translateX('+(114*dir)+'%) rotate('+tilt+'deg)'}
   ],ms-delay,delay,'linear');
   play(cut,[{opacity:0},{opacity:1,offset:.09},{opacity:1,offset:.83},{opacity:0}],ms,0,'linear');
   slide(paper,side,-8,0);
   slide(tape,-side,-5,39);
   play(star,[{transform:'rotate(-55deg) scale(.05)',opacity:0},{transform:'rotate(14deg) scale(1.15)',opacity:1,offset:.29},
    {transform:'rotate(7deg) scale(1)',opacity:1,offset:.67},{transform:'rotate(42deg) scale(0)',opacity:0}],440,95,'linear');
   title.replaceChildren(...Array.from(word,letter=>{
    const tile=document.createElement('span');
    tile.textContent=letter;
    return tile;
   }));
   for(const [i,tile] of Array.from(title.children).entries()){
    const tilt=i%2?-1:1;
    const lag=76+18*(back?word.length-1-i:i);
    play(tile,[{transform:'translateY('+(tilt*82)+'%) rotate('+(tilt*18)+'deg) scale(1.44)',opacity:0},
     {transform:'translateY(0) rotate(0) scale(.93)',opacity:1,offset:.24},
     {transform:'none',opacity:1,offset:.34},{transform:'none',opacity:1,offset:.73},
     {transform:'translateY('+(-tilt*46)+'%) scale(.8)',opacity:0}],ms-lag-44,lag,'linear');
   }
  }else{
   // The clock stays centred as the water rises. A separate ring expands
   // through the word, leaving the page visible through the ripple.
   const [pool,wave,dial,foam]=cut.children;
   title.textContent=word;
   title.dataset.reflection=word;
   const ms=810,sign=back?-1:1;
   play(cut,[{opacity:0},{opacity:1,offset:.18},{opacity:1,offset:.62},{opacity:0}],ms,0,'linear');
   play(pool,[{transform:'translateY('+(sign*88)+'%) scale(.76)'},{transform:'translateY(2%) scale(1)',offset:.45},
    {transform:'translateY('+(-sign*37)+'%) scale(1.1)'}],ms,0,'cubic-bezier(.24,.46,.24,.99)');
   play(wave,[{transform:'scale(.14)',opacity:.2},{transform:'scale(.92)',opacity:1,offset:.47},
    {transform:'scale(1.55)',opacity:0}],ms,0,'cubic-bezier(.25,.58,.34,1)');
   play(dial,[{transform:'scale(.66) rotate('+(-sign*106)+'deg)',opacity:0},
    {transform:'scale(1) rotate('+(-sign*12)+'deg)',opacity:1,offset:.49},
    {transform:'scale(1.17) rotate('+(sign*27)+'deg)',opacity:0}],ms,0,'ease-out');
   play(foam,[{transform:'translateY('+(sign*38)+'%)',opacity:0},{opacity:1,offset:.32},
    {transform:'translateY('+(-sign*50)+'%)',opacity:0}],ms-55,55,'ease-out');
   play(title,[{transform:'translateY('+(sign*66)+'%)',opacity:0},{transform:'translateY(2%)',opacity:1,offset:.32},
    {transform:'translateY(-3%)',opacity:1,offset:.68},{transform:'translateY('+(-sign*40)+'%)',opacity:0}],
    ms-145,100,'cubic-bezier(.24,.54,.34,.95)');
  }
 }
 function transition(from,to,changed,running){
  if(!depth||reduce.matches||from===to||document.body.matches('.keyboard-open,.in-reader,.theater-immersive,.watching-anime')||
    document.hidden||document.querySelector('dialog[open]'))return false;
  const play=(node,frames,duration,delay=0,easing)=>animate(node,frames,duration,delay,running,easing);
  const reverse=window.AppMotion.back;
  const routeName=names[to];
  const major=changed||to==='settings'||from==='settings'||to==='theater'||to==='rhine'||(from==='theater'&&to==='music');
  if(major&&from){
   stageCut(routeName||names[document.body.dataset.section]||'',reverse,play);
   play(ring,red?[{rotate:'-36deg',scale:.63},{rotate:'6deg',scale:1.07},{rotate:'0deg',scale:1}]:
    [{rotate:'-100deg',scale:.75},{rotate:'0deg',scale:1}],red?380:760);
  }
  const active=document.querySelector('#app-sections input:checked+label svg');
  if(changed)play(active,red?[{scale:.55,rotate:'-18deg'},{scale:1.28,rotate:'7deg'},{scale:1,rotate:'0deg'}]:
   [{scale:.72,translate:'0 5px'},{scale:1.13,translate:'0 -2px'},{scale:1,translate:'0 0'}],red?225:390,105);
  if(to==='rhine'||to==='theater'||(from==='theater'&&to==='music'))return major;
  const main=document.querySelector('#main');
  const title=main?.querySelector('.welcome-strip,.archive-header,.food-heading,.game-hub h1,.record-header,.page-title,.section-head h2');
  const artwork=main?.querySelector('.reading-library .archive-stage,.intake-card,.library-mast .archive-caption,.arcade-machine');
  const lead=major&&from?(red?175:245):0;
  const enter=red?[{translate:reverse?'28px -5px':'-28px 5px',opacity:.18},{translate:'4px -1px',opacity:1,offset:.65},{translate:'0 0'}]:
   [{opacity:.12,translate:reverse?'-16px 12px':'18px -12px'},{opacity:1,translate:'0 0'}];
  play(title,enter,red?225:360,lead);
  play(artwork,red?[{translate:'-24px 3px',rotate:'-3deg'},{translate:'4px 0',rotate:'1deg',offset:.62},{translate:'0 0',rotate:'0deg'}]:
    [{opacity:.25,translate:'0 18px'},{opacity:1,translate:'0 0'}],red?260:420,lead+35);
  const poster=main?.querySelector('.persona-poster');
  if(poster){
   play(poster.querySelector('.persona-piece'),red?
    [{scale:1.24,rotate:'-10deg',translate:'16% -4%'},{scale:.97,rotate:'3deg',translate:'-1% 1%',offset:.72},{scale:1,rotate:'0deg',translate:'0 0'}]:
    [{scale:.86,rotate:'-16deg',translate:'3% 15%'},{scale:1,rotate:'0deg',translate:'0 0'}],red?335:655,lead);
   play(poster.querySelector('.persona-details'),[{opacity:0,scale:.55,rotate:'-15deg'},{opacity:1,scale:1,rotate:'0deg'}],red?350:780,lead+40);
   main.querySelectorAll('.poster-type > *').forEach((node,i)=>play(node,
    [{opacity:.05,translate:red?'20px 10px':'0 18px'},{opacity:1,translate:'0 0'}],red?175:310,lead+35+i*24));
  }
  const row=main?.querySelector('.tape-trio,.edition-actions,.food-actions,.arcade-empty,.settings-fields');
  if(row)Array.from(row.children).filter(n=>n.matches('button,.settings-field')).slice(0,4).forEach((node,i)=>{
   play(node,red?[{translate:'-16px 6px',opacity:.25},{translate:'0 0',opacity:1}]:
    [{translate:'0 12px',opacity:.15},{translate:'0 0',opacity:1}],red?175:285,lead+70+i*32);
  });
  return Boolean(major||title||artwork||poster||row);
 }
 return {enabled,date,poster,lettering,transition,track,coast,scene,handles,wallpaperChoices,wallpaperOptions};
})();
