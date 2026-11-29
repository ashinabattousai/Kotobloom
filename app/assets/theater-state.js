'use strict';

function theaterCanPlay({visible,foreground,wantsPlay,lookup,ready}){
 return visible&&foreground&&wantsPlay&&!lookup&&ready;
}

function theaterCueIndex(cues,time){
 let low=0,high=cues.length;
 while(low<high){
  const mid=(low+high)>>>1;
  if(cues[mid].start<=time)low=mid+1;else high=mid;
 }
 for(let i=low-1;i>=0;i--)if(cues[i].end>time)return i;
 return -1;
}

function theaterCueBounds(cue,offset,duration){
 const start=Math.min(Math.max(0,Math.round(cue.start+offset)),duration);
 const end=Math.min(Math.max(0,Math.round(cue.end+offset)),duration);
 return end>start?{start,end}:null;
}

if(typeof module!=='undefined')module.exports={theaterCanPlay,theaterCueIndex,theaterCueBounds};
