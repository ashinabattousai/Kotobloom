/*
 * From Uiverse.io by chase2k25 - https://uiverse.io/chase2k25/slimy-chipmunk-97
 * MIT License, Copyright (c) chase2k25 (chandu.exe)
 */
'use strict';

const appSections = [['home','学习'], ['books','阅读'], ['food-diary','饮食'], ['music','影音'], ['games','游戏']];
let audioFromMusic = false;
let topGlass;
// Warm the local controls only after an uninterrupted idle period. Never
// initialize an unused music room or start the 3D surface in the background.
if(window.Android?.prepareRecordControls)window.addEventListener('load',()=>{
 let previous;
 try{previous=localStorage.getItem('kotobloom.media.stage');}catch{return;}
 if(previous!=='music')return;
 let pending;
 const cancel=()=>{
  clearTimeout(timer);
  if(pending!==undefined)window.cancelIdleCallback?.(pending);
  window.removeEventListener('pointerdown',cancel);
  window.removeEventListener('keydown',cancel);
  window.removeEventListener('pagehide',cancel);
 };
 const prepare=()=>{
  cancel();
  if(!document.hidden&&route==='home'&&!document.body.matches('.app-booting,.keyboard-open')&&
     !document.querySelector('dialog[open],.quick-tools[open]'))
   Android.prepareRecordControls(document.body.dataset.theme==='dark');
 };
 const timer=setTimeout(()=>{
  if(window.requestIdleCallback)pending=requestIdleCallback(prepare);
  else prepare();
 },360);
 for(const event of ['pointerdown','keydown','pagehide'])window.addEventListener(event,cancel,{passive:true});
},{once:true});
// Small, reusable sky bitmaps on Android. Rasterize from the active CSS
// palette once when idle, outside the pointer/route commit. Only opacity
// changes during the transition. The scene photograph stays full resolution.
const skyCache=new Map();
let skyEpoch=0;
// Dark Grey Fog uses two different, full-width WebP backdrops for these
// rooms. Decode one per idle turn. Never warm a deck or start the renderer.
function warmRoomScenes(epoch){
 if(document.body.dataset.theme!=='dark'||navigator.deviceMemory<4||
    !window.requestIdleCallback||!Image.prototype.decode)return;
 const next=name=>requestIdleCallback(()=>{
  if(document.hidden||skyEpoch!==epoch||document.body.dataset.tapeTheme!=='lotm')return;
  const image=new Image();
  image.fetchPriority='low';
  image.decoding='async';
  image.src='media/lotm/'+name+'.webp';
  image.decode().then(()=>{
   if(epoch===skyEpoch)skyCache.set('lotm-'+name,image);
  }).catch(()=>{}).then(()=>{
   if(epoch===skyEpoch&&name==='opera')next('library');
  });
 });
 next('opera');
}
function warmSkies(){
 const scene=document.querySelector('.ambient-scene');
 if(!scene||!window.Android?.startupInsets)return;
 const epoch=++skyEpoch;
 skyCache.clear();
 for(const sky of scene.querySelectorAll('.sky-textured')){
  sky.classList.remove('sky-textured');sky.replaceChildren();
 }
 if(document.body.dataset.tapeTheme==='lotm')return warmRoomScenes(epoch);
 if(PersonaUI.enabled(document.body.dataset.tapeTheme))return;
 const build=()=>{
  if(epoch!==skyEpoch||document.hidden)return;
  const probes=appSections.map(([id])=>{
   const el=document.createElement('div');
   el.hidden=true;el.dataset.time=id;scene.append(el);return el;
  });
  const ratio=innerWidth/Math.max(1,innerHeight);
  for(const el of probes){
   const canvas=document.createElement('canvas');
   canvas.width=144;canvas.height=96;
   const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
   if(!ctx)continue;
   const style=getComputedStyle(el),get=k=>style.getPropertyValue('--'+k).trim();
   const [x,y]=get('sun').split(/\s+/).map(parseFloat);
   if(!Number.isFinite(x+y))continue;
   ctx.scale(canvas.width,canvas.height);
   const a=14*Math.PI/180,dx=ratio*Math.sin(a),dy=Math.cos(a);
   const linear=ctx.createLinearGradient(0,0,dx*(dx+dy)/(dx*dx+dy*dy),dy*(dx+dy)/(dx*dx+dy*dy));
   linear.addColorStop(0,get('zenith'));linear.addColorStop(.55,get('horizon'));linear.addColorStop(1,get('floor'));
   ctx.fillStyle=linear;ctx.fillRect(0,0,1,1);
   function ellipse(x,y,w,h,color){
    ctx.save();ctx.translate(x,y);ctx.scale(w,h);
    const gradient=ctx.createRadialGradient(0,0,0,0,0,1);
    gradient.addColorStop(0,color);gradient.addColorStop(1,color.slice(0,7)+'00');
    ctx.fillStyle=gradient;ctx.fillRect(-1,-1,2,2);ctx.restore();
   }
   ellipse(0,1,.85,1.05,get('scene-glass')+'a6');
   ellipse(x/100,y/100,.55*.95,.6*.95,get('light'));
   skyCache.set(el.dataset.time,canvas);
  }
  for(const el of probes)el.remove();
  const active=scene.querySelector('.sky-now');
  if(active)applySkyTexture(active);
 };
 if(window.requestIdleCallback)requestIdleCallback(build,{timeout:900});else setTimeout(build,160);
}
function applySkyTexture(el){
 const canvas=skyCache.get(el.dataset.time);
 if(!canvas)return;
 el.replaceChildren(canvas);el.classList.add('sky-textured');
}
if(window.Android?.startupInsets){
 const observer=new MutationObserver(warmSkies);
 observer.observe(document.body,{attributes:true,attributeFilter:['data-tape-theme','data-theme']});
 window.addEventListener('load',warmSkies,{once:true});
 matchMedia('(orientation:landscape)').addEventListener('change',warmSkies);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!skyCache.size)warmSkies()});
}
function setSky(section){
 const scene=document.querySelector('.ambient-scene');
 const sky=scene.querySelector('.sky-now');
 if(sky?.dataset.time===section)return;
 const old=scene.querySelector('.sky-old');
 if(old){old.getAnimations().forEach(animation=>animation.cancel());old.remove();}
 if(sky&&(document.body.dataset.tapeTheme==='lotm'||PersonaUI.enabled(document.body.dataset.tapeTheme))){
  sky.dataset.time=section;
  return;
 }
 const next=document.createElement('div');
 next.className='sky-now';next.dataset.time=section;
 applySkyTexture(next);
 scene.prepend(next);
 if(!sky)return;
 if(matchMedia('(prefers-reduced-motion:reduce)').matches){sky.remove();return;}
 sky.className='sky-old'+(sky.firstElementChild?' sky-textured':'');
 const transition=sky.animate([{opacity:1},{opacity:0}],{duration:window.Android?.startupInsets?220:440,easing:'cubic-bezier(.26,.68,.28,1)'});
 transition.onfinish=()=>sky.remove();
}
// Each radio retains its full localized name, even when only the glyph is visible.
const sectionSymbols=[
'M3 9.5 12 5l9 4.5L12 14z M6 11v5c3 3 9 3 12 0v-5 M21 10v6',
'M12 6c-3-2-7-2.5-10-1v14c3-1.5 7-1 10 1 3-2 7-2.5 10-1V5c-3-1.5-7-1-10 1v14 M18 5v6l-1.8-1.4L14.5 11V5',
'M3 11h18c-.2 5-3.5 8-9 8s-8.8-3-9-8Z M8 20h8 M8 8c2-2-1.5-2 1-4 M13 8c2-2-1.5-2 1-4 M18 8l3-4',
'M5 4h14a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Z M10 8.5l5.5 3.5-5.5 3.5Z',
'M7 6h10c3 0 4.2 4.4 5 10 .5 3.7-2.5 4.2-4.4 2L15 15H9l-2.6 3C4.5 20.2 1.5 19.7 2 16c.8-5.6 2-10 5-10Z M6 11h4 M8 9v4 M15 12h.1 M17.5 10h.1'];
// The embedded WebView sits over a native player. Sample the local illustration
// only at the two beveled edges instead of filtering that composite every frame.
function mountSectionReflections(bar){
 if(!window.Android?.startupInsets)return;
 const image=new Image(),strip=document.createElement('canvas');
 strip.className='section-reflection';strip.setAttribute('aria-hidden','true');
 let pending=false,last='';
 function refresh(){
  if(pending)return;
  pending=true;
  const redraw=()=>{
   pending=false;
   if(document.body.dataset.tapeTheme==='lotm'||PersonaUI.enabled(document.body.dataset.tapeTheme)){strip.remove();last='';return;}
   const scene=document.querySelector('.ambient-scene');
   const box=bar.getBoundingClientRect();
   if(!scene||!box.width||!box.height||document.body.classList.contains('reduce-transparency'))return;
   const art=getComputedStyle(scene,'::before');
   const src=art.backgroundImage.match(/^url\(["']?([^"']+)["']?\)$/)?.[1];
   if(!src||!Number(art.opacity)){strip.remove();last='';return;}
   if(image.src!==src){strip.remove();last='';image.src=src;return;}
   if(!image.naturalWidth)return;
   const bounds=scene.getBoundingClientRect();
   const scale=image.naturalWidth/Math.max(bounds.width*1.8,innerHeight*1.55);
   const w=Math.round(box.width),h=Math.round(box.height);
   const key=[box.x,box.y,w,h,scale,src].join(':');
   if(last===key)return;
   const ctx=strip.getContext('2d');
   if(!ctx)return;
   strip.width=w;strip.height=h;
   const x=(box.left-bounds.left)*scale,y=box.top-bounds.top;
   for(let i=0;i<9;i++){
    const bend=19*(1-i/9)**2;
    for(const edge of [0,1]){
     const row=edge?h-i-1:i;
     const sample=y+row+(edge?-bend:bend);
     ctx.drawImage(image,x,sample*scale,w*scale,scale,0,row,w,1);
    }
   }
   last=key;
   if(!strip.isConnected)bar.prepend(strip);
  };
  if(window.requestIdleCallback)requestIdleCallback(redraw,{timeout:900});else setTimeout(redraw,120);
 }
 image.onload=refresh;
 new ResizeObserver(refresh).observe(bar);
 let solid=document.body.classList.contains('reduce-transparency');
 new MutationObserver(records=>{
  const wasSolid=solid;
  solid=document.body.classList.contains('reduce-transparency');
  if(!solid&&(wasSolid||records.some(r=>r.attributeName!=='class')))refresh();
 }).observe(document.body,{attributes:true,attributeFilter:['data-tape-theme','data-theme','data-section','class']});
 window.addEventListener('resize',refresh);
 refresh();
}
function syncSections() {
  const bar = document.getElementById('app-sections');
  if (!bar.firstElementChild) {
    bar.innerHTML = appSections.map(([id,label],i) =>
      `<input type="radio" name="app-section" id="section-${id}" value="${id}"><label for="section-${id}"><span class="section-pair"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${sectionSymbols[i]}"/>${MysteryUI.sectionMark(i)}</svg><span class="section-caption">${label}</span></span></label>`
    ).join('')+'<span class="section-glider" aria-hidden="true"><i class="lm-needle"></i></span>';
    // Decode only the 16 KiB starter face after the WebView's first paint.
    // A quick tap can win the race. Never preload the full reader font.
    const books=bar.querySelector('label[for=section-books]');
    const prepareShelfFace=()=>{
      if(!document.hidden)document.fonts?.load('16px "Tape Shelf Serif"','月').catch(()=>{});
    };
    books.addEventListener('pointerdown',prepareShelfFace,{once:true,passive:true});
    if(window.Android?.startupInsets&&window.requestIdleCallback){
      requestAnimationFrame(()=>requestIdleCallback(()=>{
        prepareShelfFace();
        if(typeof prepareShelfPaper==='function')prepareShelfPaper();
      }));
    }
    topGlass=GlassMotion.mount(bar,true);
    mountSectionReflections(bar);
    bar.style.setProperty('--section-count',appSections.length);
    bar.addEventListener('change',event=>{
      const next=event.target.value;
      PersonaUI.cue('switch');
      if(next==='books')return enterReadingSection();
      if(next==='home')dailyScene=null;
      nav(next==='music'?mediaStage():next);
    });
  }
  const section = route==='rhine'||route==='theater'||route==='personal-listening'&&audioFromMusic ? 'music'
    : route==='book' ? 'books' : appSections.some(([id]) => id===route) ? route : 'home';
  bar.style.setProperty('--section-index',appSections.findIndex(([id])=>id===section));
  document.getElementById('section-'+section).checked=true;
  document.body.dataset.section=section;
  setSky(section);
  topGlass.sync();
  GlassMotion.update();
}

