'use strict';
const {fetchText}=require('@libs/fetch');
const {load}=require('cheerio');
const site='https://www.cite.com.tw';
const featured=[{name:'冰菓 · 繁中試閱',path:'/book?id=20162'},{name:'繞遠路的雛偶 · 繁中試閱',path:'/book?id=34100'}];
function bookPath(value){
 const m=String(value).match(/^(?:https:\/\/www\.cite\.com\.tw)?(\/book\?id=\d+)$/);
 return m?m[1]:'';
}
async function page(path){
 if(!bookPath(path))throw Error('無效書目');
 return load(await fetchText(site+path));
}
function excerpt($){
 const sample=$('#sample .pre-wrap,#preview .pre-wrap,#excerpt .pre-wrap').first().text().trim();
 if(sample)return sample;
 const text=$('#description .pre-wrap').first().text();
 return text.split(/【(?:內文摘錄|內文試閱|試閱)】/)[1]?.split(/【[^】]+】/)[0]?.trim()||'';
}
module.exports={id:'cite-preview',name:'城邦讀書花園 · 小說試閱',site,version:'1.0',
 popularNovels:async n=>n===1?featured:[],
 async searchNovels(query,n){
  if(n!==1)return [];
  const key=query.trim(),local=/^(?:冰菓|氷菓|冰果|古典部|古籍研究社|hyouka)$/i.test(key)?featured.slice(0,1):[];
  const $=load(await fetchText(site+'/search_result?keywords='+encodeURIComponent(key)).catch(error=>{if(local.length)return '';throw error;}));
  const rows=new Map(local.map(x=>[x.path,x]));
  $('a[href]').each((_,a)=>{const path=bookPath($(a).attr('href')),name=($(a).attr('title')||$(a).text()).trim();
   if(path&&name&&!rows.has(path))rows.set(path,{name,path});});
  return Array.from(rows.values()).slice(0,40);
 },
 async parseNovel(path){
  const $=await page(path),text=excerpt($);
  const name=$('meta[property="og:title"]').attr('content')||$('title').text();
  return {name:name.split(/[-－]城邦/)[0],author:$('#basic a[href*="/authors/"]').first().text(),
   summary:'出版方公開試閱',chapters:text?[{name:'內文試閱',path}]:[]};
 },
 async parseChapter(path){
  const text=excerpt(await page(path));if(!text)throw Error('此書沒有公開試閱');
  return text.split(/[\r\n]+/).filter(Boolean).map(p=>'<p>'+p.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')+'</p>').join('');
 }
};
