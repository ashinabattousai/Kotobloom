/* Interruptible content motion; nav/search retain their existing glass geometry. */
(()=>{'use strict';
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const floatingPlayers=[
  ['lesson',document.querySelector('#lesson-player')],
  ['record',document.querySelector('#record-mini')],
  ['personal',document.querySelector('#music-mini')]
 ];
 function syncFloatingPlayers(){
  const {body}=document;
  const reading=body.classList.contains('in-reader'), modal=body.classList.contains('modal-open');
  let active='none';
  if(!modal&&!reading){
   const lesson=!floatingPlayers[0][1].hidden;
   if(lesson)active='lesson';
   else if(body.classList.contains('playing-audio'))active='speech';
   else if(!floatingPlayers[2][1].hidden&&personalSession?.playing)active='personal';
   else active=floatingPlayers.slice(1).find(([,node])=>!node.hidden)?.[0]||'none';
  }
  body.dataset.floatingPlayer=active;
 }
 const playerObserver=new MutationObserver(syncFloatingPlayers);
 for(const [,node] of floatingPlayers)playerObserver.observe(node,{attributes:true,attributeFilter:['hidden']});
 playerObserver.observe(document.body,{attributes:true,attributeFilter:['class']});
 syncFloatingPlayers();
 const disclosureSelector='.quick-tools[open],.online-shelf-menu[open],.game-platform details[open],.personal-material > details[open],.record-queue-actions[open]';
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
 window.AppMotion={back:false,navigate(from,to){
  stopPageMotion();
  if(reduced.matches||from===to||document.body.classList.contains('keyboard-open')||
     (to==='lookup'&&window.Android?.startupInsets))return;
  const main=document.querySelector('#main');if(!main)return;
  const tabSwitch=tabs.includes(from)&&tabs.includes(to)&&!this.back;
  const direction=tabSwitch?'translateY(8px)':this.back?'translateX(-12px)':'translateX(12px)';
  // Transforming an ancestor would change the containing block of fixed controls.
  const pinned='.reader-player,.book-toolbar,.book-peek,.composer';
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
  if(!el||el.disabled||el.closest('#nav'))return;
  release();pressed=el;start={x:e.clientX,y:e.clientY};
  if(!reduced.matches)pressAnimation=el.animate([{scale:'1'},{scale:'.975'}],{duration:90,fill:'forwards',easing:'ease-out'});
 },{passive:true});
 document.addEventListener('pointermove',e=>{if(start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>10)release();},{passive:true});
 for(const type of ['pointerup','pointercancel'])document.addEventListener(type,release,{passive:true});
 window.addEventListener('blur',release);
 document.addEventListener('click',e=>{const el=e.target.closest('button,a[href],summary');if(!e.isTrusted||!el||el.disabled)return;const now=performance.now();if(now-lastHaptic<80)return;lastHaptic=now;window.Android?.haptic?.();},true);
 window.addEventListener('app-insets-change',()=>{
  if(document.body.classList.contains('keyboard-open'))stopPageMotion();
 });
 reduced.addEventListener('change',()=>{stopPageMotion();release();});
})();
