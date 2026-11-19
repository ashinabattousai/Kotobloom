/* Interruptible content motion; nav/search retain their existing glass geometry. */
(()=>{'use strict';
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let pageAnimation=null,pressed=null,pressAnimation=null,start=null,lastHaptic=0;
 const tabs=['home','words','chat','listen','settings'];
 function release(){
  if(pressAnimation){pressAnimation.cancel();pressAnimation=null;}
  if(pressed?.isConnected&&!reduced.matches){const el=pressed;const a=el.animate([{scale:'.975'},{scale:'1'}],{duration:220,easing:'cubic-bezier(.2,.8,.2,1)'});a.onfinish=()=>a.cancel();}
  pressed=null;start=null;
 }
 window.AppMotion={back:false,navigate(from,to){
  pageAnimation?.cancel();pageAnimation=null;
  if(reduced.matches||from===to)return;
  const main=document.querySelector('#main');if(!main)return;
  const tabSwitch=tabs.includes(from)&&tabs.includes(to);
  // Keep IME/focus and the sticky frame stable; animate only the new content.
  // A transformed main becomes the containing block for fixed reading controls.
  // Fade the page without moving its viewport-anchored toolbar or IME focus.
  const frames=[{opacity:tabSwitch?.35:.25},{opacity:1}];
  pageAnimation=main.animate(frames,{duration:tabSwitch?180:240,easing:'cubic-bezier(.2,.8,.2,1)'});
  const current=pageAnimation;current.onfinish=()=>{current.cancel();if(pageAnimation===current)pageAnimation=null;};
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
 reduced.addEventListener('change',()=>{pageAnimation?.cancel();pageAnimation=null;release();});
})();
