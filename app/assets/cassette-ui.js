'use strict';

function cassetteArt(){
 return '<span class="cassette-art" aria-hidden="true"><i class="cassette-label"></i><i class="reels"><b></b><b></b></i><i class="cassette-foot"></i></span>';
}

const roomViews={
 music:[['playing','正在听','play'],['shelf','磁带架','tape'],['saved','收藏句','star'],['import','导入','plus']],
 games:[['overview','总览','home'],['library','游戏库','gamepad'],['trophies','成就','star'],['accounts','账号与同步','settings']]
};
let musicView='playing',gameView='overview';
function syncRoomNavigation(){
 const dock=document.querySelector('.glass-dock');
 const section=document.body.dataset.section;
 let menu=dock.querySelector('.room-nav');
 if(!menu){menu=document.createElement('nav');menu.className='room-nav';dock.prepend(menu);}
 const views=route==='music'?null:roomViews[section],active=section==='games'?gameView:musicView;
 menu.hidden=!views;
 if(!views)return;
 menu.style.setProperty("--active-room",views.findIndex(([id])=>id===active));
 if(menu.dataset.section!==section){
  menu.dataset.section=section;
  menu.setAttribute('aria-label',section==='music'?'音乐导航':'游戏导航');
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
  if(route==='games'){gameView=choice.dataset.roomView;drawGames();}
  else if(route===personalRoute){
   musicView=choice.dataset.roomView;
   if(personalSession?.playing)personalSession.mini=true;
   if(musicView==='playing'&&!personalSession&&personalItems?.length&&!personalItems[0].needsAudio)openPersonalPlayer(personalItems[0]);
   else renderPersonalListening();
  }
  syncRoomNavigation();musicMini();window.scrollTo(0,0);
 }
 const sheet=document.querySelector('.quick-tools');
 if(sheet?.open&&!sheet.contains(event.target))sheet.open=false;
});
document.addEventListener('keydown',e=>{
 const sheet=document.querySelector('.quick-tools[open]');
 if(sheet&&e.key==='Escape'){sheet.open=false;sheet.querySelector('summary').focus();}
});
document.addEventListener('pointermove',e=>{
 if(matchMedia('(prefers-reduced-motion:reduce)').matches||document.body.classList.contains('reduce-transparency'))return;
 const card=e.target.closest('.glass-hero,.player-id');
 if(!card)return;
 const r=card.getBoundingClientRect();
 card.style.setProperty('--glint',((e.clientX-r.left)/r.width*16-8)+'px');
},{passive:true});
function materialHue(value){
 let hash=0;
 for(const char of String(value))hash=(hash*31+char.codePointAt(0))|0;
 return Math.abs(hash)%360;
}
