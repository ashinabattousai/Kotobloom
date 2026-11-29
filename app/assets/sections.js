/*
 * From Uiverse.io by chase2k25 - https://uiverse.io/chase2k25/slimy-chipmunk-97
 * MIT License, Copyright (c) chase2k25 (chandu.exe)
 */
'use strict';

const appSections = [['home','学习'], ['food-diary','饮食'], ['music','影音'], ['games','游戏']];
let audioFromMusic = false;
function syncSections() {
  const bar = document.getElementById('app-sections');
  if (!bar.firstElementChild) {
    bar.innerHTML = appSections.map(([id,label]) =>
      `<input type="radio" name="app-section" id="section-${id}" value="${id}"><label for="section-${id}">${label}</label>`
    ).join('')+'<span class="section-glider" aria-hidden="true"></span>';
    bar.addEventListener('change', event => nav(event.target.value==='music'?mediaStage():event.target.value));
  }
  const section = route==='theater'||route==='personal-listening'&&audioFromMusic ? 'music'
    : appSections.some(([id]) => id===route) ? route : 'home';
  document.getElementById('section-'+section).checked=true;
  const previous=document.body.dataset.section;
  if(previous&&previous!==section&&!document.body.classList.contains('reduce-transparency')&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
    const scene=document.querySelector('.ambient-scene');
    scene.querySelector('.room-departure')?.remove();
    const layer=document.createElement('div');
    layer.className='room-departure';layer.style.backgroundImage=getComputedStyle(scene.querySelector('.aurora')).backgroundImage;
    scene.append(layer);const fade=layer.animate([{opacity:.82},{opacity:0}],{duration:600,easing:'ease-out'});
    fade.onfinish=()=>layer.remove();fade.oncancel=()=>layer.remove();
  }
  document.body.dataset.section=section;
}
