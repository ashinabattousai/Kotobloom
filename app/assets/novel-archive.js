'use strict';

const archiveSelection = {shelf:'',discover:''};
const archiveModes = {shelf:'auto',discover:'archive'};
try{
 const saved=localStorage.getItem('kotobloom.shelf.view');
 if(['grid','archive','list'].includes(saved))archiveModes.shelf=saved;
}catch{}
const archiveSlots = 13;
let activeArchive = null, archivePointer = null, ignoreArchiveClickUntil = 0;
const archiveResize = new ResizeObserver(entries=>{
  const view=activeArchive;
  if (!view?.stage.isConnected) return;
  for (const {target,contentRect} of entries) {
    if (target!==view.stage) continue;
    view.pitch=11+Math.max(14,Math.min(18,contentRect.width*.043));
    view.coverWidth=Math.max(100,Math.min(128,contentRect.width*.32));
    view.bookHeight=(view.coverWidth-20)*166/118+54;
    paintArchive(view);
  }
});

function archiveMode() {
  if((bookShelfTab==='discover'?bookSearch:shelfSearch).trim())return 'list';
  const mode=archiveModes[bookShelfTab];
  if(mode!=='auto')return mode;
  return Number(document.querySelector('.reading-library')?.dataset.shelfCount)>1?'grid':'archive';
}

function archiveRow(book,discovering) {
  if (discovering) return discoverBookRow(book);
  return findReadingBook(book.id) ? bookShelfRow(book) : onlineShelfRow(book);
}

function archiveIndex(index,length) {
  return (index % length + length) % length;
}

function archivePosition(view,position) {
  return view.books.length>=7 ? position : Math.max(0,Math.min(view.books.length-1,position));
}

function bookCloth(book){
 const seed=[...book.title].reduce((n,ch)=>(n*31+ch.codePointAt(0))>>>0,0);
 const tone=['#374761','#775345','#5a3b56','#285853','#83503b','#545632','#314f64'][seed%7];
 return {tone,motif:15+seed%70};
}

function archiveBinding(book) {
  if (book.cover) return book.cover;
  if (book.id==='work-handoff') return 'teal';
  const hash=[...book.id].reduce((sum,letter)=>(sum*31+letter.codePointAt(0))>>>0,0);
  return ['plum','indigo','moss','amber'][hash%4];
}

function stopArchiveAnimation(view) {
  if (view.motion) cancelAnimationFrame(view.motion);
  view.motion = 0;
  view.target = null;
}

function coverTile(book){
  const {tone,motif}=bookCloth(book);
  const record=state.books?.[book.id];
  const position=record?.updatedAt?(record.page||0)+1:0;
  const count=bookPageCount(book);
  const progress=position&&count?Math.min(100,Math.round(position/count*100)):null;
  const action=findReadingBook(book.id)?'book-open':'open-online-book';
  const label=progress!==null?progress+'%':position?'读到第 '+position+(book.id.startsWith('ln-')?' 章':' 页'):'未读';
  return `<button class="shelf-tile" data-action="${action}" data-value="${esc(book.id)}">
    <span class="shelf-jacket" style="--cloth:${tone};--motif:${motif}%">${onlineCover({...book,author:book.author||'',cover:archiveBinding(book)})}
    <small>${label}</small></span><strong data-user-copy>${esc(book.title)}</strong>
    <span data-user-copy>${esc(book.author||book.source||'')}</span></button>`;
}

