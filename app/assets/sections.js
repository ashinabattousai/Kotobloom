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
  const section = route==='rhine'||route==='theater'||route==='personal-listening'&&audioFromMusic ? 'music'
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

let rhinePanelFrame=0,rhineChromeBottom=0;
const rhineChromeObserver=new ResizeObserver(()=>layoutRhineRoom());
function layoutRhineRoom(){
  if(route!=='rhine'||rhinePanelFrame) return;
  rhinePanelFrame=requestAnimationFrame(()=>{
    rhinePanelFrame=0;
    if(route!=='rhine') return;
    const covered=document.querySelector('#modal[open], .quick-tools[open]');
    const tabs=document.getElementById('app-sections').getBoundingClientRect();
    const stages=document.querySelector('#main .media-stages').getBoundingClientRect();
    if(tabs.height>0&&stages.height>0)rhineChromeBottom=Math.max(tabs.bottom,stages.bottom)+scrollY;
    const top=covered?-1:Math.round(rhineChromeBottom*devicePixelRatio);
    Android.setRhinePanel(top,document.body.dataset.theme==='dark');
  });
}

function renderRhineRoom(){
  const main=document.getElementById('main');
  if(!main.querySelector('#rhine-panel')){
    rhineChromeObserver.disconnect();
    main.innerHTML=renderMediaStages('music')+
      '<div id="rhine-panel" role="status">正在打开唱片库…</div>';
    rhineChromeObserver.observe(document.getElementById('app-sections'));
    rhineChromeObserver.observe(main.querySelector('.media-stages'));
  }
  layoutRhineRoom();
}

window.addEventListener('resize',layoutRhineRoom);
window.addEventListener('app-insets-change',layoutRhineRoom);
document.addEventListener('DOMContentLoaded',()=>{
  const observer=new MutationObserver(layoutRhineRoom);
  observer.observe(document.body,{attributes:true,attributeFilter:['data-theme']});
  observer.observe(document.getElementById('modal'),{attributes:true,attributeFilter:['open']});
  const tools=document.querySelector('.quick-tools');
  if(tools) observer.observe(tools,{attributes:true,attributeFilter:['open']});
});
