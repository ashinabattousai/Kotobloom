'use strict';

const archiveSelection = {shelf:'',discover:''};
const archiveModes = {shelf:'auto',discover:'grid'};
try{
 const saved=localStorage.getItem('kotobloom.shelf.view');
 if(['grid','archive','list'].includes(saved))archiveModes.shelf=saved;
}catch{}
const archiveSlots = 21;
const compactShelf=matchMedia('(max-width:719px) and (orientation:portrait)');
let activeArchive = null, archivePointer = null, ignoreArchiveClickUntil = 0;
let preparedArchive = null;
const archiveResize = new ResizeObserver(entries=>{
  const view=activeArchive;
  if (!view?.stage.isConnected) return;
  for (const {target,contentRect} of entries) {
    if (target!==view.stage) continue;
    if(!contentRect.width)continue;
    // Resolve the space left by real insets, text scaling and the floating dock
    // after layout, once per size change. Never measure while swiping.
    const sample=view.nodes.find(node=>!node.element.hidden)?.element;
    const sampleHeight=sample?.offsetHeight;
    if(!view.discovering&&compactShelf.matches&&view.books.length>1){
      const dock=view.container.closest('.reading-library')?.querySelector('.archive-dock');
      if(dock){
        const player=document.querySelector('body.rhine-island #rhine-live');
        const frameTop=view.stage.getBoundingClientRect().top+scrollY;
        const dockTop=dock.getBoundingClientRect().top;
        const lowerEdge=dockTop>frameTop?dockTop:Infinity;
        const edge=player?Math.min(lowerEdge,player.getBoundingClientRect().top):lowerEdge;
        const available=Number.isFinite(edge)?Math.floor(edge-frameTop-10):0;
        const room=available>0?available:null;
        if(room!==view.room){
          view.room=room;
          view.stage.style.setProperty('--shelf-room',room?room+'px':'');
        }
      }
    }
    if(view.measuredWidth===contentRect.width&&view.measuredHeight===contentRect.height)continue;
    view.measuredWidth=contentRect.width;
    view.measuredHeight=contentRect.height;
    view.pitch=11+Math.max(14,Math.min(18,contentRect.width*.043));
    // Read the resolved CSS size after layout, including short portrait screens.
    view.bookHeight=sampleHeight||((Math.max(100,Math.min(128,contentRect.width*.32))-20)*166/118+54);
    const compact=!view.discovering&&compactShelf.matches&&view.books.length>1;
    view.coverWidth=view.books.length===1?view.bookHeight/1.45:Math.max(compact?56:0,(view.bookHeight-54)*118/166+20);
    paintArchive(view);
  }
});
// A height-only viewport resize can change the space above a fixed dock
// without changing the previous book dimensions. Request a fresh measurement.
function measureVisibleShelf(){
  const stage=activeArchive?.stage;
  if(stage?.isConnected&&!activeArchive.discovering){
    archiveResize.unobserve(stage);
    archiveResize.observe(stage);
  }
}
window.addEventListener('resize',measureVisibleShelf);

function archiveMode() {
  if(bookShelfTab==='shelf'&&shelfSearch.trim())return 'list';
  const mode=archiveModes[bookShelfTab];
  if(mode!=='auto')return mode;
  return 'archive';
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
  const tile=`<button class="shelf-tile" data-action="${action}" data-value="${esc(book.id)}">
    <span class="shelf-jacket" style="--cloth:${tone};--motif:${motif}%">${book.jacket ? shelfArt(book) : onlineCover({...book,author:book.author||'',cover:archiveBinding(book)})}
    <small>${label}</small></span><strong data-user-copy>${esc(book.title)}</strong>
    <span data-user-copy>${esc(book.author||book.source||'')}</span></button>`;
  if (!book.id.startsWith("ln-")) return tile;
  return `<div class="shelf-novel">${tile}<button class="shelf-chapters" data-action="novel-shelf-detail" data-value="${esc(book.id)}" aria-label="${esc(book.title)} 章节与缓存">···</button></div>`;
}

