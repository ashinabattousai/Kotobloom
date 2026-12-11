/* Optical displacement maps are generated once per size. Motion runs only during interaction. */
(()=>{'use strict';
const NS='http://www.w3.org/2000/svg',nav=document.querySelector('#nav'),motion=matchMedia('(prefers-reduced-motion:reduce)');
const svg=document.createElementNS(NS,'svg'),defs=document.createElementNS(NS,'defs');
svg.setAttribute('width',0);svg.setAttribute('height',0);svg.setAttribute('aria-hidden','true');svg.classList.add('liquid-definitions');svg.append(defs);document.body.append(svg);
const refractivePanels='#nav,#app-sections,.section-glider,.room-nav,.room-lens,#record-mini,#music-mini';
const surfaces=new Map(),maps=new Map(),stats={frames:0,maps:0,active:false};
let serial=0,thumb,initialized=false,frame=0,last=0,drag=null,suppress=0,morph=null;
let pos={x:0,y:0},target={x:0,y:0},velocity={x:0,y:0},size={w:0,h:0};
const reduced=()=>motion.matches||document.body.classList.contains('reduce-transparency');
const buttons=()=>[...nav.querySelectorAll('button[data-action=nav]')];
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
function mapFor(w,h,r){
 const key=`${w}:${h}:${r}`;if(maps.has(key))return maps.get(key);
 const scale=Math.min(1.5,900/w,500/h),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
 const ctx=canvas.getContext('2d'),image=ctx.createImageData(canvas.width,canvas.height),rim=Math.min(18,r*.72);
 new Uint32Array(image.data.buffer).fill(0xff808080);
 for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
  const px=(x+.5)/scale-w/2,py=(y+.5)/scale-h/2;
  // Flat interior pixels have exactly neutral displacement; only trace the rim.
  if(Math.abs(px)<=w/2-r&&Math.abs(py)<=h/2-rim||Math.abs(py)<=h/2-r&&Math.abs(px)<=w/2-rim)continue;
  const qx=Math.abs(px)-(w/2-r),qy=Math.abs(py)-(h/2-r),ax=Math.max(qx,0),ay=Math.max(qy,0),length=Math.hypot(ax,ay),depth=-(length+Math.min(Math.max(qx,qy),0)-r);
  let nx=0,ny=0;if(length){nx=Math.sign(px)*ax/length;ny=Math.sign(py)*ay/length;}else if(qx>qy)nx=Math.sign(px);else ny=Math.sign(py);
  const bend=depth>=0&&depth<rim?Math.pow(1-depth/rim,2):0,i=(y*canvas.width+x)*4;
  image.data[i]=Math.round(127.5+nx*bend*127.5);image.data[i+1]=Math.round(127.5+ny*bend*127.5);image.data[i+2]=128;image.data[i+3]=255;
 }
 ctx.putImageData(image,0,0);const uri=canvas.toDataURL();maps.set(key,uri);stats.maps++;if(maps.size>16)maps.delete(maps.keys().next().value);return uri;
}
const observer=new ResizeObserver(entries=>{
 for(const {target:el}of entries){
   if(!el.isConnected)continue;
   if(el===nav)resetLens();
   else fit(el);
 }
});
observer.observe(nav);
function fit(el,w=Math.round(el.offsetWidth),h=Math.round(el.offsetHeight)){
 if(!w||!h)return;let s=surfaces.get(el);
 if(!s){const f=document.createElementNS(NS,'filter'),image=document.createElementNS(NS,'feImage'),bend=document.createElementNS(NS,'feDisplacementMap');f.id=`liquid-lens-${++serial}`;
  for(const [k,v]of Object.entries({filterUnits:'userSpaceOnUse',primitiveUnits:'userSpaceOnUse',x:0,y:0,'color-interpolation-filters':'sRGB'}))f.setAttribute(k,v);
  const strength=el.matches('.section-glider,.room-lens')?12:el.matches('.room-nav')?16:el.matches(refractivePanels)?40:el.classList.contains('dock-search')?8:12;
  image.setAttribute('result','normal');image.setAttribute('preserveAspectRatio','none');for(const[k,v]of Object.entries({in:'SourceGraphic',in2:'normal',xChannelSelector:'R',yChannelSelector:'G',scale:strength}))bend.setAttribute(k,v);
  f.append(image,bend);defs.append(f);s={f,image,bend,w:0,h:0};surfaces.set(el,s);if(!el.matches(refractivePanels))el.classList.add('liquid-surface');el.style.setProperty('--liquid-refraction',`url("#${f.id}")`);observer.observe(el);
 }
 const medium=document.body.dataset.glass==='medium';
 const strength=el.matches('#nav,#app-sections,.room-nav,#record-mini,#music-mini')?0:medium?16:8;
 if(s.bend.getAttribute('scale')!==String(strength))s.bend.setAttribute('scale',strength);
 if(s.w===w&&s.h===h)return;const r=Math.min(parseFloat(getComputedStyle(el).borderRadius)||28,w/2,h/2);
 for(const n of[s.f,s.image]){n.setAttribute('width',w);n.setAttribute('height',h);}s.image.setAttribute('href',mapFor(w,h,r));s.w=w;s.h=h;
}
function coords(b,n=nav.getBoundingClientRect()){
 const r=b.getBoundingClientRect();
 return{x:r.left-n.left,y:r.top-n.top,w:r.width,h:r.height};
}
function paint(){
 if(!thumb)return;
 const calm=reduced(),vertical=size.vertical;
 const contact=calm?null:drag;
 const v=vertical?velocity.y:velocity.x;
 let stretch=0,compression=0;
 if(contact){
   compression=contact.moved ? .055 : .03;
   if(contact.moved)stretch=.045+Math.min(.11,Math.abs(contact.step)/260);
 }else if(!calm){
   stretch=Math.min(.12,Math.abs(v)/3000);
   compression=stretch*.2;
 }
 thumb.style.transform=`translate3d(${pos.x}px,${pos.y}px,0) scale(${vertical?1-compression:1+stretch},${vertical?1+stretch:1-compression})`;
 if(contact&&size.w&&size.h){
   const x=clamp((contact.x-contact.rect.left-pos.x)/size.w*100,8,92);
   const y=clamp((contact.y-contact.rect.top-pos.y)/size.h*100,8,92);
   const lead=contact.direction>0?88:12;
   thumb.style.setProperty('--glint-x',`${!vertical&&contact.direction?lead:x}%`);
   thumb.style.setProperty('--glint-y',`${vertical&&contact.direction?lead:y}%`);
 }else{
   thumb.style.removeProperty('--glint-x');
   thumb.style.removeProperty('--glint-y');
 }
 nav.dataset.fluidState=calm?'reduced':contact?'pressed':frame?'moving':'idle';
}
function tick(time){
 stats.frames++;
 if(drag?.moved){
   // The finger sets the position directly. Only release uses the spring.
   pos={...target};
   velocity={x:0,y:0};
   last=frame=0;
   stats.active=false;
   paint();
   return;
 }
 const dt=clamp((time-(last||time-16))/1000,.001,.025);last=time;
 for(const a of['x','y']){velocity[a]+=((target[a]-pos[a])*520-velocity[a]*38)*dt;pos[a]+=velocity[a]*dt;}
 const moving=!reduced()&&!document.hidden&&(Math.hypot(pos.x-target.x,pos.y-target.y)>.08||Math.hypot(velocity.x,velocity.y)>.8);
 frame=moving?requestAnimationFrame(tick):0;stats.active=!!frame;if(!moving){pos={...target};velocity={x:0,y:0};last=0;}paint();
}
function move(next,instant=false){target={x:next.x,y:next.y};if(instant||reduced()||document.hidden){cancelAnimationFrame(frame);frame=0;stats.active=false;last=0;pos={...target};velocity={x:0,y:0};paint();return;}if(!frame){last=0;frame=requestAnimationFrame(tick);stats.active=true;}}
function refresh(instant=false){
 if(morph&&!document.querySelector('#lookup-input')){morph.remove();morph=null;}
 for(const[el,s]of surfaces)if(!el.isConnected){observer.unobserve(el);s.f.remove();surfaces.delete(el);}
 for(const el of document.querySelectorAll(refractivePanels))fit(el);
 if(!thumb?.isConnected){thumb=document.createElement('span');thumb.className='liquid-thumb';thumb.setAttribute('aria-hidden','true');nav.prepend(thumb);initialized=false;}
 if(!nav.offsetWidth){resetDrag();move(target,true);for(const el of document.querySelectorAll('.reader-player'))fit(el);return;}
 const b=buttons().find(b=>b.getAttribute('aria-current')==='page')||buttons()[0];if(!b)return;const n=coords(b),resize=Math.abs(n.w-size.w)>.5||Math.abs(n.h-size.h)>.5;
 size={w:n.w,h:n.h,vertical:nav.offsetHeight>nav.offsetWidth};thumb.style.width=`${size.w}px`;thumb.style.height=`${size.h}px`;fit(thumb,Math.round(size.w),Math.round(size.h));
 for(const el of document.querySelectorAll('.header-tools,.reader-player,.focus-glass'))fit(el);
 if(!drag)move(n,instant||resize||!initialized);initialized=true;
}
nav.addEventListener('pointerdown',e=>{
 if(drag||!e.isPrimary||e.button!==0||!e.target.closest('button'))return;
 suppress=0;
 const vertical=size.vertical,rect=nav.getBoundingClientRect(),start=vertical?e.clientY:e.clientX;
 drag={id:e.pointerId,start,last:start,x:e.clientX,y:e.clientY,vertical,rect,
   moved:false,step:0,direction:0,options:buttons().map(b=>({b,...coords(b,rect)}))};
 paint();
});
window.addEventListener('pointermove',e=>{
 const surface=!drag&&e.pointerType==='mouse'?e.target.closest?.('.liquid-surface'):null;if(surface){const r=surface.getBoundingClientRect();surface.style.setProperty('--light-angle',`${100+(e.clientX-r.left)/r.width*65}deg`);}
 if(!drag||e.pointerId!==drag.id)return;
 const value=drag.vertical?e.clientY:e.clientX;
 if(!drag.moved&&Math.abs(value-drag.start)<6)return;
 if(!drag.moved){drag.moved=true;nav.setPointerCapture(e.pointerId);}
 if(reduced())return;
 drag.x=e.clientX;
 drag.y=e.clientY;
 drag.step=value-drag.last;
 drag.last=value;
 if(Math.abs(drag.step)>=1)drag.direction=Math.sign(drag.step);
 const options=drag.options,axis=drag.vertical?'y':'x';
 const valueLocal=value-(drag.vertical?drag.rect.top:drag.rect.left)-(drag.vertical?size.h:size.w)/2;
 move({...target,[axis]:clamp(valueLocal,options[0][axis],options.at(-1)[axis])});
},{passive:true});
function resetDrag(){
 if(!drag)return;
 const id=drag.id;
 drag=null;
 if(nav.hasPointerCapture(id))nav.releasePointerCapture(id);
}
function release(e){
 if(!drag||e.pointerId!==drag.id)return;
 const d=drag;
 resetDrag();
 if(d.moved&&e.type==='pointerup'){
   const value=d.vertical?e.clientY:e.clientX;
   const choice=d.options.reduce((best,n)=>{
     const distance=Math.abs(value-(d.vertical?d.rect.top+n.y+n.h/2:d.rect.left+n.x+n.w/2));
     return !best||distance<best.distance?{b:n.b,distance}:best;
   },null);
   suppress=performance.now()+400;
   choice?.b.click();
 }
 refresh();
}
window.addEventListener('pointerup',release);
window.addEventListener('pointercancel',release);
nav.addEventListener('lostpointercapture',e=>{if(e.target===nav)release(e);});
nav.addEventListener('click',e=>{
 if(e.isTrusted&&e.detail>0&&performance.now()<suppress){e.preventDefault();e.stopPropagation();}
},true);
function resetLens(){resetDrag();refresh(true);}
let resizeFrame=0;
window.addEventListener('resize',()=>{
 if(resizeFrame)return;
 resizeFrame=requestAnimationFrame(()=>{
  resizeFrame=0;
  if(!document.body.classList.contains('keyboard-open'))resetLens();
 });
});
window.addEventListener('app-insets-change',()=>{
 if(!document.body.classList.contains('keyboard-open'))return;
 resetDrag();
 move(target,true);
});
window.addEventListener('blur',resetLens);
motion.addEventListener('change',resetLens);
document.addEventListener('visibilitychange',()=>{
 document.body.classList.toggle('app-hidden',document.hidden);
 if(document.hidden)resetLens();
});
function morphSearch(origin){
 if(!origin||reduced()||window.Android?.startupInsets)return;const end=document.querySelector('#lookup-input')?.getBoundingClientRect();if(!end)return;morph?.remove();
 const el=document.createElement('span');morph=el;el.className='liquid-morph';el.setAttribute('aria-hidden','true');Object.assign(el.style,{left:`${end.left}px`,top:`${end.top}px`,width:`${end.width}px`,height:`${end.height}px`});document.body.append(el);fit(el);
 const animation=el.animate([{transform:`translate(${origin.left-end.left}px,${origin.top-end.top}px) scale(${origin.width/end.width},${origin.height/end.height})`,opacity:.65,borderRadius:'28px'},{transform:'translate(0,0) scale(1,1)',opacity:0,borderRadius:'14px'}],{duration:380,easing:'cubic-bezier(.16,1,.3,1)'});
 animation.finished.catch(()=>{}).finally(()=>{el.remove();if(morph===el)morph=null;refresh();});
}
// Let touch/scroll own the frame budget; the decorative background resumes from its paused position.
let gestureDown=false,ambientTimer;
function pauseAmbient(){clearTimeout(ambientTimer);document.body.classList.add('is-interacting');if(!gestureDown)ambientTimer=setTimeout(()=>document.body.classList.remove('is-interacting'),200);}
window.addEventListener('pointerdown',()=>{gestureDown=true;pauseAmbient();},{passive:true});
for(const type of ['pointerup','pointercancel'])window.addEventListener(type,()=>{gestureDown=false;pauseAmbient();},{passive:true});
window.addEventListener('blur',()=>{gestureDown=false;pauseAmbient();});
window.addEventListener('scroll',pauseAmbient,{passive:true});
window.LiquidGlass={refresh,morphSearch,stats};refresh(true);
})();
