/* Optical displacement maps are generated once per size. Motion runs only during interaction. */
(()=>{'use strict';
const NS='http://www.w3.org/2000/svg',nav=document.querySelector('#nav'),motion=matchMedia('(prefers-reduced-motion:reduce)');
const svg=document.createElementNS(NS,'svg'),defs=document.createElementNS(NS,'defs');
svg.setAttribute('width',0);svg.setAttribute('height',0);svg.setAttribute('aria-hidden','true');svg.classList.add('liquid-definitions');svg.append(defs);document.body.append(svg);
const glassControls='.novel-channel,.source-switch,.quick-tools summary,.media-stages,.archive-dock,.archive-view-controls,.game-library-filters [data-game-grid],.glass-save .btn,.song-finder .btn';
const rails='#nav,#app-sections,.room-nav,#record-mini,#music-mini,#rhine-live,'+glassControls;
const droplets='.drop-lens,.section-glider,.room-lens';
const refractivePanels=window.Android?.startupInsets?'.drop-lens,.room-lens':rails+','+droplets+',.dock-search,.home-study';
const surfaces=new Map(),maps=new Map(),stats={frames:0,maps:0,active:false};
let serial=0,thumb,initialized=false,frame=0,last=0,drag=null,suppress=0,morph=null;
let pos={x:0,y:0},target={x:0,y:0},velocity={x:0,y:0},size={w:0,h:0};
const reduced=()=>motion.matches||document.body.classList.contains('reduce-transparency');
const buttons=()=>[...nav.querySelectorAll('button[data-action=nav]')];
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
// Daozai material lengths are logical pixels. The browser scales them at paint time.
const defaults=Object.freeze({refract:55,chroma:8,blur:1.5,band:87,edgeWidth:1.5,edgeOpacity:.90,morph:1});
const key='kotobloom.glass.v1';
const ranges={
 refract:['折射',0,120,1],chroma:['色散',0,30,1],blur:['内部模糊',0,4,.1],
 band:['折射带宽',10,140,1],edgeWidth:['白边宽度',0,4,.1],
 edgeOpacity:['白边不透明度',0,1,.01],morph:['形变',0,3,.01]
};
function normalize(values){
 const result={...defaults};
 for(const [id,[,min,max]] of Object.entries(ranges)){
   if(Number.isFinite(values?.[id]))result[id]=clamp(values[id],min,max);
 }
 return Object.freeze(result);
}
let optics=defaults;
try{optics=normalize(JSON.parse(localStorage.getItem(key)));}catch{}
function applyStyle(el,params){
 el.style.setProperty('--optical-blur',params.blur+'px');
 el.style.setProperty('--glass-edge',params.edgeWidth+'px');
 el.style.setProperty('--glass-alpha',params.edgeOpacity*.6);
}
function configure(values){
 const next=normalize(values);
 try{localStorage.setItem(key,JSON.stringify(next));}catch{toast('无法保存玻璃设置');return false;}
 if(optics.band!==next.band){
   maps.clear();
   for(const surface of surfaces.values())surface.w=0;
 }
 optics=next;
 applyStyle(document.documentElement,optics);
 refresh(true);
 window.dispatchEvent(new Event('glass-change'));
 return true;
}
function mapFor(w,h,r,mode){
 w=Math.max(4,Math.round(w/4)*4);h=Math.max(4,Math.round(h/4)*4);
 r=Math.min(w/2,h/2,Math.round(r/2)*2);
 const key=`${mode}:${w}:${h}:${r}`;if(maps.has(key))return maps.get(key);
 const scale=mode?Math.min(1,360/w,148/h):Math.min(.5,180/w,100/h),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
 // This offscreen map is immediately encoded. Keep it in CPU memory so a
 // new control does not synchronously wait for the GPU's pending frame.
 const ctx=canvas.getContext('2d',{willReadFrequently:true}),image=ctx.createImageData(canvas.width,canvas.height),rim=mode===3?Math.min(w,h)*.52:mode===2?clamp(Math.min(w,h)*.65,10,72):mode?optics.band:Math.min(18,r*.72);
 new Uint32Array(image.data.buffer).fill(0xff808080);
 for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
  const px=(x+.5)*w/canvas.width-w/2,py=(y+.5)*h/canvas.height-h/2;
  // Flat interior pixels have exactly neutral displacement; only trace the rim.
  if(Math.abs(px)<=w/2-Math.max(r,rim)&&Math.abs(py)<=h/2-rim||Math.abs(py)<=h/2-Math.max(r,rim)&&Math.abs(px)<=w/2-rim)continue;
  const qx=Math.abs(px)-(w/2-r),qy=Math.abs(py)-(h/2-r),ax=Math.max(qx,0),ay=Math.max(qy,0),length=Math.hypot(ax,ay),depth=-(length+Math.min(Math.max(qx,qy),0)-r);
  let nx=0,ny=0;if(length){nx=Math.sign(px)*ax/length;ny=Math.sign(py)*ay/length;}else if(qx>qy)nx=Math.sign(px);else ny=Math.sign(py);
  const t=clamp(depth/rim,0,1);
  // Thin rails meet at a medial axis. Ease the normal there to avoid a seam.
  const fade=clamp((Math.min(w,h)/2-depth)/9,0,1);
  if(mode&&!length){
   // Blend the two axes inside a rectangular card's corner bisector.
   const fx=clamp(.5+(qx-qy)/16,0,1);
   nx=Math.sign(px)*fx;ny=Math.sign(py)*(1-fx);
  }
  const curve=mode===3?.54*Math.pow(1-t,2.2)*fade:mode?Math.pow(1-Math.pow(t,.30),2)*fade:(1-t)**2*(.74+.52*Math.abs(nx*ny));
  const bend=depth<0?0:-curve,i=(y*canvas.width+x)*4;
  image.data[i]=Math.round(127.5+nx*bend*127.5);image.data[i+1]=Math.round(127.5+ny*bend*127.5);image.data[i+2]=128;image.data[i+3]=255;
 }
 ctx.putImageData(image,0,0);const uri=canvas.toDataURL();maps.set(key,uri);stats.maps++;if(maps.size>36)maps.delete(maps.keys().next().value);return uri;
}
const observer=new ResizeObserver(entries=>{
 for(const {target:el}of entries){
   if(!el.isConnected)continue;
   if(el===nav)resetLens();
   else fit(el);
 }
});
observer.observe(nav);
function primitive(parent,tag,attrs){
 const node=document.createElementNS(NS,tag);
 for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
 parent.append(node);return node;
}
function lens(el,mode){
 const f=primitive(defs,'filter',{id:`liquid-lens-${++serial}`,filterUnits:'userSpaceOnUse',primitiveUnits:'userSpaceOnUse',x:0,y:0,'color-interpolation-filters':'sRGB'});
 const image=primitive(f,'feImage',{result:'normal',preserveAspectRatio:'none'});
 const bends=[];
 // Filter the backdrop only. Recombine independent samples without tinting
 // neutral pixels. Smaller controls keep one sample to limit compositing work.
 for(const channel of mode===1?['red','green','blue']:['all']){
  bends.push(primitive(f,'feDisplacementMap',{in:'SourceGraphic',in2:'normal',xChannelSelector:'R',yChannelSelector:'G'}));
  if(channel==='all')break;
  const matrix=[0,0,0,0,0, 0,0,0,0,0, 0,0,0,0,0, 0,0,0,1,0];
  matrix[6*(bends.length-1)]=1;
  primitive(f,'feColorMatrix',{values:matrix.join(' '),result:channel});
 }
 if(bends.length===3){
  primitive(f,'feBlend',{in:'red',in2:'green',mode:'screen',result:'rg'});
  primitive(f,'feBlend',{in:'rg',in2:'blue',mode:'screen'});
 }
 const s={f,image,bends,w:0,h:0};
 surfaces.set(el,s);
 if(!el.matches(refractivePanels))el.classList.add('liquid-surface');
 el.style.setProperty('--liquid-refraction',`url("#${f.id}")`);observer.observe(el);
 return s;
}
const engraved=()=>document.body.dataset.tapeTheme==='lotm';
// These rails have opaque artwork. Keep the slider and spring, but never
// rasterise a normal map which cannot be seen through the printed surface.
const flatRails=()=>engraved()||PersonaUI.enabled(document.body.dataset.tapeTheme);
const readerGlass='.reader-player,.focus-glass';
function fit(el,w=el.offsetWidth,h=el.offsetHeight,radius){
 if(flatRails()&&!el.matches(readerGlass))return;
 if(!w||!h)return;
 const mode=el.matches('.section-glider')?3:el.matches(glassControls)?2:el.matches(rails+',.dock-search,.home-study')?1:el.matches('.drop-lens,.section-glider,.room-lens,.liquid-thumb')?2:0;
 const medium=document.body.dataset.glass==='medium';
 const old=surfaces.get(el);
 if(old&&old.w===w&&old.h===h&&old.medium===medium&&old.optics===optics)return;
 const s=old||lens(el,mode);
 s.optics=optics;
 s.medium=medium;
 const short=Math.min(w,h);
 const gain=(medium ? .58 : 1)*(mode===3 ? .24*clamp(short/48,.5,1) : mode===2 ? .55*clamp(short/70,.3,1) : Math.min(1,short/70));
 const strength=mode?optics.refract*gain:medium?6:9;
 s.rest=2*strength;
 const split=Math.min(strength,optics.chroma*.68*gain);
 s.bends.forEach((bend,i)=>{
  const value=String(2*(strength+(mode===1?(1-i)*split:0)));
  if(bend.getAttribute('scale')!==value)bend.setAttribute('scale',value);
 });
 if(s.w===w&&s.h===h)return;
 const r=Math.min(radius||parseFloat(getComputedStyle(el).borderRadius)||28,w/2,h/2);
 for(const n of[s.f,s.image]){n.setAttribute('width',w);n.setAttribute('height',h);}
 s.image.setAttribute('href',mapFor(w,h,r,mode));s.w=w;s.h=h;
}
// Reuse the measured normal map. Only change displacement during a gesture.
function bend(lens,pressure,velocity){
 const s=surfaces.get(lens);
 if(!s)return;
 const power=optics.morph*pressure;
 const value=(s.rest*(1+power*(.35+velocity*.55))).toFixed(2);
 if(s.bends[0].getAttribute('scale')!==value)s.bends[0].setAttribute('scale',value);
}
function coords(b,n=nav.getBoundingClientRect()){
 const r=b.getBoundingClientRect();
 return{x:r.left-n.left,y:r.top-n.top,w:r.width,h:r.height};
}
function paint(){
 if(!thumb)return;
 const calm=reduced(),vertical=size.vertical;
 const contact=calm?null:drag;
 if(engraved()){
   thumb.style.transform=`translate3d(${pos.x}px,${pos.y}px,0)`;
   nav.dataset.fluidState=calm?'reduced':contact?'pressed':frame?'moving':'idle';
   return;
 }
 const v=vertical?velocity.y:velocity.x;
 let stretch=0;
 if(contact){
   if(contact.moved)stretch=.045+Math.min(.11,Math.abs(contact.step)/260);
 }else if(!calm){
   stretch=Math.min(.12,Math.abs(v)/3000);
 }
 const lensState=surfaces.get(thumb);
 if(lensState&&!window.Android?.startupInsets){
   const amount=optics.morph*clamp(stretch/.12,0,1);
   const bend=lensState.bends[0];
   const scale=(lensState.rest*(1+.15*amount)).toFixed(2);
   if(bend.getAttribute('scale')!==scale)bend.setAttribute('scale',scale);
 }
 const speed=contact?.moved?contact.step*.48:v/Math.max(1,vertical?size.h:size.w);
 const axes=GlassMotion.deform(thumb,speed,calm ? 0 : contact ? 1 : Math.min(1,Math.abs(v)/380),vertical);
 thumb.style.transform=`translate3d(${pos.x}px,${pos.y}px,0) scale(${axes.join(',')})`;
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
 const k=GlassMotion.returnRate,damping=2*k*GlassMotion.returnDamping;
 const steps=Math.ceil(dt*240),h=dt/steps;
 for(let i=0;i<steps;i++)for(const a of ['x','y']){
  const distance=target[a]-pos[a];
  velocity[a]+=(distance*k*k-velocity[a]*damping)*h;
  pos[a]+=velocity[a]*h;
  if(distance*(target[a]-pos[a])<0){pos[a]=target[a];velocity[a]=0;}
 }
 const moving=!reduced()&&!document.hidden&&(Math.hypot(pos.x-target.x,pos.y-target.y)>.08||Math.hypot(velocity.x,velocity.y)>.8);
 frame=moving?requestAnimationFrame(tick):0;stats.active=!!frame;if(!moving){pos={...target};velocity={x:0,y:0};last=0;}paint();
}
function move(next,instant=false){
 if(!instant&&!frame&&initialized&&!drag&&nav.dataset.fluidState==='idle'&&!reduced()&&
    Math.abs(next.x-pos.x)<.08&&Math.abs(next.y-pos.y)<.08)return;
 target={x:next.x,y:next.y};if(instant||engraved()||reduced()||document.hidden){cancelAnimationFrame(frame);frame=0;stats.active=false;last=0;pos={...target};velocity={x:0,y:0};paint();return;}if(!frame){last=0;frame=requestAnimationFrame(tick);stats.active=true;}}
// The native WebView can paint the new page with its CSS material first.
let scheduled=false,lastSection;
function schedule(){
 const section=document.body.dataset.section;
 if(lastSection===section&&!scheduled)return refresh();
 lastSection=section;
 if(scheduled)return;
 scheduled=true;
 requestAnimationFrame(()=>setTimeout(()=>{
   scheduled=false;
   if(!document.hidden)refresh();
 },0));
}
function refresh(instant=false){
 if(morph&&!document.querySelector('#lookup-input')){morph.remove();morph=null;}
 const flat=flatRails();
 for(const[el,s]of surfaces){
   if(el.isConnected&&(!flat||el.matches(readerGlass)))continue;
   if(el!==nav)observer.unobserve(el);
   s.f.remove();
   surfaces.delete(el);
   el.style.removeProperty('--liquid-refraction');
   el.classList.remove('liquid-surface');
 }
 if(!thumb?.isConnected){thumb=document.createElement('span');thumb.className='liquid-thumb';thumb.setAttribute('aria-hidden','true');nav.prepend(thumb);initialized=false;}
 // Read every visible box before creating SVG filters. Attaching each filter
 // invalidates styles, so interleaving these operations forces a layout per control.
 const visible=nav.offsetWidth>0;
 const b=visible&&(buttons().find(b=>b.getAttribute('aria-current')==='page')||buttons()[0]);
 const next=b&&coords(b),vertical=nav.offsetHeight>nav.offsetWidth;
 const extra=window.Android?.startupInsets?'':visible?',.header-tools,.reader-player,.focus-glass':',.reader-player';
 const boxes=[];
 const panels=flat?readerGlass:refractivePanels+extra;
 for(const el of document.querySelectorAll(panels)){
   const w=el.offsetWidth,h=el.offsetHeight;
   if(!w||!h)continue;
   const s=surfaces.get(el);
   if(s&&s.w===w&&s.h===h&&s.optics===optics&&s.medium===(document.body.dataset.glass==='medium'))continue;
   boxes.push([el,w,h,parseFloat(getComputedStyle(el).borderRadius)||28]);
 }
 for(const box of boxes)fit(...box);
 if(!next){resetDrag();move(target,true);return;}
 const resize=Math.abs(next.w-size.w)>.5||Math.abs(next.h-size.h)>.5;
 if(resize||!initialized||size.vertical!==vertical)GlassMotion.orient(thumb,vertical,next.w,next.h);
 size={w:next.w,h:next.h,vertical};
 if(resize||!initialized){thumb.style.width=next.w+'px';thumb.style.height=next.h+'px';}
 if(!flat)fit(thumb,Math.round(next.w),Math.round(next.h));
 if(!drag)move(next,instant||resize||!initialized);
 initialized=true;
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
const watchGlass=new MutationObserver(records=>{
 if(records.some(record=>record.addedNodes.length||record.removedNodes.length))refresh(true);
});
const modal=document.getElementById('modal');
if(modal)watchGlass.observe(modal,{childList:true});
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
 if(document.hidden)resetLens();else schedule();
});
function morphSearch(origin){
 if(!origin||reduced()||window.Android?.startupInsets)return;const end=document.querySelector('#lookup-input')?.getBoundingClientRect();if(!end)return;morph?.remove();
 const el=document.createElement('span');morph=el;el.className='liquid-morph';el.setAttribute('aria-hidden','true');Object.assign(el.style,{left:`${end.left}px`,top:`${end.top}px`,width:`${end.width}px`,height:`${end.height}px`});document.body.append(el);fit(el);
 const animation=el.animate([{transform:`translate(${origin.left-end.left}px,${origin.top-end.top}px) scale(${origin.width/end.width},${origin.height/end.height})`,opacity:.65,borderRadius:'28px'},{transform:'translate(0,0) scale(1,1)',opacity:0,borderRadius:'14px'}],{duration:380,easing:'cubic-bezier(.16,1,.3,1)'});
 animation.finished.catch(()=>{}).finally(()=>{el.remove();if(morph===el)morph=null;refresh();});
}
// Let touch/scroll own the frame budget; the decorative background resumes from its paused position.
let gestureDown=false,ambientTimer;
function pauseAmbient(){
 clearTimeout(ambientTimer);
 const classes=document.body.classList;
 if(!classes.contains('is-interacting'))classes.add('is-interacting');
 if(!gestureDown)ambientTimer=setTimeout(()=>classes.remove('is-interacting'),200);
}
window.addEventListener('pointerdown',()=>{gestureDown=true;pauseAmbient();},{passive:true});
for(const type of ['pointerup','pointercancel'])window.addEventListener(type,()=>{gestureDown=false;pauseAmbient();},{passive:true});
window.addEventListener('blur',()=>{gestureDown=false;pauseAmbient();});
window.addEventListener('scroll',pauseAmbient,{passive:true});
applyStyle(document.documentElement,optics);
window.LiquidGlass={refresh,schedule,bend,morphSearch,stats,get optics(){return optics;},defaults,ranges,configure};
if(window.Android?.startupInsets)schedule();else refresh(true);
})();
