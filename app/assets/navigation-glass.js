/* Draw the glass rims above the compositor’s refracted page backdrop. */
(() => {
  'use strict';
  const scene=document.querySelector('.ambient-scene');
  const transparency = matchMedia('(prefers-reduced-transparency: reduce)');
  const vertex = `#version 300 es
    void main() {
      vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
      gl_Position = vec4(p * 2.0 - 1.0, 0, 1);
    }`;
  const fragment = `#version 300 es
    precision highp float;
    uniform vec2 size;
    uniform float scale, dark, panelRadius;
    uniform int lensCount;
    uniform vec4 lenses[3];
    out vec4 color;

    vec3 outline(vec2 p,vec2 halfSize,float radius) {
      vec2 q = abs(p)-halfSize+radius;
      vec2 corner=max(q,0.);
      float lengthCorner=length(corner);
      vec2 axis=q.x>q.y?vec2(1.,0.):vec2(0.,1.);
      return vec3(sign(p)*(lengthCorner>.0001?corner/lengthCorner:axis),
        lengthCorner+min(max(q.x,q.y),0.)-radius);
    }
    vec4 glassRim(vec3 edge, float tint) {
      float inside=1.-smoothstep(-.75,.75,edge.z);
      float bevel=.15*exp(-pow((edge.z+2.7)/1.1,2.));
      float highlight=exp(-pow((edge.z+.65)/.9,2.))*(.32+.33*max(0.,dot(edge.xy,vec2(-.53,-.85))));
      vec3 face=mix(vec3(.98,.995,1.),vec3(.05,.075,.10),dark);
      vec3 color=mix(face*(1.-bevel),vec3(.96,.99,1.),highlight);
      return vec4(color,inside*max(tint,highlight+bevel));
    }
    void main() {
      vec2 p=vec2(gl_FragCoord.x/scale,size.y-gl_FragCoord.y/scale);
      vec2 halfPanel=size*.5;
      vec3 panelEdge=outline(p-halfPanel,halfPanel-1.,max(1.,panelRadius-1.));
      vec4 result=panelRadius<.5?vec4(0.):glassRim(panelEdge,mix(.10,.16,dark));
      for(int i=0;i<3;i++){
        if(i>=lensCount)break;
        vec4 lens=lenses[i];
        vec2 halfSize=lens.zw*.5;
        vec3 edge=outline(p-lens.xy,halfSize-1.,max(1.,min(halfSize.x,halfSize.y)-1.));
        vec4 front=glassRim(edge,mix(.42,.45,dark));
        float alpha=front.a+result.a*(1.-front.a);
        if(alpha>0.)result=vec4((front.rgb*front.a+result.rgb*result.a*(1.-front.a))/alpha,alpha);
      }
      color=result;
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
    return Object.fromEntries(['size','scale','dark','panelRadius','lensCount','lenses[0]']
      .map(name => [name,gl.getUniformLocation(program,name)]));
  }

  function attach(host, selector) {
    const canvas = document.createElement('canvas');
    canvas.className = 'navigation-optics';
    canvas.setAttribute('aria-hidden','true');
    host.append(canvas);
    let gl, uniforms, attempted = false, pending = 0;
    function schedule() {
      if (!pending && !document.hidden) pending = requestAnimationFrame(draw);
    }
    function draw() {
      pending = 0;
      if (document.hidden) return;
      if ((host.id==='app-sections' && document.body.dataset.section==='music') ||
          transparency.matches || document.body.classList.contains('reduce-transparency') || !scene.getClientRects().length) {
        delete host.dataset.optics;
        return;
      }
      if (!host.getClientRects().length) { delete host.dataset.optics; return; }
      const rect = canvas.getBoundingClientRect();
      const markers = [...host.querySelectorAll(selector)].filter(marker=>marker.getClientRects().length).slice(0,3);
      if (!rect.width || !rect.height || !markers.length) { delete host.dataset.optics; return; }
      if (!attempted) {
        attempted = true;
        gl = canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'});
        uniforms = gl && programFor(gl);
      }
      if (!uniforms || gl.isContextLost()) return;
      const scale = Math.min(devicePixelRatio,1.75);
      const width = Math.max(1,Math.round(rect.width*scale)), height = Math.max(1,Math.round(rect.height*scale));
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      gl.viewport(0,0,width,height);
      gl.uniform2f(uniforms.size,rect.width,rect.height);
      gl.uniform1f(uniforms.scale,scale);
      const {theme,section}=document.body.dataset;
      gl.uniform1f(uniforms.dark,Number(theme==='dark'||section==='games'));
      const radius = parseFloat(getComputedStyle(host).borderTopLeftRadius)||20;
      gl.uniform1f(uniforms.panelRadius,Math.min(radius,rect.width/2,rect.height/2));
      const lenses=new Float32Array(12);
      markers.forEach((marker,i)=>{
        const lens=marker.getBoundingClientRect();
        lenses.set([lens.left-rect.left+lens.width/2,lens.top-rect.top+lens.height/2,lens.width,lens.height],i*4);
      });
      gl.uniform1i(uniforms.lensCount,markers.length);
      gl.uniform4fv(uniforms['lenses[0]'],lenses);
      gl.drawArrays(gl.TRIANGLES,0,3);
      host.dataset.optics = 'webgl2';
      if (markers.some(marker=>marker.getAnimations().some(animation=>animation.playState==='running'))) schedule();
    }
    canvas.addEventListener('webglcontextlost',event => {
      event.preventDefault();
      delete host.dataset.optics;
      uniforms = null;
    });
    canvas.addEventListener('webglcontextrestored',() => { attempted = false; schedule(); });
    host.addEventListener('transitionrun',schedule);
    host.addEventListener('transitionend',schedule);
    new ResizeObserver(schedule).observe(host);
    window.addEventListener('resize',schedule);
    new MutationObserver(schedule).observe(host,{subtree:true,attributes:true,attributeFilter:['aria-current','style','checked']});
    new MutationObserver(schedule).observe(document.body,{attributes:true,attributeFilter:['data-theme','data-tape-theme','data-section','data-route','class']});
    transparency.addEventListener('change',schedule);
    document.addEventListener('visibilitychange',schedule);
    schedule();
  }
  attach(document.querySelector('#app-sections'),'.section-glider');
  attach(document.querySelector('#nav'),'.liquid-thumb');
  attach(document.querySelector('.room-nav'),'.room-lens');
  attach(document.querySelector('#record-mini'),'[data-record-action=toggle]');
  attach(document.querySelector('#music-mini'),'[data-mini=play]');
})();