function renderArchiveCollection(container,books,discovering) {
  const view = activeArchive;
  const current = view?.container===container && view.stage.isConnected;
  if(!discovering && books.length && archiveMode()==='grid'){
    if(current)stopArchiveAnimation(view);
    archiveResize.disconnect();
    activeArchive=null;
    container.innerHTML='<div class="shelf-grid">'+books.map(coverTile).join('')+'</div>';
    return;
  }
  if (!books.length || archiveMode()==='list') {
    if (current) stopArchiveAnimation(view);
    archiveResize.disconnect();
    container.innerHTML = books.length ? '<div class="archive-result-list">'+books.map(book=>archiveRow(book,discovering)).join('')+'</div>' : '';
    activeArchive = null;
    return;
  }
  if (current) {
    if (view.motion || archivePointer?.view===view) {
      view.pendingBooks = books;
    } else {
      setArchiveBooks(view,books);
    }
    return;
  }

  stopArchiveAnimation(activeArchive || {});
  archiveResize.disconnect();
  container.innerHTML = `<div class="archive-carousel">
    <button type="button" class="archive-stage" data-action="book-archive-cover">
      <span class="archive-deck" aria-hidden="true"></span>
    </button>
    <div class="archive-caption"></div>
    <div class="archive-flip" aria-label="切换书籍">
      <button type="button" class="archive-icon" data-action="book-archive-step" data-value="-1" aria-label="上一本">${icon('back',18)}</button>
      <output aria-live="polite"></output>
      <button type="button" class="archive-icon" data-action="book-archive-step" data-value="1" aria-label="下一本">${icon('arrow',18)}</button>
    </div>
    ${discovering?'':`<section class="shelf-next"><header><h3>下一本读什么</h3><button class="small-link" data-action="book-shelf-tab" data-value="discover">发现更多读物 →</button></header><div>${['夏目 漱石','太宰 治','宮沢 賢治'].map(author=>`<button type="button" data-action="book-discover-author" data-value="${author}" lang="ja">${author}</button>`).join('')}</div></section>`}
  </div>`;
  const stage=container.querySelector('.archive-stage'), deck=stage.firstElementChild;
  const parts=document.createElement('template');
  parts.innerHTML = `<span class="archive-volume">
    <span class="archive-volume-spine"><span class="archive-volume-spine-title" lang="ja"></span><span class="archive-spine-mark"></span></span>
    <span class="archive-volume-leaves"></span>
    <span class="archive-volume-cover">
      <span class="archive-volume-code"></span><span class="archive-volume-label">
        <span class="archive-volume-title" lang="ja"></span><span class="archive-volume-author" lang="ja"></span>
      </span>
    </span>
  </span>`;
  const nodes=Array.from({length:archiveSlots},()=>{
    const element=parts.content.firstElementChild.cloneNode(true);
    deck.append(element);
    return {
      element,spine:element.querySelector('.archive-volume-spine-title'),
      code:element.querySelector('.archive-volume-code'),title:element.querySelector('.archive-volume-title'),
      author:element.querySelector('.archive-volume-author'),id:'',layer:null
    };
  });
  activeArchive = {container,stage,deck,nodes,discovering,books:[],position:0,
    caption:container.querySelector('.archive-caption'),flip:container.querySelector('.archive-flip'),
    count:container.querySelector('output'),motion:0,target:null,infoIndex:-1,
    pitch:11+Math.max(14,Math.min(18,stage.clientWidth*.043))};
  archiveResize.observe(stage);
  setArchiveBooks(activeArchive,books);
}

function setArchiveBooks(view,books) {
  const changed=books.length!==view.books.length||books.some((book,i)=>book.id!==view.books[i]?.id);
  view.books=books;
  view.stage.parentElement.dataset.shelfSize=books.length===1?'single':books.length<7?'finite':'loop';
  if (changed) {
    view.position=Math.max(0,books.findIndex(book=>book.id===archiveSelection[bookShelfTab]));
    view.infoIndex=-1;
  }
  view.flip.hidden=books.length<2;
  const next=view.container.querySelector('.shelf-next');
  if(next)next.hidden=books.length>2;
  paintArchive(view,true);
}

function archiveCaption(view,near,force=false) {
  const index=archiveIndex(near,view.books.length);
  if (!force&&view.infoIndex===index) return;
  view.infoIndex=index;
  const book=view.books[index];
  archiveSelection[bookShelfTab]=book.id;
  view.stage.setAttribute('aria-label',book.title+'，'+(view.discovering?'查看作品':'打开阅读'));
  view.caption.innerHTML=archiveRow(book,view.discovering);
  if(view.books.length===1&&!view.discovering){
    const opener=view.caption.querySelector('.book-shelf-row strong')?.parentElement;
    if(opener){
      const action=document.createElement('span');
      action.className='archive-read-label';
      action.textContent=state.books?.[book.id]?'继续阅读':'开始阅读';
      const current=state.books?.[book.id],pages=bookPageCount(book);
      if(!opener.querySelector('progress')&&pages){
        const progress=document.createElement('progress');progress.className='book-progress';progress.max=pages;progress.value=current?current.page+1:0;
        progress.setAttribute('aria-label','阅读进度');opener.append(progress);
      }
      const chapter=book.chapters?.filter(ch=>ch.page<=(current?.page||0)).at(-1);
      if(chapter){const label=document.createElement('small');label.className='shelf-chapter';label.textContent='最近章节 · '+chapter.title;opener.append(label);}
      opener.append(action);
    }
  }
  view.count.textContent=String(index+1).padStart(2,'0')+' / '+String(view.books.length).padStart(2,'0');
}

