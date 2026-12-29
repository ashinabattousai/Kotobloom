/* Interruptible content motion; nav/search retain their existing glass geometry. */
(()=>{'use strict';
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const floatingPlayers=[
  ['lesson',document.querySelector('#lesson-player')],
  ['speech',document.querySelector('#global-player')],
  ['record',document.querySelector('#record-mini')],
  ['personal',document.querySelector('#music-mini')]
 ];
 const slot=document.querySelector('#media-mini-slot');
 new ResizeObserver(()=>{
  document.body.style.setProperty('--media-mini-height',slot.offsetHeight+'px');
 }).observe(slot);
 const lastPlayed=new Map();
 let playbackOrder=0;
 function syncFloatingPlayers(){
  const {body}=document;
  const unavailable=['in-reader','modal-open','keyboard-open'].some(name=>body.classList.contains(name));
  const ordered=floatingPlayers.filter(([name,node])=>!node.hidden&&(name!=='speech'||node.hasAttribute('data-playing')))
   .sort((a,b)=>Number(b[1].hasAttribute('data-playing'))-Number(a[1].hasAttribute('data-playing'))
    || (lastPlayed.get(b[1])||0)-(lastPlayed.get(a[1])||0));
  const active=unavailable?'none':ordered[0]?.[0]||'none';
  if(body.dataset.floatingPlayer!==active)body.dataset.floatingPlayer=active;
 }
 const playerObserver=new MutationObserver(records=>{
  for(const record of records){
   if(record.attributeName==='data-playing'&&record.target.hasAttribute('data-playing')&&record.oldValue===null){
    lastPlayed.set(record.target,++playbackOrder);
   }
  }
  syncFloatingPlayers();
 });
 for(const [,node] of floatingPlayers)playerObserver.observe(node,{
  attributes:true,attributeOldValue:true,attributeFilter:['hidden','data-playing']
 });
 playerObserver.observe(document.body,{attributes:true,attributeFilter:['class']});
 syncFloatingPlayers();
 const disclosureSelector='.quick-tools[open],.online-shelf-menu[open],.game-platform details[open],.personal-material > details[open],.record-queue-actions[open],.record-menu[open],.theater-playback-tools[open]';
 function closeFloatingDisclosures(target=null,restoreFocus=false){
  if(document.querySelector('#modal[open]'))return false;
  let closed=false;
  for(const disclosure of document.querySelectorAll(disclosureSelector)){
   if(target&&disclosure.contains(target))continue;
   disclosure.open=false;
   if(restoreFocus)disclosure.querySelector('summary')?.focus({preventScroll:true});
   closed=true;
  }
  return closed;
 }
 document.addEventListener('click',event=>closeFloatingDisclosures(event.target),true);
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&closeFloatingDisclosures(null,true)){
   event.preventDefault();
   event.stopPropagation();
  }
 },true);
 const pageAnimations=new Set();
 let pressed=null,pressAnimation=null,start=null,lastHaptic=0;
 function stopPageMotion(){
  for(const animation of pageAnimations)animation.cancel();
  pageAnimations.clear();
 }
 const tabs=['home','words','chat','listen','settings'];
 function release(){
  if(pressAnimation){pressAnimation.cancel();pressAnimation=null;}
  if(pressed?.isConnected&&!reduced.matches){const el=pressed;const a=el.animate([{scale:'.975'},{scale:'1'}],{duration:220,easing:'cubic-bezier(.2,.8,.2,1)'});a.onfinish=()=>a.cancel();}
  pressed=null;start=null;
 }
 window.AppMotion={back:false,navigate(from,to,sectionChanged){
  stopPageMotion();
  // The rail already animates selection. Keep fixed controls anchored during a room change.
  if(!reduced.matches&&from!==to&&PersonaUI.transition(from,to,sectionChanged,pageAnimations))return;
  if(sectionChanged){
   if(!reduced.matches&&document.body.dataset.tapeTheme==='lotm'){
    const scene=document.querySelector('.lm-banner,.lm-mast');
    scene?.animate([{opacity:.55,translate:'0 5px'},{opacity:1,translate:'none'}],{duration:300,easing:'ease-out'});
   }
   return;
  }
  // Neither SurfaceView participates in a transform on the web content.
  if((from==='theater'&&to==='rhine')||(from==='rhine'&&to==='theater'))return;
  if(reduced.matches||from===to||document.body.classList.contains('keyboard-open')||
     (to==='lookup'&&window.Android?.startupInsets))return;
  const main=document.querySelector('#main');if(!main)return;
  const tabSwitch=tabs.includes(from)&&tabs.includes(to)&&!this.back;
  const direction=tabSwitch?'translateY(8px)':this.back?'translateX(-12px)':'translateX(12px)';
  // Transforming an ancestor would change the containing block of fixed controls.
  const pinned='.reader-player,.book-toolbar,.book-peek,.composer,.archive-dock,.reader-wall,.reader-edge,.reader-info,.book-top';
  const children=[...main.children].filter(el=>!el.matches(pinned)&&!el.querySelector(pinned));
  children.forEach((child,index)=>{
   const animation=child.animate(
    [{opacity:.58,transform:direction},{opacity:1,transform:'none'}],
    {duration:tabSwitch?190:240,delay:Math.min(index,3)*14,fill:'backwards',easing:'cubic-bezier(.22,1,.36,1)'}
   );
   pageAnimations.add(animation);
   animation.onfinish=()=>pageAnimations.delete(animation);
  });
 }};
 const back=window.appBack;window.appBack=()=>{AppMotion.back=true;try{return closeFloatingDisclosures(null,true)||back();}finally{AppMotion.back=false;}};
 document.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;const el=e.target.closest('button,a[href],summary');
  if(!el||el.disabled||el.closest('#nav,.fluid-rail,.archive-stage')||PersonaUI.handles(el))return;
  release();pressed=el;start={x:e.clientX,y:e.clientY};
  if(!reduced.matches)pressAnimation=el.animate([{scale:'1'},{scale:'.975'}],{duration:90,fill:'forwards',easing:'ease-out'});
 },{passive:true});
 document.addEventListener('pointermove',e=>{if(start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>10)release();},{passive:true});
 for(const type of ['pointerup','pointercancel'])document.addEventListener(type,release,{passive:true});
 window.addEventListener('blur',release);
 document.addEventListener('click',e=>{const el=e.target.closest('button,a[href],summary');if(!e.isTrusted||!el||el.disabled||el.matches('.archive-stage'))return;const now=performance.now();if(now-lastHaptic<80)return;lastHaptic=now;window.Android?.haptic?.();},true);
 window.addEventListener('app-insets-change',()=>{
  if(document.body.classList.contains('keyboard-open'))stopPageMotion();
 });
 reduced.addEventListener('change',()=>{stopPageMotion();release();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopPageMotion()});
 document.addEventListener('DOMContentLoaded',()=>{
  if(!reduced.matches&&document.body.dataset.route==='home'&&PersonaUI.enabled(document.body.dataset.tapeTheme))
    PersonaUI.transition(null,'home',false,pageAnimations);
 },{once:true});
})();
