'use strict';

let bookWordWorker, bookWorkerIdle, bookWorkKey = 0;
let liveBookWarmup;
const bookWorkerRequests = new Map();
const bookDefinitionRequests = new Map();
let gaijiTable;

function loadBookGaiji() {
  if (!gaijiTable) gaijiTable = bookAsset('gaiji').catch(()=>({}));
  return gaijiTable;
}

async function parseLiveAozora(meta, source, selector='.main_text', allowEmpty=false) {
  const gaiji = await loadBookGaiji();
  const markup = source.replace(/<img\b[^>]*>/gi,tag=>{
    const tagId = /\/([12]-\d\d-\d\d)\.png"/.exec(tag)?.[1];
    return tagId ? gaiji[tagId] || '※' : '';
  }).replace(/<(?:iframe|frame|link|object|embed|source|video|audio)\b[^>]*>/gi,'');
  const doc = new DOMParser().parseFromString(markup,'text/html');
  const main = doc.querySelector(selector);
  if (!main) throw Error('源站未返回可阅读的正文。');

  const pages = [], chapters = [];
  let paragraphs = [], part = '', rubies = [], heading = '', length = 0;
  function page() {
    if (!paragraphs.length) return;
    pages.push({heading,paragraphs});
    paragraphs = [];
    length = 0;
    heading = '';
  }
  function add(text,ruby) {
    if (paragraphs.length && length + text.length > 850) page();
    paragraphs.push({text,ruby});
    length += text.length;
  }
  function flush() {
    const text = part.trim();
    if (text) {
      const left = part.length - part.trimStart().length;
      const notes = rubies.map(([from,to,reading])=>[from-left,to-left,reading]);
      let begin = 0;
      while (text.length-begin > 1200) {
        const segment = text.slice(begin,begin+1000);
        let cut = Math.max(segment.lastIndexOf('。'),segment.lastIndexOf('！'),segment.lastIndexOf('？'))+1;
        if (cut<400) cut = 1000;
        let end = begin + cut;
        const crossing = notes.find(([start,finish])=>start<end&&finish>end);
        if (crossing) end = crossing[1];
        if (/[\ud800-\udbff]/.test(text[end-1])) end++;
        add(text.slice(begin,end),notesIn(notes,begin,end));
        begin = end;
      }
      if (begin<text.length) add(text.slice(begin),notesIn(notes,begin,text.length));
    }
    part = '';
    rubies = [];
  }
  const appended = value=>value.replace(/[\r\n\t]+/g,'');
  function walk(node) {
    if (node.nodeType===Node.TEXT_NODE) {
      part += appended(node.nodeValue);
      return;
    }
    const name = node.nodeName;
    if (name==='BR' || /^(H[2-6])$/.test(name)) {
      flush();
      if (name!=='BR') {
        page();
        heading = node.textContent.trim();
        if (heading) chapters.push({title:heading,page:pages.length});
      }
      return;
    }
    if (name==='RUBY') {
      const base = [...node.childNodes].filter(child=>!['RT','RP'].includes(child.nodeName))
        .map(child=>child.textContent).join('');
      const reading = node.querySelector('rt')?.textContent.trim();
      const from = part.length;
      part += appended(base);
      if(reading&&part.length>from) rubies.push([from,part.length,reading]);
      return;
    }
    if (['SCRIPT','STYLE','RT','RP','TEMPLATE','SVG','MATH','NOSCRIPT','NAV'].includes(name)) return;
    for (const child of node.childNodes) walk(child);
    if (['P','DIV','LI','BLOCKQUOTE','SECTION'].includes(name)) flush();
  }
  for (const child of main.childNodes) walk(child);
  flush();
  page();
  if (!pages.length&&!allowEmpty) throw Error('这份原文暂时无法解析。');
  const usableChapters=chapters.filter(item=>item.page<pages.length);
  if (!usableChapters.length||usableChapters[0].page!==0) usableChapters.unshift({title:'正文',page:0});
  return {
    id:meta.id,title:meta.title,author:meta.author,sourceUrl:meta.sourceUrl, online:{dynamic:true},
    startPage:0,pages,chapters:usableChapters,glosses:{}
  };
}