function syncMediaHeader(){
  const actions=document.querySelector('#header .header-actions');
  MysteryUI.syncPlayerMark(document.querySelector('#header .brand'));
  const enabled=document.body.dataset.section==='music';
  document.body.classList.toggle('media-gallery',enabled);
  const existing=actions.querySelector('.media-stages');
  if(!enabled){existing?.remove();return;}
  const active=route==='theater'?'theater':'music';
  if(!existing)actions.querySelector('.quick-tools').insertAdjacentHTML('beforebegin',renderMediaStages(active));
  else for(const button of existing.querySelectorAll('button')){
    button.setAttribute('aria-pressed',String(button.dataset.value===active));
  }
}

let songSearchEpoch=0;
function openMusicSearch(){
  dialog(`<section class="song-finder"><h2>搜索音乐</h2>
    <form id="all-music-form"><label>${icon('search',19)}
      <input id="all-music-query" type="search" enterkeyhint="search" aria-label="歌曲、歌手或专辑" placeholder="歌曲、歌手或专辑" maxlength="150" autocomplete="off" required>
    </label><button type="submit" class="btn">搜索</button></form>
    <p role="status" class="sub">同时搜索曲库和已连接的音源</p>
    <div id="all-music-results"></div></section>`);
  const input=$('#all-music-query'),results=$('#all-music-results');
  const status=$('.song-finder [role=status]');
  results.epoch=++songSearchEpoch;
  $('#all-music-form').onsubmit=e=>{
    e.preventDefault();
    const query=input.value.trim();
    if(!query)return;
    input.blur();
    const epoch=++songSearchEpoch;
    results.replaceChildren();
    Object.assign(results,{epoch,failed:0,query:query.toLowerCase(),groups:new Map()});
    status.textContent=localeText('正在搜索…','Searching…','検索中…');
    recordCommand('rhineSearch',JSON.stringify({query,epoch}));
  };
  results.onclick=e=>{
    const button=e.target.closest('button');
    if(button)playRhineSource('rhineSearchPlay',button.dataset.id);
  };
}
function musicResults(data){
  const host=$('#modal[open] #all-music-results');
  if(!host||host.epoch!==data.epoch)return;
  if(data.failed)host.failed++;
  const status=$('.song-finder [role=status]');
  const key=s=>String(s||'').normalize('NFKC').toLowerCase().trim();
  for(const song of data.items){
    const group=JSON.stringify([key(song.title),key(song.artist),key(song.album)]);
    if(!host.groups.has(group))host.groups.set(group,new Map());
    host.groups.get(group).set(song.id,song);
  }
  const row=(song,label)=>`<button data-id="${esc(song.id)}" type="button">
    <span data-user-copy><strong>${esc(label||song.title)}</strong>
    <small>${esc([song.artist,song.album].filter(Boolean).join(' · '))}</small></span>
    ${icon('play',18)}</button>`;
  const score=group=>key(group[0].title)===host.query?0:key(group[0].title).includes(host.query)?1:2;
  const list=[...host.groups.values()].map(group=>[...group.values()]).sort((a,b)=>score(a)-score(b));
  const opened=new Set([...host.querySelectorAll('details[open]')].map(el=>el.dataset.group));
  host.innerHTML=list.map(([first,...rest])=>row(first)+(rest.length?
    `<details data-group="${esc(first.id)}" ${opened.has(first.id)?'open':''}><summary>${localeText('其他版本','Other versions','別のバージョン')} · ${rest.length}</summary>${rest.map((item,i)=>row(item,item.title+' · '+(i+2))).join('')}</details>`:'')).join('');
  const n=list.length;
  status.textContent=(n?localeText('找到 '+n+' 首',n+' tracks',n+' 曲'):'')+
    (data.remaining?'  '+localeText('正在搜索…','Searching…','検索中…'):
    host.failed?'  '+localeText('部分音源未响应','Some sources unavailable','一部の音源が応答しません'):
    n?'':localeText('没有匹配的歌曲','No matches','該当する曲なし'));
}

