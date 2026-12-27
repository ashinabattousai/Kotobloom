'use strict';
const cinemaDefaults={
 resume:true,privateMode:false,errors:true,background:false,autoPip:false,autoFull:false,
 gestures:true,doubleTap:true,hold:2,step:10,skip:90,delay:4,keyboard:true,
 motion:true,score:true,stats:true,density:'normal',start:'home',sort:'default',wifi:true,
 diagnostics:false,debug:false,captionSize:100,captionY:5,
 comments:true,commentSize:19,opacity:85,area:50,duration:8,lineHeight:1.4,shift:0,
 top:true,bottom:true,scroll:true,followSpeed:true,blocked:'',hz:0
};
const cinemaKey='kotobloom.theater.options';
const cinema={...cinemaDefaults};
try{
 const saved=JSON.parse(localStorage.getItem(cinemaKey));
 for(const k of Object.keys(cinema))if(typeof saved?.[k]===typeof cinema[k])cinema[k]=saved[k];
}catch{}
const cinemaState={pane:'episodes',category:'play',road:0,volume:1,brightness:-1,logs:[],comments:[],last:-1};
const cinemaActive=()=>route==='theater'&&theater.tab==='screen'&&theater.active?.kind==='anime';
const cinemaGroups={play:'播放',touch:'手势',screen:'界面',comments:'弹幕',other:'更多'};
function cinemaPersist(){
 try{localStorage.setItem(cinemaKey,JSON.stringify(cinema));}catch{toast('本机存储空间不足。');}
}
function cinemaApply(){
 document.querySelector('.theater-room')?.classList.toggle('cinema-still',!cinema.motion);
 const overlay=$('#theater-overlay');
 if(overlay){
  overlay.style.bottom=cinema.captionY+'%';
  overlay.style.fontSize=`clamp(${14*cinema.captionSize/100}px,${2.25*cinema.captionSize/100}vw,${26*cinema.captionSize/100}px)`;
 }
 if(cinemaActive())theaterSend('cinema',{background:cinema.background,autoPip:cinema.autoPip,
  brightness:cinemaState.brightness,volume:cinemaState.volume,hz:cinema.hz});
}
function cinemaSettings(){
 const select=(key,label,choices,value=cinema[key],id='')=>`<label>${label}<select aria-label="${esc(label)}" ${id?'id="'+id+'"':'data-option="'+key+'"'}>${choices.map(x=>{
  const [v,t]=Array.isArray(x)?x:[x,x];return `<option value="${esc(String(v))}" ${v===value?'selected':''}>${esc(String(t))}</option>`;
 }).join('')}</select></label>`;
 const check=(key,label,desc='',value=cinema[key],id='')=>`<label><span>${label}${desc?`<small>${desc}</small>`:''}</span><input type="checkbox" role="switch" ${id?'id="'+id+'"':'data-option="'+key+'"'} ${value?'checked':''}></label>`;
 const number=(key,label,value=cinema[key],id='',min=0,max=300)=>`<label>${label}<input type="number" inputmode="numeric" min="${min}" max="${max}" ${id?'id="'+id+'"':'data-option="'+key+'"'} value="${value}"></label>`;
 const rates=theaterRates.map(x=>[x,x+'×']);
 const secs=xs=>xs.map(x=>[x,x+' 秒']);
 const percent=xs=>xs.map(x=>[x,x+'%']);
 const group=cinemaState.category;
 let fields='';
 if(group==='play')fields=[
  select('rate','播放倍速',rates,theater.rate,'theater-rate'),
  select('fit','画面比例',[['contain','原比例'],['fill','拉伸铺满'],'16:9','4:3','21:9'],theater.fit,'theater-fit'),
  number('opening','跳过片头（秒）',theater.opening,'theater-opening'),
  number('ending','跳过片尾（秒）',theater.ending,'theater-ending'),
  check('autoNext','自动连播','',theater.autoNext,'theater-auto-next'),check('resume','记忆播放位置','再次打开时自动跳转'),
  check('autoFull','开始播放时全屏'),check('autoPip','自动画中画','播放时回到系统桌面'),check('background','后台音频','保留放映室时允许后台播放，系统可能回收进程'),
  select('hz','优先刷新率',[[0,'跟随系统'],[60,'60 Hz'],[90,'90 Hz'],[120,'120 Hz']])
 ].join('');
 if(group==='touch')fields=[
  check('gestures','滑动手势','横滑定位，左侧上下调亮度，右侧调播放器音量'),
  check('doubleTap','双击操作','两侧快进快退，中间暂停或继续'),
  select('hold','长按临时倍速',[[0,'关闭'],...rates.filter(([v])=>v>1)]),
  select('step','快进与快退',secs([5,10,15,20,30,60])),
  select('skip','一键跳过',secs([15,30,60,75,90,120,150])),
  select('delay','全屏控件隐藏',[[0,'始终显示'],...secs([2,3,4,5,8,10])]),
  check('keyboard','键盘快捷键','空格暂停，← → 定位，长按 → 加速，F 全屏，N 下一集')
 ].join('');
 if(group==='screen')fields=[
  select('start','番剧启动页',[['home','新番'],['favorites','追番'],['history','历史']]),
  select('density','海报大小',[['large','大'],['normal','标准'],['small','小']]),
  select('sort','排期排序',[['default','默认'],['score','评分优先'],['name','按番名']]),
  check('score','显示评分'),check('stats','显示追番数量'),check('motion','界面动效'),
  select('captionSize','字幕大小',percent([75,90,100,110,125,150])),
  select('captionY','字幕底部留白',percent([2,5,10,15,20,25]))
 ].join('');
 if(group==='comments')fields=[
  check('comments','显示弹幕','支持导入本集 XML / JSON 弹幕'),
  cinemaActive()?`<button data-cinema="import">导入本集弹幕${cinemaState.comments.length?' · '+cinemaState.comments.length+' 条':''}</button>`:'',
  select('commentSize','字号',[14,16,19,22,26,30,36]),select('opacity','不透明度',percent([25,50,65,75,85,100])),
  select('area','显示区域',percent([25,40,50,60,75,100])),select('duration','持续时间',secs([4,6,8,10,12,15])),
  select('lineHeight','行高',[1,1.2,1.4,1.6,2]),number('shift','时间偏移（秒）',cinema.shift,'',-180,180),
  check('top','顶部弹幕'),check('bottom','底部弹幕'),check('scroll','滚动弹幕'),check('followSpeed','跟随播放倍速'),
  `<label class="c-block">屏蔽词<input data-option="blocked" maxlength="500" placeholder="用逗号分隔" value="${esc(cinema.blocked)}"></label>`
 ].join('');
 if(group==='other')fields=[
  check('privateMode','隐身模式','本次不读写观看进度和字幕记录'),check('errors','详细错误提示'),
  check('wifi','仅 Wi-Fi 下载','限 MP4 直链，使用系统下载管理器'),
  check('diagnostics','显示播放信息','视频尺寸、线路和缓冲状态'),
  check('debug','记录播放事件','仅本次运行，最多保留 30 条，不记录链接'),
  cinema.debug?`<pre>${esc(cinemaState.logs.join('\n')||'暂无事件')}</pre>`:'',
  `<button data-cinema="clear">清空最近观看列表</button><button data-cinema="reset">恢复放映室默认设置</button>`
 ].join('');
 return `<div class="c-settings"><div role="group" class="c-nav" aria-label="设置分类">${Object.entries(cinemaGroups).map(([k,v])=>`<button data-cinema="category" data-key="${k}" aria-pressed="${k===group}">${v}</button>`).join('')}</div><div class="c-fields">${fields}</div></div>`;
}

