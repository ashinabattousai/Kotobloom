'use strict';
const item={id:'bbb-clip',title:'大雄兔 · HTML5 演示片段',type:'episode'};
module.exports={
 home:async()=>({items:[item],hasMore:false}),
 search:async({query=''})=>({items:/大雄兔|兔|演示|bbb|bunny/i.test(query)||!query?[item]:[],hasMore:false}),
 detail:async({id})=>({episodes:id===item.id?[item]:[]}),
 streams:async({episodeId})=>{if(episodeId!==item.id)throw Error('没有这部影片');return {url:'https://www.w3school.com.cn/example/html5/mov_bbb.mp4',format:'mp4',subtitles:[]};}
};