function openRhineImports(){
  dialog(`<section class="rhine-source-sheet local-music-sheet">
    <h2>导入音乐</h2>
    <p class="sub">把设备里的音乐加入曲库，也可以导入已有歌单。</p>
    <button type="button" class="btn" data-action="rhine-import-audio">导入本地音乐</button>
    <button type="button" class="btn secondary" data-online-action="import">导入歌单</button>
    <button type="button" class="btn secondary" data-action="rhine-manage-local" ${rhineLocalSongs().length?'':'hidden'}>管理本地音乐</button>
  </section>`);
}

function openRhineSources(){
  if(!recordOnline.rhineOpened && recordCanLx())recordOnline.source=recordCanPlugins()?'plugins':'lx';
  recordOnline.rhineOpened=true;
  renderRhineSources();
  recordCommand('onlineStatus');
  if(recordCanLx())recordCommand('lxStatus');
  if(recordCanPlugins())recordCommand('pluginList');
}

function rhineLocalSongs(){
  return [...recordRoom.catalog.values()].filter(song=>song.kind==='local');
}

function manageRhineLocal(){
  const local=rhineLocalSongs();
  if(!local.length)return;
  dialog('<h2>本地音乐</h2><p class="sub">移出曲库会移除关联歌词，原文件仍保留在设备上。</p>'
    +local.map(song=>'<div class="row"><div class="grow" data-user-copy><strong>'+esc(song.title)
      +'</strong><p class="sub">'+esc(song.fileName||song.artist||'')+'</p></div>'
      +'<button type="button" class="btn secondary" data-action="rhine-remove-local" data-value="'
      +esc(song.id)+'">移出曲库</button></div>').join(''));
}

