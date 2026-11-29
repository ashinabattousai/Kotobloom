(function(root){
 'use strict';
 const audioPattern=/^clip-[a-f0-9]{64}\.(?:wav|m4a)$/;
 const imagePattern=/^snap-[a-f0-9]{64}\.webp$/;
 const mediaPattern=/^(?:clip-[a-f0-9]{64}\.(?:wav|m4a)|snap-[a-f0-9]{64}\.webp)$/;
 const itemPattern=/^[a-z0-9][a-z0-9-]{0,99}$/i;
 const maxClipMs=20000;
 const boundedInt=(value,max)=>Number.isSafeInteger(value)&&value>=0&&value<=max;
 function cardMetadata(card){
  const source=card.sourceRef;
  if(!source||!itemPattern.test(String(source.mediaId||''))||typeof source.itemTitle!=='string'||!source.itemTitle.trim())return {};
  const ref={kind:source.kind,mediaId:source.mediaId,itemTitle:source.itemTitle.slice(0,200)};
  if(ref.kind==='book'){
   if(!boundedInt(source.page,9999)||!boundedInt(source.paragraph,9999)||!boundedInt(source.from,1e8))return {};
   Object.assign(ref,{page:source.page,paragraph:source.paragraph,from:source.from});
  }else if(['listening','music','video'].includes(ref.kind)){
   if(!boundedInt(source.startMs,2147483647)||!boundedInt(source.endMs,2147483647)||source.endMs<=source.startMs||
      source.endMs-source.startMs>maxClipMs||!boundedInt(source.cue,ref.kind==='video'?7499:3999))return {};
   Object.assign(ref,{startMs:source.startMs,endMs:source.endMs,cue:source.cue});
  }else return {};
  const result={sourceRef:ref,createdAt:boundedInt(card.createdAt,8640000000000000)?card.createdAt:0};
  if(typeof card.dictTitle==='string')result.dictTitle=card.dictTitle.slice(0,160);
  if(Array.isArray(card.pitch))result.pitch=[...new Set(card.pitch.filter(n=>boundedInt(n,100)))].slice(0,6);
  if(['listening','music','video'].includes(ref.kind)&&typeof card.audioClip==='string'&&audioPattern.test(card.audioClip)){
   result.audioClip=card.audioClip;
   result.audioDurationMs=ref.endMs-ref.startMs;
  }
  if(ref.kind==='video'&&typeof card.imageSnap==='string'&&imagePattern.test(card.imageSnap))result.imageSnap=card.imageSnap;
  return result;
 }
 function mediaRefs(...states){
  return [...new Set(states.flatMap(s=>Array.isArray(s?.custom)?s.custom.flatMap(c=>[
   typeof c?.audioClip==='string'&&audioPattern.test(c.audioClip)?c.audioClip:null,
   typeof c?.imageSnap==='string'&&imagePattern.test(c.imageSnap)?c.imageSnap:null
  ].filter(Boolean)):[]))].sort();
 }
 function due(card,progress,now){
  return !progress[card.id]||progress[card.id].due<=now;
 }
 function groupCards(cards,progress,now=Date.now()){
  const groups=new Map();
  for(const card of cards){
   const source=card.sourceRef;
   if(!source)continue;
   const id=source.kind+':'+source.mediaId;
   const group=groups.get(id)||{id,title:source.itemTitle,cards:[],due:[]};
   group.cards.push(card);
   if(due(card,progress,now))group.due.push(card);
   groups.set(id,group);
  }
  return [...groups.values()];
 }
 function clipRange(cues,first,last,offset,duration){
  const startMs=Math.max(0,Math.round(cues[first].start+offset-120));
  const endMs=Math.min(duration,Math.round(cues[last].end+offset+200));
  return endMs>startMs&&endMs-startMs<=maxClipMs?{startMs,endMs}:null;
 }
 const api={mediaPattern,audioPattern,imagePattern,maxClipMs,cardMetadata,mediaRefs,due,groupCards,clipRange};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else root.TapeCards=api;
})(globalThis);
