'use strict';

function subtitleMilliseconds(time){
 const match=String(time).match(/^(?:(\d{2,4}):)?(\d{2}):(\d{2})[.,](\d{3})$/);
 if(!match||Number(match[3])>59||(match[1]&&Number(match[2])>59))return NaN;
 return (((Number(match[1]||0)*60)+Number(match[2]))*60+Number(match[3]))*1000+Number(match[4]);
}

function subtitleText(text){
 const entities={amp:'&',lt:'<',gt:'>',nbsp:'\u00a0',lrm:'\u200e',rlm:'\u200f'};
 return text.replace(/<\/?(?:[biu]|ruby|rt|c|v|lang)(?:[.\s][^>\n]*)?>|<\d{2}:\d{2}[^>\n]*>|\{\\an\d\}/gi,'')
   .replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g,(_,entity)=>entities[entity]).trim();
}

function assMilliseconds(time){
 const match=/^(\d{1,4}):([0-5]\d):([0-5]\d)\.(\d{1,3})$/.exec(time.trim());
 if(!match)return NaN;
 return ((Number(match[1])*60+Number(match[2]))*60+Number(match[3]))*1000+Number(match[4].padEnd(3,'0'));
}

function assText(value){
 let drawing=false;
 return value.split(/(\{[^}]*\})/g).map(part=>{
  if(part.startsWith('{')&&part.endsWith('}')){
   for(const mode of part.matchAll(/\\p(\d+)(?=\\|\s|})/g))drawing=Number(mode[1])>0;
   return '';
  }
  return drawing?'':part.replace(/\\[Nn]/g,'\n').replace(/\\h/g,'\u00A0');
 }).join('').trim();
}

function bilingualCue(text){
 const lines=text.split('\n').map(line=>line.trim()).filter(Boolean);
 if(lines.length<2)return {text};
 const kana=/[\p{Script=Hiragana}\p{Script=Katakana}]/u;
 const chinese=/\p{Script=Han}/u;
 const hasJapanese=lines.some(line=>kana.test(line));
 const hasEnglish=!hasJapanese&&lines.some(line=>/[A-Za-z]{2,}/.test(line)&&!chinese.test(line));
 if(!hasJapanese&&!hasEnglish)return {text};
 const secondary=lines.filter(line=>chinese.test(line)&&!kana.test(line)&&(!hasEnglish||!/[A-Za-z]{2,}/.test(line)));
 if(!secondary.length||secondary.length===lines.length)return {text};
 return {text:lines.filter(line=>!secondary.includes(line)).join('\n'),translation:secondary.join('\n')};
}

function parseAssSubtitles(source){
 const cues=[];
 let events=false,fields=['layer','start','end','style','name','marginl','marginr','marginv','effect','text'];
 for(const line of source.split('\n')){
  if(/^\s*\[.*\]\s*$/.test(line)){events=/^\s*\[events\]\s*$/i.test(line);continue;}
  if(!events)continue;
  const format=/^\s*Format:\s*(.*)$/i.exec(line);
  if(format){fields=format[1].split(',').map(item=>item.trim().toLowerCase());continue;}
  const row=/^\s*Dialogue:\s*(.*)$/i.exec(line);
  if(!row)continue;
  const startIndex=fields.indexOf('start'),endIndex=fields.indexOf('end'),textIndex=fields.indexOf('text');
  if(startIndex<0||endIndex<0||textIndex<0)throw Error('ASS 或 SSA 字段缺失。');
  const raw=row[1].split(',');
  if(raw.length<fields.length)continue;
  const extra=raw.length-fields.length;
  raw.splice(textIndex,extra+1,raw.slice(textIndex,textIndex+extra+1).join(','));
  const start=assMilliseconds(raw[startIndex]),end=assMilliseconds(raw[endIndex]);
  if(!Number.isFinite(start)||!(end>start))continue;
  const text=assText(raw[textIndex]);
  if(text)cues.push({start,end,text});
  if(cues.length>7500)throw Error('字幕超过 7,500 句，请拆分后导入。');
 }
 if(!cues.length)throw Error('没有找到可显示的 ASS 或 SSA 台词。');
 return groupSimultaneousCues(cues);
}

function groupSimultaneousCues(cues){
 const timings=new Map();
 for(const cue of cues){
  const key=cue.start+':'+cue.end;
  const group=timings.get(key);
  if(!group){timings.set(key,{...cue});continue;}
  group.text=[...new Set([...group.text.split('\n'),...cue.text.split('\n')])].join('\n');
  if(cue.translation)group.translation=[...new Set([...(group.translation||'').split('\n'),...cue.translation.split('\n')])].filter(Boolean).join('\n');
 }
 return [...timings.values()].sort((a,b)=>a.start-b.start||a.end-b.end)
  .map(cue=>cue.translation?cue:{...cue,...bilingualCue(cue.text)});
}

function parseStudySubtitles(input){
 const source=String(input).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
 if(!source||source.includes('\uFFFD')||source.includes('\0'))throw Error('无法读取字幕，请用 UTF-8 或带 BOM 的 UTF-16 保存。');
 if(/^\s*\[Events\]\s*$/im.test(source))return parseAssSubtitles(source);
 const cues=[];
 for(const group of source.split(/\n[ \t]*\n+/)){
   const lines=group.split('\n');
   if(/^(WEBVTT(?:\s|$)|NOTE(?:\s|$)|STYLE\s*$|REGION\s*$)/.test(lines[0]))continue;
   const row=lines.findIndex((line,i)=>i<2&&line.includes('-->'));
   if(row<0)continue;
   const timing=lines[row].trim().match(/^(\S+)\s+-->\s+(\S+)(?:\s+.*)?$/);
   const start=subtitleMilliseconds(timing?.[1]),end=subtitleMilliseconds(timing?.[2]);
   if(!Number.isFinite(start)||!(end>start))throw Error('有一条字幕的起止时间无法读取。');
   const payload=lines.slice(row+1);
   const translated=payload.findIndex(line=>/^(?:中文|译文|翻译|ZH)\s*[:：]/i.test(line));
   const translation=translated<0?'':subtitleText(payload.splice(translated).join('\n')).replace(/^[^:：]*[:：]\s*/,'');
   const text=subtitleText(payload.join('\n'));
   if(text)cues.push(translation?{start,end,text,translation}:{start,end,text});
   if(cues.length>4000)throw Error('字幕超过 4,000 句，请拆分后导入。');
 }
 if(!cues.length)throw Error('找不到带时间戳的字幕，请检查 SRT、WebVTT、ASS 或 SSA 文件。');
 return cues.sort((a,b)=>a.start-b.start);
}

if(typeof module!=='undefined')module.exports={parseStudySubtitles,subtitleMilliseconds,groupSimultaneousCues};