function removeRhineLocal(id){
  const song=recordRoom.catalog.get(id);
  if(song?.kind!=='local')return;
  confirmDialog('移出这首本地歌曲？',(song.fileName||song.title)+' 的关联歌词也会移除，原文件会保留。',()=>{
    if(recordRoom.catalog.get(id)?.kind==='local')recordCommand('remove',id);
  });
}

function renderRhineSources(){
  const host=$('#source-hub-music .rhine-source-sheet');
  if(!host)return false;
  const online=recordOnline;
  const tabs=[
    ['navidrome','showNavidrome','Navidrome'],
    ...(recordCanLx()?[['lx','showLx','洛雪音源']]:[]),
    ...(recordCanPlugins()?[['plugins','showPlugins','自定义音源']]:[])
  ];
  let content;
  if(online.source==='lx'){
    const lx=online.lx;
    content='<p class="record-source-status">'+(lx.name?'当前音源 · '+esc(lx.name):'使用公开音源，部分歌曲仅提供试听。')+'</p>'
      +recordSourceButton('lxAdd','导入音源')+lxSourceIndex()
      +(lx.name?recordSourceButton('lxSetup','音源设置'):'')
      +(lx.sources?.length>1?'<label>当前音源<select data-lx-select>'
        +lx.sources.map(source=>'<option value="'+esc(source.id)+'" '
          +(source.id===lx.active?'selected':'')+'>'+esc(source.name)+'</option>').join('')
        +'</select></label>':'')
      +rhineSourceSearch('lxSearch',online.lxQuery,'搜索已导入的洛雪歌曲')
      +rhineSourceRows(online.lxRows,'lxPlay');
  }else if(online.source==='plugins'&&recordCanPlugins()){
    const active=musicPlugins.items.find(item=>item.id===musicPlugins.id);
    content='<p class="sub">已安装 '+musicPlugins.items.filter(row=>!row.unavailable).length+' 个音乐插件</p>'
      +recordSourceButton('pluginPick','本地导入 .kotoplug')
      +publicMusicPresets.filter(([,id])=>!musicPlugins.items.some(item=>item.id===id))
        .map(([key,,name])=>recordSourceButton('pluginPreset','添加 '+name,key)).join('')
      +musicPlugins.items.map(pluginRow).join('')
      +(active&&!active.unavailable?pluginResultsMarkup(active):'');
  }else{
    content=recordServerTools();
    if(online.settings.server)content+=rhineSourceSearch('search',online.query,'搜索在线歌曲')
      +recordSourceButton('lists','服务器歌单')
      +online.lists.map(list=>recordSourceButton('previewList',esc(list.name),list.id)).join('')
      +rhineSourceRows(online.search,'playSearch');
  }
  host.innerHTML='<div class="row wrap">'+tabs.map(([id,action,label])=>
    '<button type="button" data-online-action="'+action+'" aria-pressed="'
      +(online.source===id)+'">'+label+'</button>').join('')
    +'</div>'
    +'<p class="record-source-status" role="status">'+esc(online.source==='plugins'?musicPlugins.message:online.message)+'</p>'
    +content+recordSourceButton('cache','缓存设置');
  if(online.source==='lx')bindLxSourceIndex(host);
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
  if($('#modal').open)closeDialog();
  if(route==='settings')nav('music');
  recordCommand(action,id);
}

