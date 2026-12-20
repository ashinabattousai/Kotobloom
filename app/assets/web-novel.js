'use strict';

let webMode=false,webSources,webLoading;
const webPreferences={disabled:[]};
try{
 webMode=localStorage.getItem('kotobloom.channel')==='web';
 Object.assign(webPreferences,JSON.parse(localStorage.getItem('kotobloom.webprefs')||'{}'));
}catch{}
function saveWebPreferences(){
 try{localStorage.setItem('kotobloom.webprefs',JSON.stringify(webPreferences))}catch{}
}
function webCatalog(){
 if(webSources)return Promise.resolve(webSources);
 if(!webLoading)webLoading=novelRequest('webCatalog',{},10000).then(data=>webSources=data.items||[]).finally(()=>webLoading=null);
 return webLoading;
}
function channelPicker(){
 return `<div class="novel-channel" role="group" aria-label="小说频道">
  <button data-channel="light" aria-pressed="${!webMode}">轻小说</button>
  <button data-channel="web" aria-pressed="${webMode}">网文</button>
 </div>`;
}
function switchChannel(next){
 if(webMode===next)return;
 resetShelfQuery();cancelBookSelection();
 sourceRoom.revision++;sourceRoom.view=null;sourceRoom.error='';sourceRoom.busy=false;
 archiveSelection.shelf=next?archiveSelection.web||'':archiveSelection.light||'';
 webMode=next;webGenre='';shelfStatus='';shelfSort='recent';
 try{localStorage.setItem('kotobloom.channel',next?'web':'light')}catch{}
 renderBooks();scrollTo(0,0);
}
const webPicks=[
 ["第四嫌疑人", "推理的栗子", "悬疑", "#224c4b", "#94beb0", "#fbefd4", "1015724947"],
 ["西游记", "吴承恩", "古典", "#2d374e", "#8993ad", "#f1e1bd", "b7-51155"],
 ["神异集", "短篇练习生", "短篇", "#293e51", "#97a9b5", "#f1eedb", "1025729016"],
 ["愁不知", "推理路上", "短篇", "#743e36", "#cd8867", "#ffe7bb", "1021934171"],
 ["我的战舰能升级", "科幻扑街", "科幻", "#473846", "#b995a1", "#ffecce", "1045015408"],
 ["神秘埃及黄金之谜", "推理岛", "悬疑", "#17464f", "#74aaaf", "#e3efd6", "1040873087"],
 ["山市中人之前篇", "短篇练习生", "科幻", "#343947", "#808c97", "#ffdaa3", "1026313287"],
 ["临界频率：电网脉搏", "巡洋舰科幻", "科幻", "#652e33", "#b87363", "#ffdbc2", "1050697638"],
 ["无人之地：孤独与自我的对抗", "科幻石头", "短篇", "#2b435c", "#7398ab", "#edf3ed", "1046493763"],
 ["新名侦探高坚果：凶案密码", "推理岛", "悬疑", "#2d345c", "#777db0", "#e9dcff", "1040120786"],
 ["李道灵之不人道", "短篇练习生", "短篇", "#454c38", "#abb18d", "#fff7da", "1032732189"],
 ["李道灵之彗星撞地球", "短篇练习生", "短篇", "#504435", "#bd9b77", "#ffecb8", "1032741188"],
 ["山市中人之2046年", "短篇练习生", "科幻", "#305051", "#91b4ab", "#ffe5a6", "1026582594"]
];
function webSourceFits(source,bid){return (source.adapter==='legado-b7')===bid.startsWith('b7-');}
function webCanSearch(source){return (source.mobileQidian||source.adapter==='legado-b7')&&!webPreferences.disabled.includes(source.id);}
async function loadWebResults(session,more=false){
 const valid=()=>webMode&&session===shelfSession&&route==='books'&&bookShelfTab!=='sources';
 if(!valid())return;
 session.pending=true;
 try{
  if(!more){
   const sources=(await webCatalog()).filter(webCanSearch);
   if(!valid())return;
   if(!sources.length)return;
   session.active=true;
   const items=webPicks.map(([title,author,genre,ink,mist,paper,bid])=>({title,author,bid,source:sources.find(s=>webSourceFits(s,bid))}))
     .filter(item=>item.source&&shelfMatches(item,session.query));
   const live=Promise.all(sources.map(source=>novelRequest('webSearch',{id:source.id,query:session.query},12000)
    .then(response=>webResults(source,response)).catch(()=>{session.errors++;return [];})));
   const push=async hit=>{
    if(await webCheck(hit)&&valid()){
     session.rows.push({source:hit.source,items:[hit]});
     refreshOnlineShelf();
    }
   };
   session.push=push;
   if(items.length)await push(items.shift());
   const groups=await live;
   const matches=[];
   for(let i=0;groups.some(g=>i<g.length);i++)for(const group of groups)if(group[i])matches.push(group[i]);
   matches.sort((a,b)=>Number(shelfKey(b.title)===shelfKey(session.query))-Number(shelfKey(a.title)===shelfKey(session.query)));
   if(!valid())return;
   const seen=new Set(session.rows.flatMap(row=>row.items.map(item=>item.bid)));
   session.more=[...items,...matches].filter(item=>{
    if(seen.has(item.bid)||webRejected.has(item.bid))return false;
    seen.add(item.bid);return true;
   });
  }
  const jobs=session.more.splice(0,6);
  async function run(){while(valid()&&jobs.length)await session.push(jobs.shift());}
  await Promise.all([run(),run()]);
 }catch{session.errors++;}
 finally{session.pending=false;if(valid())refreshOnlineShelf();}
}
function renderWebSources(){
 $('#main').innerHTML=`<div class="reading-library reading-sources web-sources"><header class="archive-header">
 <button class="archive-icon" data-action="book-shelf-tab" data-value="shelf" aria-label="返回书架">${icon('back',21)}</button><h1>网文书源</h1></header>
 <section id="web-source-body" class="source-body">正在读取书源…</section>${bookArchiveDock()}</div>`;
 const body=$('#web-source-body');
 webCatalog().then(sources=>{
  if(!body.isConnected)return;
  body.innerHTML=`<div class="web-section"><strong>来自「阅读」</strong><small>仅显示全本开放的作品</small></div>
   ${sources.map(s=>`<label class="web-source"><span><b>${esc(s.name)}</b><small>${esc(s.base.replace(/^https:\/\//,'').replace(/\/$/,''))}</small></span>
   <input type="checkbox" data-web-source="${esc(s.id)}" ${webCanSearch(s)?'checked':''}></label>`).join('')}`;
 }).catch(()=>{body.textContent='网文书源清单暂时不可用。'});
}
document.addEventListener('change',e=>{
 const id=e.target.dataset.webSource;if(!id)return;
 webPreferences.disabled=webPreferences.disabled.filter(v=>v!==id);
 if(!e.target.checked)webPreferences.disabled.push(id);
 saveWebPreferences();renderWebSources();
});
document.addEventListener('click',e=>{
 const button=e.target.closest('button');if(!button||route!=='books')return;
 const {channel,webPick}=button.dataset;
 if(channel){
  archiveSelection[webMode?'web':'light']=archiveSelection.shelf;
  return switchChannel(channel==='web');
 }
 if(webMode&&button.hasAttribute('data-genre')){
  webGenre=button.dataset.genre;
  refreshOnlineShelf();
  return;
 }
 if(webMode&&webPick){
  $('#book-shelf-search').value=shelfSearch=webPick;
  requestShelfSearch();scrollTo(0,0);
 }
});
function webSearchStatus(session,count){
 if(session.pending)return '<p role="status" class="sub">正在核对全书目录和正文…</p>';
 if(count)return '';
 if(!session.active)return '<p class="sub">暂无可用的网文书源。</p>';
 return '<p class="sub" role="status">暂未找到可完整阅读的作品。</p>';
}
