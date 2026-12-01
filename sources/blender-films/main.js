'use strict';

// Complete films, including their original credits. No trailers or demonstration clips.
const films=[
 {id:'bbb',title:'Big Buck Bunny · 大雄兔（完整 9:56）',url:'https://media.w3.org/2010/05/bunny/movie.mp4',credit:'Blender Foundation · CC BY 3.0 · https://peach.blender.org/about/'}
];
function rows(query=''){return films.filter(row=>!query||row.title.toLowerCase().includes(String(query).toLowerCase())).map(row=>({id:row.id,title:row.title,type:'episode'}));}
module.exports={
 home:async()=>({items:rows(),hasMore:false}),
 search:async({query=''})=>({items:rows(query),hasMore:false}),
 detail:async({id})=>({episodes:rows().filter(row=>row.id===id)}),
 async streams({episodeId}) {
  const film=films.find(row=>row.id===episodeId);if(!film)throw Error('影片不存在');
  return {url:film.url,format:'mp4',subtitles:[]};
 }
};
