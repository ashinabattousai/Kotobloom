'use strict';
const {fetchText}=require('@libs/fetch');
const {load}=require('cheerio');
const site='https://ncode.syosetu.com';
const searchSite='https://yomou.syosetu.com';
const titles={
 '无职转生':'無職転生','無職轉生':'無職転生','药屋少女的呢喃':'薬屋のひとりごと','藥師少女的獨語':'薬屋のひとりごと',
 '小书痴的下克上':'本好きの下剋上','小書痴的下剋上':'本好きの下剋上','关于我转生变成史莱姆这档事':'転生したらスライムだった件',
 'Re:从零开始的异世界生活':'Ｒｅ：ゼロから始める異世界生活','从零开始的异世界生活':'Ｒｅ：ゼロから始める異世界生活'
};
const bookPath=/^\/n\d{4}[a-z]{1,2}\/$/;
const episodePath=/^\/n\d{4}[a-z]{1,2}\/\d+\/$/;
async function search(query,page){
 const address=searchSite+'/search.php?order=hyoka&p='+Math.max(1,Number(page)||1)+'&word='+encodeURIComponent(query);
 const $=load(await fetchText(address)),rows=new Map();
 $('.novel_h a.tl, .p-novelcard__title a').each((_,el)=>{
  const a=$(el),href=a.attr('href')||'';
  if(!href.startsWith(site+'/'))return;
  const path=href.slice(site.length);
  if(bookPath.test(path))rows.set(path,{path,name:a.text().trim()});
 });
 return [...rows.values()];
}
module.exports={id:'narou',name:'小説を読もう！· 日文原作',site,version:'1.0',
 popularNovels(page){return search('',page);},
 searchNovels(query,page){return search(titles[query.trim()]||query,page);},
 async parseNovel(path){
  if(!bookPath.test(path))throw Error('作品地址无效');
  const $=load(await fetchText(site+path)),chapters=[];
  const name=$('.p-novel__title').text().trim(),author=$('.p-novel__author a').text().trim();
  function addPage(doc){
   doc('.p-eplist__subtitle').each((_,el)=>{
    const a=doc(el),href=a.attr('href')||'';
    if(href.startsWith(path)&&episodePath.test(href))chapters.push({path:href,name:a.text().trim()});
   });
  }
  addPage($);
  const last=$('.c-pager__item--last').first().attr('href')||'';
  const count=Number((last.match(/[?&]p=(\d+)/)||[])[1]||1);
  if(count>64)throw Error('此作品超过单次可读取的目录页数。');
  for(let page=2;page<=count;page+=3){
   const pages=Array.from({length:Math.min(3,count-page+1)},(_,i)=>fetchText(site+path+'?p='+(page+i)));
   for(const html of await Promise.all(pages))addPage(load(html));
  }
  if(!chapters.length&&$('.js-novel-text').length)chapters.push({path,name});
  if(!name||!chapters.length)throw Error('未找到公开作品目录。');
  return {name,author,chapters};
 },
 async parseChapter(path){
  if(!episodePath.test(path)&&!bookPath.test(path))throw Error('章节地址无效');
  const $=load(await fetchText(site+path));
  const body=$('.js-novel-text').filter((_,el)=>!(/(?:--preface|--afterword)/.test($(el).attr('class')||''))).first();
  if(!body.text().trim())throw Error('本站没有提供公开正文。');
  return body.html();
 }
};

