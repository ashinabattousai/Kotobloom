'use strict';
if(location.hash==='#editor'){
 document.body.classList.add('editor');
 document.querySelector('legend').textContent='拖动滑块查看效果';
 document.documentElement.style.colorScheme=location.search==='?dark'?'dark':'light';
}
const stage=document.querySelector('.stage'), canvas=document.querySelector('canvas');
const input=document.querySelector('#position'), status=document.querySelector('output');
const transparency=matchMedia('(prefers-reduced-transparency: reduce)');
const svgFilter=CSS.supports('backdrop-filter','url("#warp")');
const modes=['webgl','balanced','solid'];
const names={webgl:'WebGL2 折射',balanced:'SVG 位移',solid:'实色'};
let gl,program,size,phase,optics,light;
const controls=[...document.querySelectorAll('#optics input')];
let movement=0,settle=0,dragStart;
let pointer=[-.45,.65];
for(const control of controls){
  const value=document.createElement('span');
  control.after(value);
  const display=()=>control.id==='edge-opacity'?Math.round(100*control.value)+'%':
    control.id==='morph'?Number(control.value).toFixed(2)+'×':control.value+' px';
  value.textContent=display();
  control.addEventListener('input',()=>{
    value.textContent=display();
    control.style.setProperty('--fill',100*(control.value-control.min)/(control.max-control.min)+'%');
    pulse();
  });
}
const calm=matchMedia('(prefers-reduced-motion:reduce)');
function pulse(){
  cancelAnimationFrame(settle);
  const start=performance.now();
  function step(time){
    movement=calm.matches?0:Math.max(0,1-(time-start)/260);
    draw();
    if(movement>0)settle=requestAnimationFrame(step);
  }
  step(start);
}
stage.addEventListener('pointerdown',e=>{
  dragStart=e.clientX-Number(input.value);
  stage.setPointerCapture(e.pointerId);
});
stage.addEventListener('lostpointercapture',()=>{dragStart=undefined;});
stage.addEventListener('pointermove',e=>{
  if(dragStart!==undefined){
    input.value=((e.clientX-dragStart)%22+22)%22;
    pulse();
  }
  const r=stage.getBoundingClientRect();
  pointer=[(e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2];
  draw();
});
stage.addEventListener('pointerleave',()=>{pointer=[-.45,.65];draw();});

function initialize(){
  gl=canvas.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:true});
  if(!gl) return;
  const vertexSource=`#version 300 es
  void main(){
    vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
    gl_Position=vec4(p*2.0-1.0,0.0,1.0);
  }`;
  const fragmentSource=`#version 300 es
  precision highp float;
  uniform vec2 size;
  uniform float phase, optics[7];
  uniform vec2 light;
  out vec4 color;

  float roundedRect(vec2 p,vec2 extent,float radius){
    vec2 q=abs(p)-extent+radius;
    return length(max(q,0.0))+min(max(q.x,q.y),0.0)-radius;
  }

  vec3 grid(vec2 p){
    vec2 cell=abs(mod(p+vec2(phase,0.0),22.0)-11.0);
    vec3 background=mix(vec3(.09,.10,.20),vec3(.17,.28,.45),exp(-3.2*length(p/size-vec2(.2,.8))));
    background=mix(background,vec3(.30,.85,.97),smoothstep(9.7,10.6,cell.x));
    return mix(background,vec3(.86,.57,.98),smoothstep(9.7,10.6,cell.y));
  }

  vec3 sampleGrid(vec2 p,float b){
    vec2 x=vec2(b,0.);
    return .2*(grid(p)+grid(p+x)+grid(p-x)+grid(p+x.yx)+grid(p-x.yx));
  }
  void main(){
    vec2 p=gl_FragCoord.xy, local=p-size*.5, extent=size*vec2(size.x<=420.?.38:.30,.18);
    float radius=min(34.0,extent.y-.5), d=roundedRect(local,extent,radius);
    if(d>=0.0){color=vec4(grid(p),1.0);return;}
    vec2 normal=normalize(vec2(
      roundedRect(local+vec2(.5,0),extent,radius)-roundedRect(local-vec2(.5,0),extent,radius),
      roundedRect(local+vec2(0,.5),extent,radius)-roundedRect(local-vec2(0,.5),extent,radius))
      +vec2(.00001));
    float morph=optics[6];
    float t=clamp(-d/(optics[3]*(1.+morph*.08)),0.,1.);
    float k=pow(1.-pow(t,.30),2.);
    vec2 corner=clamp((abs(local)-extent+radius)/radius,0.,1.);
    vec2 base=p-normal*k*optics[0]*(1.+morph*.15);
    vec2 shift=normal*k*optics[1]*mix(.60,1.,corner.x*corner.y);
    float b=optics[2]+1.6*k;
    vec3 col=vec3(sampleGrid(base-shift,b).r,sampleGrid(base,b).g,sampleGrid(base+shift,b).b);
    float beam=dot(normal,normalize(vec2(light.x,max(.18,light.y))));
    float bevel=exp(-pow(abs(d+2.2)/.9,2.));
    float sigma=max(.3,optics[4])*.365;
    float glint=exp(-pow(abs(d+sigma*.55)/sigma,2.))*(.4+.6*pow(max(beam,0.),1.5));
    col=col*(1.-.08*bevel)+vec3(.62,.9,.84)*exp(d/16.)*(.08+.16*max(beam,0.)+.085*max(-beam,0.));
    color=vec4(mix(col,vec3(1.),glint*optics[5]),1.);
  }`;
  const shader=(kind,source)=>{
    const compiled=gl.createShader(kind);
    gl.shaderSource(compiled,source);
    gl.compileShader(compiled);
    if(!gl.getShaderParameter(compiled,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(compiled));
    return compiled;
  };
  program=gl.createProgram();
  gl.attachShader(program,shader(gl.VERTEX_SHADER,vertexSource));
  gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragmentSource));
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  size=gl.getUniformLocation(program,'size');
  phase=gl.getUniformLocation(program,'phase');
  optics=gl.getUniformLocation(program,'optics[0]');
  light=gl.getUniformLocation(program,'light');
}

