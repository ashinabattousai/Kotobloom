'use strict';

// KazumiRules is declarative. Never execute downloaded rule code or mount remote HTML.
const animeRaw='https://raw.githubusercontent.com/Predidit/KazumiRules/main/';
function animeRead(key,fallback){
 try{return JSON.parse(localStorage.getItem('theater.'+key))??fallback;}catch{return fallback;}
}
function animeStore(key,value){
 try{localStorage.setItem('theater.'+key,JSON.stringify(value));}catch{toast('本机存储空间不足。');}
}
const anime={
 rules:[],index:[],enabled:animeRead('enabled',[]),history:animeRead('recent',[]),
 days:animeRead('days',[]),day:(new Date().getDay()+6)%7,view:cinema.start,favorites:animeRead('favorites',[]),scope:'',query:'',
 results:[],pending:0,serial:0,detail:null,roads:[],road:0,loading:false,notice:'',current:null
};

function animePath(data,path){
 return String(path||'').replace(/^\$\.?/,'').replace(/\[\*\]/g,'').replace(/\[(\d+)\]/g,'.$1')
  .split('.').filter(Boolean).reduce((o,k)=>Object.hasOwn(o??{},k)?o[k]:undefined,data);
}
function animeTemplate(text,params,encode=false){
 return String(text).replace(/@(keyword|source|episodeNumber|roadNumber|episodeUrl)\b/g,
  (_,key)=>encode?encodeURIComponent(params[key]??''):String(params[key]??''));
}
function animeUrl(text,base){
 try{const u=new URL(text,base);return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}
}
function animeApiUrl(request,params){
 const u=new URL(animeTemplate(request.url,params,true));
 for(const [k,v] of Object.entries(request.query||{}))u.searchParams.set(k,animeTemplate(v,params));
 return u.href;
}
function animeXPath(node,path){
 const doc=node.ownerDocument||node;
 const xpath=node===doc?path:path.split('|').map(x=>x.trim().replace(/^\/\//,'.//')).join(' | ');
 const rows=doc.evaluate(xpath,node,null,XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,null);
 return Array.from({length:Math.min(rows.snapshotLength,3000)},(_,i)=>rows.snapshotItem(i));
}
function animeParseHtml(r,html,search){
 const doc=new DOMParser().parseFromString(html,'text/html');
 const groups=animeXPath(doc,search?r.searchList:r.chapterRoads);
 const label=el=>(el?.textContent?.trim()||el?.getAttribute?.('title')||'').replace(/\s+/g,' ').slice(0,150);
 if(search)return groups.map(el=>{
  const link=animeXPath(el,r.searchResult)[0];
  const title=label(animeXPath(el,r.searchName)[0])||label(link);
  const href=link?.getAttribute('href');
  return {title,source:href&&animeUrl(href,r.baseURL)};
 }).filter(row=>row.title&&row.source);
 return groups.map((el,i)=>{
  const episodes=animeXPath(el,r.chapterResult).map(link=>{
   const href=link.getAttribute('href');
   return {label:label(link),url:href&&animeUrl(href,r.baseURL),direct:false};
  }).filter(ep=>ep.url&&ep.label);
  return {name:'线路 '+(i+1),episodes};
 }).filter(road=>road.episodes.length);
}
function animeParseApi(r,data,search,source){
 if(search){
  const cfg=r.searchApiConfig;
  return (animePath(data,cfg.listPath)||[]).map(row=>{
   const id=animePath(row,cfg.sourcePath);
   const title=String(animePath(row,cfg.namePath)||row.name||'').trim().slice(0,150);
   const ref=id==null?'':cfg.sourceTemplate?animeTemplate(cfg.sourceTemplate,{source:id},true):String(id);
   return {title,source:ref};
  }).filter(row=>row.title&&row.source);
 }
 const cfg=r.chapterApiConfig;
 function episode(label,raw,i,j){
  const media=String(raw||'').trim();
  const direct=/^https:\/\/[^?#]+\.(mp4|m3u8|m4v|webm)([?#]|$)/i.test(media);
  const params={source,roadNumber:i+1,episodeNumber:j+1,episodeUrl:media};
  const url=direct?media:cfg.episodePage?animeApiUrl(cfg.episodePage,params):media;
  return {label:String(label||j+1).slice(0,70),url:/^https:\/\//i.test(url)?url:'',direct};
 }
 if(cfg.format==='nested'){
  const roads=cfg.roadsPath?animePath(data,cfg.roadsPath):[data];
  return (roads||[]).map((row,i)=>({name:cfg.roadNamePath?animePath(row,cfg.roadNamePath):'线路 '+(i+1),
   episodes:(animePath(row,cfg.episodesPath)||[]).map((ep,j)=>episode(animePath(ep,cfg.episodeNamePath),animePath(ep,cfg.episodeUrlPath),i,j)).filter(ep=>ep.url)
  })).filter(road=>road.episodes.length);
 }
 const names=String(animePath(data,cfg.roadNamesPath)||'').split(cfg.roadSeparator);
 return String(animePath(data,cfg.roadEpisodesPath)||'').split(cfg.roadSeparator).map((road,i)=>({
  name:names[i]||'线路 '+(i+1),
  episodes:road.split(cfg.episodeSeparator).filter(Boolean).map((entry,j)=>{
   const at=entry.indexOf(cfg.fieldSeparator);
   return episode(at<0?j+1:entry.slice(0,at),at<0?entry:entry.slice(at+cfg.fieldSeparator.length),i,j);
  }).filter(ep=>ep.url)
 })).filter(road=>road.episodes.length);
}

async function animeQuery(r,keyword,source){
 const search=source==null;
 const api=(search?r.searchMode:r.chapterMode)==='api';
 const cfg=search?r.searchApiConfig:r.chapterApiConfig;
 const params={source,keyword};
 let body='',url;
 if(api){
  url=animeApiUrl(cfg.request,params);
  if(cfg.request.method==='POST')body=JSON.stringify(cfg.request.body,(_,v)=>typeof v==='string'?animeTemplate(v,params):v);
 }else{
  url=search?animeTemplate(r.searchURL,params,true):animeUrl(source,r.baseURL);
 }
 const {text}=await theaterRequest('animeFetch',{name:r.name,url,body,directory:!search});
 if(!text)throw Error('站点未返回内容');
 if(!api&&/captcha-form|cf-challenge|cf-chl-|<title>Just a moment/i.test(text))throw Error('站点要求验证，请换源');
 try{return api?animeParseApi(r,JSON.parse(text),search,source):animeParseHtml(r,text,search);}
 catch{throw Error('片源格式已变化，请更新规则');}
}

function animeRender(){
 if(route==='theater'&&theater.tab==='sources')renderTheaterSources();
}
async function animeSearch(query){
 query=query.trim().slice(0,100);
 if(!query||!anime.initialized)return;
 const serial=++anime.serial;
 window.scrollTo({top:0,behavior:'instant'});
 const names=anime.scope?[anime.scope]:anime.enabled;
 const rules=names.map(name=>anime.rules.find(r=>r.name===name)).filter(Boolean);
 Object.assign(anime,{view:'results',detail:null,query,results:[],pending:rules.length,notice:rules.length?'':'请先到「全部设置 → 源设置」启用片源。'});
 animeRender();
 // Leave a network slot free for the selected series. Stop dispatching
 // provider searches as soon as the user leaves these results.
 let cursor=0;
 async function searchOne(rule){
  const row={rule,items:[],error:''};
  try{row.items=(await animeQuery(rule,query)).slice(0,40);}
  catch(e){row.error=e.message;}
  if(serial!==anime.serial)return;
  anime.results.push(row);anime.pending--;
  if(anime.view==='results'&&route==='theater'){
   const list=document.getElementById('anime-results');
   if(list)list.innerHTML=animeResults();
  }
 }
 await Promise.all(Array.from({length:Math.min(rules.length,4)},async()=>{
  while(serial===anime.serial&&cursor<rules.length)await searchOne(rules[cursor++]);
 }));
}
// Keep one successful directory in memory for quick resumes. Explicit detail
// requests always refresh, and a replaced rule cannot match by identity.
let lastDirectory;
async function animeDetail(detail,resume){
 const serial=++anime.serial;
 window.scrollTo({top:0,behavior:'instant'});
 Object.assign(anime,{detail,view:'detail',notice:'',fetching:serial,roads:[],road:0,pending:0});
 animeRender();
 try{
  const rule=anime.rules.find(r=>r.name===detail.name);
  if(!rule||!anime.enabled.includes(detail.name))throw Error('请在「全部设置 → 源设置」启用 '+detail.name+'。');
  const recent=resume&&!cinema.privateMode&&lastDirectory?.rule===rule&&
    lastDirectory.source===detail.source&&performance.now()-lastDirectory.time<180000;
  const roads=recent?lastDirectory.roads:await animeQuery(rule,null,detail.source);
  if(serial!==anime.serial)return;
  if(!roads.length)throw Error('没有可用分集，请更新规则或换源。');
  if(!recent&&!cinema.privateMode)lastDirectory={rule,source:detail.source,roads,time:performance.now()};
  const chosen=roads.findIndex(r=>r.name===resume?.road);
  anime.road=chosen>=0?chosen:Math.max(0,roads.findIndex(r=>r.episodes[0]?.direct));
  anime.roads=roads;anime.notice='';
  if(resume&&chosen>=0){
   const i=roads[chosen].episodes.findIndex(ep=>ep.label===resume.label);
   if(i>=0){anime.fetching=0;await animePlay(i);}
  }
 }catch(e){if(serial===anime.serial)anime.notice=e.message;}
 if(serial===anime.serial){anime.fetching=0;animeRender();}
}
async function animePlay(index,session=null){
 const {detail,roads,road}=session||anime;
 const line=roads[road],ep=line?.episodes[index];
 if(!ep)return;
 const serial=++anime.serial;
 try{
  const key=JSON.stringify([detail.source,line.name,ep.label,index]);
  const {id}=await theaterRequest('animePrepare',{name:detail.name,key,url:ep.url,direct:ep.direct});
  if(serial!==anime.serial||route!=='theater'||!['sources','screen'].includes(theater.tab))return;
  const record={id,title:detail.title+' · '+ep.label,kind:'anime',detail,road:line.name,label:ep.label};
  anime.current={detail,roads,road,index,id};
  Object.assign(anime,{detail,roads,road,view:'detail',notice:''});
  if(cinema.autoFull&&theater.tab!=='screen')theater.fullscreen=true;
  await openTheaterItem(record);
 }catch(e){if(serial===anime.serial){lastDirectory=null;animeRender();toast(e.message);}}
}
function hasNextAnimeEpisode(){
 const c=anime.current;
 return !!(c&&theater.active?.id===c.id&&c.roads[c.road].episodes[c.index+1]);
}
function playNextAnimeEpisode(){
 if(hasNextAnimeEpisode())return animePlay(anime.current.index+1,anime.current);
}
function onAnimeProgress(record,position,duration){
 if(cinema.privateMode||!record?.detail||!(duration>0))return;
 const row={...record,position,duration};
 anime.history=[row,...anime.history.filter(h=>h.detail.source!==row.detail.source||h.detail.name!==row.detail.name)].slice(0,16);
 animeStore('recent',anime.history);
}
function backAnimeSources(){
 if(anime.view==='home')return false;
 anime.serial++;anime.pending=0;anime.notice='';
 anime.view=anime.view==='detail'&&anime.results.length?'results':'home';
 if(anime.view==='home')anime.query='';
 animeRender();return true;
}

function animeButton(action,label,value='',selected=false){
 const glyph=({downloads:'download',refresh:'refresh',install:'download',enable:selected?'check':'plus',history:'history',favorites:'star',home:'calendar'})[action];
 return `<button type="button" data-anime="${action}" data-value="${esc(String(value))}" ${selected?'aria-pressed="true"':''}>${glyph?cinemaIcon(glyph,17):""}${esc(String(label))}</button>`;
}
function animeResults(){
 const hit=anime.results.filter(g=>g.items.length);
 const misses=anime.results.filter(g=>!g.items.length);
 return `<div class="an-heading" role="status"><h2>${esc(anime.query)}</h2>
 <small>${hit.length} 个片源有结果${anime.pending?' · 还在搜索 '+anime.pending+' 个':''}</small></div>
 ${hit.map(g=>`<section class="an-group"><h3>${esc(g.rule.name)}</h3><div class="an-list">${g.items.map((row,i)=>
 animeButton('detail',row.title,anime.results.indexOf(g)+':'+i)).join('')}</div></section>`).join('')}
 ${misses.length?`<details class="an-misses" ${!hit.length&&!anime.pending?'open':''}><summary>${misses.length} 个片源没有结果</summary>
 ${misses.map(g=>`<p>${esc(g.rule.name)} · ${esc(g.error||'未找到匹配的番剧')}</p>`).join('')}</details>`:''}`;
}
function animeSchedule(){
 const day=anime.days[anime.day]||[],today=(new Date().getDay()+6)%7;
 const indices=day.map((_,i)=>i);
 if(cinema.sort==='score')indices.sort((a,b)=>(day[b].score||0)-(day[a].score||0));
 if(cinema.sort==='name')indices.sort((a,b)=>day[a].title.localeCompare(day[b].title,'zh'));
 return `<div class="an-heading"><h2>新番时间表</h2><button data-anime="calendar" aria-label="刷新排期">${cinemaIcon("refresh",17)}${!anime.calendarLoading?'刷新':'更新中'}</button></div>
 <div class="an-week">${[...'一二三四五六日'].map((d,i)=>animeButton('day',i===today?'今天':'周'+d,i,i===anime.day)).join('')}</div>
 <div class="an-posters" data-density="${cinema.density}">${indices.map(i=>{
  const item=day[i],fav=anime.favorites.some(x=>x.title===item.title);
  return `<article><button type="button" data-anime="title" data-value="${i}">
  <span class="an-art">${esc(item.title.slice(0,1))}${item.cover?`<img loading="lazy" decoding="async" alt="" referrerpolicy="no-referrer" src="${esc(item.cover)}">`:''}
  ${cinema.score&&item.score>0?`<b>★ ${Number(item.score).toFixed(1)}</b>`:''}</span>
  <strong>${esc(item.title)}</strong></button>
  <button class="an-star" aria-label="${fav?'取消追番':'追番'} ${esc(item.title)}" aria-pressed="${fav}" data-anime="follow" data-value="${i}">${fav?'♥':'♡'}</button></article>`;
 }).join('')}</div>
 ${day.length?'':`<div class="an-note">${anime.calendarLoading?'正在获取新番时间表…':'今天暂无排期，可直接搜索番名。'}</div>`}`;
}
async function animeCalendar(){
 if(anime.calendarLoading||!theaterNative())return;
 anime.calendarLoading=true;
 try{
  const data=await theaterRequest('animeCalendar');
  const days=Array.from({length:7},()=>[]);
  for(const day of data.days){
   days[day.weekday.id-1]=day.items.filter(row=>row.type===2).map(row=>{
    const url=(row.images?.common||row.images?.medium||'').replace(/^http:/,'https:');
    return {score:Number(row.rating?.score||0),title:String(row.name_cn||row.name||'未命名'),cover:url.startsWith('https://lain.bgm.tv/pic/cover/')?'/anime-cover'+new URL(url).pathname:''};
   });
  }
  anime.days=days;animeStore('days',days);animeStore('calendarTime',Date.now());
 }catch{ /* Cached days and manual search stay available offline. */ }
 finally{
  anime.calendarLoading=false;
  const section=document.getElementById('anime-calendar');
  if(section)section.innerHTML=animeSchedule();
 }
}
function animeRuleList(){
 const rows=new Map(anime.rules.map(r=>[r.name,r.version]));
 for(const item of anime.index)if(/^[\w-]+$/.test(item.name))rows.set(item.name,item.version);
 return `<div class="an-heading"><h2>放映室片源</h2>${animeButton('refresh',anime.refreshing?'刷新中…':'刷新目录')}</div>
 <p class="sub">已收录 ${anime.rules.length} 个片源 · 已启用 ${anime.rules.filter(rule=>anime.enabled.includes(rule.name)).length} 个</p>
 <div class="an-rule-list">${[...rows].map(([name,version])=>{
  const r=anime.rules.find(row=>row.name===name),on=anime.enabled.includes(name);
  const update=r&&String(version)!==String(r.version);
  return `<div class="an-rule"><div><strong>${esc(name)}</strong><small>${esc(r?new URL(r.baseURL).host:'未下载')} · v${esc(String(r?.version||version))}</small></div>
   ${animeButton('install',anime.installing===name?'下载中…':update?'更新 '+version:r?'重新下载':'下载',name)}
   ${r?animeButton('enable',on?'已启用':'启用',name,on):''}
   <details><summary>规则链接</summary><input aria-label="${esc(name)} 规则下载链接" readonly value="${animeRaw+encodeURIComponent(name)}.json"></details></div>`;
 }).join('')}</div><details><summary>目录链接</summary><input aria-label="目录下载链接" readonly value="${animeRaw}index.json"></details>`;
}
function animeEpisodes(){
 const d=anime.detail,selected=anime.roads[anime.road];
 const recent=anime.history.find(h=>h.detail.name===d.name&&h.detail.source===d.source);
 if(anime.fetching===anime.serial)return cinemaIntro(d.title,d.name,'正在获取分集','anime');
 return `<div class="an-heading"><h2>${esc(d.title)}</h2><div class="an-lines">${animeButton('save-show',anime.favorites.some(x=>x.title===d.title)?'已追番':'＋ 追番')}${animeButton('switch','换源')}</div></div>
 <p class="an-note">${esc(d.name)}${selected?' · '+selected.episodes.length+' 集':''}${recent?' · 上次看到 '+esc(recent.label):''}</p>
 <div class="an-lines">${anime.roads.map((row,i)=>animeButton('road',row.name,i,i===anime.road)).join('')}</div>
 <div class="an-episodes">${selected?.episodes.map((ep,i)=>animeButton('play',ep.label,i,selected.name===recent?.road&&ep.label===recent?.label)).join('')||''}</div>`;
}
function animeShelf(favorites=false,limit=100){
 const list=favorites?anime.favorites:anime.history;
 const heading=favorites?'追番':'继续观看';
 const full=limit===100;
 return `<div class="an-heading"><h2>${heading}${favorites&&cinema.stats?' · '+list.length:''}</h2>
 ${full&&list.length?animeButton('edit',anime.edit?'完成':'管理'):!full&&list.length>limit?animeButton(favorites?'favorites':'history','全部'):''}</div>
 <div class="an-recent">${list.slice(0,limit).map((h,i)=>{
  const d=favorites?h:h.detail,art=d.cover||anime.days.flat().find(x=>x.title===d.title)?.cover;
  return `<button data-anime="${full&&anime.edit?'remove':favorites?'favorite':'resume'}" data-value="${i}">
  <span class="an-thumb">${art?`<img loading="lazy" decoding="async" src="${esc(art)}" alt="">`:esc(d.title.slice(0,1))}</span>
  <span><strong>${esc(d.title)}</strong><small>${full&&anime.edit?'移除记录':favorites?esc(d.name||'搜索所有片源'):esc(h.label)+' · '+personalClock(h.position)+' · '+esc(d.name)}</small>
  ${favorites?'':`<progress max="${h.duration}" value="${h.position}"></progress>`}</span><i>${full&&anime.edit?'×':'›'}</i></button>`;
 }).join('')||`<p class="an-note">${favorites?'点海报上的 ♡ 追番。':'播放后可从这里继续观看。'}</p>`}</div>`;
}
function animeHome(){
 return `<div class="an-home"><section id="anime-calendar">${animeSchedule()}</section>
 <aside>${animeShelf(false,3)}${animeShelf(true,4)}</aside></div>`;
}
function toggleAnimeFollow(d){
 const exists=anime.favorites.some(x=>x.title===d.title);
 anime.favorites=exists?anime.favorites.filter(x=>x.title!==d.title):[d,...anime.favorites];
 animeStore('favorites',anime.favorites);toast(exists?'已取消追番':'已加入追番');
}
function loadAnimeRules(){
 if(!anime.loading)anime.loading=theaterRequest('animeRules').then(({rules,index,bundled})=>{
  // An explicitly empty list also means the user chose which sources to use.
  if(!anime.initialized&&animeRead('enabled',null)===null)
   anime.enabled=bundled??rules.map(rule=>rule.name);
  anime.rules=rules;anime.index=index;anime.initialized=true;
 }).finally(()=>anime.loading=null);
 return anime.loading;
}
// Only read the local provider catalog. Network requests begin on entering the room.
window.addEventListener('load',()=>window.requestIdleCallback?.(()=>{
 if(theaterNative()&&!anime.initialized)loadAnimeRules().catch(()=>{});
}));
function renderTheaterSources(){
 const target=document.getElementById('theater-source-panel');
 if(!target)return;
 if(!theaterNative()){target.innerHTML=theater.demo?.shelf()||'<p class="sub">请在 Android 放映室中下载规则和播放番剧。</p>';return;}
 if(!anime.initialized){
  target.innerHTML=cinemaIntro('放映室','','正在读取片源');
  loadAnimeRules().then(animeRender).catch(()=>{
   if(target.isConnected)target.innerHTML='片源读取失败。'+animeButton('retry','重试');
  });
  return;
 }
 if(!anime.checkedCalendar){
  anime.checkedCalendar=true;
  const days=anime.days.flat();
  if(!days.some(i=>i.score!=null)||!days.some(i=>i.cover)||Date.now()-animeRead('calendarTime',0)>21600000)animeCalendar();
 }
 const mode=anime.view;
 const content=mode==='downloads'?cinemaDownloadPanel():mode==='detail'?animeEpisodes():mode==='results'?`<section id="anime-results">${animeResults()}</section>`:
  mode==='settings'?`<section class="an-settings"><div class="an-heading"><h2>放映室设置</h2></div>${cinemaSettings()}</section>`:
  mode==='favorites'||mode==='history'?animeShelf(mode==='favorites'):animeHome();
 target.innerHTML=`<header class="an-toolbar">
 <div role="group" class="c-nav">${animeButton('home','新番','',mode==='home')}${animeButton('favorites','追番','',mode==='favorites')}${animeButton('history','历史','',mode==='history')}</div>
 <form id="anime-search"><input name="q" type="search" aria-label="搜索番剧" maxlength="100" enterkeyhint="search" required placeholder="搜索番剧" value="${esc(anime.query)}">
 <select aria-label="搜索片源" name="scope"><option value="">全部片源 (${anime.enabled.length})</option>${anime.enabled.map(n=>`<option ${n===anime.scope?'selected':''}>${esc(n)}</option>`).join('')}</select>
 <button class="an-go" type="submit" aria-label="搜索">${icon('search',19)}</button></form>
 <div class="an-links">${animeButton('downloads','我的下载','',mode==='downloads')}<button data-anime="settings" aria-label="放映室设置" aria-pressed="${mode==='settings'}">${icon('settings',20)}设置</button></div></header>
 ${mode!=='home'?`<div class="an-return">${animeButton('back',mode==='detail'&&anime.results.length?'‹ 返回结果':'‹ 返回新番')}</div>`:''}
 ${anime.notice?`<p class="an-note" role="status">${esc(anime.notice)}</p>`:''}${content}`;
 if(mode==='downloads')cinemaRefreshDownloads();
 const intro=target.querySelector('.c-intro');
 if(intro)cinemaWatchWait(intro,performance.now());
}
document.addEventListener('submit',e=>{
 if(e.target.id!=='anime-search')return;
 e.preventDefault();anime.scope=e.target.elements.scope.value;
 animeSearch(e.target.elements.q.value);
});
document.addEventListener('input',e=>{
 if(e.target.form?.id==='anime-search'&&e.target.name==='q')anime.query=e.target.value;
});
document.addEventListener('change',e=>{
 if(e.target.form?.id==='anime-search'&&e.target.name==='scope')anime.scope=e.target.value;
});
document.addEventListener('error',e=>{
 if(e.target.matches?.('.an-art img,.an-thumb img'))e.target.remove();
},true);
document.addEventListener('click',async e=>{
 if(route!=='theater'||theater.tab!=='sources')return;
 const btn=e.target.closest('button[data-anime]');
 if(!btn)return;
 const {anime:action,value:v}=btn.dataset,i=Number(v);
 switch(action){
  case 'home':case 'favorites':case 'history':case 'settings':case 'downloads':
   anime.view=action;anime.edit=false;anime.query='';anime.notice='';anime.serial++;window.scrollTo(0,0);break;
  case 'retry':break;
  case 'follow':toggleAnimeFollow(anime.days[anime.day][i]);break;
  case 'save-show':toggleAnimeFollow(anime.detail);break;
  case 'favorite':{const d=anime.favorites[i];anime.query=d.title;anime.results=[];return d.source?animeDetail(d):animeSearch(d.title);}
  case 'day':anime.day=i;break;
  case 'calendar':animeCalendar();break;
  case 'title':return animeSearch(anime.days[anime.day][i].title);
  case 'back':return backAnimeSources();
  case 'detail':{
   const [g,n]=v.split(':'),row=anime.results[g];
   return animeDetail({...row.items[n],name:row.rule.name});
  }
  case 'switch':anime.scope='';return animeSearch(anime.query.trim()||anime.detail.title);
  case 'road':anime.road=i;break;
  case 'play':btn.disabled=true;await animePlay(i);btn.disabled=false;return;
  case 'resume':anime.results=[];anime.query=anime.history[i].detail.title;return animeDetail(anime.history[i].detail,anime.history[i]);
  case 'edit':anime.edit=!anime.edit;break;
  case 'remove':if(anime.view==='favorites'){anime.favorites.splice(i,1);animeStore('favorites',anime.favorites);break;}anime.history.splice(i,1);animeStore('recent',anime.history);break;
 }
 animeRender();
});

async function mountAnimeRules(target){
 target.classList.add('an-rules');
 if(!theaterNative()){target.textContent='请在 Android 中管理放映室片源。';return;}
 const paint=()=>{
  const active=target.isConnected?target:document.querySelector('.an-rules');
  if(!active)return;
  active.innerHTML=(anime.ruleNotice?`<p role="status">${esc(anime.ruleNotice)}</p>`:'')+animeRuleList();
 };
 target.onclick=async e=>{
  if(e.target.matches('input[readonly]')){e.target.select();return;}
  const btn=e.target.closest('button[data-anime]');
  if(!btn)return;
  const {anime:action,value:v}=btn.dataset;
  switch(action){
  case 'retry':return mountAnimeRules(target);
  case 'refresh':
   if(anime.refreshing)return;
   anime.refreshing=true;paint();
   try{anime.index=(await theaterRequest('animeIndex')).index;anime.ruleNotice='已获取 '+anime.index.length+' 条在线规则。';}
   catch{anime.ruleNotice='目录暂时无法连接，仍可使用已保存的规则。';}
   finally{anime.refreshing=false;}break;
  case 'install':
   if(anime.installing)return;
   anime.installing=v;paint();
   try{
    const {rule}=await theaterRequest('animeInstall',{name:v});
    anime.rules=[...anime.rules.filter(r=>r.name!==v),rule];
    anime.ruleNotice=v+' 已下载。'+(anime.enabled.includes(v)?'':'点击启用即可搜索。');
   }catch(e){anime.ruleNotice='下载失败，原规则仍可用。'+e.message;}
   finally{anime.installing='';}break;
  case 'enable':
   anime.enabled=anime.enabled.includes(v)?anime.enabled.filter(n=>n!==v):[...anime.enabled,v];
   if(!anime.enabled.includes(anime.scope))anime.scope='';
   animeStore('enabled',anime.enabled);anime.ruleNotice='';break;
  default:return;
  }
  paint();
 };
 if(!anime.initialized){
  target.textContent='正在读取片源…';
  try{await loadAnimeRules();}
  catch{target.innerHTML='片源读取失败。'+animeButton('retry','重试');return;}
 }
 paint();
}