// Paint the visible rows first. A new search or channel replaces the grid
// node, so a pending batch cannot leak into another collection.
function renderShelfGrid(container,books){
  const grid=document.createElement('div');
  grid.className='shelf-grid';
  container.replaceChildren(grid);
  let cursor=0;
  const paint=()=>{
    if(!grid.isConnected)return;
    // The built-in shelf fits in one update. Splitting its ten covers across
    // frames made Android repaint the full carousel on each insertion.
    const batch=window.Android?.startupInsets?10:24;
    const end=cursor===0&&shelfReturn?.y>60?books.length:cursor+batch;
    grid.insertAdjacentHTML('beforeend',books.slice(cursor,end).map(coverTile).join(''));
    cursor=end;
    if(cursor<books.length)requestAnimationFrame(paint);
  };
  // Reserve space for the collection, then draw only if the user stays here.
  // The observer reveals it immediately when scrolling past the carousel.
  if(window.Android?.startupInsets&&container.id==='book-shelf-list'&&
     archiveMode()==='archive'&&!shelfReturn&&books.length>4){
    if(typeof IntersectionObserver!=='function'){requestAnimationFrame(paint);return;}
    let timer,paintTimer;
    const reveal=()=>{
      clearTimeout(timer);
      clearTimeout(paintTimer);
      observer.disconnect();
      grid.removeEventListener('focusin',reveal);
      grid.classList.remove('shelf-below-fold');
      if(!cursor)paint();
    };
    const observer=new IntersectionObserver(entries=>{
      if(!grid.isConnected||entries.some(entry=>entry.isIntersecting))reveal();
    });
    grid.classList.add('shelf-below-fold');
    grid.addEventListener('focusin',reveal);
    observer.observe(grid);
    timer=setTimeout(reveal,920);
    // Don't parse a second copy of the covers on the animation's first frame.
    paintTimer=setTimeout(paint,155);
  }else paint();
}

