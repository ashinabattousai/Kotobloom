/* A bounded particle volume; the learning surface always remains still. */
(()=>{'use strict';
 const canvas=document.createElement('canvas');canvas.id='mineral-particles';canvas.setAttribute('aria-hidden','true');document.body.prepend(canvas);const ctx=canvas.getContext('2d');if(!ctx)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');let frame=0,last=0,phase=0,w=0,h=0;
 const points=Array.from({length:120},(_,i)=>{const t=i*2.399963;const y=1-(i/119)*2,r=Math.sqrt(1-y*y);return {x:Math.cos(t)*r,y,z:Math.sin(t)*r};});
 function draw(){ctx.clearRect(0,0,w,h);const dark=document.body.dataset.theme==='dark';ctx.fillStyle=dark?'#71efcf':'#007969';const radius=Math.min(w*.30,h*.43),cx=w*.76,cy=h*.43;for(const p of points){const x=p.x*Math.cos(phase)-p.z*Math.sin(phase),z=p.x*Math.sin(phase)+p.z*Math.cos(phase);ctx.globalAlpha=(z+1)*.15+.07;ctx.beginPath();ctx.arc(cx+x*radius,cy+p.y*radius,1+(z+1)*.7,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;}
 function allowed(){return !document.hidden&&!reduced.matches&&document.body.dataset.route==='home'&&!document.body.classList.contains('is-interacting')&&!document.body.classList.contains('keyboard-open')&&!document.body.classList.contains('reduce-transparency');}
 function tick(t){frame=0;if(!allowed())return;if(t-last>45){phase+=.002;draw();last=t;}frame=requestAnimationFrame(tick);}
 function sync(){if(frame)cancelAnimationFrame(frame);frame=0;draw();if(allowed())frame=requestAnimationFrame(tick);}
 function resize(){w=innerWidth;h=innerHeight;const d=Math.min(devicePixelRatio||1,1.5);canvas.width=w*d;canvas.height=h*d;ctx.setTransform(d,0,0,d,0,0);sync();}
 new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['class','data-route','data-theme']});document.addEventListener('visibilitychange',sync);reduced.addEventListener('change',sync);window.addEventListener('resize',resize);resize();
})();