function paintArchive(view,force=false) {
  const center=Math.round(archivePosition(view,view.position)), loop=view.books.length>=7;
  const radius=(archiveSlots-1)/2;
  const {pitch}=view;
  for (let lane=center-radius;lane<=center+radius;lane++) {
    const node=view.nodes[archiveIndex(lane,archiveSlots)], element=node.element;
    const hidden=!loop&&(lane<0||lane>=view.books.length);
    if (element.hidden!==hidden) element.hidden=hidden;
    if (hidden) continue;
    const book=view.books[archiveIndex(lane,view.books.length)];
    if (node.lane!==lane) { node.lane=lane; element.dataset.lane=lane; }
    if (node.id!==book.id) {
      node.id=book.id;
      element.dataset.binding=archiveBinding(book);
      element.style.setProperty('--cloth',bookCloth(book).tone);
      node.spine.textContent=book.title;
      node.title.textContent=book.title;
      node.author.textContent=book.author||'';
      const number=book.id.match(/\d+$/)?.[0];
      node.code.textContent='文庫  /  '+(number||String(archiveIndex(lane,view.books.length)+1)).padStart(3,'0');
    }
    const distance=lane-view.position;
    const lift=Math.max(0,1-Math.abs(distance));
    const weight=lift*lift*(3-2*lift);
    const cover=view.coverWidth||112, height=view.bookHeight||176;
    const solitary=view.books.length===1;
    const pull=solitary?0:cover*.84*weight*(1.24-.24*weight);
    const rail=Math.max(-7,Math.min(7,distance));
    const x=distance*pitch-pull*.66, y=rail*2.5+rail*rail*.45+pull*.30-(solitary?0:height*.60*weight);
    element.style.transform=`translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)`;
    const faceScale=solitary?1:.72+.42*weight;
    if (node.opening!==faceScale) {
      node.opening=faceScale;
      element.style.setProperty('--cover-opening',faceScale.toFixed(3));
    }
    const layer=lane===center?30:20-Math.abs(lane-center)*2+Number(lane>center);
    if (node.layer!==layer) {
      node.layer=layer;
      element.style.zIndex=layer;
      element.classList.toggle('archive-volume-front',lane===center);
    }
  }
  archiveCaption(view,center,force);
}

function finishArchiveAnimation(view,position) {
  stopArchiveAnimation(view);
  view.position=position;
  if (view.pendingBooks) {
    const books=view.pendingBooks;
    view.pendingBooks=null;
    setArchiveBooks(view,books);
  } else {
    paintArchive(view);
  }
}

function glideArchive(view,velocity,target=null) {
  stopArchiveAnimation(view);
  const start=view.position, friction=5.6, directed=Math.abs(velocity)>=1.1;
  const speed=directed?Math.max(-12,Math.min(12,velocity)):0;
  const coast=speed?Math.max(0,Math.log(Math.abs(speed)/4)/friction):0;
  const coastAt=time=>start+speed/friction*(1-Math.exp(-friction*time));
  let glide=coast, handoff=coastAt(glide), incoming=speed*Math.exp(-friction*glide);
  let lane=target??Math.round(start+speed/friction);
  if (speed && (lane-handoff)*Math.sign(speed)<.18) {
    lane=speed>0?Math.ceil(handoff+.18):Math.floor(handoff-.18);
  }
  lane=archivePosition(view,lane);
  const crosses=speed&&(handoff-lane)*Math.sign(speed)>0;
  const edge=archivePosition(view,start);
  let rebound=0;
  if (crosses) {
    const fraction=(lane-start)*friction/speed;
    glide=fraction>0?-Math.log1p(-fraction)/friction:0;
    incoming=speed*Math.exp(-friction*glide);
    handoff=fraction>0?lane:start;
    if (edge===start) rebound=Math.sign(speed)*Math.min(.3,Math.abs(incoming)*.04);
  }
  const distance=lane-handoff;
  const sameDirection=incoming*distance>0;
  const settle=rebound?.24:sameDirection?Math.min(.52,3*Math.abs(distance/incoming)):target!==null?.36:.28;
  const slope=sameDirection?incoming*settle/distance:0;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches||(!speed&&Math.abs(lane-start)<.01)) {
    finishArchiveAnimation(view,lane);
    return;
  }
  view.target=lane;
  const started=performance.now();
  const frame=stamp=>{
    if (!view.stage.isConnected) { stopArchiveAnimation(view); return; }
    const time=Math.max(0,(stamp-started)/1000);
    if (time>=glide+settle) { finishArchiveAnimation(view,lane); return; }
    if (time<glide) view.position=coastAt(time);
    else {
      const t=(time-glide)/settle;
      view.position=rebound?lane+rebound*(t/.25)*((1-t)/.75)**3:
        handoff+distance*(t*t*(3-2*t)+slope*t*(1-t)*(1-t));
    }
    if(time>=glide&&Math.abs(lane-view.position)*view.pitch<.05&&time>glide+.05){finishArchiveAnimation(view,lane);return;}
    paintArchive(view);
    view.motion=requestAnimationFrame(frame);
  };
  view.motion=requestAnimationFrame(frame);
}

function moveArchive(step,focus) {
  const view=activeArchive;
  if (!view?.stage.isConnected||view.books.length<2) return;
  glideArchive(view,0,(view.target??Math.round(view.position))+step);
  if (focus) document.querySelector(focus)?.focus({preventScroll:true});
}

