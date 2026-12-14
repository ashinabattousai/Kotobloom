'use strict';
const {fetchText}=require('@libs/fetch'),{load}=require('cheerio');
const site='https://m.sfacg.com';
function safe(path,type){
 const pattern=type==='book'?/^\/b\/(\d+)\/$/:/^\/c\/(\d+)\/$/;
 const match=pattern.exec(path);if(!match)throw Error('无效作品地址');return match[1];
}
module.exports={id:'sf-lightnovel',name:'菠萝包轻小说',site,version:'1.0',
 async popularNovels(page){if(page!==1)return [];
  const $=load(await fetchText(site+'/')),rows=new Map();
  $('a[href^="/b/"]').each((_,a)=>{const path=$(a).attr('href'),name=$(a).find('p').first().text().trim();if(name&&/^\/b\/\d+\/$/.test(path))rows.set(path,{path,name});});
  return [...rows.values()];
 },
 async searchNovels(q,page){if(page!==1)return [];const r=JSON.parse(await fetchText(site+'/API/HTML5.ashx?op=search&keyword='+encodeURIComponent(q)));return (r.Novels||[]).map(b=>({path:'/b/'+b.NovelID+'/',name:b.NovelName+' · '+b.AuthorName}));},
 async parseNovel(path){
  const id=safe(path,'book'),[info,toc]=await Promise.all([fetchText(site+path),fetchText(site+'/i/'+id+'/')]);
  const $=load(info),index=load(toc),chapters=[];
  index('a[href^="/c/"]').each((_,a)=>{const name=index(a).text().trim(),path=index(a).attr('href');if(name&&/^\/c\/\d+\/$/.test(path))chapters.push({name,path});});
  return {name:$('.book_newtitle').text().trim(),chapters};
 },
 async parseChapter(path){safe(path,'chapter');const $=load(await fetchText(site+path));
  const body=$('.yuedu.Content_Frame > div').first();
  if(!body.find('p').length)throw Error('本站没有提供公开正文');return body.html();}
};
