'use strict';

// Jackets are derived from the title so reordering a search never changes a cover.
const jacketPalette=[
 ['#22456a','#f8d794','#42648a','#101f38'],['#9e5551','#ffe1a1','#a24c3f','#43243c'],
 ['#57949a','#ffefbb','#38747c','#113f48'],['#75618d','#f4c5ad','#675577','#2f284b'],
 ['#bd8252','#f9e8b7','#ab6044','#533e36'],['#36576b','#f0ada0','#536477','#212a41'],
 ['#6f9676','#fbebbd','#577359','#243e39']
];
function editionJacket(book){
 const title=book.title,seed=[...title].reduce((n,ch)=>(n*31+ch.codePointAt(0))>>>0,0);
 const pick=book.bid&&webPicks.find(b=>b[6]===book.bid);
 const [sky,light,far,deep]=title==='銀河鉄道の夜'?jacketPalette[0]:title==='蜘蛛の糸'?jacketPalette[3]:pick?[pick[4],pick[5],pick[4],pick[3]]:jacketPalette[seed%jacketPalette.length];
 const theme=title==='西游记'?5:title==='蜘蛛の糸'?6:/诡秘|迷雾|侦探|嫌疑/.test(title)?0:/埃及/.test(title)?1:/战舰|彗星|频率|银河|銀河/.test(title)?2:seed%5;
 const x=36+seed%33,y=52+seed%49;
 const windows=Array.from({length:15},(_,n)=>{
   const left=n*11,top=101+(seed+n*29)%48;
   return 'M'+left+' '+top+'h12v110h-12z';
 }).join('');
 const detail=[
  `<path d="${windows}" fill="${deep}"/><path d="M27 174V99h-3l8-14 5-40 5 40 8 14h-3v75zM49 160v-47l6-11 3-26 3 26 6 11v47z" fill="${deep}"/>
  <circle cx="37" cy="107" r="7" fill="${light}"/><path d="M37 102v5l4 1" stroke="${deep}" fill="none"/><path d="M14 122v23m29-24v26m-13-26v26m24-14v20m9-24v10m8-10v16m10 2v13m11-24v18m12-28v24m19-21v21" stroke="${light}" stroke-dasharray="5 5" stroke-width="3"/>`,
  `<path d="M0 164L50 86l62 81zm86 0 39-57 46 57" fill="${far}"/><path d="M50 86l-8 78H0zm75 21-5 57H86Z" fill="${deep}"/>`,
  `<g transform="rotate(-32 59 96)"><circle cx="59" cy="96" r="39" fill="${far}"/><path d="M20 91c-60 20 128 21 78 0" stroke="${light}" stroke-width="5" fill="none"/><ellipse cx="59" cy="96" rx="78" ry="13" fill="none" stroke="${light}"/></g><path d="M13 31l70 44-71-43zM49 25l51 28-51-27z" fill="${light}"/>`,
  `<path d="M-6 171L31 69l20 41 13-5 31 56 34-50 34 70Z" fill="${far}"/><path d="M31 69L14 116l12-12 5 12 4-23 12 10Z" fill="${light}"/><path d="M0 118l66 57L0 192Z" fill="${deep}"/>`,
  `<path d="M0 147h150v50H0Z" fill="${far}"/><path d="M12 145H75L64 153H24Zm31-62h2v63h-2z" fill="${deep}"/><path d="M40 90L15 140h25zm9 16 17 34H49z" fill="${light}"/><path d="M8 159h43m-15 6h50m18-8h29" stroke="${light}"/>`,
  `<path d="M0 141L22 123L31 127L59 109L85 135L132 107L150 123V190H0Z" fill="${far}"/><path fill="${deep}" d="M0 151L47 128L98 169L150 143V219H0ZM32 142V79H58V147ZM25 86Q44 77 45 64Q46 77 65 86ZM22 104Q43 96 45 82Q47 96 68 104ZM18 122Q43 113 45 99Q47 113 72 122ZM44 67V45H46V67Z"/>`,
  `<path d="M0 160L62 90L119 160M62 90L32 0M62 90L96 0M62 90L0 45M62 90L0 83M62 90L111 38M62 90L130 84M62 90V165M16 44Q42 46 46 35Q67 50 84 34M0 54Q33 66 54 65Q65 69 75 61M27 87Q42 84 40 74Q57 77 57 70Q64 73 70 70M62 90V140" stroke="${light}" fill="none" opacity=".9"/><circle cx="62" cy="128" r="5" fill="${deep}"/>`
 ][theme];
 return `<span aria-hidden="true" class="shelf-art illustrated-jacket" style="--sky:${sky};--light:${light};--deep:${deep}">
  <svg viewBox="0 0 150 215" preserveAspectRatio="none">
  <circle cx="${x}" cy="${y}" r="${theme===2?9:25}" fill="${light}"/>
  <path d="M0 125Q34 111 80 141T150 94V216H0Z" fill="${far}" opacity=".57"/>
  ${detail}<path d="M0 152Q60 190 151 145V216H0Z" fill="${deep}"/>
  <path d="M12 177q45 9 99-3m-53 9 60-5" fill="none" stroke="${light}" opacity=".42"/>
  <path d="M18 43q5-2 9 3 1-6 9-6m20-14q4-2 7 2 2-5 7-5" fill="none" stroke="${deep}" stroke-width="1.5"/>
  </svg><b class="${title.length>8?'long-title':''}">${esc(title)}</b><em>${esc(book.author||'')}</em>
 </span>`;
}
function discoveryAction(book){
 return book.bid?'data-web-pick="'+esc(book.title)+'"':'data-action="discover-detail" data-value="'+esc(book.id)+'"';
}
function discoveryBanner(book){
 const web=!!book.bid, classic=book.bid==='b7-51155';
 const theme=classic?'pilgrimage':web?'street':'rail';
 return `<button type="button" class="ink-feature ${theme}" ${discoveryAction(book)}>
   <span class="feature-copy">
    <small>${esc(book.author)}<i></i>${esc(book.kind)}</small>
    <strong>${esc(book.title)}</strong>
    <span>${web?'搜索全本':'查看作品'} ${icon('arrow',17)}</span>
   </span>
 </button>`;
}
function discoveryGrid(books){
 return `<div class="edition-grid">${books.map(book=>`<button type="button" class="edition-tile" ${discoveryAction(book)}>
  <span class="shelf-jacket">${editionJacket(book)}</span>
  <strong>${esc(book.title)}</strong><small>${esc(book.author||'')}</small>
 </button>`).join('')}</div>`;
}
let webGenre='';
function availableWebPicks(){
 return webPicks.filter(row=>!webRejected.has(row[6])&&(!webSources||webSources.some(s=>webCanSearch(s)&&webSourceFits(s,row[6]))))
  .map(([title,author,kind,,,,bid])=>({title,author,kind,bid}));
}
function webNext(book){
 const next=availableWebPicks().filter(b=>b.bid!==book.bid).slice(0,6);
 return next.length?`<div class="edition-head"><h2>接下来读</h2><button class="small-link" data-action="book-shelf-tab" data-value="discover">去发现 →</button></div>${discoveryGrid(next)}`:'';
}
function webExplore(all=false){
 const books=availableWebPicks();
 if(!books.length)return '<p class="sub">暂无可完整阅读的作品。</p>';
 const genres=['',...new Set(books.map(b=>b.kind))];
 if(!genres.includes(webGenre))webGenre='';
 const feature=books[0];
 const selected=all&&webGenre?books.filter(b=>b.kind===webGenre):books.slice(1,all?undefined:7);
 return `<section class="web-explore">
  ${discoveryBanner(feature)}
  ${!selected.length?'':`<div class="edition-head"><h2>全本精选</h2>
   ${all?`<div class="edition-genres">${genres.map(g=>`<button type="button" data-genre="${esc(g)}" aria-pressed="${webGenre===g}">${esc(g||'全部')}</button>`).join('')}</div>`:
   '<button class="small-link" data-action="book-shelf-tab" data-value="discover">查看全部 →</button>'}
  </div>${discoveryGrid(selected)}`}
 </section>`;
}
