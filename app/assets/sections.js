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

function syncMediaHeader(){
  const actions=document.querySelector('#header .header-actions');
  const enabled=document.body.dataset.section==='music';
  document.body.classList.toggle('media-gallery',enabled);
  const panel=actions.querySelector('.quick-panel');
  const sources=panel.querySelector('[data-action="record-sources"]');
  if(route==='rhine'&&recordCanOnline()){
    if(!sources)panel.querySelector('[data-value=settings]').insertAdjacentHTML('beforebegin',
      `<button type="button" class="icon-btn header-settings" data-action="record-sources">${icon('search',20)}<span>在线音源</span></button>`);
  }else sources?.remove();
  const existing=actions.querySelector('.media-stages');
  if(!enabled){existing?.remove();return;}
  const active=route==='theater'?'theater':'music';
  if(!existing)actions.querySelector('.quick-tools').insertAdjacentHTML('beforebegin',renderMediaStages(active));
  else for(const button of existing.querySelectorAll('button')){
    button.setAttribute('aria-pressed',String(button.dataset.value===active));
  }
}

function openRhineSources(){
  dialog('<h2>在线音源</h2><section class="rhine-source-sheet"></section>');
  renderRhineSources();
  recordCommand('onlineStatus');
  if(recordCanLx())recordCommand('lxStatus');
  if(recordCanPlugins())recordCommand('pluginList');
}

function renderRhineSources(){
  const host=$('#modal[open] .rhine-source-sheet');
  if(!host||route!=='rhine')return false;
  const online=recordOnline;
  const tabs=[
    ['navidrome','showNavidrome','Navidrome'],
    ...(recordCanLx()?[['lx','showLx','洛雪音源']]:[]),
    ...(recordCanPlugins()?[['plugins','showPlugins','自定义音源']]:[])
  ];
  let content;
  if(online.source==='lx'){
    const lx=online.lx;
    content=recordSourceButton('lxAdd','导入音源')
      +(lx.name?recordSourceButton('lxSetup','音源设置'):'')
      +(lx.sources?.length>1?'<label>当前音源<select data-lx-select>'
        +lx.sources.map(source=>'<option value="'+esc(source.id)+'" '
          +(source.id===lx.active?'selected':'')+'>'+esc(source.name)+'</option>').join('')
        +'</select></label>':'')
      +rhineSourceSearch('lxSearch',online.lxQuery,'搜索已导入的洛雪歌曲')
      +recordSourceButton('import','导入歌单')
      +rhineSourceRows(online.lxRows,'lxPlay');
  }else if(online.source==='plugins'&&recordCanPlugins()){
    const active=musicPlugins.items.find(item=>item.id===musicPlugins.id);
    content=recordSourceButton('pluginPick','导入插件')
      +musicPlugins.items.map(pluginRow).join('')
      +(active&&!active.unavailable?pluginResultsMarkup(active):'');
  }else{
    content=recordSourceButton('setup',online.settings.server?'音源设置':'连接 Navidrome');
    if(online.settings.server)content+=rhineSourceSearch('search',online.query,'搜索在线歌曲')
      +recordSourceButton('lists','服务器歌单')
      +online.lists.map(list=>recordSourceButton('previewList',esc(list.name),list.id)).join('')
      +rhineSourceRows(online.search,'playSearch');
  }
  host.innerHTML='<div class="row wrap">'+tabs.map(([id,action,label])=>
    '<button type="button" data-online-action="'+action+'" aria-pressed="'
      +(online.source===id)+'">'+label+'</button>').join('')
    +'<button type="button" data-action="rhine-import-audio">导入本地音乐</button></div>'
    +'<p class="record-source-status" role="status">'+esc(online.source==='plugins'?musicPlugins.message:online.message)+'</p>'
    +content;
  return true;
}

function rhineSourceSearch(form,query,label){
  return '<form class="record-source-search" data-online-form="'+form+'">'
    +'<input type="search" name="query" maxlength="150" aria-label="'+label+'" placeholder="'+label+'" value="'+esc(query)+'">'
    +'<button type="submit">搜索</button></form>';
}

function rhineSourceRows(rows,action){
  return '<div class="record-online-tracks">'+rows.map(track=>
    '<button type="button" data-online-action="'+action+'" data-online-id="'+esc(track.id)+'">'
    +'<span data-user-copy><strong>'+esc(track.title)+'</strong><small>'+esc(track.artist||track.album||'')
    +'</small></span></button>').join('')+'</div>';
}

function playRhineSource(action,id){
  closeDialog();
  recordCommand(action,id);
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
    const header=document.getElementById('header').getBoundingClientRect();
    if(tabs.height>0&&header.height>0)rhineChromeBottom=Math.max(tabs.bottom,header.bottom)+scrollY+8;
    const top=covered?-1:Math.round(rhineChromeBottom*devicePixelRatio);
    Android.setRhinePanel(top,document.body.dataset.theme==='dark');
  });
}

function renderRhineRoom(){
  const main=document.getElementById('main');
  if(!main.querySelector('#rhine-panel')){
    rhineChromeObserver.disconnect();
    main.innerHTML='<div id="rhine-panel" role="status">正在打开唱片库…</div>';
    rhineChromeObserver.observe(document.getElementById('app-sections'));
    rhineChromeObserver.observe(document.getElementById('header'));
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
