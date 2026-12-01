// Append to the LNReader upstream kakuyomu.js. Keeps its chapter and directory parsers.
// Rankings moved to Apollo data in 2026. Avoid the retired widget-work selectors.
(function(){
 const plugin=module.exports.default;
 const {fetchText}=require('@libs/fetch');
 const {load}=require('cheerio');
 plugin.name='Kakuyomu · カクヨム';
 plugin.version='1.0.1-koto.1';
 async function browse(path,prefix){
  const html=await fetchText(plugin.site+path),$=load(html);
  let state={};
  try{state=JSON.parse($('script#__NEXT_DATA__').html()||'{}').props?.pageProps?.__APOLLO_STATE__||{};}catch{}
  const connection=Object.entries(state.ROOT_QUERY||{}).find(([key])=>key.startsWith(prefix))?.[1];
  const nodes=connection?.nodes?.map(node=>state[node.__ref])||Object.values(state).filter(node=>node?.__typename==='Work');
  const items=[],seen=new Set();
  const add=(path,name)=>{if(/^\/works\/\d+$/.test(path)&&name?.trim()&&!seen.has(path)){seen.add(path);items.push({path,name:name.trim()});}};
  nodes.forEach(node=>{if(node?.id)add('/works/'+node.id,node.title);});
  if(!items.length)$('h3 a[href^="/works/"]').each((_,node)=>{const link=$(node);add(link.attr('href'),link.attr('title')||link.text());});
  if(!items.length)throw Error('No readable Kakuyomu catalogue returned');
  return items;
 }
 plugin.popularNovels=page=>browse('/rankings/all/entire?page='+Math.max(1,Number(page)||1),'rankedWorks(');
 plugin.searchNovels=(query,page)=>browse('/search?q='+encodeURIComponent(query)+'&page='+Math.max(1,Number(page)||1),'searchWorks(');
})();
