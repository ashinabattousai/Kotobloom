'use strict';

const recordLyricFormats=typeof module!=='undefined'?require('./record-lyric-formats'):RecordLyricFormats;

function parseRecordLyrics(input) {
 const raw=String(input||'').replace(/^\uFEFF/,'').trimStart();
 if(!raw.startsWith('{'))return parseRecordTrack(raw);
 try {
  const data=JSON.parse(raw),lines=parseRecordTrack(data.text);
  for(const field of ['translation','romanization']){
   const byTime=new Map(parseRecordTrack(data[field]).map(line=>[line.at,line.text]));
   for(const line of lines)if(byTime.has(line.at))line[field]=byTime.get(line.at);
  }
  return lines;
 }catch{return [];}
}

function parseRecordTrack(input){
 const source=String(input||'').trimStart();
 if(source.startsWith('<')&&/<(?:[\w-]+:)?tt[\s>]/.test(source))return recordLyricFormats.parseRecordTtml(source);
 if(/^\[\d+,\d+\]/m.test(source))return recordLyricFormats.parseRecordWordTimed(source);
 return parseRecordLrc(source);
}

function parseRecordLrc(input) {
 const source=String(input||'').replace(/^\uFEFF/,'');
 const lines=[];
 const offset=Number(source.match(/\[offset:\s*([+-]?\d+)\]/i)?.[1]||0);
 const ms=(m,s,f)=>Number(m)*60000+Number(s)*1000+Number((f||'').padEnd(3,'0'));
 for(const entry of source.split(/\r\n?|\n/)){
  const row=entry.trimStart();
  const prefix=row.match(/^(?:\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\])+/)?.[0];
  if(!prefix)continue;
  const stamps=[...prefix.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
  const raw=row.slice(prefix.length);
  const marks=[...raw.matchAll(/<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>/g)];
  const text=raw.replace(/<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/g,'').trim();
  if(!text||recordLyricFormats.lyricCredit(text))continue;
  const first=ms(...stamps[0].slice(1));
  for(const stamp of stamps){
   const start=ms(...stamp.slice(1));
   let words=[];
   if(marks.length&&raw.slice(0,marks[0].index).trim()===''){
    words=marks.map((mark,i)=>({
     at:Math.max(0,ms(...mark.slice(1))+start-first+offset),
     text:raw.slice(mark.index+mark[0].length,marks[i+1]?.index)
    })).filter(word=>word.text);
    if(words.some((word,i)=>i>0&&word.at<words[i-1].at))words=[];
   }
   lines.push({at:Math.max(0,start+offset),text,words});
   if(lines.length>=1500)break;
  }
  if(lines.length>=1500)break;
 }
 lines.sort((a,b)=>a.at-b.at);
 // Two lines at the same position frequently carry the alternate language.
 const merged=[];
 for(const line of lines){
  const last=merged[merged.length-1];
  if(last&&last.at===line.at){if(last.text!==line.text&&!last.translation)last.translation=line.text;}
  else merged.push(line);
 }
 return merged;
}

function recordLineAt(lines,position){
 let low=0,high=lines.length;
 while(low<high){
  const mid=(low+high)>>>1;
  if(lines[mid].at<=position)low=mid+1;else high=mid;
 }
 return low-1;
}

if(typeof module!=='undefined')module.exports={parseRecordLyrics,recordLineAt};
