'use strict';
// Author-distributed complete recordings, CC BY 4.0. Preserve this attribution when reusing.
// Kevin MacLeod (incompetech.com), https://creativecommons.org/licenses/by/4.0/
const tracks=[
 {id:'monkeys',title:'Monkeys Spinning Monkeys',artist:'Kevin MacLeod',durationMs:125000,file:'Monkeys Spinning Monkeys.mp3'}
];
function items(query=''){return tracks.filter(row=>!query||(row.title+' '+row.artist).toLowerCase().includes(String(query).toLowerCase())).map(({file,...track})=>track);}
module.exports={
 home:async()=>({items:items()}),
 search:async({query=''})=>({items:items(query),hasMore:false}),
 async stream({id}){const track=tracks.find(row=>row.id===id);if(!track)throw Error('曲目不存在');return {url:'https://incompetech.com/music/royalty-free/mp3-royaltyfree/'+encodeURIComponent(track.file)};}
};