async function parseLocalBook(meta,pack){
 const markup=Array.isArray(pack.sections)?pack.sections:[String(pack.text||'').split(/\r?\n/)
   .map(line=>'<p>'+esc(line)+'</p>').join('')];
 const pages=[],chapters=[];
 for(const section of markup){
  const part=await parseLiveAozora(meta,section,'body',true);
  const offset=pages.length;
  pages.push(...part.pages);
  chapters.push(...part.chapters.map(item=>({...item,page:item.page+offset})));
 }
 if(!pages.length)throw Error('此读物没有可显示的正文。');
 return {id:meta.id,title:meta.title,author:meta.author,local:true,
  online:{dynamic:true},startPage:0,pages,chapters,glosses:{}};
}

function notesIn(notes,begin,end) {
  return notes.filter(([from,to])=>from>=begin&&to<=end).map(([from,to,reading])=>[from-begin,to-begin,reading]);
}

function stopBookWordWorker() {
  bookWordWorker?.terminate();
  bookWordWorker = null;
  for (const waiter of bookWorkerRequests.values()) {
    waiter.reject(Error('暂时无法准备本页点词，请重试。'));
  }
  bookWorkerRequests.clear();
}

function releaseBookWordWorkerLater() {
  clearTimeout(bookWorkerIdle);
  bookWorkerIdle=setTimeout(stopBookWordWorker,45000);
}

function workerBookRows(paragraphs) {
  clearTimeout(bookWorkerIdle);
  if (!bookWordWorker) {
    bookWordWorker = new Worker('book-tokenizer/book-worker.js');
    bookWordWorker.onmessage = ({data})=>{
      const waiter = bookWorkerRequests.get(data.id);
      if (!waiter) return;
      bookWorkerRequests.delete(data.id);
      if (data.error) waiter.reject(Error(data.error));
      else waiter.resolve(data.rows);
    };
    bookWordWorker.onerror = stopBookWordWorker;
  }
  const id = ++bookWorkKey;
  return new Promise((resolve,reject)=>{
    bookWorkerRequests.set(id,{resolve,reject});
    bookWordWorker.postMessage({id,paragraphs});
  });
}

function receiveOnlineBookWords(value) {
  const request = bookDefinitionRequests.get(value?.token);
  if (!request) return;
  clearTimeout(request.timeout);
  bookDefinitionRequests.delete(value.token);
  request.resolve(value.matches||{});
}

function pageDictionary(rows,paragraphs) {
  if (!native || typeof Android.lookupOnlineBookWords!=='function') return Promise.resolve({});
  const keys = new Map();
  for (const line of rows) for (const token of line) {
    const [surface,lemma,reading,base] = token;
    if (base) keys.set(lemma+'\u0001'+base,[lemma,base]);
    if (reading) keys.set(surface+'\u0001'+reading,[surface,reading]);
  }
  for(let lineIndex=0;lineIndex<rows.length&&keys.size<420;lineIndex++){
    const line=rows[lineIndex], notes=paragraphs[lineIndex].ruby;
    for(const [from,to,reading] of notes){
      const surface=paragraphs[lineIndex].text.slice(from,to);
      keys.set(surface+'\u0001'+reading,[surface,reading]);
    }
    for(let start=0;start<line.length&&keys.size<420;start++){
      if(!['名词','动词','形容词','形容动词','专有名词'].includes(line[start][4]))continue;
      let surface=line[start][0],reading=line[start][2];
      for(let end=start+1;end<Math.min(start+4,line.length);end++){
        const row=line[end];
        if(['标点','符号','空白'].includes(row[4])||!row[2])break;
        surface+=row[0];reading+=row[2];
        if(surface.length>16)break;
        if(/[一-龯]/.test(surface))keys.set(surface+'\u0001'+reading,[surface,reading]);
      }
    }
  }
  if (!keys.size) return Promise.resolve({});
  const token = 'book-words-'+(++bookWorkKey);
  return new Promise(resolve=>{
    const timeout=setTimeout(()=>receiveOnlineBookWords({token}),10000);
    bookDefinitionRequests.set(token,{resolve,timeout});
    try { Android.lookupOnlineBookWords(JSON.stringify([...keys.values()].slice(0,420)),token); }
    catch { receiveOnlineBookWords({token}); }
  });
}

