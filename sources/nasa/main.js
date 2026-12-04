'use strict';

// NASA's first-party Earthrise release, https://svs.gsfc.nasa.gov/4129.
const base='https://svs.gsfc.nasa.gov/vis/a000000/a004100/a004129/';
const films=[
  {id:'earthrise',title:'NASA Earthrise · 地出纪实',file:'G2013-102_Earthrise_MASTER_ipod_sm.mp4'},
  {id:'earthrise-realtime',title:'NASA Earthrise · 地出实时复原',file:'Earthrise_Realtime_ipod_sm.mp4'}
];
function rows(query=''){
  const keyword=String(query).trim().toLowerCase();
  return films.filter(film=>film.title.toLowerCase().includes(keyword))
    .map(({id,title})=>({id,title,type:'episode'}));
}
module.exports={
  home:async()=>({items:rows(),hasMore:false}),
  search:async({query=''})=>({items:rows(query),hasMore:false}),
  detail:async({id})=>({episodes:rows().filter(row=>row.id===id)}),
  async streams({episodeId}){
    const film=films.find(row=>row.id===episodeId);
    if(!film)throw Error('影片不存在');
    return {url:base+film.file,format:'mp4',subtitles:[]};
  }
};
