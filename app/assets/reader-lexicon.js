'use strict';
// Values are promises, so repeated taps share both IO and decompression.
const readerBuckets=new Map();
async function readerBucket(path){
 if(!readerBuckets.has(path)){
  if(readerBuckets.size>=24)readerBuckets.delete(readerBuckets.keys().next().value);
  readerBuckets.set(path,fetch(path+'.gz').then(r=>{
   if(!r.ok)throw Error('Dictionary unavailable');
   return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json();
  }).catch(()=>{readerBuckets.delete(path);return {};}));
 }
 return readerBuckets.get(path);
}
async function readerEntry(key){
 if(!key)return [];
 let hash=0;
 for(const ch of key)hash=(hash*31+ch.codePointAt(0))%128;
 const table=await readerBucket('reader-lexicon/'+hash.toString(16).padStart(2,'0'));
 return Object.hasOwn(table,key)?table[key]:[];
}
async function readerPronunciation(gloss){
 const phrase=(gloss||'').replace(/\([^()]*\)/g,'').split(/[;,]/)[0].trim().toLowerCase();
 if(!/^[a-z' -]+$/.test(phrase))return {};
 const words=phrase.split(/[- ]+/);
 if(words.length>6)return {};
 const parts=await Promise.all(words.map(async w=>{
  if(!/^[a-z]/.test(w))return [];
  const d=await readerBucket('reader-ipa/'+w[0]),v=Object.hasOwn(d,w)&&d[w];
  return Array.isArray(v)?v:[v];
 }));
 const head=parts[words[0]==='to'?1:0];
 const ipa=parts.every(a=>a[0])?'/'+parts.map(a=>a[0]).join(' ')+'/':'';
 return {ipa,syn:words.length===(words[0]==='to'?2:1)?head?.[1]:null,sense:head?.[2]};
}
const readerLoans={
 'ミステリー':'英语 mystery','テレビ':'英语 television 的缩略','スマホ':'英语 smartphone 的缩略','コンビニ':'英语 convenience store 的缩略',
 'パソコン':'英语 personal computer 的缩略','コンピューター':'英语 computer','コンピュータ':'英语 computer',
 'フォルダ':'英语 folder','フォルダー':'英语 folder','ホテル':'英语 hotel','ブック':'英语 book',
 'スマートフォン':'英语 smartphone','インターネット':'英语 Internet','メール':'英语 mail','ゲーム':'英语 game',
 'アニメ':'英语 animation 的缩略','アプリ':'英语 application 的缩略','カメラ':'英语 camera',
 'タクシー':'英语 taxi','レストラン':'法语 restaurant','ピアノ':'意大利语 piano'
};
const readerOrigins={eng:'英语',ger:'德语',fre:'法语',chi:'汉语',por:'葡萄牙语',dut:'荷兰语',lat:'拉丁语',kor:'韩语',ita:'意大利语',rus:'俄语',san:'梵语',spa:'西班牙语',ara:'阿拉伯语',grc:'古希腊语',gre:'希腊语',vie:'越南语',tur:'土耳其语',tha:'泰语',ain:'阿伊努语',hin:'印地语',fin:'芬兰语',mon:'蒙古语',may:'马来语',heb:'希伯来语',swe:'瑞典语',wasei:'和制外来语'};
function readerConvert(text,mode){
 const map=readerHan[mode];
 return map?Array.from(text,c=>map[c]||c).join(''):text;
}
async function readerLexicon(surface,lemma,reading,lang,local=''){
 const cn=lang==='zh',key=(cn?surface:lemma||surface).normalize('NFKC');
 const [zhRow,jaRow,reverse]=await readerEntry(key);
 const jaMatch=jaRow&&(cn||!reading||bookHira(jaRow[0])===bookHira(reading))?jaRow:null;
 const zh=cn?[key]:[...new Set([local,...(jaMatch?.[2]||[])].filter(Boolean))];
 const pivot=cn?key:zh.flatMap(s=>s.split(/[，；、,;。（(]/)).map(x=>x.trim()).find(x=>/^[一-鿿]{1,10}$/.test(x));
 const pivotRow=cn?[zhRow,jaRow,reverse]:await readerEntry(pivot);
 let pinyin=pivotRow[0]?.[0]||'',individual=false;
 if(!pinyin&&pivot&&/^[一-鿿]{1,10}$/.test(pivot)){
  const chars=await readerBucket('reader-lexicon/chars'),parts=[...pivot].map(x=>chars[x]);
  if(parts.every(Boolean)){pinyin=parts.join(' ');individual=true;}
 }
 const en=(cn?zhRow:jaMatch)?.[1]?.flatMap(x=>x.replace(/^\(loanword\) /,'').split(/; /))||[];
 const candidates=[...(pivotRow[2]||[])];
 // Shared characters alone are not evidence of a translation.
 if(cn&&!candidates.length){
  for(const form of new Set([key,readerConvert(key,'ST')])){
   const row=(await readerEntry(form))[1];
   if(row?.[1].some(g=>en.includes(g)))candidates.push(form);
  }
 }
 if(!cn)candidates.unshift(key);
 const ja=[];
 for(const form of [...new Set(candidates)].slice(0,4)){
  const row=form===key?jaMatch:(await readerEntry(form))[1];
  if(!row&&cn)continue;
  ja.push({word:form,kana:row?.[0]||(!cn&&surface===lemma?reading:''),origins:row?.[3]||[]});
 }
 const target=ja[0];
 let origin='';
 if(target){
  const katakana=target.word.match(/[ァ-ヶー]{2,}/)?.[0];
  const origins=target.origins.length?target.origins:katakana&&katakana!==target.word?(await readerEntry(katakana))[1]?.[3]||[]:[];
  if(readerLoans[katakana])origin=(katakana===target.word?'':katakana+' · ')+readerLoans[katakana];
  else if(katakana&&origins.length)origin=(katakana===target.word?'':katakana+' · ')+origins.map(o=>o.replace(/^(\w+): /,(_,id)=>(readerOrigins[id]||id)+' ')).join(' / ');
 }
 return {zh,pinyin,pivot,individual,en,ja,origin,...await readerPronunciation(en[0])};
}
async function loadReaderLexicon(peek){
 const s=peek.segment,cn=s.pos==='中文';
 const meaning=cn?'':bookMeaning(s)||'';
 const local=/[一-鿿]/.test(meaning)?meaning:'';
 const result=await readerLexicon(s.text,s.lemma,s.base||s.reading,cn?'zh':'ja',local);
 if(bookPeek!==peek)return;
 peek.lex=result;
 refreshBookPeek();
}
