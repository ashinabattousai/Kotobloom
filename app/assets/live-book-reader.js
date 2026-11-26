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

async function parseLiveAozora(meta, source) {
  const gaiji = await loadBookGaiji();
  const markup = source.replace(/<img\b[^>]*>/gi,tag=>{
    const tagId = /\/([12]-\d\d-\d\d)\.png"/.exec(tag)?.[1];
    return tagId ? gaiji[tagId] || '※' : '';
  }).replace(/<(?:iframe|frame|link|object|embed|source|video|audio)\b[^>]*>/gi,'');
  const doc = new DOMParser().parseFromString(markup,'text/html');
  const main = doc.querySelector('.main_text');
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
    if (['SCRIPT','STYLE','RT','RP','TEMPLATE'].includes(name)) return;
    for (const child of node.childNodes) walk(child);
    if (name==='P') flush();
  }
  for (const child of main.childNodes) walk(child);
  flush();
  page();
  if (!pages.length) throw Error('这份原文暂时无法解析。');
  const usableChapters=chapters.filter(item=>item.page<pages.length);
  if (!usableChapters.length||usableChapters[0].page!==0) usableChapters.unshift({title:'正文',page:0});
  return {
    id:meta.id,title:meta.title,author:meta.author,sourceUrl:meta.sourceUrl, online:{dynamic:true},
    startPage:0,pages,chapters:usableChapters,glosses:{}
  };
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

function pageDictionary(rows) {
  if (!native || typeof Android.lookupOnlineBookWords!=='function') return Promise.resolve({});
  const keys = new Map();
  for (const line of rows) for (const token of line) {
    const [surface,lemma,reading,base] = token;
    if (base) keys.set(lemma+'\u0001'+base,[lemma,base]);
    if (reading) keys.set(surface+'\u0001'+reading,[surface,reading]);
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

function prepareLiveBookPage(book,pageNumber) {
  const leaf=book.pages[pageNumber];
  if (leaf.preparation || leaf.tokenRows) return leaf.preparation;
  leaf.preparationError = '';
  leaf.preparation = Promise.resolve().then(()=>workerBookRows(leaf.paragraphs.map(item=>item.text)))
    .then(async rows=>{
      leaf.dictionary=await pageDictionary(rows);
      leaf.tokenRows=rows;
      const keep=book.online.recentPages||[];
      keep.push(pageNumber);
      if (keep.length>6) {
        const removed=book.pages[keep.shift()];
        delete removed.tokenRows;
        delete removed.dictionary;
      }
      book.online.recentPages=keep;
    },error=>{
      leaf.preparationError=error.message;
    }).finally(()=>{
      leaf.preparation=null;
      if (route==='book'&&currentBook===book&&bookPage===pageNumber) {
        rememberBook();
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
