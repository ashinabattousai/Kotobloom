/* Draw the glass rims above the compositor’s refracted page backdrop. */
(() => {
  'use strict';
  // Embedded WebView composes over a native video/record surface. Keep the
  // small SVG displacement lens, avoid five extra WebGL surfaces and
  // synchronous layout reads for every change of the spring position.
  if(window.Android?.startupInsets){
    document.documentElement.classList.add('embedded-glass');
    return;
  }
  const scene=document.querySelector('.ambient-scene');
  const transparency = matchMedia('(prefers-reduced-transparency: reduce)');
  const vertex = `#version 300 es
    void main() {
      vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
      gl_Position = vec4(p * 2.0 - 1.0, 0, 1);
    }`;
  const fragment = `#version 300 es
    precision highp float;
    uniform vec2 size, pointer, rim;
    uniform vec3 edgeTint;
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
    // Only the reflected light is painted here. The compositor samples the
    // live backdrop under the rail, keeping the controls outside the filter.
    vec4 glassRim(vec3 edge, vec2 uv, float lens) {
      float d=-edge.z;
      float inside=smoothstep(-.6,.6,d);
      vec2 light=normalize(vec2(pointer.x,min(-.22,pointer.y)));
      float incidence=dot(edge.xy,light);
      float corner=clamp(2.*abs(edge.x*edge.y),0.,1.);
      float glint=exp(-4.*dot(uv-pointer,uv-pointer));
      float sigma=rim.x*mix(.365,.42,lens);
      float line=exp(-pow(abs(d-sigma*.55)/sigma,2.));
      float forward=pow(max(0.,incidence),1.5);
      float reverse=pow(max(0.,-incidence),1.2);
      float lip=rim.y*line*(.4+.6*forward+.15*glint);
      float bevel=exp(-pow(abs(d-2.2)/.9,2.))*.08;
      float scatter=exp(-max(d,0.)/10.)*(.055+.16*forward+.085*reverse+.06*corner+.08*glint);
      float sheen=max(0.,.5-uv.y)*(.012+.02*lens);
      vec3 tintColor=mix(vec3(.88,.93,1.),edgeTint,1.-exp(-max(d,0.)/10.));
      vec3 rgb=vec3(lip+sheen)+tintColor*scatter;
      // A faint neutral tint keeps the centre of the player legible.
      float tint=.105*(1.-lens);
      rgb+=tint*mix(vec3(.98,.995,1.),vec3(.045,.073,.11),dark);
      float a=lip+bevel+scatter+sheen+tint;
      return vec4(rgb/max(a,.0001),inside*min(.94,a));
    }
    void main() {
      vec2 p=vec2(gl_FragCoord.x/scale,size.y-gl_FragCoord.y/scale);
      vec2 halfPanel=size*.5;
      vec3 panelEdge=outline(p-halfPanel,halfPanel-1.,max(1.,panelRadius-1.));
      vec2 uv=p/halfPanel-1.;
      vec4 result=panelRadius<.5?vec4(0.):glassRim(panelEdge,uv,0.);
      for(int i=0;i<3;i++){
        if(i>=lensCount)break;
        vec4 lens=lenses[i];
        vec2 halfSize=lens.zw*.5;
        vec3 edge=outline(p-lens.xy,halfSize-1.,max(1.,min(halfSize.x,halfSize.y)-1.));
        vec4 front=glassRim(edge,uv,1.);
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
    return Object.fromEntries(['size','pointer','rim','edgeTint','scale','dark','panelRadius','lensCount','lenses[0]']
      .map(name => [name,gl.getUniformLocation(program,name)]));
  }

  function attach(host, selector) {
    const canvas = document.createElement('canvas');
    canvas.className = 'navigation-optics';
    canvas.setAttribute('aria-hidden','true');
    host.append(canvas);
    let gl, uniforms, attempted = false, pending = 0, lastKey = '';
    let px=-.53, py=-.85;
    const matte = () => document.body.dataset.tapeTheme === 'lotm';
    function point(event) {
      if (matte()) return;
      const rect=host.getBoundingClientRect();
      px=Math.max(-1,Math.min(1,2*(event.clientX-rect.left)/rect.width-1));
      py=Math.max(-1,Math.min(1,2*(event.clientY-rect.top)/rect.height-1));
      schedule();
    }
    function resetLight(){px=-.53;py=-.85;schedule();}
    for(const name of ['pointerdown','pointermove'])host.addEventListener(name,point,{passive:true});
    for(const name of ['pointerleave','pointerup','pointercancel'])host.addEventListener(name,resetLight);
    function schedule() {
      if (matte()) {
        if (host.dataset.optics) delete host.dataset.optics;
        return;
      }
      if (!pending && !document.hidden) pending = requestAnimationFrame(draw);
    }
    function draw() {
      pending = 0;
      if (document.hidden) return;
      if (matte() || PersonaUI.enabled(document.body.dataset.tapeTheme) || transparency.matches ||
          document.body.classList.contains('reduce-transparency') || !scene.getClientRects().length) {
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
      const scale = Math.min(devicePixelRatio,1.5);
      const width = Math.max(1,Math.round(rect.width*scale)), height = Math.max(1,Math.round(rect.height*scale));
      const {theme,section,tapeTheme}=document.body.dataset;
      const style=getComputedStyle(host);
      const radius = parseFloat(style.borderTopLeftRadius)||20;
      const lenses=new Float32Array(12);
      markers.forEach((marker,i)=>{
        const lens=marker.getBoundingClientRect();
        lenses.set([lens.left-rect.left+lens.width/2,lens.top-rect.top+lens.height/2,lens.width,lens.height],i*4);
      });
      if (markers.some(marker=>marker.getAnimations().some(animation=>animation.playState==='running'))) schedule();
      const key=[width,height,scale,radius,theme,section,tapeTheme,px.toFixed(2),py.toFixed(2),...lenses].join('|');
      if(key===lastKey && host.dataset.optics) return;
      lastKey=key;
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      gl.viewport(0,0,width,height);
      gl.uniform2f(uniforms.size,rect.width,rect.height);
      gl.uniform2f(uniforms.pointer,px,py);
      const {edgeWidth,edgeOpacity}=window.LiquidGlass.optics;
      gl.uniform2f(uniforms.rim,edgeWidth,host.id==='app-sections'?edgeOpacity*.72:edgeOpacity);
      const rgb=parseInt(style.getPropertyValue('--scene-flash').trim().slice(1),16)||0x85baff;
      gl.uniform3f(uniforms.edgeTint,(rgb>>16)/255,((rgb>>8)&255)/255,(rgb&255)/255);
      gl.uniform1f(uniforms.scale,scale);
      gl.uniform1f(uniforms.dark,Number(theme==='dark'));
      gl.uniform1f(uniforms.panelRadius,host.matches('#nav,.fluid-rail')?0:Math.min(radius,rect.width/2,rect.height/2));
      // The shared water surface already paints the selector's rim.
      gl.uniform1i(uniforms.lensCount,host.matches('#nav,.fluid-rail')?0:markers.length);
      gl.uniform4fv(uniforms['lenses[0]'],lenses);
      gl.drawArrays(gl.TRIANGLES,0,3);
      host.dataset.optics = 'webgl2';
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
    window.addEventListener('glass-change',()=>{lastKey='';schedule();});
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
