'use strict';

function cassetteArt(){
 return '<span class="cassette-art" aria-hidden="true"><i class="cassette-label"></i><i class="reels"><b></b><b></b></i><i class="cassette-foot"></i></span>';
}

const roomViews={
 theater:[['sources','在线片源','search'],['screen','放映','play'],['library','片库','tape'],['import','本地文件','plus']],
 record:[['library','曲库','star'],['player','正在播放','play'],['practice','我的歌单','tape'],['online','在线音源','search']],
 music:[['playing','正在听','play'],['shelf','磁带架','tape'],['saved','收藏句','star'],['import','导入','plus']],
 games:[['overview','总览','home'],['library','游戏库','gamepad'],['trophies','成就','star'],['accounts','账号与同步','settings']]
};
let musicView='playing',gameView='overview';
function syncRoomNavigation(){
 const dock=document.querySelector('.glass-dock');
 const section=document.body.dataset.section;
 let menu=dock.querySelector('.room-nav');
 if(!menu){
  menu=document.createElement('nav');
  menu.className='room-nav';
  menu.innerHTML='<span class="room-lens" aria-hidden="true"></span>';
  dock.prepend(menu);
 }
 const group=route==='theater'?'theater':route==='music'?'record':section;
 const views=group==='record'&&!recordCanOnline()?roomViews.record.filter(([id])=>id!=='online'):roomViews[group];
 const active=group==='theater'?theater.tab:group==='record'?({play:'player',lyrics:'player',focus:'player',practicePlay:'practice'}[recordRoom.mode]||recordRoom.mode):group==='games'?gameView:musicView;
 menu.hidden=!views;
 if(!views)return;
 menu.style.setProperty("--active-room",views.findIndex(([id])=>id===active));
 menu.style.setProperty("--room-count",views.length);
 if(menu.dataset.section!==group||menu.querySelectorAll('button').length!==views.length){
  menu.dataset.section=group;
  menu.setAttribute('aria-label',group==='theater'?'放映室侧栏':section==='music'?'音乐导航':'游戏导航');
  menu.querySelectorAll('button').forEach(button=>button.remove());
  menu.insertAdjacentHTML('beforeend',views.map(([id,label,glyph])=>`<button type="button" data-room-view="${id}" ${group==='record'?`data-record-action="${id}"`:''}>${icon(glyph,21)}<span>${label}</span></button>`).join(''));
 }
 menu.querySelector('.room-lens').hidden=!views.some(([id])=>id===active);
 for(const button of menu.querySelectorAll('button')){
  if(group==='theater'){
   const importing=button.dataset.roomView==='import';
   button.dataset.theaterAction=importing?'pick':'tab';
   button.dataset.value=importing?'video':button.dataset.roomView;
  }
  if(button.dataset.roomView===active)button.setAttribute('aria-current','page');
  else button.removeAttribute('aria-current');
 }
}
document.addEventListener('click',event=>{
 const choice=event.target.closest('[data-room-view]');
 if(choice){
  if(route==='theater'||route==='music')return;
  else if(route==='games'){gameView=choice.dataset.roomView;window.drawGames?.();}
  else if(route===personalRoute){
   musicView=choice.dataset.roomView;
   if(personalSession?.playing)personalSession.mini=true;
   if(musicView==='playing'&&!personalSession&&personalItems?.length&&!personalItems[0].needsAudio)openPersonalPlayer(personalItems[0]);
   else renderPersonalListening();
  }
  syncRoomNavigation();musicMini();window.scrollTo(0,0);
 }
});
function materialHue(value){
 let hash=0;
 for(const char of String(value))hash=(hash*31+char.codePointAt(0))|0;
 return Math.abs(hash)%360;
}