function draw(){
  const offset=Number(input.value);
  stage.style.backgroundPositionX=offset+'px';
  if(stage.dataset.mode!=='webgl'){
    if(stage.dataset.mode==='balanced'&&document.body.classList.contains('editor')){
      const [bend,,blur,,width,alpha,morph]=controls.map(el=>Number(el.value));
      const lens=stage.querySelector('.lens');
      document.querySelector('#warp feDisplacementMap').setAttribute('scale',bend*.3);
      lens.style.backdropFilter='url(#warp) blur('+blur+'px)';
      lens.style.boxShadow='inset 0 0 0 '+width+'px rgb(255 255 255 / '+alpha+')';
      lens.style.transform='scaleX('+(1+morph*.05*movement)+')';
    }
    return;
  }
  const width=Math.min(stage.clientWidth,1200),height=Math.min(stage.clientHeight,640);
  if(!width||!height||document.hidden)return;
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  gl.viewport(0,0,canvas.width,canvas.height);
  gl.useProgram(program);
  gl.uniform2f(size,canvas.width,canvas.height);
  gl.uniform1f(phase,-offset);
  gl.uniform1fv(optics,controls.map(control=>Number(control.value)*(control.id==='morph'?movement:1)));
  gl.uniform2fv(light,pointer);
  gl.drawArrays(gl.TRIANGLES,0,3);
}

function choose(wanted,updateUrl=true){
  if(wanted==='webgl'&&!program&&!gl&&!transparency.matches){
    try{initialize();}catch{program=null;}
  }
  const mode=transparency.matches?'solid':
    wanted==='webgl'&&(!program||gl.isContextLost())?(svgFilter?'balanced':'solid'):
    wanted==='balanced'&&!svgFilter?'solid':wanted;
  stage.dataset.mode=mode;
  document.querySelector('#optics').disabled=mode!=='webgl'&&!document.body.classList.contains('editor');
  for(const button of document.querySelectorAll('nav button'))
    button.setAttribute('aria-pressed',String(button.dataset.variant===mode));
  status.value='当前模式 '+names[mode]+(mode!==wanted?'（按设备能力或透明度设置降级）':'');
  if(updateUrl){
    const next=new URL(location.href);
    next.searchParams.set('variant',mode);
    history.replaceState(null,'',next);
  }
  draw();
}
canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();choose('balanced');});
canvas.addEventListener('webglcontextrestored',()=>{gl=program=null;});
transparency.addEventListener('change',()=>choose('webgl',false));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)draw();});
document.querySelector('nav').addEventListener('click',event=>{
  const target=event.target.closest('[data-variant]');
  if(target)choose(target.dataset.variant);
});
document.addEventListener('keydown',event=>{
  if(event.target.matches('input,button')||!['ArrowLeft','ArrowRight'].includes(event.key))return;
  const direction=event.key==='ArrowRight'?1:-1;
  choose(modes[(modes.indexOf(stage.dataset.mode)+direction+modes.length)%modes.length]);
});
input.addEventListener('input',pulse);
new ResizeObserver(draw).observe(stage);
const initial=new URLSearchParams(location.search).get('variant');
choose(modes.includes(initial)?initial:'webgl',false);
