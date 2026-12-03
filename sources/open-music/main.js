'use strict';

// Names, recordings and CC BY-SA 4.0 terms:
// https://www.openmusicarchive.org/browse_tag.php?tag=parallel+anthology
const tracks = [
  {id:'55',title:'55',artist:'Beatrice Dillon',durationMs:88000,file:'55 By Beatrice Dillon.mp3'},
  {id:'casey-jones',title:'Casey Jones',artist:'Karen Gwyer',durationMs:67000,file:'Casey Jones By Karen Gwyer.mp3'},
  {id:'butchers-boy',title:'Butchers Boy',artist:'Karen Gwyer',durationMs:193000,file:'Butchers Boy By Karen Gwyer.mp3'}
];

function items(query=''){
  const keyword=String(query).trim().toLowerCase();
  return tracks.filter(track=>`${track.title} ${track.artist}`.toLowerCase().includes(keyword))
    .map(({file,...track})=>({...track,album:'Parallel Anthology · CC BY-SA 4.0'}));
}

module.exports={
  home:async()=>({items:items()}),
  search:async({query=''})=>({items:items(query),hasMore:false}),
  async stream({id}){
    const track=tracks.find(row=>row.id===id);
    if(!track)throw Error('曲目不存在');
    return {url:'https://www.openmusicarchive.org/audio/'+encodeURIComponent(track.file)};
  }
};