const cinemaPaths={
 play:'M7 4.5 20 12 7 19.5Z',pause:'M6 5h4v14H6zM14 5h4v14h-4z',next:'M5 5l11 7-11 7zM18 5h1v14h-1z',
 expand:'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',shrink:'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5',
 pip:'M20 9V5H3v14h6M12 12h9v7h-9zM6 8l3 3M6 11h3V8',ratio:'M3 5h18v14H3zM7 12V9h3M17 12v3h-3',
 text:'M3 5h18v14H3zM6 12h2m3 0h7M6 15h7m3 0h2',episodes:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
 rules:'M3 6h18v5H3zM3 14h18v5H3zM6 8.5h1M6 16.5h1',history:'M3 5v5h5M3 10a9 9 0 1 1 1 7M12 7v5l3 2',
 refresh:'M20 4v6h-6M20 10a8 8 0 1 0 0 5',swap:'M4 8h16l-4-4M20 16H4l4 4',skip:'M3 6l8 6-8 6zM13 6l8 6-8 6z'
};
function cinemaIcon(name,size=20){
 if(!cinemaPaths[name])return icon(name,size);
 const fill=['play','pause','next','skip'].includes(name);
 return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill?'currentColor':'none'}" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="${fill?1:1.8}"><path d="${cinemaPaths[name]}"/></svg>`;
}
function cinemaWatchWait(intro,start){
 const clock=intro.querySelector('.c-loading time');
 function update(){
  if(!intro.isConnected||intro.hidden||intro.dataset.phase==='error')return;
  const seconds=Math.floor((performance.now()-start)/1000);
  if(seconds>=6){
   intro.classList.add('c-slow');
   clock.textContent=seconds+' s';
  }
  setTimeout(update,1000);
 }
 update();
}
function cinemaIntro(title,detail,status,context='cinema'){
 return `<div class="c-intro" role="status" data-motion="${cinema.motion}">
  <div class="c-slate"><div class="c-tape" aria-hidden="true"><i></i><i></i></div>
  <strong>${esc(title)}</strong><small>${esc(detail)}</small>
  <div class="c-response">
   <div class="c-loading"><i></i><span>${esc(status)}</span><time aria-hidden="true"></time></div>
   ${context==='cinema'?`<button data-cinema="retry">${cinemaIcon('refresh',16)}重试</button>`:''}
   <button data-${context}="switch">${cinemaIcon('swap',16)}换源</button>
  </div></div>
 </div>`;
}
function cinemaFollow(){
 const on=anime.favorites.some(x=>x.title===theater.active.detail?.title);
 return `<button data-cinema="follow" aria-pressed="${on}"><svg width="17" height="17" viewBox="0 0 24 24" fill="${on?'currentColor':'none'}" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21 3 12C-2 5 7 0 12 6 17 0 26 5 21 12Z"/></svg>${on?'已追番':'追番'}</button>`;
}
function cinemaHeader(){
 return `<button data-cinema="pip" aria-label="小窗" title="画中画">${cinemaIcon('pip',22)}</button>
 <button data-theater-action="panel" aria-label="台词栏" title="台词栏" aria-pressed="${theater.panel}">${cinemaIcon('lines',22)}</button>
 <button data-cinema="drawer" data-key="options" aria-label="播放设置" title="播放设置">${icon('settings',22)}</button>`;
}
function cinemaControls(){
 const jump=dir=>`<button data-theater-action="jump" data-value="${dir*cinema.step}" aria-label="${dir<0?'后退':'快进'} ${cinema.step} 秒"><svg aria-hidden="true" width="26" height="26" viewBox="0 0 26 26"><path d="M10 6H5V1M5 6a10 10 0 1 1-2 10" transform="${dir>0?'translate(26 0) scale(-1 1)':''}" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><text x="13" y="17" text-anchor="middle" font-size="10.5" font-weight="650" fill="currentColor">${cinema.step}</text></svg></button>`;
 const full=theater.fullscreen;
 return `<div class="theater-transport"><div class="theater-position"><input type="range" min="0" max="${theater.duration||1}" value="${theater.position}" id="theater-seek" aria-label="播放进度"><time id="theater-position"></time></div>
 <div class="theater-playbar"><button class="c-play" data-theater-action="toggle"></button>${jump(-1)}${jump(1)}
 ${hasNextAnimeEpisode()?`<button data-theater-action="next-episode" aria-label="下一集" title="下一集">${cinemaIcon('next',22)}</button>`:''}
 <button data-cinema="skip" aria-label="跳过 ${cinema.skip} 秒">${cinemaIcon('skip',17)}${cinema.skip}s</button>
 <span class="c-spacer"></span>
 ${full?`<button data-cinema="drawer" data-key="episodes" aria-label="选集" title="选集">${cinemaIcon('episodes')}</button>`:''}
 <button data-cinema="quick" data-key="rate" class="c-speed" aria-label="播放倍速" aria-haspopup="true" aria-expanded="false">${theater.rate}×</button>
 <button data-cinema="quick" data-key="fit" aria-label="画面比例" title="画面比例" aria-expanded="false">${cinemaIcon('ratio',22)}</button>
 <button data-theater-action="fullscreen" aria-label="${full?'退出全屏':'全屏'}" title="${full?'退出全屏':'全屏'}">${cinemaIcon(full?'shrink':'expand',24)}</button></div>
 <div class="c-quick" hidden></div><small class="c-info"></small></div>
 ${full||!theater.active.detail?'':`<div class="c-credit"><i aria-hidden="true"></i><b>${esc(theater.active.road||theater.active.detail.name)}</b><span class="c-stamp"></span>${cinemaFollow()}</div>`}`;
}
function cinemaDismissQuick(){
 const menu=$('.c-quick');if(!menu||menu.hidden)return false;
 menu.hidden=true;menu.replaceChildren();
 document.querySelectorAll('[data-cinema=quick]').forEach(b=>b.setAttribute('aria-expanded','false'));
 cinemaReveal();return true;
}
function cinemaQuick(button,key){
 const active=button.getAttribute('aria-expanded')==='true';
 cinemaDismissQuick();if(active)return;
 const menu=$('.c-quick'),speed=key==='rate';
 const values=speed?theaterRates.map(r=>[r,r+'×']):[['contain','原比例'],['fill','铺满'],['16:9','16:9'],['4:3','4:3'],['21:9','21:9']];
 menu.dataset.kind=key;
 menu.innerHTML=`<strong>${speed?'播放倍速':'画面比例'}</strong><div>${values.map(([v,t])=>`<button data-cinema="choose" data-key="${key}" data-value="${v}" aria-pressed="${theater[key]===v}">${t}${speed&&theater[key]===v?icon("check",17):""}</button>`).join('')}</div>`;
 button.setAttribute('aria-expanded','true');menu.hidden=false;clearTimeout(cinemaState.hide);
 if(speed){
  const area=menu.parentElement.getBoundingClientRect(),anchor=button.getBoundingClientRect();
  const down=!theater.fullscreen&&innerHeight-anchor.bottom>Math.min(300,anchor.top);
  menu.classList.toggle('below',down);
  const above=area.top>260?area.top:anchor.top;
  const room=(down?innerHeight-anchor.bottom:above)-18;
  const rows=Math.max(2,Math.min(9,Math.floor((room-12)/44)));
  menu.style.setProperty('--list-height',12+rows*44+'px');
  menu.style.setProperty('--list-x',Math.min(area.width-148,Math.max(6,anchor.left+anchor.width/2-area.left-70))+'px');
  menu.style.setProperty('--list-y',(down?anchor.bottom-area.top:area.bottom-above)+6+'px');
  const checked=menu.querySelector('[aria-pressed=true]');
  if(checked)menu.scrollTop=Math.max(0,checked.offsetTop-7-Math.floor(rows/2)*44);
 }
}
function cinemaDownloadPanel(){
 return `<section class="c-download-panel" aria-label="放映室下载">
 <div class="c-download-head"><strong>我的下载</strong>
 <button data-cinema="download-open">系统下载</button>
 <button data-cinema="download-refresh" aria-label="刷新下载进度">${cinemaIcon('refresh',17)}</button></div>
 <small class="c-download-folder">正在读取下载记录…</small>
 <div class="c-download-list"></div></section>`;
}
function cinemaDownloadRow(item){
 const mb=n=>(n/1048576).toFixed(1)+' MB';
 const total=item.total>0,bytes=Math.max(0,item.bytes);
 const size=total?Math.min(100,Math.floor(bytes*100/item.total))+'% · '+mb(item.total):bytes?mb(bytes):'';
 return `<div class="c-download-item">
 <div><strong>${esc(item.title||'番剧')}</strong>
 <small>${esc(item.status)}${size?' · '+size:''}</small>
 ${item.active?`<progress aria-label="下载进度" ${total?`value="${bytes}" max="${item.total}"`:''}></progress>`:''}</div>
 ${item.ready?`<button data-cinema="download-open" data-key="${item.id}">${cinemaIcon('play',14)}打开</button>`:''}</div>`;
}
// Only refresh while the user is looking at a list with unfinished transfers.
let cinemaDownloadTimer,cinemaDownloadSerial=0;
async function cinemaRefreshDownloads(){
 clearTimeout(cinemaDownloadTimer);
 const panel=$('.c-download-panel'),serial=++cinemaDownloadSerial;
 if(!panel||panel.closest('[hidden]')||document.hidden||route!=='theater')return;
 const folder=panel.querySelector('.c-download-folder'),list=panel.querySelector('.c-download-list');
 try{
  const result=await theaterRequest('animeDownloads');
  if(serial!==cinemaDownloadSerial||!panel.isConnected)return;
  folder.textContent='保存位置 · '+result.folder;
  const rows=result.items;
  if(rows.length){
   const active=rows.filter(row=>row.active);
   const ordered=active.concat(rows.filter(row=>!row.active));
   const html=ordered.map(cinemaDownloadRow).join('');
   if(list.lastDownloadMarkup!==html){
    list.lastDownloadMarkup=html;
    const focused=list.querySelector(':focus')?.dataset.key;
    list.innerHTML=html;
    if(focused)list.querySelector('[data-key="'+focused+'"]')?.focus({preventScroll:true});
   }
   if(active.length)cinemaDownloadTimer=setTimeout(cinemaRefreshDownloads,2000);
  }else{
   list.lastDownloadMarkup='';
   list.innerHTML='<p>暂无下载记录。支持 MP4 直链的分集可在选集页下载。</p>';
  }
 }catch(e){
  if(panel.isConnected&&serial===cinemaDownloadSerial)folder.textContent='下载记录读取失败，请刷新或查看系统下载。';
 }
}
document.addEventListener('visibilitychange',()=>{if($('.c-download-panel'))cinemaRefreshDownloads();});
function cinemaShowDownloads(open){
 const btn=$('[data-cinema=downloads]'),slot=$('.c-download-slot');
 if(!slot||!btn)return;
 btn.setAttribute('aria-expanded',String(open));
 slot.innerHTML=open?cinemaDownloadPanel():'';
 if(open)cinemaRefreshDownloads();
}
function cinemaEpisodeList(){
 const c=anime.current;if(!c)return '<p>暂无可选分集</p>';
 const i=cinemaState.road,r=c.roads[i]||c.roads[0],playing=c.roads[c.road].episodes[c.index];
 const canDownload=playing.direct&&/\.mp4([?#]|$)/i.test(playing.url);
 return `<div class="c-source"><div><small>片源 · 共 ${r.episodes.length} 集</small><strong>${esc(c.detail.name)}</strong></div></div>
 <div class="c-lines">${c.roads.map((line,n)=>`<button data-cinema="road" data-key="${n}" aria-pressed="${n===i}">${esc(line.name)}</button>`).join('')}<button data-cinema="switch">${cinemaIcon("swap",17)}换源</button></div>
 <div class="c-download-tools">
 ${canDownload?`<button data-cinema="download">${icon('download',18)}下载当前集 MP4</button>`:''}
 <button data-cinema="downloads" aria-expanded="false">${canDownload?'我的下载':icon('download',18)+'我的下载'}</button></div>
 <div class="c-download-slot"></div>
 <div class="c-episodes">${r.episodes.map((ep,n)=>`<button data-cinema="episode" data-key="${n}" aria-pressed="${c.road===i&&c.index===n}">${esc(ep.label)}</button>`).join('')}</div>`;
}
function cinemaSidebar(){
 const pane=cinemaState.pane;
 return `<aside class="c-side" ${theater.fullscreen&&!cinemaState.drawer?'hidden':''}>
 <div role="group" class="c-tabs">${[['episodes','选集'],['options','设置'],['text','字幕']].map(([k,t])=>`<button data-cinema="pane" data-key="${k}" aria-pressed="${k===pane}">${cinemaIcon(k==="options"?"settings":k,17)}${t}</button>`).join('')}${theater.fullscreen?'<button data-cinema="close" aria-label="关闭">×</button>':''}</div>
 <div class="c-pane">${pane==='episodes'?cinemaEpisodeList():pane==='options'?cinemaSettings():theaterTrackButtons()+`<div class="c-actions"><button data-theater-action="loop">单句循环</button><button data-theater-action="ab">设 A 点</button><button data-theater-action="capture">截本句卡</button><button data-cinema="import">导入弹幕</button></div>`}</div>
 </aside>`;
}
function cinemaPane(pane,focus=false){
 cinemaState.pane=pane;cinemaState.drawer=theater.fullscreen;
 const side=$('.c-side');
 if(!side)return;
 side.outerHTML=cinemaSidebar();
 if(pane==='text')$('.c-side details').open=true;
 if(focus&&!theater.fullscreen&&innerWidth<900)$('.c-side').scrollIntoView({block:'nearest'});
 cinemaReveal();paintTheater();
}
function cinemaClosePane(){
 if(cinemaDismissQuick())return true;
 if(!cinemaState.drawer)return false;
 cinemaState.drawer=false;
 if($('.c-side'))$('.c-side').hidden=true;
 cinemaReveal();return true;
}
function cinemaLog(msg){
 if(cinema.debug){
  cinemaState.logs.unshift(new Date().toLocaleTimeString()+' '+msg);
  cinemaState.logs.length=Math.min(30,cinemaState.logs.length);
 }
}
function cinemaStop(){
 document.body.classList.remove('watching-anime','c-hidden','c-pip');
 clearTimeout(cinemaState.hide);clearTimeout(cinemaState.hold);clearTimeout(cinemaState.tap);cinemaState.tap=null;
 Object.assign(cinemaState,{pane:'episodes',drawer:false,road:typeof anime!=='undefined'?anime.current?.road||0:0,comments:[],last:-1,pointer:null,holding:false});
}
function cinemaReveal(){
 document.body.classList.remove('c-hidden');
 clearTimeout(cinemaState.hide);
 if(theater.fullscreen&&cinema.delay&&theater.playing&&!cinemaState.drawer&&!$('.c-quick:not([hidden])'))
  cinemaState.hide=setTimeout(()=>{if(theater.fullscreen&&theater.playing&&!cinemaState.drawer)document.body.classList.add('c-hidden');},cinema.delay*1000);
}
function cinemaHud(msg){
 const h=$('#cinema-hud');if(!h)return;
 h.textContent=msg;h.hidden=false;
 clearTimeout(cinemaState.hud);cinemaState.hud=setTimeout(()=>h.hidden=true,950);
}
function cinemaTick(){
 const c=cinemaState,info=$('.c-info');
 const intro=$('#theater-stage .c-intro');
 if(intro){
  const phase=theater.error?'error':theater.phase||(!theater.ready?'connecting':'');
  if(intro.dataset.phase!==phase){
   const begin=!intro.dataset.phase;
   intro.dataset.phase=phase;intro.hidden=!phase;
   if(phase==='error'){
    intro.querySelector('.c-loading span').textContent=cinema.errors?theater.error:'播放失败，请重试或切换线路。';
   }else if(phase){
    if(begin)cinemaWatchWait(intro,theater.openedAt);
    intro.querySelector('.c-loading span').textContent=
    ({connecting:'正在连接片源',preparing:'正在读取视频',resuming:'正在恢复进度',buffering:'正在缓冲画面'})[phase]||'正在准备播放';
   }
  }
 }
 const stamp=$('.c-stamp');
 if(stamp){
  const meta=theater.width&&theater.height?theater.width+' × '+theater.height:'';
  if(stamp.textContent!==meta)stamp.textContent=meta;
 }
 if(info)info.textContent=cinema.diagnostics?[(anime.current?.detail.name||''),theater.width+' × '+theater.height,theater.buffering?'缓冲中':theater.playing?'播放中':'已暂停'].join(' · '):'';
 const state=theater.error?'出错':theater.buffering?'缓冲中':theater.playing?'播放中':theater.ready?'已暂停':'正在加载';
 if(c.status!==state){c.status=state;cinemaLog(state);cinemaReveal();}
 cinemaCommentsTick();
}
function cinemaRate(rate){
 if(theaterNative())theaterSend('rate',{rate});
 else if(theater.video)theater.video.playbackRate=rate;
}
function cinemaBoost(){
 if(!cinema.hold||!theater.playing)return;
 cinemaState.holding=true;cinemaRate(cinema.hold);cinemaHud('快放 '+cinema.hold+'×');
}
function cinemaRelease(){
 clearTimeout(cinemaState.hold);
 if(cinemaState.holding){cinemaState.holding=false;cinemaRate(theater.rate);cinemaHud(theater.rate+'×');}
}
function cinemaBind(){
 const stage=$('#theater-stage'),c=cinemaState;
 cinemaApply();cinemaReveal();
 if(!theater.fullscreen)c.drawer=false;
 if(c.pane==='text'&&$('.c-side details'))$('.c-side details').open=true;
 stage.oncontextmenu=()=>false;
 stage.onpointerdown=e=>{
  if(cinemaDismissQuick())return;
  if(e.target.closest('button,.theater-secondary')||!e.isPrimary||!theater.ready)return;
  const box=stage.getBoundingClientRect();
  c.pointer={x:e.clientX,y:e.clientY,at:theater.position,fraction:(e.clientX-box.x)/box.width,volume:c.volume,brightness:c.brightness<0?.55:c.brightness};
  stage.setPointerCapture(e.pointerId);
  c.hold=setTimeout(cinemaBoost,420);
 };
 stage.onpointermove=e=>{
  const p=c.pointer;if(!p||!e.isPrimary)return;
  const dx=e.clientX-p.x,dy=p.y-e.clientY;
  if(Math.max(Math.abs(dx),Math.abs(dy))<12&&!p.mode)return;
  cinemaRelease();
  if(!cinema.gestures){p.mode='ignore';return;}
  p.mode??=Math.abs(dx)>Math.abs(dy)?'seek':p.fraction<.5?'brightness':'volume';
  if(p.mode==='seek'){
   p.target=Math.round(Math.min(theater.duration,Math.max(0,p.at+dx/stage.clientWidth*180000)));
   cinemaHud(personalClock(p.target));return;
  }
  c[p.mode]=Math.max(p.mode==='brightness'?.02:0,Math.min(1,p[p.mode]+dy/stage.clientHeight));
  cinemaApply();cinemaHud((p.mode==='brightness'?'亮度 ':'音量 ')+Math.round(c[p.mode]*100)+'%');
 };
 stage.onpointercancel=()=>{cinemaRelease();c.pointer=null;};
 stage.onpointerup=e=>{
  const p=c.pointer;if(!p||!e.isPrimary)return;
  c.pointer=null;const held=c.holding;cinemaRelease();
  if(p.mode==='seek')return seekTheater(p.target);
  if(p.mode||held)return;
  if(cinema.doubleTap&&c.tap){
   clearTimeout(c.tap);c.tap=null;
   if(p.fraction<.33||p.fraction>.67){const n=p.fraction<.33?-cinema.step:cinema.step;seekTheater(theater.position+n*1000);cinemaHud((n>0?'+':'')+n+' 秒');}
   else toggleTheater();
  }else c.tap=setTimeout(()=>{
   c.tap=null;
   if(theater.fullscreen){if(!cinemaClosePane()){if(document.body.classList.contains('c-hidden'))cinemaReveal();else document.body.classList.add('c-hidden');}}
   else toggleTheater();
  },cinema.doubleTap?250:0);
 };
}


function cinemaParseComments(raw){
 const rows=[];
 function add(p,text){
  const [sec,mode,,color]=String(p).split(',');
  if(!text||!Number.isFinite(Number(sec))||Number(sec)<0)return;
  rows.push({at:Math.round(Number(sec)*1000),type:mode==='5'?'top':mode==='4'?'bottom':'scroll',
   color:'#'+(Number(color||16777215)&0xffffff).toString(16).padStart(6,'0'),text:String(text).slice(0,150)});
 }
 if(raw.trimStart().startsWith('<')){
  for(const d of new DOMParser().parseFromString(raw,'application/xml').querySelectorAll('d[p]'))add(d.getAttribute('p'),d.textContent);
 }else{
  const data=JSON.parse(raw);
  for(const d of data.comments||data){
   if(!d.p)continue;
   const [time,mode,color]=String(d.p).split(',');
   add([time,mode,0,color],d.m||d.text);
  }
 }
 return rows.sort((a,b)=>a.at-b.at);
}
function cinemaCommentsTick(){
 const c=cinemaState,layer=$('#cinema-danmaku');
 if(!layer)return;
 const pos=theater.position-cinema.shift*1000;
 if(!cinema.comments||!c.comments.length||pos<c.last||pos-c.last>1200||c.last<0){
  if(layer.childElementCount)layer.replaceChildren();
  c.last=pos;c.next=0;
  if(!cinema.comments||!c.comments.length)return;
  while(c.next<c.comments.length&&c.comments[c.next].at<pos-100)c.next++;
 }
 c.last=pos;
 const run=theater.playing&&!theater.buffering;
 if(c.run!==run||c.speed!==theater.rate){
  c.run=run;c.speed=theater.rate;
  for(const a of layer.getAnimations({subtree:true})){a.playbackRate=cinema.followSpeed?theater.rate:1;if(run)a.play();else a.pause();}
 }
 if(!run)return;
 const lines=Math.max(1,Math.floor(layer.clientHeight*cinema.area/100/cinema.commentSize/cinema.lineHeight));
 while(c.next<c.comments.length&&c.comments[c.next].at<=pos){
  const d=c.comments[c.next++];
  if(!cinema[d.type]||layer.childElementCount>=lines*2||cinema.blocked.split(/[,，\n]/).some(w=>w.trim()&&d.text.includes(w.trim())))continue;
  const span=document.createElement('span');
  span.textContent=d.text;
  Object.assign(span.style,{color:d.color,opacity:cinema.opacity/100,fontSize:cinema.commentSize+'px',
   [d.type==='bottom'?'bottom':'top']:((c.next-1)%lines)*cinema.commentSize*cinema.lineHeight+'px'});
  layer.append(span);
  const a=span.animate(d.type==='scroll'?[{transform:'translateX('+layer.clientWidth+'px)'},{transform:'translateX(-100%)'}]:
   [{left:'50%',transform:'translateX(-50%)'},{left:'50%',transform:'translateX(-50%)'}],{duration:cinema.duration*1000});
  a.playbackRate=cinema.followSpeed?theater.rate:1;a.onfinish=()=>span.remove();
 }
}
function cinemaRefreshSettings(){
 if(cinemaActive())cinemaPane('options');
 else if(anime.view==='settings')animeRender();
}
document.addEventListener('change',e=>{
 if(route!=='theater')return;
 const el=e.target,k=el.dataset.option;
 if(k&&Object.hasOwn(cinemaDefaults,k)){
  if(k==='privateMode'&&el.checked){lastDirectory=null;if(theater.token)saveTheaterPosition();}
  let value=el.type==='checkbox'?el.checked:typeof cinemaDefaults[k]==='number'?Number(el.value):el.value;
  if(el.type==='number'){value=Math.min(+el.max,Math.max(+el.min,Math.round(value)));el.value=value;}
  cinema[k]=value;
  if(k==='debug'){cinemaState.logs=[];cinemaRefreshSettings();}
  if(k==='privateMode'&&cinemaActive()&&!value)theater.dirtyTracks=false;
  cinemaPersist();cinemaApply();cinemaReveal();
  if(cinemaState.category==='comments'){$('#cinema-danmaku')?.replaceChildren();cinemaState.last=-1;}
  if(['step','skip'].includes(k)&&cinemaActive()){
   const current=$('.cinema-screen .theater-transport');if(current){const tmp=document.createElement('div');tmp.innerHTML=cinemaControls();$('.theater-playbar').replaceWith(tmp.querySelector('.theater-playbar'));paintTheater();}
  }
 }
 if(el.id==='theater-rate'&&$('.c-speed'))$('.c-speed').textContent=theater.rate+'×';
});
document.addEventListener('click',async e=>{
 if(route!=='theater')return;
 if(cinemaActive()&&!e.target.closest('#theater-stage'))cinemaReveal();
 if(!e.target.closest('.c-quick,[data-cinema=quick]'))cinemaDismissQuick();
 const button=e.target.closest('[data-cinema]');
 if(!button)return;
 const {cinema:action,key}=button.dataset,c=cinemaState;
 switch(action){
  case 'quick':return cinemaQuick(button,key);
  case 'choose':{
   const select=$('#theater-'+key);
   if(select){select.value=button.dataset.value;select.dispatchEvent(new Event('change',{bubbles:true}));}
   else setTheaterDisplay(key,button.dataset.value);
   cinemaDismissQuick();return;
  }
  case 'category':c.category=key;return cinemaRefreshSettings();
  case 'pane':case 'drawer':
    return cinemaPane(key,true);
  case 'close':return cinemaClosePane();
  case 'road':c.road=Number(key);return cinemaPane('episodes');
  case 'episode':return animePlay(Number(key),{...anime.current,road:c.road});
  case 'follow':
   toggleAnimeFollow(theater.active.detail);button.outerHTML=cinemaFollow();return;
  case 'retry':if(cinemaActive()&&theater.error)return openTheaterItem(theater.active);return;
  case 'switch':showTheaterTab('sources');anime.scope='';return animeSearch(anime.query||anime.detail.title);
  case 'skip':return seekTheater(theater.position+cinema.skip*1000);
  case 'pip':return theaterSend('cinemaPip');
  case 'downloads':return cinemaShowDownloads(button.getAttribute('aria-expanded')!=='true');
  case 'download-refresh':return cinemaRefreshDownloads();
  case 'download-open':
   try{await theaterRequest('animeDownloadOpen',key?{id:Number(key)}:{});}
   catch(err){toast(err.message);}return;
  case 'download':{
   button.disabled=true;
   try{
    await theaterRequest('animeDownload',{id:theater.active.id,title:theater.active.title,wifi:cinema.wifi});
    if(button.isConnected)cinemaShowDownloads(true);
    else toast('已加入放映室的“我的下载”。');
   }catch(err){toast(err.message);}
   finally{button.disabled=false;}return;
  }
  case 'import':{
   const token=theater.token;
   try{
    const result=await theaterRequest('pick',{kind:'comments'});
    if(result.cancelled||token!==theater.token)return;
    const rows=cinemaParseComments(result.text);
    if(!rows.length)throw Error();
    c.comments=rows;c.next=0;c.last=-1;cinema.comments=true;cinemaPersist();
    $('#cinema-danmaku')?.replaceChildren();
    toast('已载入 '+rows.length+' 条弹幕');if(c.pane==='options')cinemaRefreshSettings();
   }catch{toast('请使用有效的弹幕 XML 或 JSON 文件。');}
   return;
  }
  case 'clear':return confirmDialog('清空最近观看？','仅清除放映室中的最近观看列表，单集进度和追番保留。',()=>{lastDirectory=null;anime.history=[];animeStore('recent',[]);toast('已清空最近观看。');});
  case 'reset':return confirmDialog('恢复默认设置？','保留追番、片源、历史记录和弹幕屏蔽词。',()=>{
   Object.assign(cinema,cinemaDefaults,{blocked:cinema.blocked});
   Object.assign(theater,{rate:1,fit:'contain',opening:0,ending:0,autoNext:true});
   Object.assign(c,{volume:1,brightness:-1,logs:[]});cinemaPersist();saveTheaterSettings();
   if(cinemaActive()){cinemaRate(1);renderTheater();}else animeRender();
  });
 }
});
document.addEventListener('keydown',e=>{
 if(e.code==='Escape'&&cinemaActive()&&cinemaDismissQuick()){e.preventDefault();return;}
 if(!cinemaActive()||!cinema.keyboard||e.target.closest('input,select,textarea,[contenteditable]')||e.code==='Space'&&e.target.closest('button')||$('#modal').open||e.altKey||e.ctrlKey||e.metaKey)return;
 if(!['ArrowLeft','ArrowRight','Space','KeyF','KeyN'].includes(e.code))return;
 e.preventDefault();
 if(e.repeat){if(e.code==='ArrowRight'&&!cinemaState.holding)cinemaBoost();return;}
 cinemaReveal();
 if(e.code==='Space')toggleTheater();
 if(e.code==='KeyF')toggleTheaterFullscreen();
 if(e.code==='KeyN')advanceTheaterEpisode();
 if(e.code==='ArrowRight')cinemaState.arrow=true;
 if(e.code==='ArrowLeft')seekTheater(theater.position-cinema.step*1000);
});
document.addEventListener('keyup',e=>{
 if(e.code!=='ArrowRight'||!cinemaState.arrow||!cinemaActive()||!cinema.keyboard||e.target.closest('input,select,textarea')||$('#modal').open)return;
 cinemaState.arrow=false;
 if(!cinemaState.holding)seekTheater(theater.position+cinema.step*1000);
 cinemaRelease();
});
window.addEventListener('blur',cinemaRelease);
window.cinemaPipChanged=on=>{
 theater.pip=on;
 document.body.classList.toggle('c-pip',on&&cinemaActive());
 if(cinemaActive())requestAnimationFrame(layoutTheater);
};
