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

function parseStudySubtitles(input){
 const source=String(input).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
 if(!source||source.includes('\uFFFD')||source.includes('\0'))throw Error('无法读取字幕，请用 UTF-8 或带 BOM 的 UTF-16 保存。');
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
 if(!cues.length)throw Error('找不到带时间戳的字幕，请检查 SRT 或 WebVTT 文件。');
 return cues.sort((a,b)=>a.start-b.start);
}

if(typeof module!=='undefined')module.exports={parseStudySubtitles,subtitleMilliseconds};
