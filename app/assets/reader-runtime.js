'use strict';
let readerWall='',readerAuto=0,readerClock=0,readerPrefsNow={},readerEnd=false;
function readerNative(p){
 const {keep,orientation,statusHidden,navHidden,cutout,darkIcons,volume,reverseVolume,repeat,prevKey,nextKey}=p;
 const brightness=p.paper==='night'&&p.nightLevel>=0?p.nightLevel:p.brightness;
 window.Android?.readerWindow?.(JSON.stringify({active:true,brightness,keep:+keep,orientation,statusHidden,navHidden,cutout,darkIcons,volume,reverseVolume,repeat,prevKey:+prevKey,nextKey:+nextKey}));
}
function applyBookAppearance(){
 const p=readerPrefsNow=activeBookAppearance(),b=document.body;
 b.dataset.bookPaper=p.paper;b.dataset.bookFont=p.font;b.dataset.bookLineHeight=p.lineHeight;
 b.dataset.readerMode=p.mode;b.dataset.readerColumns=p.columns;
 b.classList.toggle('hide-book-ruby',!p.showRuby);
 b.classList.toggle('hide-book-notes',!p.showNotes);
 b.classList.toggle('reader-follow',p.follow);
 const custom=p.paper==='custom';
 // Keep controls legible even when a custom paper and ink have little contrast.
 const [red,green,blue]=p.bg.slice(1).match(/../g).map(hex=>{
  const c=parseInt(hex,16)/255;
  return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
 });
 b.classList.toggle('reader-dark-paper',custom&&red*.2126+green*.7152+blue*.0722<.18);
 b.style.setProperty('--reader-swatch',p.bg);
 for(const [key,value] of Object.entries({'--archive-reading':custom?p.bg:'','--ink':custom?p.ink:'','--book-line-height':p.lineHeight==='custom'?p.leading:''}))b.style.setProperty(key,value);
 readerNative(p);
}
function readerLayout(paper){
 const p=readerPrefsNow,main=$('#main'),convert=(currentBook.web||currentBook.pages[bookPage].chinese)?p.convert:'';
 if(convert&&paper.dataset.convert!==convert){
  const walk=document.createTreeWalker(paper,NodeFilter.SHOW_TEXT);
  while(walk.nextNode())if(!walk.currentNode.parentElement.closest('rt'))walk.currentNode.data=readerConvert(walk.currentNode.data,convert);
 }
 paper.dataset.convert=convert;
 Object.assign(paper.style,{
  fontSize:p.size+'px',fontWeight:p.weight,letterSpacing:p.spacing+'em',lineBreak:p.strict?'strict':'auto',
  maxWidth:p.mode==='page'&&p.columns!=='single'?'none':p.width+'em',userSelect:p.select?'text':'none',
  webkitUserSelect:p.select?'text':'none',textAlign:p.justify?'justify':'start',
  paddingLeft:p.left+'px',paddingRight:p.right+'px',marginTop:p.top+'px',marginBottom:p.bottom+'px'
 });
 for(const [k,v] of Object.entries({indent:p.indent+'em',para:p.para+'em',rule:p.underline?'underline '+p.rule:'none',top:p.top+'px',bottom:p.bottom+'px'}))paper.style.setProperty('--reader-'+k,v);
 const title=paper.querySelector('h1');
 if(title)Object.assign(title.style,{display:p.title==='hide'?'none':'',textAlign:p.title==='hide'?'':p.title,fontSize:p.titleSize+'%',marginBlock:p.titleTop+'px '+p.titleBottom+'px'});
 if(!main.querySelector('.reader-edge'))main.insertAdjacentHTML('afterbegin','<div class="reader-edge"></div>');
 main.querySelector('.reader-edge').hidden=!p.edge;
 if(!main.querySelector('.reader-wall'))main.insertAdjacentHTML('afterbegin','<div class="reader-wall"></div>');
 const wall=main.querySelector('.reader-wall');
 if(p.wallpaper&&!readerWall)webStore('reader-wall').then(v=>{
  if(v&&isCoverImage(v)&&readerPrefsNow.wallpaper&&wall.isConnected){readerWall=v;wall.style.backgroundImage='url("'+v+'")';}
 }).catch(()=>{});
 Object.assign(wall.style,{backgroundImage:p.wallpaper&&readerWall?'url("'+readerWall+'")':'none',opacity:p.opacity/100,backgroundSize:p.fit==='stretch'?'100% 100%':p.fit});
 for(const part of ['header','footer']){
  let bar=main.querySelector('.reader-'+part);
  if(!bar){bar=document.createElement('div');bar.className='reader-info reader-'+part;main.querySelector(part==='header'?'.book-top':'.book-toolbar').after(bar);}
  bar.hidden=!p[part];
  Object.assign(bar.style,{fontSize:p.infoSize+'px',color:p.infoColor,padding:['T','R','B','L'].map(x=>p[part+x]+'px').join(' '),
   [part==='header'?'borderBottom':'borderTop']:p.separator?'1px solid '+p.separatorColor:'none'});
 }
 main.style.setProperty('--reader-footer',$('.reader-footer').offsetHeight+'px');
 clearInterval(readerClock);
 if(p.header||p.footer)readerClock=setInterval(readerUpdate,15000);
 if(p.mode!=='scroll'){
  main.classList.remove('book-chrome-hidden');
  window.scrollTo(0,0);
  paper.style.height=Math.max(100,innerHeight-paper.getBoundingClientRect().top-96-$('.reader-footer').offsetHeight-p.bottom-(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-bottom'))||0))+'px';
 }else{paper.style.height='';paper.scrollLeft=0;}
}
function readerMetrics(el=$('.book-prose')){
 const sign=readerPrefsNow.mode==='vertical'?-1:1;
 const span=el.clientWidth+(sign===1?32-readerPrefsNow.left-readerPrefsNow.right:0);
 const last=Math.max(0,Math.ceil((el.scrollWidth-el.clientWidth-2)/Math.max(1,span)));
 return {el,sign,span,last,index:Math.round(Math.abs(el.scrollLeft)/span)};
}
function readerUpdate(){
 const p=readerPrefsNow;
 if(route!=='book'||!$('.book-prose'))return;
 const paged=p.mode!=='scroll',m=paged?readerMetrics():null;
 const count=currentBook.pages.length;
 const fraction=paged?m.index/(m.last+1):Math.min(1,scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight));
 const progress=Math.min(100,(bookPage+fraction)*100/count).toFixed(1)+'%';
 const page=paged?(m.index+1)+' / '+(m.last+1):Math.round(fraction*100)+'%';
 const prev=$('[data-action=book-previous]'),next=$('[data-action=book-next]');
 for(const [el,direction] of [[prev,'上'],[next,'下']]){
  const title=direction+'一'+(!paged&&currentBook.online?.novel?'章':'页');
  el.setAttribute('aria-label',title);el.querySelector('span').textContent=title;
 }
 prev.disabled=!bookPage&&(!paged||!m.index);
 next.disabled=bookPage===count-1&&(!paged||m.index===m.last);
 $('.book-page-count span').textContent=paged?page:(bookPage+1)+' / '+count;
 if(!p.footer&&!p.header)return;
 const level=window.Android?.readerBattery?.()??-1,time=new Date().toTimeString().slice(0,5),battery=level<0?'':level+'%';
 const values={name:currentBook.title,chapter:currentBook.pages[bookPage].heading||$('.book-reader-meta span')?.textContent||'',time,battery,progress,page,count:(bookPage+1)+' / '+count,both:time+'  '+battery,none:''};
 for(const part of ['header','footer'])if(p[part]){
  const bar=$('.reader-'+part);
  const html=[0,1,2].map(i=>'<span>'+esc(values[p[part+i]])+'</span>').join('');
  if(bar.innerHTML!==html)bar.innerHTML=html;
 }
}
function readerVisible(){
 const el=$('.book-prose'),area=el.getBoundingClientRect();
 for(const node of el.querySelectorAll('[data-book-paragraph]')){
  const index=[...node.getClientRects()].findIndex(rect=>rect.right>area.left+2&&rect.left<area.right-2&&rect.bottom>area.top&&rect.top<area.bottom);
  if(index!==-1)return {page:bookPage,paragraph:+node.dataset.bookParagraph,offset:-100,fragment:index};
 }
 return {page:bookPage,paragraph:0,offset:-100};
}
function readerLocate(node,index=0){
 const {el,sign,span,last}=readerMetrics();
 el.scrollLeft=0;
 const box=el.getBoundingClientRect(),rects=node?.getClientRects(),r=rects?.[Math.min(index,rects.length-1)];
 const distance=r?(sign===1?r.left-box.left:box.right-r.right):0;
 const target=readerEnd?last:Math.max(0,Math.min(last,Math.floor((distance+2)/span)));
 el.scrollLeft=sign*target*span;
 readerUpdate();
}
function readerAnimate(delta){
 const {effect,duration}=readerPrefsNow;
 if(effect==='none'||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
 const transform={cover:'translateX('+delta*55+'%)',paper:'perspective(900px) rotateY('+delta*38+'deg)',slide:'translateX('+delta*12+'%)',fade:'none'}[effect];
 $('.book-prose').animate([{transform,opacity:.25},{transform:'none',opacity:1}],{duration,easing:'ease-out'});
}
function readerAdvance(delta,scroll=false){
 if(route!=='book'||!currentBook||$('#modal').open)return false;
 closeBookPeek(false);
 const p=readerPrefsNow;
 if(p.mode!=='scroll'){
  const m=readerMetrics(),index=m.index+delta;
  if(index>=0&&index<=m.last){
   m.el.scrollLeft=m.sign*index*m.span;
   readerAnimate(delta);readerUpdate();rememberBook();return true;
  }
 }else if(scroll){
  const max=document.scrollingElement.scrollHeight-innerHeight;
  if(delta>0?scrollY<max-2:scrollY>2){
   scrollBy({top:delta*(innerHeight-160),behavior:p.effect==='none'?'instant':'smooth'});return true;
  }
 }
 const next=bookPage+delta;
 if(next<0||next>=currentBook.pages.length)return false;
 readerEnd=delta<0&&(p.mode!=='scroll'||scroll);
 openBook(next);
 if(p.mode!=='scroll')readerAnimate(delta);
 return true;
}
window.readerTurn=delta=>readerAdvance(delta,true);
function readerStopAuto(){
 clearInterval(readerAuto);readerAuto=0;$('.reader-stop')?.remove();
}
function readerStartAuto(){
 if(readerAuto)return readerStopAuto();
 $('#main').insertAdjacentHTML('beforeend','<button class="reader-stop" data-reader-do="auto">暂停</button>');
 let elapsed=0,carry=0,last=performance.now();
 readerAuto=setInterval(()=>{
  const now=performance.now(),step=Math.min(100,now-last);last=now;
  if(document.hidden||bookPeek||$('#modal').open||bookRestore||!$('.book-prose')||$('.book-reader-status')?.textContent)return;
  const p=readerPrefsNow;
  if(p.mode==='scroll'){
   carry+=p.speed*step/1000;
   if(scrollY+innerHeight<document.scrollingElement.scrollHeight-1){scrollBy(0,Math.floor(carry));carry%=1;return;}
  }else if((elapsed+=step)<p.autoSeconds*1000)return;
  elapsed=0;if(!readerAdvance(1))readerStopAuto();
 },45);
}
document.addEventListener('contextmenu',e=>{
 if(route==='book'&&readerPrefsNow.tap&&e.target.closest('.book-token')){
  e.preventDefault();
  if(!bookPeek)openBookPeek(e.target.closest('.book-token'),e);
  readerTouch=null;
 }
});
function readerLeave(){
 readerStopAuto();clearInterval(readerClock);readerPrefsNow={};readerEnd=false;
 for(const k of ['--archive-reading','--ink','--book-line-height'])document.body.style.removeProperty(k);
 window.Android?.readerWindow?.('{"active":false}');
}
let readerResize,readerIdle,readerTouch,readerWheel=0;
window.addEventListener('resize',()=>{
 if(route!=='book'||readerPrefsNow.mode==='scroll')return;
 clearTimeout(readerResize);readerResize=setTimeout(()=>{if(route==='book')renderBook();},120);
});
window.addEventListener('scroll',()=>{
 if(route!=='book'||readerPrefsNow.mode!=='scroll'||!(readerPrefsNow.header||readerPrefsNow.footer))return;
 clearTimeout(readerIdle);readerIdle=setTimeout(readerUpdate,150);
},{passive:true});
document.addEventListener('wheel',e=>{
 if(route!=='book'||!e.target.closest('.book-prose')||(!readerPrefsNow.wheel&&readerPrefsNow.mode==='scroll')||!e.deltaY)return;
 e.preventDefault();
 if(performance.now()-readerWheel>240){readerWheel=performance.now();readerAdvance(Math.sign(e.deltaY),true);}
},{passive:false});
document.addEventListener('pointerdown',e=>{
 readerTouch=null;
 if(route!=='book'||!e.isPrimary||!e.target.closest('.book-prose,.reader-edge'))return;
 readerTouch={x:e.clientX,y:e.clientY,time:performance.now(),edge:e.clientX<42&&readerPrefsNow.edge&&e.pointerType==='touch'};
},true);
document.addEventListener('pointermove',e=>{
 if(!readerTouch?.edge||!e.buttons||route!=='book')return;
 const level=Math.min(100,Math.max(0,Math.round(100-100*e.clientY/innerHeight)));
 readerTouch.level=level;readerNative({...readerPrefsNow,brightness:level,nightLevel:level});
});
document.addEventListener('pointerup',()=>{
 if(readerTouch?.edge&&readerTouch.level!=null&&route==='book')setBookAppearance(readerPrefsNow.paper==='night'?'nightLevel':'brightness',readerTouch.level);
});
document.addEventListener('click',e=>{
 if(route!=='book'||!e.target.closest('.book-prose')||!e.detail||!readerTouch||getSelection()?.toString())return;
 const p=readerPrefsNow,t=readerTouch;
 if(!p.tap||e.target.closest('summary,a')||performance.now()-t.time>440)return;
 e.stopImmediatePropagation();e.preventDefault();
 if(Math.hypot(t.x-e.clientX,t.y-e.clientY)>14||performance.now()-bookSwipeEnded<300)return;
 const r=$('.book-prose').getBoundingClientRect();
 const i=Math.max(0,Math.min(2,Math.floor((e.clientX-r.left)*3/r.width)))+3*Math.min(2,Math.floor(e.clientY*3/innerHeight));
 const action=p['tap'+i];
 if(action==='prev'||action==='next')readerAdvance(action==='prev'?-1:1,true);
 if(action==='menu')$('#main').classList.toggle('book-chrome-hidden');
 if(action==='style')bookReaderAppearance();
 if(action==='toc')bookContents();
 if(action==='mark')bookmarkBook();
},true);
