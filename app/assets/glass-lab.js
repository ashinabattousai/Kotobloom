'use strict';
const stage=document.querySelector('.stage'), canvas=document.querySelector('canvas');
const input=document.querySelector('#position'), status=document.querySelector('output');
const transparency=matchMedia('(prefers-reduced-transparency: reduce)');
const svgFilter=CSS.supports('backdrop-filter','url("#warp")');
const modes=['webgl','balanced','solid'];
const names={webgl:'WebGL2 折射',balanced:'SVG 位移',solid:'实色'};
let gl,program,size,phase;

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
  uniform float phase;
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

  void main(){
    vec2 p=gl_FragCoord.xy, local=p-size*.5, extent=size*vec2(.30,.18);
    float radius=min(34.0,extent.y-.5), d=roundedRect(local,extent,radius);
    if(d>=0.0){color=vec4(grid(p),1.0);return;}
    vec2 normal=normalize(vec2(
      roundedRect(local+vec2(.5,0),extent,radius)-roundedRect(local-vec2(.5,0),extent,radius),
      roundedRect(local+vec2(0,.5),extent,radius)-roundedRect(local-vec2(0,.5),extent,radius))
      +vec2(.00001));
    float rim=exp(d/11.0);
    vec2 refract=normal*rim*15.0;
    vec3 shifted=vec3(grid(p-refract*.86).r,grid(p-refract).g,grid(p-refract*1.15).b);
    color=vec4(mix(shifted,vec3(.75,.85,1.0),.16*rim)+.10*rim*max(normal.y,0.0),1.0);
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
}

function draw(){
  const offset=Number(input.value);
  stage.style.backgroundPositionX=offset+'px';
  if(stage.dataset.mode!=='webgl')return;
  const width=Math.min(stage.clientWidth,1200),height=Math.min(stage.clientHeight,640);
  if(!width||!height||document.hidden)return;
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  gl.viewport(0,0,canvas.width,canvas.height);
  gl.useProgram(program);
  gl.uniform2f(size,canvas.width,canvas.height);
  gl.uniform1f(phase,-offset);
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
input.addEventListener('input',draw);
new ResizeObserver(draw).observe(stage);
const initial=new URLSearchParams(location.search).get('variant');
choose(modes.includes(initial)?initial:'webgl',false);