function openArchiveSelection(event) {
  if (performance.now()<ignoreArchiveClickUntil) return;
  const view=activeArchive;
  if (!view?.stage.isConnected) return;
  const center=Math.round(archivePosition(view,view.position));
  if (event?.detail) {
    const target=document.elementsFromPoint(event.clientX,event.clientY)
      .map(node=>node.closest('.archive-volume')).find(node=>node&&view.deck.contains(node));
    const lane=Number(target?.dataset.lane);
    if (Number.isFinite(lane)&&lane!==center) return glideArchive(view,0,lane);
  }
  const selected=view.books[archiveIndex(center,view.books.length)];
  if (view.discovering) {
    dialog(`<div class="archive-book-detail">${discoverBookRow(selected)}
      <dl><div><dt>来源</dt><dd>青空文庫</dd></div>${selected.pages?`<div><dt>页数</dt><dd>${selected.pages}</dd></div>`:''}
      <div><dt>书架状态</dt><dd>${onlineShelfIds().includes(selected.id)?'已加入书架':'可加入书架'}</dd></div></dl></div>`);
    return;
  }
  if(selected.id.startsWith('ln-'))return openNovelDetail(selected.id);
  const action=findReadingBook(selected.id)?'book-open':'open-online-book';
  view.caption.querySelector(`[data-action="${action}"]`)?.click();
}

document.addEventListener('pointerdown',event=>{
  const stage=event.target.closest('.archive-stage'), view=activeArchive;
  if (!stage||stage!==view?.stage||event.button!==0||view.books.length<2) return;
  const interrupted=!!view.motion;
  stopArchiveAnimation(view);
  ignoreArchiveClickUntil=0;
  archivePointer={view,id:event.pointerId,x:event.clientX,y:event.clientY,position:view.position,
    samples:[{x:event.clientX,time:event.timeStamp}],interrupted,dragging:false,frame:0};
});
document.addEventListener('pointermove',event=>{
  const pointer=archivePointer;
  if (!pointer||pointer.id!==event.pointerId) return;
  const {view}=pointer;
  if (!view.stage.isConnected) { archivePointer=null; return; }
  const dx=event.clientX-pointer.x,dy=event.clientY-pointer.y;
  if (!pointer.dragging&&(Math.abs(dx)<8||Math.abs(dx)<1.2*Math.abs(dy))) return;
  if (!pointer.dragging) {
    pointer.dragging=true;
    view.stage.setPointerCapture(pointer.id);
  }
  const projected=pointer.position-dx/view.pitch;
  const edge=archivePosition(view,projected);
  view.position=edge+Math.max(-.42,Math.min(.42,(projected-edge)*.24));
  pointer.samples.push({x:event.clientX,time:event.timeStamp});
  while(pointer.samples.length>5||event.timeStamp-pointer.samples[0].time>100) pointer.samples.shift();
  if (!pointer.frame) pointer.frame=requestAnimationFrame(()=>{
    pointer.frame=0;
    if (view.stage.isConnected) paintArchive(view);
  });
});
function finishArchiveSwipe(event,cancelled) {
  const pointer=archivePointer;
  if (!pointer||pointer.id!==event.pointerId) return;
  archivePointer=null;
  cancelAnimationFrame(pointer.frame);
  const {view,samples}=pointer;
  if (!view.stage.isConnected) return;
  if (!pointer.dragging) {
    if (pointer.interrupted) {
      ignoreArchiveClickUntil=performance.now()+350;
      glideArchive(view,0);
    }
    return;
  }
  ignoreArchiveClickUntil=performance.now()+350;

  paintArchive(view);
  let velocity=0;
  if (!cancelled&&event.timeStamp-samples.at(-1).time<=60) {
    const recent=[...samples,{x:event.clientX,time:event.timeStamp}].filter(sample=>event.timeStamp-sample.time<=100);
    const meanTime=recent.reduce((sum,sample)=>sum+sample.time,0)/recent.length;
    const spread=recent.reduce((sum,sample)=>sum+(sample.time-meanTime)**2,0);
    if (spread>12.5) velocity=-1000*recent.reduce((sum,sample)=>sum+(sample.time-meanTime)*(sample.x-event.clientX),0)/(spread*view.pitch);
  }
  glideArchive(view,velocity);
}
document.addEventListener('pointerup',event=>finishArchiveSwipe(event,false));
document.addEventListener('pointercancel',event=>finishArchiveSwipe(event,true));
document.addEventListener('keydown',event=>{
  if (!event.target.closest('.archive-stage')||!['ArrowLeft','ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  moveArchive(event.key==='ArrowLeft'?-1:1,'.archive-stage');
});
