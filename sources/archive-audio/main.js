'use strict';

const seeds = [
 {id:'nineinchnails_ghosts_I_IV',title:'Ghosts I–IV · Nine Inch Nails',artist:'Nine Inch Nails'},
 {id:'prideandprejudice_1005_librivox',title:'Pride and Prejudice · 傲慢与偏见（完整有声书）',artist:'Jane Austen · Elizabeth Klett'}
];
const safeId = id => /^[a-zA-Z0-9_.-]{1,180}$/.test(id);
async function json(url) {
 const response=await koto.http.request({url,method:'GET',responseType:'json',timeoutMs:25000});
 if(response.status!==200)throw Error('Archive 返回 HTTP '+response.status);
 return response.json;
}
function download(id,file) {
 if(!safeId(id)||typeof file!=='string'||!file||file.length>300||file.split('/').includes('..'))throw Error('无效曲目');
 return 'https://archive.org/download/'+id+'/'+file.split('/').map(encodeURIComponent).join('/');
}
function duration(value) {
 if(typeof value==='number'||/^\d+(\.\d+)?$/.test(value||''))return Math.round(Number(value)*1000);
 return String(value||'').split(':').reduce((n,part)=>n*60+Number(part),0)*1000;
}
module.exports={
 home:async()=>({items:seeds.map(row=>({...row,id:'album:'+row.id,type:'album'}))}),
 async search({query='',page=1,pageSize=20}) {
  const word=String(query).trim().replace(/["\\]/g,' ').slice(0,100);
  if(!word)return this.home();
  const q='mediatype:audio AND (collection:librivoxaudio OR licenseurl:*) AND (title:"'+word+'" OR creator:"'+word+'")';
  const limit=Math.max(1,Math.min(30,Number(pageSize)||20));
  const url='https://archive.org/advancedsearch.php?q='+encodeURIComponent(q)+'&output=json&rows='+limit+'&page='+Math.max(1,Number(page)||1)+'&fl[]=identifier&fl[]=title&fl[]=creator';
  const value=await json(url),rows=value.response?.docs||[];
  return {items:rows.filter(row=>safeId(row.identifier)).map(row=>({id:'album:'+row.identifier,title:row.title||row.identifier,artist:Array.isArray(row.creator)?row.creator.join(', '):row.creator||'',type:'album'})),hasMore:page*limit<(value.response?.numFound||0)};
 },
 async album({id}) {
  id=String(id).replace(/^album:/,'');if(!safeId(id))throw Error('无效专辑');
  const value=await json('https://archive.org/metadata/'+id);
  const metadata=value.metadata||{};
  const files=(value.files||[]).filter(file=>/\.mp3$/i.test(file.name)&&!/(?:^|[_\W])(sample|preview)(?:[_\W]|$)/i.test(file.name)&&Number(file.size)>10000);
  // Archive may contain both original and derived encodings. Keep one complete encoding per basename.
  const seen=new Set(),items=[];
  for(const file of files.sort((a,b)=>a.name.localeCompare(b.name))) {
   const key=file.name.replace(/_(?:64kb|128kb|vbr)\.mp3$/i,'');if(seen.has(key))continue;seen.add(key);
   items.push({id:'track:'+id+':'+file.name,title:file.title||file.name.replace(/\.mp3$/i,''),artist:Array.isArray(metadata.creator)?metadata.creator.join(', '):metadata.creator||'',album:metadata.title||id,durationMs:duration(file.length)});
   if(items.length===60)break;
  }
  return {items};
 },
 async stream({id}) {
  const match=/^track:([^:]+):(.+)$/.exec(String(id));if(!match)throw Error('无效曲目');
  return {url:download(match[1],match[2])};
 }
};