async function chineseBookRows(paragraphs){
  const segmenter=window.Intl?.Segmenter?new Intl.Segmenter('zh',{granularity:'word'}):null;
  const fallback=text=>segmenter?Array.from(segmenter.segment(text),part=>part.segment):Array.from(text);
  const encode=word=>[word,word,'','',/[\p{L}\p{N}]/u.test(word)?'中文':'标点',''];
  const rows=[];
  for(let first=0;first<paragraphs.length;){
    let end=first+1,total=paragraphs[first].length;
    while(end<paragraphs.length&&total+1+paragraphs[end].length<8000)total+=1+paragraphs[end++].length;
    const group=paragraphs.slice(first,end);
    first=end;
    const text=group.join('\n');
    let offset=0,words;
    try{
      if(!window.Android||JSON.stringify({text}).length>19500)throw Error();
      const reply=await novelRequest('segmentChinese',{text},3500);
      words=reply.lengths.map(len=>text.slice(offset,(offset+=len)));
      if(offset!==text.length)throw Error();
    }catch{words=fallback(text);}
    // Distribute UTF-16 boundaries back to the source paragraphs, including empty ones.
    let i=0,position=0;
    for(const paragraph of group){
      let rest=paragraph.length;
      const row=[];
      while(rest>0&&i<words.length){
        const word=words[i].slice(position,position+rest);
        row.push(encode(word));rest-=word.length;position+=word.length;
        if(position===words[i].length){i++;position=0;}
      }
      rows.push(row);
      if(i<words.length&&words[i][position]==='\n'){
        if(++position===words[i].length){i++;position=0;}
      }
    }
  }
  return rows;
}

function prepareLiveBookPage(book,pageNumber) {
  const leaf=book.pages[pageNumber];
  if (leaf.preparation || leaf.tokenRows) return leaf.preparation;
  leaf.preparationError = '';
  leaf.preparation = Promise.resolve().then(async()=>{
      if(book.online.novel)await loadNovelLeaf(book,pageNumber);
      const paragraphs=leaf.paragraphs.map(item=>item.text);
      const sample=paragraphs.join('').slice(0,5000);
      const han=(sample.match(/\p{Script=Han}/gu)||[]).length;
      const kana=(sample.match(/[ぁ-ゖァ-ヺ]/gu)||[]).length;
      leaf.chinese=book.web||han>=8 && kana<=Math.floor(han/60)
        && /[的了这那们着过说麼這們著過說]/u.test(sample);
      if(leaf.chinese)return chineseBookRows(paragraphs);
      return workerBookRows(paragraphs);
    })
    .then(async rows=>{
      leaf.dictionary=leaf.chinese?{}:await pageDictionary(rows,leaf.paragraphs);
      leaf.tokenRows=rows;
      const keep=book.online.recentPages||[];
      keep.push(pageNumber);
      if (keep.length>6) {
        const removed=book.pages[keep.shift()];
        delete removed.tokenRows;
        delete removed.dictionary;
        if(book.web)removed.paragraphs=[];
      }
      book.online.recentPages=keep;
    },error=>{
      leaf.preparationError=error.message;
    }).finally(()=>{
      leaf.preparation=null;
      if (route==='book'&&currentBook===book&&bookPage===pageNumber) {
        if(leaf.paragraphs.length)rememberBook();
        renderBook();
      }
    });
  return leaf.preparation;
}

function cancelLiveBookWarmup() {
  clearTimeout(liveBookWarmup);
}

function prepareNextLiveBookPage(book,page) {
  cancelLiveBookWarmup();
  const next=book.pages[page+1];
  if (!next||next.tokenRows||next.preparation||next.preparationError) return;
  liveBookWarmup=setTimeout(()=>{
    if (route==='book'&&currentBook===book&&bookPage===page&&!document.hidden) prepareLiveBookPage(book,page+1);
  },110);
}

function liveBookParagraph(leaf,index) {
  const item = leaf.paragraphs[index];
  const ruby = Object.fromEntries(item.ruby.map(([from,to,reading])=>[item.text.slice(from,to),reading]));
  return {tokens:leaf.tokenRows[index],ruby,notes:item.ruby};
}