let rhineTrackActive=false,rhineSurfaceReady=false;
window.closeRhineTools=()=>{
  const tools=document.querySelector('.quick-tools[open]');
  if(!tools)return false;
  tools.open=false;
  return true;
};

function renderRhineIsland({title,artist,playing}){
  rhineTrackActive=!!title;
  let live=document.getElementById('rhine-live');
  if(!title){syncRhineIsland();return;}
  if(!live){
    live=document.createElement('aside');
    live.id='rhine-live';
    live.setAttribute('aria-label','正在播放');
    live.innerHTML=`<button type="button" class="live-song" aria-label="回到唱片室"><i></i>
      <span><strong></strong><small></small></span></button>
      <button type="button" data-command="toggle"></button>
      <button type="button" data-command="next" aria-label="下一首"><svg viewBox="0 0 24 24" width="21" fill="currentColor" aria-hidden="true"><path d="M5 4v16l12-8zM17 4h2v16h-2z"/></svg></button>`;
    document.body.append(live);
    let timer,held=false;
    const stop=()=>clearTimeout(timer);
    live.onpointerdown=()=>{
      held=false;
      timer=setTimeout(()=>{
        held=true;
        live.dataset.size=live.dataset.size==='large'?'mini':live.dataset.size==='mini'?'normal':'large';
      },520);
    };
    live.onpointercancel=live.onpointerleave=live.onpointerup=stop;
    live.oncontextmenu=e=>e.preventDefault();
    live.onclick=e=>{
      if(held){held=false;return;}
      const button=e.target.closest('button');
      if(!button)return;
      if(button.dataset.command)window.Android?.rhineControl?.(button.dataset.command);
      else nav('music');
    };
    new ResizeObserver(([entry])=>{
      const height=Math.round(entry.borderBoxSize?.[0]?.blockSize??live.offsetHeight);
      if(height&&document.body.style.getPropertyValue('--rhine-height')!==height+'px')
        document.body.style.setProperty('--rhine-height',height+'px');
      if(route==='books'&&typeof measureVisibleShelf==='function')measureVisibleShelf();
    }).observe(live);
  }
  if(live.querySelector('strong').textContent!==title)live.querySelector('strong').textContent=title;
  if(live.querySelector('small').textContent!==artist)live.querySelector('small').textContent=artist||'';
  if(live.dataset.playing!==String(playing)){
    live.dataset.playing=String(playing);
    const control=live.querySelector('[data-command=toggle]');
    control.setAttribute('aria-label',playing?'暂停':'播放');
    control.innerHTML=playing?'<svg viewBox="0 0 24 24" width="21" fill="currentColor" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>':icon('play',21);
  }
  syncRhineIsland();
}

