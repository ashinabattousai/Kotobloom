(function(root){
 'use strict';
 const core=typeof module!=='undefined'?require('./core.js'):root.Core;
 const tape=typeof module!=='undefined'?require('./context-card-data.js'):root.TapeCards;
 const fields=['custom','progress','skillProgress','saved','completed','daily','studyLog','books','bookContextCards',
  'localBooks','onlineBooks','onlineBookInfo','trainingNotes','typingStats','foodDiary','syncDeleted'];
 const stamp=(value,key)=>Number(value?.[key])||0;

 function canonical(value){
  if(Array.isArray(value))return value.map(canonical);
  if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]));
  return value;
 }

 function prefer(a,b,keys=[]){
  if(a===undefined)return b;
  if(b===undefined)return a;
  for(const key of keys){
   const order=stamp(a,key)-stamp(b,key);
   if(order)return order>0?a:b;
  }
  return JSON.stringify(canonical(a))>=JSON.stringify(canonical(b))?a:b;
 }

 function map(a={},b={},choose=prefer){
  return Object.fromEntries([...new Set([...Object.keys(a),...Object.keys(b)])].sort().map(key=>[
   key,Object.hasOwn(a,key)?Object.hasOwn(b,key)?choose(a[key],b[key]):a[key]:b[key]
  ]));
 }

 function array(a=[],b=[],key=row=>row.id,choose=prefer){
  const indexed=rows=>Object.fromEntries(rows.map(row=>[key(row),row]));
  return Object.values(map(indexed(a),indexed(b),choose));
 }

 function record(a,b){
  const recent=prefer(a,b,['updatedAt']);
  const bookmarks=array(a.bookmarks,b.bookmarks,item=>item.page+':'+item.paragraph)
   .sort((left,right)=>left.page-right.page||left.paragraph-right.paragraph);
  if(bookmarks.length>40)throw Error('同一本书的书签合并后超过 40 条。');
  return {...recent,...(bookmarks.length?{bookmarks,bookmark:bookmarks[0]}:{}),
   ...(a.favorite||b.favorite?{favorite:true}:{})};
 }

 function projected(local){
  return Object.fromEntries(fields.map(key=>[key,local[key]??(key==='custom'||key==='localBooks'||key==='onlineBooks'?[]:{})]));
 }

 function validate(raw){
  if(!raw||raw.version!==1||!raw.data||typeof raw.data!=='object'||Array.isArray(raw.data))
   throw Error('远端学习清单的版本或格式无效。');
  const clean=core.validateImport({version:1,lang:'ja',custom:[],progress:{},...projected(raw.data)});
  if(clean.custom.length!==raw.data.custom?.length)throw Error('远端词卡格式无效。');
  return projected(clean);
 }

 function merge(local,remote){
  if(!remote)return local;
  const a=projected(local),b=validate(remote),combined={...local};
  const deleted=map(a.syncDeleted,b.syncDeleted,Math.max);
  const chooseCard=(left,right)=>prefer(left,right,['createdAt','audioDurationMs']);
  combined.custom=array(a.custom,b.custom,card=>card.id,chooseCard).filter(card=>!Object.hasOwn(deleted,card.id));
  combined.syncDeleted=deleted;
  combined.progress=map(a.progress,b.progress,(left,right)=>prefer(left,right,['reviews','lastReview','due']));
  combined.saved=map(a.saved,b.saved,()=>true);
  for(const id of Object.keys(deleted)){
   delete combined.progress[id];delete combined.saved[id];
  }
  combined.skillProgress=map(a.skillProgress,b.skillProgress,(left,right)=>map(left,right,
   (first,second)=>prefer(first,second,['reviews','attempts','due'])));
  combined.completed=map(a.completed,b.completed,()=>true);
  combined.daily=map(a.daily,b.daily,Math.max);
  combined.studyLog=map(a.studyLog,b.studyLog,(left,right)=>({
   ms:Math.max(stamp(left,'ms'),stamp(right,'ms')),checkedIn:left.checkedIn||right.checkedIn
  }));
  combined.books=map(a.books,b.books,record);
  combined.bookContextCards=map(a.bookContextCards,b.bookContextCards);
  combined.localBooks=array(a.localBooks,b.localBooks);
  combined.onlineBooks=[...new Set([...a.onlineBooks,...b.onlineBooks])].sort();
  combined.onlineBookInfo=map(a.onlineBookInfo,b.onlineBookInfo);
  combined.trainingNotes=map(a.trainingNotes,b.trainingNotes);
  combined.typingStats=map(a.typingStats,b.typingStats,(left,right)=>prefer(left,right,['attempts','errors']));
  const foodA=a.foodDiary,foodB=b.foodDiary;
  combined.foodDiary={...foodB,...foodA};
  for(const field of ['entries','foods','templates','workouts','workoutTemplates','cyclePlans'])
   if(foodA[field]||foodB[field])combined.foodDiary[field]=array(foodA[field],foodB[field],entry=>entry.id,
    (left,right)=>prefer(left,right,['updatedAt','createdAt']));
  const diaryDeleted={};
  for(const field of ['entries','workouts']){
   const removed=map(foodA.deleted?.[field],foodB.deleted?.[field],Math.max);
   if(!Object.keys(removed).length)continue;
   diaryDeleted[field]=removed;
   combined.foodDiary[field]=combined.foodDiary[field].filter(row=>!Object.hasOwn(removed,row.id)||stamp(row,'updatedAt')>removed[row.id]);
  }
  if(Object.keys(diaryDeleted).length)combined.foodDiary.deleted=diaryDeleted;
  for(const field of ['goals','macroGoals','profiles'])combined.foodDiary[field]=map(foodA[field],foodB[field]);
  if(foodA.favoriteMoves||foodB.favoriteMoves)
   combined.foodDiary.favoriteMoves=[...new Set([...(foodA.favoriteMoves||[]),...(foodB.favoriteMoves||[])])].sort();
  const clean=core.validateImport(combined);
  for(const key of ['custom','localBooks','onlineBooks'])
   if(clean[key].length!==combined[key].length)throw Error('合并后的 '+({custom:'词卡',localBooks:'本地书目',onlineBooks:'在线书目'}[key])+'超出本机容量。');
  for(const key of ['books','bookContextCards','syncDeleted'])
   if(Object.keys(clean[key]).length!==Object.keys(combined[key]).length)throw Error('合并后的阅读或删除记录超出本机容量。');
  if(clean.foodDiary.entries.length!==combined.foodDiary.entries.length)throw Error('饮食记录超出本机容量。');
  return clean;
 }

 function manifest(state){
  const data=canonical(projected(core.validateImport(state)));
  return {version:1,data};
 }

 async function synchronize({read,media,write,snapshot,apply,attempts=4}){
  for(let attempt=0;attempt<attempts;attempt++){
   const remote=await read();
   const next=merge(snapshot(),remote.manifest);
   const pack=manifest(next);
   await media(tape.mediaRefs({custom:pack.data.custom}));
   if(JSON.stringify(pack)!==JSON.stringify(canonicalManifest(remote.manifest))){
    const result=await write(remote.revision,pack);
    if(result.conflict)continue;
   }
   const latest=merge(snapshot(),pack);
   const applied=(await apply(latest))||latest;
   if(JSON.stringify(manifest(applied))===JSON.stringify(pack))return applied;
  }
  throw Error('同步期间数据多次更新。学习记录已保留，请再同步一次。');
 }

 function canonicalManifest(remote){return remote?{version:1,data:canonical(validate(remote))}:null;}
 const api={merge,manifest,synchronize};
 if(typeof module!=='undefined')module.exports=api;
 else root.SyncMerge=api;
})(globalThis);
