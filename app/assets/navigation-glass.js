/* Viewport-aligned glass lenses sample the same ambient field as the visible page. */
(() => {
  'use strict';
  const scene=document.querySelector('.ambient-scene');
  const transparency = matchMedia('(prefers-reduced-transparency: reduce)');
  const vertex = `#version 300 es
    void main() {
      vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
      gl_Position = vec4(p * 2.0 - 1.0, 0, 1);
    }`;
  // The visible scene and every lens evaluate the same field at viewport coordinates.
  const fragment = `#version 300 es
    precision highp float;
    uniform vec2 size, origin, viewportSize;
    uniform float scale, dark, panelRadius;
    uniform vec3 tintA, tintB;
    uniform int lensCount;
    uniform vec4 lenses[3];
    out vec4 color;

    vec3 backdrop(vec2 screen) {
      vec2 uv = screen / viewportSize;
      vec3 paper = mix(vec3(.98,.99,1.),vec3(.055,.072,.105),dark);
      vec3 sky = mix(tintA,tintB,smoothstep(0.,1.,uv.x*.78+uv.y*.22));
      return mix(paper,sky,mix(.37,.45,dark));
    }
    vec3 outline(vec2 p,vec2 halfSize,float radius) {
      vec2 q = abs(p)-halfSize+radius;
      vec2 corner=max(q,0.);
      float lengthCorner=length(corner);
      vec2 axis=q.x>q.y?vec2(1.,0.):vec2(0.,1.);
      return vec3(sign(p)*(lengthCorner>.0001?corner/lengthCorner:axis),
        lengthCorner+min(max(q.x,q.y),0.)-radius);
    }
    float depthProfile(float d,float band) {
      float rise=1.-pow(clamp(-d/band,0.,1.),.30);
      return rise*rise;
    }
    vec3 throughPanel(vec2 p) {
      if(panelRadius<.5)return backdrop(p+origin);
      vec2 halfSize=size*.5, local=p-halfSize;
      vec3 edge=outline(local,halfSize-1.,max(1.,panelRadius-1.));
      float inside=1.-smoothstep(-.75,.75,edge.z);
      if(inside==0.)return backdrop(p+origin);
      float profile=depthProfile(edge.z,clamp(halfSize.y,15.,45.));
      vec2 q=origin+p-local*.075-edge.xy*(52.*profile);
      vec2 fringe=edge.xy*(2.8*profile);
      vec3 split=vec3(backdrop(q+fringe).r,backdrop(q).g,backdrop(q-fringe).b);
      vec3 clear=mix(split,(backdrop(q+vec2(.65,0.))+backdrop(q-vec2(.65,0.))+
        backdrop(q+vec2(0.,.65))+backdrop(q-vec2(0.,.65)))*.25,.14);
      float bevel=.09*exp(-pow((edge.z+2.2)/.92,2.));
      float rim=exp(-pow((edge.z+.62)/.70,2.))*(.30+.28*max(0.,dot(edge.xy,vec2(-.53,-.85))));
      clear=mix(clear,vec3(.97,.99,1.),mix(.11,.02,dark))*(1.-bevel);
      clear=mix(clear,vec3(.038,.057,.089),dark*.26);
      clear=mix(clear,vec3(.88,1.,.985),rim);
      return mix(backdrop(p+origin),clear,inside);
    }
    void main() {
      vec2 p=vec2(gl_FragCoord.x/scale,size.y-gl_FragCoord.y/scale);
      vec3 result=throughPanel(p);
      for(int i=0;i<3;i++){
        if(i>=lensCount)break;
        vec4 lens=lenses[i];
        vec2 local=p-lens.xy, halfSize=lens.zw*.5;
        vec3 edge=outline(local,halfSize-1.,min(halfSize.x,halfSize.y)-1.);
        float inside=1.-smoothstep(-.65,.65,edge.z);
        if(inside==0.)continue;
        float k=depthProfile(edge.z,14.);
        vec2 q=p-local*.15-edge.xy*(24.*k), fringe=edge.xy*(1.35*k);
        vec3 lensTint=vec3(throughPanel(q+fringe).r,throughPanel(q).g,throughPanel(q-fringe).b);
        float highlight=exp(-pow((edge.z+.45)/.7,2.))*(.28+.26*max(-edge.y,0.));
        lensTint=mix(lensTint,vec3(.94,1.,.98),mix(.08,.03,dark)+highlight);
        result=mix(result,lensTint,inside);
      }
      color=vec4(result,1.);
    }`;

  function programFor(gl) {
    const program = gl.createProgram();
    for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return null;
    }
    gl.useProgram(program);
    return Object.fromEntries(['size','origin','viewportSize','scale','dark','panelRadius','lensCount','lenses[0]','tintA','tintB']
      .map(name => [name,gl.getUniformLocation(program,name)]));
  }

  function attach(container, selector, surfaceSelector) {
    let host=surfaceSelector?null:container;
    const canvas = document.createElement('canvas');
    const isScene=!selector;
    const opticsKey=isScene?'sceneOptics':'optics';
    canvas.className = isScene?'navigation-optics-scene':'navigation-optics';
    canvas.setAttribute('aria-hidden','true');
    if(host)host.append(canvas);
    const resize=new ResizeObserver(schedule);
    if(host)resize.observe(host);
    let gl, uniforms, attempted = false, pending = 0;
    let palette = [], dark = false;
    function paletteChanged() {
      const style = getComputedStyle(host||container);
      dark = document.body.dataset.theme === 'dark';
      const fallback = dark ? ['#274b47','#483957'] : ['#bde9df','#d8cbed'];
      palette = ['--cover-start','--cover-end'].map((token,i) => {
        const hex = style.getPropertyValue(token).trim();
        return (/^#[0-9a-f]{6}$/i.test(hex) ? hex : fallback[i]).slice(1).match(/../g).map(v => parseInt(v,16)/255);
      });
      schedule();
    }
    function schedule() {
      if (!pending && !document.hidden) pending = requestAnimationFrame(draw);
    }
    function draw() {
      pending = 0;
      if (document.hidden) return;
      if (surfaceSelector) {
        const next=container.open?(container.querySelector(surfaceSelector) ||
          container.querySelector('.actions:has(>button:nth-of-type(2))')):null;
        if (next!==host) {
          if (host) { delete host.dataset[opticsKey]; resize.unobserve(host); window.LiquidGlass?.releaseBackdrop(host); }
          host=next;
          if(host){host.append(canvas);resize.observe(host);}
          else canvas.remove();
        }
        if(!host)return;
      }
      if (transparency.matches || document.body.classList.contains('reduce-transparency') || !scene.getClientRects().length) {
        delete host.dataset[opticsKey];
        return;
      }
      if (!host.getClientRects().length) return;
      const rect = canvas.getBoundingClientRect();
      if (surfaceSelector && (rect.bottom<=0 || rect.top>=innerHeight)) return;
      const markers = selector?[...host.querySelectorAll(selector)].slice(0,3):[];
      if (!rect.width || !rect.height || !isScene&&!markers.length) return;
      if (!attempted) {
        attempted = true;
        gl = canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'});
        uniforms = gl && programFor(gl);
      }
      if (!uniforms || gl.isContextLost()) return;
      const scale = isScene?Math.min(devicePixelRatio,1):Math.min(devicePixelRatio,1.75);
      const width = Math.max(1,Math.round(rect.width*scale)), height = Math.max(1,Math.round(rect.height*scale));
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      if (!isScene) window.LiquidGlass?.fitBackdrop(host,Math.round(rect.width),Math.round(rect.height));
      gl.viewport(0,0,width,height);
      gl.uniform2f(uniforms.size,rect.width,rect.height);
      gl.uniform1f(uniforms.scale,scale);
      gl.uniform1f(uniforms.dark,Number(dark));
      gl.uniform2f(uniforms.origin,rect.left,rect.top);
      gl.uniform2f(uniforms.viewportSize,innerWidth,innerHeight);
      const radius = isScene?0:parseFloat(getComputedStyle(host).borderTopLeftRadius)||20;
      gl.uniform1f(uniforms.panelRadius,Math.min(radius,rect.width/2,rect.height/2));
      gl.uniform3fv(uniforms.tintA,palette[0]);
      gl.uniform3fv(uniforms.tintB,palette[1]);
      const lenses=new Float32Array(12);
      markers.forEach((marker,i)=>{
        const lens=marker.getBoundingClientRect();
        lenses.set([lens.left-rect.left+lens.width/2,lens.top-rect.top+lens.height/2,lens.width,lens.height],i*4);
      });
      gl.uniform1i(uniforms.lensCount,markers.length);
      gl.uniform4fv(uniforms['lenses[0]'],lenses);
      gl.drawArrays(gl.TRIANGLES,0,3);
      host.dataset[opticsKey] = 'webgl2';
      if (markers.some(marker=>marker.getAnimations().some(animation=>animation.playState==='running'))) schedule();
    }
    canvas.addEventListener('webglcontextlost',event => {
      event.preventDefault();
      if(host)delete host.dataset[opticsKey];
      uniforms = null;
    });
    canvas.addEventListener('webglcontextrestored',() => { attempted = false; schedule(); });
    container.addEventListener('transitionrun',schedule);
    container.addEventListener('transitionend',schedule);
    if(surfaceSelector){
      new MutationObserver(schedule).observe(container,{childList:true,attributes:true,attributeFilter:['open']});
      container.addEventListener('scroll',schedule,{passive:true,capture:true});
    }
    window.addEventListener('resize',schedule);
    if(!isScene)window.addEventListener('scroll',schedule,{passive:true});
    new MutationObserver(schedule).observe(container,{subtree:true,attributes:true,attributeFilter:['aria-current','aria-pressed','style','checked']});
    new MutationObserver(paletteChanged).observe(document.body,{attributes:true,attributeFilter:['data-theme','data-tape-theme','data-section','data-route','class']});
    transparency.addEventListener('change',schedule);
    document.addEventListener('visibilitychange',schedule);
    paletteChanged();
  }
  attach(document.querySelector('#modal'),'button:not([hidden])','[data-glass-toolbar]');
  attach(scene);
  attach(document.querySelector('#app-sections'),'.section-glider');
  attach(document.querySelector('#nav'),'.liquid-thumb');
  attach(document.querySelector('#record-mini'),'[data-record-action=toggle],[data-record-action=next]');
  attach(document.querySelector('#music-mini'),'[data-mini=play],[data-mini=next],[data-mini=close]');
})();
