/* The rail and its lens share one procedural background. Text stays in the DOM. */
(() => {
  'use strict';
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
    uniform vec3 tintA, tintB;
    uniform vec4 lens;
    out vec4 color;
    vec3 field(vec2 p) {
      float x = (p.x + p.y * .34) / max(size.x,size.y);
      float wave = sin(x * 14.0 + p.y * .037);
      vec3 tint = mix(tintA, tintB, .5 + .5 * wave);
      float ribbon = smoothstep(.16,.30,wave) - smoothstep(.36,.64,wave);
      return mix(tint, vec3(1.), ribbon * mix(.39,.18,dark));
    }
    // Signed distance and outward normal, including the straight sides of a capsule.
    vec3 outline(vec2 p, vec2 halfSize, float radius) {
      vec2 q = abs(p) - halfSize + radius;
      vec2 corner = max(q,0.0);
      float n = length(corner);
      vec2 axis = q.x > q.y ? vec2(1.,0.) : vec2(0.,1.);
      return vec3(sign(p) * (n > .0001 ? corner/n : axis), n + min(max(q.x,q.y),0.) - radius);
    }
    float profile(float d, float band) {
      float t = clamp(-d/band,0.,1.);
      float k = 1. - pow(t,.30);
      return k*k * (1. - smoothstep(-.6,.6,d));
    }
    vec3 background(vec2 p, float dispersion) {
      if (panelRadius < .5) return field(p);
      vec3 edge = outline(p-size*.5,size*.5,panelRadius);
      vec2 sampleAt = p - edge.xy * (25.*dispersion*profile(edge.z,12.));
      float bevel = .25*exp(-abs(edge.z+1.1))*(.65-.35*edge.y) - .09*exp(-abs(edge.z+3.)*.5);
      vec3 tint = field(sampleAt);
      vec3 surface = mix(mix(tint,vec3(1.),.24),mix(tint,vec3(.055,.075,.095),.63),dark);
      return surface + bevel;
    }
    void main() {
      vec2 p = vec2(gl_FragCoord.x / scale, size.y - gl_FragCoord.y / scale);
      vec2 halfSize = lens.zw * .5;
      vec3 edge = outline(p-lens.xy,halfSize,min(halfSize.x,halfSize.y));
      vec2 bend = 24.*edge.xy*profile(edge.z,10.);
      float inside = 1. - smoothstep(-.7,.7,edge.z);
      vec3 base = background(p,1.);
      if (inside==0.) { color=vec4(base,1.); return; }
      // The playback control samples the already refracted player surface.
      vec3 refracted = vec3(background(p-bend*.77,.77).r,background(p-bend,1.).g,background(p-bend*1.24,1.24).b);
      vec3 glass = mix(refracted,vec3(1.),mix(.24,.12,dark)) - .11*exp(-abs(edge.z)/5.);
      glass += vec3(.44)*exp(-abs(edge.z+1.2))*(.65-.35*edge.y);
      color = vec4(mix(base,glass,inside),1.);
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
    return Object.fromEntries(['size','scale','dark','panelRadius','lens','tintA','tintB'].map(name => [name,gl.getUniformLocation(program,name)]));
  }

  function attach(host, selector, player = false) {
    const canvas = document.createElement('canvas');
    canvas.className = 'navigation-optics';
    canvas.setAttribute('aria-hidden','true');
    host.append(canvas);
    let gl, uniforms, attempted = false, pending = 0;
    let palette = [], dark = false;
    function paletteChanged() {
      const style = getComputedStyle(host);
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
      if (transparency.matches || document.body.classList.contains('reduce-transparency')) {
        delete host.dataset.optics;
        return;
      }
      if (!host.getClientRects().length) return;
      const rect = canvas.getBoundingClientRect();
      const marker = host.querySelector(selector);
      if (!rect.width || !rect.height || !marker) return;
      if (!attempted) {
        attempted = true;
        gl = canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'});
        uniforms = gl && programFor(gl);
      }
      if (!uniforms || gl.isContextLost()) return;
      const scale = Math.min(devicePixelRatio,1.75);
      const width = Math.max(1,Math.round(rect.width*scale)), height = Math.max(1,Math.round(rect.height*scale));
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      const lens = marker.getBoundingClientRect();
      gl.viewport(0,0,width,height);
      gl.uniform2f(uniforms.size,rect.width,rect.height);
      gl.uniform1f(uniforms.scale,scale);
      gl.uniform1f(uniforms.dark,Number(dark));
      const radius = player ? parseFloat(getComputedStyle(host).borderTopLeftRadius) || 0 : 0;
      gl.uniform1f(uniforms.panelRadius,Math.min(radius,rect.width/2,rect.height/2));
      gl.uniform3fv(uniforms.tintA,palette[0]);
      gl.uniform3fv(uniforms.tintB,palette[1]);
      gl.uniform4f(uniforms.lens,lens.left-rect.left+lens.width/2,lens.top-rect.top+lens.height/2,lens.width,lens.height);
      gl.drawArrays(gl.TRIANGLES,0,3);
      host.dataset.optics = 'webgl2';
      if (marker.getAnimations().some(animation => animation.playState === 'running')) schedule();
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
    new MutationObserver(schedule).observe(host,{subtree:true,attributes:true,attributeFilter:['aria-current','style','checked']});
    new MutationObserver(paletteChanged).observe(document.body,{attributes:true,attributeFilter:['data-theme','data-tape-theme','data-section','class']});
    transparency.addEventListener('change',schedule);
    document.addEventListener('visibilitychange',schedule);
    paletteChanged();
  }
  attach(document.querySelector('#app-sections'),'.section-glider');
  attach(document.querySelector('#nav'),'.liquid-thumb');
  attach(document.querySelector('#record-mini'),'[data-record-action=toggle]',true);
  attach(document.querySelector('#music-mini'),'[data-mini=play]',true);
})();
