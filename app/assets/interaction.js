/* Interruptible content motion; nav/search retain their existing glass geometry. */
(()=>{'use strict';
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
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
 const back=window.appBack;window.appBack=()=>{AppMotion.back=true;try{return back();}finally{AppMotion.back=false;}};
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
