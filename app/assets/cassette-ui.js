'use strict';

function cassetteArt(){
 return '<span class="cassette-art" aria-hidden="true"><i class="cassette-label"></i><i class="reels"><b></b><b></b></i><i class="cassette-foot"></i></span>';
}

const roomViews={
 theater:[['sources','在线片源','search'],['screen','放映','play'],['library','片库','tape'],['import','导入视频','plus']],
 record:[['online','在线音源','search'],['practice','我的歌单','tape'],['player','正在播放','play'],['library','曲库','star']],
 music:[['playing','正在听','play'],['shelf','磁带架','tape'],['saved','收藏句','star'],['import','导入','plus']],
 games:[['overview','总览','home'],['library','游戏库','gamepad'],['trophies','成就','star'],['accounts','账号与同步','settings']]
};
let musicView='playing',gameView='overview';
function syncRoomNavigation(){
 const dock=document.querySelector('.glass-dock');
 const section=document.body.dataset.section;
 let menu=dock.querySelector('.room-nav');
 if(!menu){menu=document.createElement('nav');menu.className='room-nav';dock.prepend(menu);}
 const group=route==='theater'?'theater':route==='music'?'record':section;
 const views=roomViews[group],active=group==='theater'?theater.tab:group==='record'?({play:'player',practicePlay:'practice'}[recordRoom.mode]||recordRoom.mode):group==='games'?gameView:musicView;
 menu.hidden=!views;
 if(!views)return;
 menu.style.setProperty("--active-room",views.findIndex(([id])=>id===active));
 menu.style.setProperty("--room-count",views.length);
 if(menu.dataset.section!==group){
  menu.dataset.section=group;
  menu.setAttribute('aria-label',group==='theater'?'放映室侧栏':section==='music'?'音乐导航':'游戏导航');
  menu.innerHTML=views.map(([id,label,glyph])=>`<button data-room-view="${id}">${icon(glyph,21)}<span>${label}</span></button>`).join('');
 }
 for(const button of menu.children){
  if(button.dataset.roomView===active)button.setAttribute('aria-current','page');
  else button.removeAttribute('aria-current');
 }
}
document.addEventListener('click',event=>{
 const choice=event.target.closest('[data-room-view]');
 if(choice){
  if(route==='theater'){
   const id=choice.dataset.roomView;
   if(id==='import')return pickTheaterFile('video');
   showTheaterTab(id);
  }else if(route==='music'){
   document.querySelector('.record-top-actions [data-record-action="'+choice.dataset.roomView+'"]')?.click();
  }else if(route==='games'){gameView=choice.dataset.roomView;window.drawGames?.();}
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