function syncRhineIsland(){
  const body=document.body;
  const show=rhineTrackActive && body.dataset.section!=='music' &&
    !body.matches('.keyboard-open,.in-reader,.modal-open') &&
    !document.querySelector('dialog[open],.quick-tools[open]') &&
    (!body.dataset.floatingPlayer || body.dataset.floatingPlayer==='none');
  if(body.classList.contains('rhine-island')===show)return;
  body.classList.toggle('rhine-island',show);
  window.Android?.setRhineIslandAllowed?.(show);
  // Flat players have no refraction. Measuring navigation in this mutation
  // callback would force the freshly mounted book deck through layout.
  if(show&&body.dataset.tapeTheme!=='lotm'&&!PersonaUI.enabled(body.dataset.tapeTheme))
    window.LiquidGlass?.refresh(true);
}

let rhinePanelFrame=0,rhineChromeBottom=0,rhineGeometry='';
const rhineChromeObserver=new ResizeObserver(()=>layoutRhineRoom());
function leaveRhineRoom(){
  rhineChromeObserver.disconnect();
  if(rhinePanelFrame)cancelAnimationFrame(rhinePanelFrame);
  rhinePanelFrame=0;
  rhineGeometry='';
  Android.setRhinePanel(-1,false);
}
function layoutRhineRoom(){
  if(route!=='rhine'||rhinePanelFrame) return;
  rhinePanelFrame=requestAnimationFrame(()=>{
    rhinePanelFrame=0;
    if(route!=='rhine') return;
    const covered=document.querySelector('#modal[open],#lotm[open]');
    const menu=document.querySelector('.quick-tools[open] .quick-panel');
    const tabs=document.getElementById('app-sections').getBoundingClientRect();
    const header=document.getElementById('header').getBoundingClientRect();
    if(tabs.height>0&&header.height>0)rhineChromeBottom=Math.max(tabs.bottom,header.bottom)+scrollY+8;
    // When the IME hides both rails, give their height back to portrait search.
    const keyboard=document.body.classList.contains('keyboard-open') && !tabs.height && !header.height;
    const safeTop=keyboard?(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-top'))||0):0;
    const top=covered?-1:Math.round(Math.max(keyboard?safeTop+4:rhineChromeBottom,
      menu?menu.getBoundingClientRect().bottom+2:0)*devicePixelRatio);
    const edge=top<0?'100%':(top/devicePixelRatio)+'px';
    const {theme,tapeTheme}=document.body.dataset;
    const next=[top,tapeTheme,theme,innerWidth,innerHeight,keyboard,
      document.documentElement.style.getPropertyValue('--safe-bottom')].join('|');
    // Collect the viewport reads together, before invalidating page styles.
    if(document.body.style.getPropertyValue('--record-edge')!==edge)
      document.body.style.setProperty('--record-edge',edge);
    if(next!==rhineGeometry){
      rhineGeometry=next;
      Android.setRhinePanel(top,theme==='dark');
    }
  });
}

function renderRhineRoom(){
  const main=document.getElementById('main');
  if(!main.querySelector('#rhine-panel')){
    rhineChromeObserver.disconnect();
    main.innerHTML='<div id="rhine-panel" role="status">'+(rhineSurfaceReady?'':'<span class="rh-loading"><i></i>正在打开唱片室</span>')+'</div>';
    rhineChromeObserver.observe(document.getElementById('app-sections'));
    rhineChromeObserver.observe(document.getElementById('header'));
  }
  layoutRhineRoom();
}

document.addEventListener('DOMContentLoaded',()=>{
  // The unbundled page loads app.js (which defines route) after this file.
  window.addEventListener('resize',layoutRhineRoom);
  window.addEventListener('app-insets-change',layoutRhineRoom);
  const visibility=new MutationObserver(syncRhineIsland);
  visibility.observe(document.body,{attributes:true,attributeFilter:['data-section','data-floating-player','class']});
  for(const el of document.querySelectorAll('dialog,.quick-tools'))visibility.observe(el,{attributes:true,attributeFilter:['open']});
  const observer=new MutationObserver(layoutRhineRoom);
  observer.observe(document.body,{attributes:true,attributeFilter:['data-theme','data-tape-theme']});
  observer.observe(document.getElementById('modal'),{attributes:true,attributeFilter:['open']});
  const tools=document.querySelector('.quick-tools');
  if(tools) observer.observe(tools,{attributes:true,attributeFilter:['open']});
});
