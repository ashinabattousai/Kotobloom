'use strict';

importScripts('kuromoji.js');

let engine;
const positions = {
  '名詞':'名词','動詞':'动词','形容詞':'形容词','副詞':'副词','助詞':'助词','助動詞':'助动词',
  '接頭詞':'接头词','感動詞':'感叹词','記号':'标点','連体詞':'连体词','接続詞':'接续词'
};
const kana = text=>String(text||'').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));

function tokenizer() {
  if (!engine) engine = new Promise((resolve,reject)=>{
    kuromoji.builder({dicPath:'dict/'}).build((error,loaded)=>{
      if (error) { engine = null; reject(error); }
      else resolve(loaded);
    });
  });
  return engine;
}

function paragraph(tokenizer,text,lemmaReadings) {
  let cursor = 0;
  const words = [];
  for (const item of tokenizer.tokenize(text)) {
    const surface = item.surface_form;
    const at = text.indexOf(surface,cursor);
    if (at < 0) throw Error('分词文本与原文不一致。');
    if (at>cursor) words.push([text.slice(cursor,at),'','','','空白','']);
    const lemma = item.basic_form && item.basic_form!=='*' ? item.basic_form : surface;
    const reading = kana(item.reading);
    let base = reading;
    if (lemma!==surface) {
      if (!lemmaReadings.has(lemma)) {
        lemmaReadings.set(lemma,kana(tokenizer.tokenize(lemma).map(word=>word.reading||'').join('')));
      }
      base = lemmaReadings.get(lemma) || reading;
    }
    const pos = item.pos_detail_1==='固有名詞' ? '专有名词' : positions[item.pos] || item.pos;
    words.push([surface,lemma,reading,base,pos,item.conjugated_form==='*'?'':item.conjugated_form||'']);
    cursor = at + surface.length;
  }
  if (cursor<text.length) words.push([text.slice(cursor),'','','','空白','']);
  return words;
}

self.onmessage = async ({data})=>{
  try {
    const loaded = await tokenizer();
    const readings = new Map();
    self.postMessage({id:data.id,rows:data.paragraphs.map(text=>paragraph(loaded,text,readings))});
  } catch {
    self.postMessage({id:data.id,error:'暂时无法准备本页点词，请重试。'});
  }
};