function renderArchiveCollection(container,books,discovering) {
  const view = activeArchive || preparedArchive;
  preparedArchive=null;
  const current = view?.container===container && view.stage.isConnected;
  if(!discovering && books.length && archiveMode()==='grid'){
    if(current)stopArchiveAnimation(view);
    archiveResize.disconnect();
    activeArchive=null;
    renderShelfGrid(container,books);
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
  // #main was replaced by a different room. Reuse only its bounded carousel,
  // never a search, another channel's discovery results or a live pointer.
  // Reconcile the book objects, progress and ordering on every visit.
  if(!discovering&&view&&!view.discovering&&!view.stage.isConnected&&
     view.stage.parentElement?.classList.contains('archive-carousel')&&
     view.web===webMode&&view.locale===document.documentElement.lang&&archivePointer?.view!==view){
    view.pendingBooks=null;
    view.position=Math.max(0,books.findIndex(book=>book.id===archiveSelection.shelf));
    view.container=container;
    container.replaceChildren(view.stage.parentElement);
    activeArchive=view;
    archiveResize.observe(view.stage);
    setArchiveBooks(view,books);
    return;
  }
  activeArchive=createArchiveView(container,discovering);
  archiveResize.observe(activeArchive.stage);
  setArchiveBooks(activeArchive,books);
}

function createArchiveView(container,discovering) {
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
    ${discovering?'':`<section class="shelf-next"><header><h3>下一本读什么</h3><button class="small-link" data-action="book-shelf-tab" data-value="discover">发现更多读物 →</button></header><div>${(webMode?['西游记','第四嫌疑人','神异集']:['夏目 漱石','太宰 治','宮沢 賢治']).map(author=>`<button type="button" data-action="book-discover-author" data-value="${author}" lang="${webMode?'zh-CN':'ja'}">${author}</button>`).join('')}</div></section>`}
  </div>`;
  const stage=container.querySelector('.archive-stage'), deck=stage.firstElementChild;
  const parts=document.createElement('template');
  parts.innerHTML = `<span class="archive-volume">
    <span class="archive-volume-spine"><i class="shelf-no"></i><span class="archive-volume-spine-title" lang="ja"></span><span class="archive-spine-mark"></span></span>
    <span class="archive-volume-leaves"></span>
    <span class="archive-volume-cover">
      <span class="archive-volume-code"></span><span class="archive-volume-label">
        <span class="archive-volume-title" lang="ja"></span><span class="archive-volume-author" lang="ja"></span>
      </span>
    </span>
  </span>`;
  const makeVolume=()=>{
    const element=parts.content.firstElementChild.cloneNode(true);
    deck.append(element);
    return {
      element,spine:element.querySelector('.archive-volume-spine-title'),
      code:element.querySelector('.archive-volume-code'),title:element.querySelector('.archive-volume-title'),
      author:element.querySelector('.archive-volume-author'),id:''
    };
  };
  return {container,stage,deck,makeVolume,nodes:[],discovering,books:[],position:0,
    caption:container.querySelector('.archive-caption'),flip:container.querySelector('.archive-flip'),
    count:container.querySelector('output'),motion:0,target:null,infoIndex:-1,
    pitch:27,web:webMode,locale:document.documentElement.lang};
}

function setArchiveBooks(view,books) {
  const changed=books.length!==view.books.length||books.some((book,i)=>book.id!==view.books[i]?.id);
  // Only allocate visible books on finite shelves. For a loop, prefer
  // complete cycles so recycled lanes keep their covers during a swipe.
  const slots=books.length<7?books.length:(archiveSlots-1)%books.length===0?archiveSlots-1:archiveSlots;
  while(view.nodes.length>slots)view.nodes.pop().element.remove();
  while(view.nodes.length<slots)view.nodes.push(view.makeVolume());
  view.books=books;
  view.deck.classList.toggle('paper-ready',!!shelfPaper?.naturalWidth&&!view.discovering);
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
  view.caption.innerHTML=view.discovering?archiveRow(book,true):shelfCaption(book);
  view.count.textContent=String(index+1).padStart(2,'0')+' / '+String(view.books.length).padStart(2,'0');
}

function paintArchive(view,force=false,releasing=false) {
  const center=Math.round(archivePosition(view,view.position)), loop=view.books.length>=7;
  const slots=view.nodes.length, first=loop?center-Math.floor(slots/2):0;
  const {pitch}=view;
  const moving=!!(releasing||view.motion||(archivePointer?.view===view&&archivePointer.dragging));
  if(view.moving!==moving){
    view.moving=moving;
    view.deck.classList.toggle('is-turning',moving);
  }
  for (let lane=first;lane<first+slots;lane++) {
    const node=view.nodes[archiveIndex(lane,slots)], element=node.element;
    const book=view.books[archiveIndex(lane,view.books.length)];
    // Order is absolute within the isolated deck. Only recycled books change layers.
    if (node.lane!==lane) {
      node.lane=lane;
      element.dataset.lane=lane;
      element.style.zIndex=lane;
    }
    if (node.id!==book.id || node.book!==book || node.label!==book.title ||
        node.byline!==book.author || node.jacket!==book.jacket || node.index!==archiveIndex(lane,view.books.length)) {
      node.id=book.id;node.book=book;
      node.label=book.title;node.byline=book.author;node.jacket=book.jacket;
      node.index=archiveIndex(lane,view.books.length);
      element.dataset.binding=archiveBinding(book);
      element.style.setProperty('--cloth',bookCloth(book).tone);
      node.spine.lang=node.title.lang=node.author.lang=book.web?'zh-CN':'ja';
      node.spine.textContent=book.title;
      element.querySelector('.shelf-no').textContent=String(archiveIndex(lane,view.books.length)+1).padStart(2,'0');
      const face=element.querySelector('.archive-volume-cover');
      face.querySelector('.shelf-art')?.remove();
      if(book.jacket)face.insertAdjacentHTML('beforeend',shelfArt(book));
      // Index the sheet by the jacket itself. Sorting by last read must
      // never swap covers. The spine number stays separate and live.
      const tile=book.jacket?.[4];
      if(Number.isInteger(tile)&&tile>=0&&tile<9&&book.id==='shelf-demo-'+tile&&
         readingBooks.includes(book)){
        element.dataset.paper='';
        element.style.setProperty('--paper-tile',(tile%3*50)+'% '+(Math.floor(tile/3)*50)+'%');
      }else{
        delete element.dataset.paper;
        element.style.removeProperty('--paper-tile');
      }
      element.classList.toggle('illustrated',!!book.jacket);
      node.title.textContent=book.title;
      node.author.textContent=book.author||'';
      const number=archiveIndex(lane,view.books.length)+1;
      node.code.textContent='文庫  /  '+String(number).padStart(3,'0');
    }
    const distance=lane-view.position;
    // Keep the raised jacket and its two neighbours fully responsive.
    // Move the boundary only when a different book becomes the focus.
    const side=Math.abs(lane-center)>1;
    if(node.side!==side){
      element.classList.toggle('side-jacket',side);
      node.side=side;
    }
    const weight=Math.abs(distance)<1.48 ? Math.cos(distance*Math.PI/2.96)**2 : 0;
    const lift=weight*weight*(3-2*weight);
    const cover=view.coverWidth||112, height=view.bookHeight||176;
    const solitary=view.books.length===1;
    const pull=solitary?0:cover*.84*weight*(1.24-.24*weight);
    const rail=Math.max(-7,Math.min(7,distance));
    const x=distance*pitch-pull*.66, y=rail*2.5+rail*rail*.45+pull*.30-(solitary?0:height*.60*lift);
    // Leave one pitch of overscan on either side. The pool still keeps its
    // complete loop, but offstage spines need no layout or GPU layer.
    const limit=view.measuredWidth/2+pitch;
    const offstage=loop&&(x>limit||x+cover+pitch < -limit);
    if(element.hidden!==offstage)element.hidden=offstage;
    if(node.x!==x||node.y!==y){
      element.style.transform=`translate(${x.toFixed(2)}px,${y.toFixed(2)}px)`;
      node.x=x;node.y=y;
    }
  }
  if(window.Android?.shelfTick && !force && (view.motion||archivePointer?.dragging) && view.lastTick!==undefined){
    const lane=view.position>=view.lastTick?Math.floor(view.position+.12):Math.ceil(view.position-.12);
    if(lane!==view.lastTick){
      view.lastTick=lane;
      const now=performance.now();
      if(now-(view.tickTime||0)>=65){view.tickTime=now;window.Android?.shelfTick?.();}
    }
  }else view.lastTick=center;
  if(view===preparedArchive)return;
  // Keep the expensive, localized caption stable while swiping quickly.
  if(force || !(view.motion || archivePointer?.dragging) || performance.now()-(view.captionTime||0)>95){
    if(view.infoIndex!==archiveIndex(center,view.books.length))view.captionTime=performance.now();
    archiveCaption(view,center,force);
  }
}

function finishArchiveAnimation(view,position) {
  stopArchiveAnimation(view);
  view.position=position;
  archiveSelection[bookShelfTab]=view.books[archiveIndex(position,view.books.length)].id;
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
  const start=view.position, friction=4.4, directed=Math.abs(velocity)*view.pitch>=50;
  const speed=directed?Math.max(-32,Math.min(32,velocity)):0;
  const coast=speed?Math.max(0,Math.log(Math.abs(speed)/4)/friction):0;
  const coastAt=time=>start+speed/friction*(1-Math.exp(-friction*time));
  let glide=coast, handoff=coastAt(glide), incoming=speed*Math.exp(-friction*glide);
  let lane=target??Math.round(start+speed/friction);
  if (speed && (lane-start)*Math.sign(speed)<Math.abs(speed)/12) {
    lane=speed>0?Math.ceil(start+speed/12):Math.floor(start+speed/12);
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

function showDiscoverDetail(selected){
  dialog(`<div class="archive-book-detail">${discoverBookRow(selected)}
      <dl><div><dt>来源</dt><dd>青空文庫</dd></div>${selected.pages?`<div><dt>页数</dt><dd>${selected.pages}</dd></div>`:''}
      <div><dt>书架状态</dt><dd>${onlineShelfIds().includes(selected.id)?'已加入书架':'可加入书架'}</dd></div></dl></div>`);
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
    if (!Number.isFinite(lane)) return;
    if (lane!==center) return glideArchive(view,0,lane);
  }
  const selected=view.books[archiveIndex(center,view.books.length)];
  if (view.discovering) {
    showDiscoverDetail(selected);
    return;
  }
  if (view.motion) return;
  archiveCaption(view,center);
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

  paintArchive(view,false,true);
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

// The collection and the featured row use the same book and reading action.
function shelfCaption(book) {
  const record=state.books?.[book.id], count=bookPageCount(book);
  const read=!!record?.updatedAt, page=read?record.page+1:0;
  const part=book.chapters?.filter(ch=>ch.page < page).at(-1)?.title;
  const meta=read?(part || ('第 '+page+(book.id.startsWith('ln-')?' 章':' 页'))):'未读';
  const action=findReadingBook(book.id)?'book-open':'open-online-book';
  return `<div class="edition-info">
    <div class="edition-overline">KOTOBLOOM　/　文 庫</div>
    <h2 lang="${book.web?'zh-CN':'ja'}">${esc(book.title)}</h2>
    <p>${esc(book.author||book.source||'')}</p>
    <div class="edition-meta"><span>${esc(meta)}</span><span>${count&&read?Math.round(100*page/count)+'%':count?count+(book.web?' 章':' 页'):''}</span></div>
    <progress aria-label="阅读进度" value="${page}" max="${count||Math.max(1,page)}"></progress>
    <div class="edition-actions"><button data-action="${action}" data-value="${esc(book.id)}">${read?'继续阅读':'开始阅读'} ${icon('arrow',17)}</button>
    ${book.id.startsWith('ln-')?`<button data-action="novel-shelf-detail" data-value="${esc(book.id)}">章节与缓存</button>`:''}</div>
  </div>`;
}
// A looping shelf reuses each painted jacket on two spines and in the grid.
// Captions are live text. Every copy of a jacket shares its source.
const jacketImages=new WeakMap();
// A single 3x sheet serves both the wide shelf and small side jackets.
// Imported covers and a failed decode always use the responsive DOM version.
let shelfPaper=null, paperPending=false;
const paperLayout=matchMedia('(min-width:720px), (orientation:portrait)');
function prepareShelfPaper(){
  if(shelfPaper||paperPending||!paperLayout.matches||!window.Android?.startupInsets||document.hidden||
     navigator.deviceMemory<4||!Image.prototype.decode||archiveMode()!=='archive'||
     !readingBooks.some(book=>book.jacket))return;
  const sheet=new Image();
  paperPending=true;
  sheet.decoding='async';
  sheet.fetchPriority='low';
  sheet.src='media/shelf-paper.png';
  sheet.decode().then(()=>{
    if(sheet.naturalWidth!==1008||sheet.naturalHeight!==2304)return;
    shelfPaper=sheet;
    const view=activeArchive;
    if(view?.stage.isConnected&&!view.discovering&&!view.moving)view.deck.classList.add('paper-ready');
    if(window.requestIdleCallback)requestIdleCallback(prepareStarterShelf);
  }).catch(()=>{ /* Keep the live covers. */ }).finally(()=>{paperPending=false});
}
paperLayout.addEventListener?.('change',prepareShelfPaper);
function prepareStarterShelf(){
  if(activeArchive||preparedArchive||archivePointer||webMode||document.hidden||
     (route!=='home'&&route!=='rhine')||bookShelfTab!=='shelf'||archiveMode()!=='archive'||
     document.querySelector('dialog[open],.quick-tools[open]'))return;
  // Build only the bundled row. No focus, observer, user imports, progress
  // update or hidden copy of a live page. Normal entry reconciles the order.
  const books=readingBooks.slice(0,10);
  preparedArchive=createArchiveView(document.createElement('section'),false);
  setArchiveBooks(preparedArchive,books);
  // Prime shaping for the exact starter strings without painting a second
  // shelf or asking for the full Japanese reader face.
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1;
  const ctx=canvas.getContext('2d');
  if(ctx){
    ctx.font='10px "Tape Shelf Serif",serif';
    for(const book of books)ctx.measureText(book.title);
    ctx.font='9px serif';
    for(const book of books)ctx.measureText(book.author||'');
  }
}
function jacketImage(jacket){
  if(jacketImages.has(jacket))return jacketImages.get(jacket);
  const [,light,rock,ink,scene]=jacket;
  const n=Number(scene),sun=30+(n*23)%82;
  const peaks=Array.from({length:4},(_,j)=>{
    const y=92+j*24, h=25+(n*19+j*5)%42, x=18+(n*31+j*47)%108;
    return `<path d="M-5 ${y+10} Q${x/2} ${y+5} ${x} ${y-h} Q${x+22} ${y-3} 160 ${y+7} V220 H-5Z" fill="${j<2?rock:ink}" opacity="${j%2?.98:.55}"/>`;
  }).join('');
  const sea=Array.from({length:18},(_,j)=>`<path d="M${sun-(j*7%36)} ${126+j*4} h${12+(j*17)%52}" stroke="${light}" opacity=".48"/>`).join('');
  const trees=Array.from({length:23},(_,j)=>{
    const x=j*7,h=12+(j*17+n*9)%42,y=167+Math.sin(j*.3)*10;
    return `<path d="M${x} ${y-h} l-6 ${h*.65} h3 l-7 ${h*.5} h20 l-7 -${h*.5} h3Z" fill="${ink}"/>`;
  }).join('');
  const vector=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 215" preserveAspectRatio="none"><circle fill="${light}" cx="${sun}" cy="${49+n%4*10}" r="${n%2?26:19}"/>
   <path fill="none" stroke="${ink}" stroke-width="1.3" d="M19 60q5 -2 9 3q3 -6 9 -6 M34 49q3 -1 6 2q2 -4 6 -4"/>
   ${peaks}${n%2?trees:'<path fill="'+ink+'" d="M0 120H150V215H0Z"/>'+sea}</svg>`;
  const image='data:image/svg+xml,'+encodeURIComponent(vector);
  jacketImages.set(jacket,image);
  return image;
}
function shelfArt(book) {
  const [sky,light,,ink]=book.jacket;
  const image=jacketImage(book.jacket);
  return `<span class="shelf-art" aria-hidden="true" style="--sky:${sky};--light:${light};--deep:${ink}">
   <img src="${image}" alt="" decoding="async" draggable="false">
   <b lang="ja">${esc(book.title)}</b><em>${esc(book.author)}</em></span>`;
}
