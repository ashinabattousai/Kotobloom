'use strict';

function lyricCredit(text){
 return /^(?:作[词詞曲]|编曲|編曲|制作人|製作人|混音|母带|母帶|和声|和聲|lyrics|composer|arranger|producer|mixing|vocal)\s*[:：]/i.test(text);
}

function parseRecordWordTimed(source){
 const offset=Number(source.match(/\[offset:\s*([+-]?\d+)\]/i)?.[1]||0);
 const lines=[];
 for(const input of source.split(/\r?\n/)){
  const prefix=/^\[(\d+),(\d+)\](.*)$/.exec(input.trim());
  if(!prefix)continue;
  const at=Number(prefix[1])+offset,duration=Number(prefix[2]),text=prefix[3];
  if(!Number.isSafeInteger(at)||!Number.isSafeInteger(duration)||duration<=0)continue;
  const words=[];
  const krc=text.startsWith('<'),qrc=!krc&&!text.startsWith('(');
  const pattern=krc?/<(\d+),(\d+),\d+>([^<]*)/g:qrc?/([^()]+)\((\d+),(\d+)\)/g:/\((\d+),(\d+),\d+\)([^()]*)/g;
  for(const stamp of text.matchAll(pattern)){
   const start=(qrc?Number(stamp[2]):Number(stamp[1]))+(krc?at:offset);
   const length=qrc?Number(stamp[3]):Number(stamp[2]);
   const word=qrc?stamp[1]:stamp[3];
   if(word&&Number.isSafeInteger(start)&&Number.isSafeInteger(length)&&length>0)
    words.push({at:Math.max(0,start),end:Math.max(0,start+length),text:word});
  }
  const lyric=(words.length?words.map(word=>word.text).join(''):text).trim();
  if(lyric&&!lyricCredit(lyric))lines.push({at:Math.max(0,at),end:Math.max(0,at+duration),text:lyric,words});
  if(lines.length>=1500)break;
 }
 return lines.sort((a,b)=>a.at-b.at);
}

function recordTtmlTime(value){
 const text=String(value||'');
 const unit=/^(\d+(?:\.\d+)?)(ms|s|m|h)$/.exec(text);
 if(unit)return Number(unit[1])*({ms:1,s:1000,m:60000,h:3600000}[unit[2]]);
 if(/^(?:\d+:)?\d+:\d+(?:\.\d+)?$/.test(text))return text.split(':').reduce((sum,part)=>sum*60+Number(part),0)*1000;
 return NaN;
}

function parseRecordTtml(source){
 if(typeof DOMParser==='undefined'||/<!DOCTYPE/i.test(source))return [];
 const xml=new DOMParser().parseFromString(source,'application/xml');
 if(xml.querySelector('parsererror')||xml.documentElement.localName!=='tt')return [];
 const attr=(node,name)=>Array.from(node.attributes).find(a=>a.localName.toLowerCase()===name.toLowerCase())?.value||'';
 const extra=node=>/translation/.test(attr(node,'role'))?'translation'
  :/roman|transliteration/.test(attr(node,'role'))?'romanization':'';
 const metadata={translation:new Map(),romanization:new Map()};
 for(const node of xml.getElementsByTagNameNS('*','text')){
  const key=attr(node,'for');
  if(!key)continue;
  const name=node.parentElement?.localName.toLowerCase()||'';
  const track=/translation/.test(name)?'translation':/transliteration|roman/.test(name)?'romanization':'';
  if(track&&!metadata[track].has(key))metadata[track].set(key,node.textContent.trim());
 }
 const rows=[];
 for(const p of xml.getElementsByTagNameNS('*','p')){
  const at=recordTtmlTime(attr(p,'begin')),end=recordTtmlTime(attr(p,'end'));
  if(!Number.isFinite(at)||!Number.isFinite(end)||at<0||end<=at)continue;
  const line={at:Math.round(at),end:Math.round(end),text:'',words:[]};
  const key=attr(p,'key')||attr(p,'id');
  for(const field of ['translation','romanization'])if(metadata[field].has(key))line[field]=metadata[field].get(key);
  let untimed=false;
  const visit=node=>{
   if(node.nodeType===3){
    line.text+=node.nodeValue;
    if(node.nodeValue.trim())untimed=true;
    return;
   }
   if(node.nodeType!==1||['rt','rp'].includes(node.localName))return;
   const field=extra(node);
   if(field){line[field]=node.textContent.trim();return;}
   const begin=recordTtmlTime(attr(node,'begin')),finish=recordTtmlTime(attr(node,'end'));
   if(Number.isFinite(begin)&&Number.isFinite(finish)&&finish>begin){
    const word=Array.from(node.childNodes).map(child=>child.nodeType===3?child.nodeValue:
      child.nodeType===1&&!['rt','rp'].includes(child.localName)&&!extra(child)?child.textContent:'').join('');
    if(word){line.text+=word;line.words.push({at:Math.round(begin),end:Math.round(finish),text:word});}
    return;
   }
   if(node.localName==='br'){line.text+='\n';untimed=true;return;}
   for(const child of node.childNodes)visit(child);
  };
  for(const child of p.childNodes)visit(child);
  line.text=line.text.trim();
  if(untimed||line.words.some((word,index)=>index>0&&word.at<line.words[index-1].at))line.words=[];
  if(line.text&&!lyricCredit(line.text))rows.push(line);
  if(rows.length>=1500)break;
 }
 return rows.sort((a,b)=>a.at-b.at);
}

function recordWordProgress(line,index,position,next){
 const word=line.words[index];
 const end=word.end??line.words[index+1]?.at??Math.max(word.at+60,line.end??next);
 return Math.round(100*Math.max(0,Math.min(1,(position-word.at)/Math.max(1,end-word.at))));
}

const RecordLyricFormats={lyricCredit,parseRecordWordTimed,parseRecordTtml,recordWordProgress};
if(typeof module!=='undefined'&&module.exports)module.exports=RecordLyricFormats;
