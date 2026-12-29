/* Spring and continuous tracking adapted from Qyin Liquid Glass 3.0.1
 * Copyright (c) 2026 Qyin24. MIT, see licenses/qyin-liquid-glass.txt.
 * The actual controls own routing, focus, accessible labels and selection. */
const GlassMotion=(()=>{
 'use strict';
 const embedded=!!window.Android?.startupInsets;
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const reduced=()=>motion.matches||document.body.classList.contains('reduce-transparency');
 const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
 // Glass Lab B. Position has almost critical damping while the skin can
 // contract and rebound independently after the centre reaches a label.
 const returnRate=16,returnDamping=.97;
 function shape(speed,a){
  const flow=Math.abs(speed);
  return [1+a*(.055+.39*flow),1+a*(.24-.39*flow)];
 }
 class Spring {
  constructor(x){this.reset(x)}
  reset(x){this.x=this.t=x;this.v=0}
  step(dt,k,z){
   this.v+=dt*((this.t-this.x)*k*k-2*k*z*this.v);
   this.x+=this.v*dt;
  }
  settle(){
   if(Math.abs(this.t-this.x)+Math.abs(this.v)*.02<.0025){this.reset(this.t);return true}
   return false;
  }
 }
 // Position converges without bouncing between labels. Surface tension lives
 // in a separate spring, so the droplet can swell after its centre settles.
 function deform(lens,v,amount,vertical=false){
  const strength=Math.min(1.65,Math.sqrt(window.LiquidGlass?.optics.morph??1));
  // Quantize only the curvature. Centre and target positions stay continuous.
  const speed=Math.round(Math.tanh(v/4.3)*16)/16,flow=Math.abs(speed),a=amount*strength;
  const [stretch,cross]=shape(flow,a);
  const bow=Math.round(15*speed*a*2)/2;
  const scale=vertical?[cross,stretch]:[stretch,cross];
  lens.style.borderRadius=vertical?
    '50% / '+(44+bow)+'% '+(44+bow)+'% '+(44-bow)+'% '+(44-bow)+'%':
    (44-bow)+'% '+(44+bow)+'% '+(44+bow)+'% '+(44-bow)+'% / 50%';
  const field=50+Math.round(4*speed*clamp(a,0,1))*12.5+'%';
  if(lens.style.getPropertyValue('--water-column')!==field)lens.style.setProperty('--water-column',field);
  lens.style.setProperty('--still',String(1-clamp(flow*2,0,1)));
  lens.style.setProperty('--caustic',(50+speed*39)+'%');
  lens.style.setProperty('--pressure',clamp(amount,0,1).toFixed(2));
  lens.style.setProperty('--bow',(speed*a*5).toFixed(1)+'deg');
  return scale;
 }
 // Reflect the texture across the diagonal on a vertical dock. This
 // keeps the glint at the top left and makes the wake trail the pointer.
 function orient(lens,vertical,w,h){
  const ratio=h*1.24/(w*1.06);
  lens.style.setProperty('--water-axis',vertical&&ratio>0&&isFinite(ratio)?
    'matrix(0,'+ratio+','+1/ratio+',0,0,0)':'rotate(0deg)');
 }
 const engraved=()=>document.body.dataset.tapeTheme==='lotm';
 const instances=new WeakMap();
 const selected=el=>el.control?.checked||el.matches('[aria-current=page],[aria-pressed=true],.active');
 let tracking=null;
 function mount(bar,primary=false,prior=-1){
  if(instances.has(bar))return instances.get(bar);
  const items=()=>[...bar.querySelectorAll(primary?'label':':scope > button')];
  const active=()=>items().findIndex(selected);
  let lens=bar.querySelector('.section-glider,.room-lens');
  if(!lens){
   lens=document.createElement('span');lens.className='drop-lens';
   lens.setAttribute('aria-hidden','true');bar.prepend(lens);
  }
  const pos=new Spring(Math.max(0,prior<0?active():prior)),press=new Spring(0);
  let hold=null,raf=0,prev=0,vertical=false,rects=[],start=0,stride=1,rest=pos.x;
  let nodes=[],dragged=false,releaseAfter=0;
  bar.classList.add('fluid-rail');
  // A 1-cell optical window samples only the five captions. A backdrop
  // filter here would read back the video, WebView and the entire sky.
  const pairs=primary?items().map(node=>node.querySelector('.section-pair')):[];
  const focus=pairs.length>0&&pairs.every(Boolean);
  const captions=focus?pairs.map(pair=>pair.querySelector('.section-caption')):[];
  // Compensate for the caption's own width when folded. No glyph measurement
  // or flex reflow is needed while the spring crosses a slot.
  function pairFrame(i,x){
   const delta=clamp(i-x,-1,1),open=clamp(1-Math.abs(delta)*1.4,0,1);
   const fold=+(1-open).toFixed(3);
   const shift=+delta.toFixed(3);
   const transform='translateX(calc('+50*fold+'% - var(--glyph-half) * '+fold+' + var(--spread) * '+shift+'))';
   return {transform,opacity:1-fold};
  }
  function paintPairs(){
   for(const [i,pair] of pairs.entries()){
    const {transform,opacity}=pairFrame(i,pos.x);
    if(pair._focusTransform!==transform){
     pair.style.transform=transform;
     pair._focusTransform=transform;
    }
    if(captions[i].style.opacity!==String(opacity))captions[i].style.opacity=opacity;
   }
  }
  let sample;
  if(primary&&!embedded){
   const aperture=document.createElement('span');
   aperture.className='drop-aperture';
   sample=document.createElement('span');
   sample.className='drop-sample';
   for(const item of items()){
    const cell=document.createElement('span');
    if(focus)cell.append(item.querySelector('svg').cloneNode(true));
    sample.append(cell);
   }
   const field=document.createElement('span');
   field.className='drop-field';
   field.append(sample);aperture.append(field);lens.append(aperture);
  }
  function geometry(){
   const r=bar.getBoundingClientRect();
   if(!r.width||!r.height)return false;
   nodes=items();
   rects=nodes.map(n=>n.getBoundingClientRect());
   if(rects.length<2||!rects[0].width)return false;
   vertical=rects[1].top>rects[0].bottom-1;
   const axis=vertical?'top':'left',dim=vertical?'height':'width';
   start=rects[0][axis]+rects[0][dim]/2;
   stride=rects[1][axis]+rects[1][dim]/2-start;
   if(stride<1)return false;
   if(!primary){
    const first=nodes[0];
    orient(lens,vertical,rects[0].width,rects[0].height);
    lens.style.width=first.offsetWidth+'px';lens.style.height=first.offsetHeight+'px';
    lens.style.left=first.offsetLeft+'px';lens.style.top=first.offsetTop+'px';
   }
   bar.classList.toggle('fluid-column',vertical);
   return true;
  }
  function paint(){
   const q=reduced()?0:press.x;
   let x=pos.x*100;
   if(!primary&&rects.length>1){
    const i=clamp(Math.floor(pos.x),0,rects.length-2);
    const axis=vertical?'top':'left',dim=vertical?'height':'width';
    const amount=pos.x-i,from=rects[i],to=rects[i+1];
    x=from[axis]-rects[0][axis]+amount*(to[axis]-from[axis]);
    if(from[dim]!==to[dim]||from[dim]!==rects[0][dim])
      lens.style[dim]=(from[dim]+amount*(to[dim]-from[dim]))+'px';
   }
   const offset=x+(primary?'%':'px');
   // The brass marker follows the same drag target without bending the captions.
   if(engraved()){
    lens.style.setProperty('transform',(vertical?'translateY(':'translateX(')+offset+')','important');
    return;
   }
   const [sx,sy]=deform(lens,pos.v,q,vertical);
   lens.style.setProperty('transform',(vertical?'translateY(':'translateX(')+offset+') scale('+sx+','+sy+')','important');
   const power=clamp(q,0,1);
   if(focus){
    paintPairs();
    PersonaUI.track(pos.x,power);
   }
   if(sample){
    // Counter-scale around the optical centre. The centre magnifies gently
    // while the curved normal field compresses the text at either lip.
    // With clear glass the original letters remain visible. Only substitute
    // the refracted glyph when it fits completely inside the moving lens.
    const index=Math.round(pos.x);
    const show=hold&&!PersonaUI.enabled(document.body.dataset.tapeTheme)&&power>.88&&Math.abs(pos.x-index)<.07&&Math.abs(pos.v)<.55;
    sample.style.visibility=show?'visible':'hidden';
    for(const [i,node] of nodes.entries()){
     const opacity=show&&index===i?'0':'';
     if(node.style.opacity!==opacity)node.style.opacity=opacity;
    }
    const zoom=1+power*.095*Math.min(1.5,window.LiquidGlass?.optics.morph??1);
    sample.style.transform='scale('+zoom/sx+','+zoom/sy+') translateX('+(-x/nodes.length)+'%)';
   }
   // The optical copy already magnifies the primary captions. Scaling the
   // underlying labels as well produces a second glyph along the moving rim.
   if(!sample)for(const [i,n] of nodes.entries()){
    const near=Math.max(0,1-Math.abs(i-pos.x))*power;
    const zoom=near>.005?String(1+.105*near):'';
    if(n.style.scale!==zoom)n.style.scale=zoom;
   }
   // Native captions scale in place to avoid an SVG filter on every frame.
   if(!embedded)window.LiquidGlass?.bend(lens,power,Math.min(1,Math.abs(pos.v)/8));
  }
  // WebView can keep playing transform keyframes while it lays out the
  // bookcase or attaches Flutter. Sample the same damped springs once.
  let coast=null;
  function interrupt(){
   if(!coast)return;
   const {animation,states,companions}=coast;
   for(const companion of companions)companion.cancel();
   const i=clamp(Math.round((animation.currentTime||0)/12),0,states.length-1);
   [pos.x,pos.v,press.x,press.v]=states[i];
   animation.cancel();coast=null;
  }
  function releaseMotion(now){
   const keys=[],states=[];
   const strength=Math.min(1.65,Math.sqrt(window.LiquidGlass?.optics.morph??1));
   for(let i=0;i<=48;i++){
    if(now+i*12>=releaseAfter&&Math.abs(pos.x-pos.t)<.13&&Math.abs(pos.v)<3)press.t=0;
    const [sx,sy]=shape(Math.tanh(pos.v/4.3),press.x*strength);
    keys.push({translate:(pos.x*100)+'% 0',scale:sx+' '+sy});
    states.push([pos.x,pos.v,press.x,press.v]);
    if(pos.settle()&&press.settle()&&!press.t)break;
    for(let j=0;j<3;j++){
     const d=pos.t-pos.x;
     pos.step(.004,returnRate,returnDamping);
     if(d*(pos.t-pos.x)<0)pos.reset(pos.t);
     press.step(.004,press.t?25:21,press.t ? .64 : .56);
    }
   }
   prev=0;
   if(keys.length<2){settle();return;}
   bar.dataset.drop='coasting';
   lens.style.setProperty('transform','none','important');
   lens.style.borderRadius='44% / 50%';
   lens.style.setProperty('--pressure','0');
   for(const node of nodes){node.style.scale='';node.style.opacity='';}
   lens.style.setProperty('--water-column','50%');
   lens.style.setProperty('--caustic','50%');
   lens.style.setProperty('--bow','0deg');
   const timing={duration:(keys.length-1)*12,fill:'both'};
   const animation=lens.animate(keys,timing);
   const companions=focus?PersonaUI.coast(states,timing):[];
   if(focus)for(const [i,pair] of pairs.entries()){
    const frames=states.map(([x])=>pairFrame(i,x));
    if(frames.some(f=>f.transform!==frames[0].transform)){
     companions.push(pair.animate(frames.map(({transform})=>({transform})),timing));
     companions.push(captions[i].animate(frames.map(({opacity})=>({opacity})),timing));
    }
   }
   coast={animation,states,companions};
   animation.onfinish=()=>{if(coast?.animation===animation)settle();};
  }
  function frame(now){
   raf=0;
   if(!bar.isConnected){if(tracking===api)tracking=null;return;}
   if(reduced()||document.hidden){settle();return;}
   if(primary&&!hold&&!engraved()&&document.documentElement.classList.contains('embedded-glass')){
    releaseMotion(now);return;
   }
   let dt=Math.min(.048,Math.max(.001,(now-(prev||now-16))/1000));
   prev=now;
   if(!hold&&now>=releaseAfter&&Math.abs(pos.x-pos.t)<.13&&Math.abs(pos.v)<3)press.t=0;
   while(dt>0){
    const step=Math.min(1/240,dt);dt-=step;
    const d=pos.t-pos.x;
    pos.step(step,hold?42:returnRate,hold ? .90 : returnDamping);
    if(!hold&&d*(pos.t-pos.x)<0)pos.reset(pos.t);
    press.step(step,press.t?25:21,press.t ? .64 : .56);
   }
   const still=pos.settle()&&press.settle()&&(hold||!press.t);
   paint();
   if(!still)raf=requestAnimationFrame(frame);
   else {prev=0;bar.dataset.drop=hold?'held':'idle';}
  }
  function wake(){
   if(reduced()||document.hidden){settle();return;}
   if(engraved()){
    // Reposition the brass marker once. The compositor handles tab changes.
    if(!hold){settle();return}
    bar.dataset.drop=dragged?'tracking':'held';
    pos.reset(pos.t);paint();return;
   }
   if(coast)return;
   const phase=hold?'tracking':'return';
   if(bar.dataset.drop!==phase)bar.dataset.drop=phase;
   if(!raf)raf=requestAnimationFrame(frame);
  }
  function settle(){
   interrupt();
   cancelAnimationFrame(raf);raf=prev=0;pos.reset(rest);press.reset(0);
   paint();bar.dataset.drop='idle';
  }
  function syncCaptions(){
   if(sample)nodes.forEach((node,i)=>{
    if(sample.children[i].dataset.caption!==node.textContent)
     sample.children[i].dataset.caption=node.textContent;
   });
  }
  function sync(){
   syncCaptions();
   const i=active();
   lens.hidden=i<0;
   if(i<0)return;
   if(!primary&&!geometry())return;
   if(i===rest&&!hold){if(!raf&&!coast){paint();bar.dataset.drop='idle';}return;}
   rest=i;
   if(hold)return;
   interrupt();
   pos.t=i;
   press.t=1;
   const now=performance.now();
   releaseAfter=now+74;
   if(primary&&!engraved()&&!reduced()&&!document.hidden&&document.documentElement.classList.contains('embedded-glass')){
    cancelAnimationFrame(raf);raf=0;
    releaseMotion(now);
   }else wake();
  }
  function nearest(p){
   let best=rest,dist=Infinity;
   for(const [i,r] of rects.entries()){
    if(nodes[i].disabled||nodes[i].dataset.roomView==='import')continue;
    const d=Math.abs(p-(vertical?r.top+r.height/2:r.left+r.width/2));
    if(d<dist||(d===dist&&i===rest)){dist=d;best=i;}
   }
   return best;
  }
  function down(e){
   if(!e.isPrimary||e.button!==0||tracking||e.target.closest('[data-room-view=import]')||!geometry())return;
   interrupt();
   const p=vertical?e.clientY:e.clientX,t=(p-start)/stride;
   const near=nearest(p),pick=Math.abs(t-pos.x)<.51?pos.x:near;
   hold={id:e.pointerId,p,offset:t-pick,box:bar.getBoundingClientRect(),
    tap:focus&&e.pointerType==='touch'?e.target.closest('label')?.control:null};
   tracking=api;dragged=false;
   syncCaptions();
   pos.t=pick;press.t=1;wake();
  }
  function move(e){
   if(!hold||hold.id!==e.pointerId)return;
   const p=vertical?e.clientY:e.clientX,delta=p-hold.p;
   if(!dragged&&Math.abs(delta)<5)return;
   if(!dragged){dragged=true;bar.setPointerCapture(e.pointerId);}
   if(reduced())return;
   const t=(p-start)/stride-hold.offset*Math.max(0,1-Math.abs(delta)*2/stride);
   const max=nodes.length-1-(nodes.at(-1).dataset.roomView==='import'?1:0);
   const bound=clamp(t,0,max);
   pos.t=bound+.16*Math.tanh(t-bound);
   wake();
  }
  function up(e){
   if(!hold||(e&&hold.id!==e.pointerId))return;
   const r=hold.box;
   const valid=e?.type==='pointerup'&&(vertical?e.clientX>=r.left-58&&e.clientX<=r.right+58:e.clientY>=r.top-58&&e.clientY<=r.bottom+58);
   const pick=valid?nearest(vertical?e.clientY:e.clientX):rest;
   const tap=hold.tap;
   tracking=hold=null;
   const cap=.55+6.8*Math.abs(pick-pos.x);
   pos.v=cap*Math.tanh(pos.v/cap);pos.t=pick;
   releaseAfter=performance.now()+(dragged?0:88);
   if(dragged&&valid&&pick!==rest)(nodes[pick].control||nodes[pick]).click();
   // Some WebViews omit a compatibility click on the tap after a swipe.
   if(!dragged&&valid&&tap&&!tap.checked)tap.click();
   queueMicrotask(()=>{if(bar.isConnected){pos.t=rest;wake();}});
  }
  const api={sync,move,up,settle,resize(){if(geometry()){rest=Math.max(0,active());settle();}}};
  instances.set(bar,api);
  bar.addEventListener('pointerdown',down);
  bar.addEventListener('lostpointercapture',e=>{if(e.target===bar)up(e);});
  bar.addEventListener('click',e=>{
   if(dragged&&e.detail){e.stopImmediatePropagation();e.preventDefault();dragged=false;}
  },true);
  if(primary){nodes=items();settle();}
  else sync();
  return api;
 }
 // Compositor releases have no frame callback to observe a preference change.
 function stopIfReduced(){
  if(reduced()||document.hidden)document.querySelectorAll('.fluid-rail:not([data-drop=idle])')
   .forEach(el=>instances.get(el)?.settle());
 }
 new MutationObserver(stopIfReduced).observe(document.body,{attributes:true,attributeFilter:['data-glass']});
 motion.addEventListener('change',stopIfReduced);
 document.addEventListener('visibilitychange',stopIfReduced);
 window.addEventListener('pointermove',e=>tracking?.move(e),{passive:true});
 for(const name of ['pointerup','pointercancel'])window.addEventListener(name,e=>tracking?.up(e));
 for(const name of ['resize','blur','pagehide'])window.addEventListener(name,()=>{
  tracking?.up();
  if(name==='resize')document.querySelectorAll('.fluid-rail').forEach(el=>instances.get(el)?.resize());
 });
 const secondary='#header .header-tools .switch,.room-nav:not([hidden]),#header .media-stages,.novel-channel,.archive-dock,.archive-view-controls,.source-switch';
 const last=new Map();
 let scheduled=false;
 function update(){
  if(scheduled)return;
  scheduled=true;
  requestAnimationFrame(()=>{
   scheduled=false;
   const seen=new Set();
   for(const el of document.querySelectorAll(secondary)){
    const key=el.classList[0]+(el.dataset.section||'');seen.add(key);
    const current=instances.get(el);
    if(current)current.sync();else mount(el,false,last.get(key));
    last.set(key,[...el.querySelectorAll(':scope > button')].findIndex(selected));
   }
   for(const k of last.keys())if(!seen.has(k))last.delete(k);
  });
 }
 return {mount,update,deform,orient,returnRate,returnDamping};
})();
