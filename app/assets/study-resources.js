'use strict';

const studyResources = ['lexicon','library-data','word-card-defaults','lookup-order'];
const assetScriptLoads = new Map();
let studyResourcesReady=false,studyResourceLoad=null,bookDataReady=false,bookDataLoad=null;
let bookWordsReady=false,bookWordsLoad=null;

function loadAssetScript(name) {
  if(assetScriptLoads.has(name))return assetScriptLoads.get(name);
  const script=document.createElement('script');
  script.src=name+'.js';
  const request=new Promise((resolve,reject)=>{
   script.onload=resolve;
   script.onerror=()=>reject(Error('无法读取 '+name));
   document.head.append(script);
  }).catch(error=>{
   assetScriptLoads.delete(name);
   script.remove();
   throw error;
  });
  assetScriptLoads.set(name,request);
  return request;
}

function loadStudyResources() {
 if(studyResourcesReady)return Promise.resolve();
 if(studyResourceLoad)return studyResourceLoad;
 studyResourceLoad=Promise.all(studyResources.map(loadAssetScript))
 .then(()=>loadAssetScript('typewords-data'))
 .then(()=>loadAssetScript('work-data'))
 .then(()=>{
  loadWordCardDefaults();
  studyWordMap.clear();
  for(const word of WORDS.concat(LEXICON,EXT_WORDS,TYPEWORDS_WORDS,WORK_WORDS))studyWordMap.set(word.id,word);
  for(const sentence of SENTENCES)sentenceMap.set(sentence.id,sentence);
  for(const grammar of GRAMMAR)grammarMap.set(grammar.id,grammar);
  studyResourcesReady=true;
 }).finally(()=>{studyResourceLoad=null;});
 return studyResourceLoad;
}

function loadBookWords() {
 if(bookWordsReady)return Promise.resolve();
 if(bookWordsLoad)return bookWordsLoad;
 bookWordsLoad=Promise.all([loadStudyResources(),loadAssetScript('book-lookup')]).then(()=>{
  for(const word of BOOK_WORDS)studyWordMap.set(word.id,word);
  bookWordsReady=true;
 }).finally(()=>{bookWordsLoad=null;});
 return bookWordsLoad;
}

function loadBookData() {
 if(bookDataReady)return Promise.resolve();
 if(bookDataLoad)return bookDataLoad;
 bookDataLoad=Promise.all([loadBookWords(),loadAssetScript('book-data')]).then(()=>{
  readingBooks[0]=BOOK_DATA;
  bookDataReady=true;
 }).finally(()=>{bookDataLoad=null;});
 return bookDataLoad;
}

function requiresBookData(id) {
 return /^(bookctx-pancreas-|book-ja-)/.test(id);
}

function withBookData(action) {
 const source=route;
 return loadBookData().then(()=>{
  if(route===source)return action();
 },()=>{if(route===source)toast('小说资料读取失败，请重试。');});
}

function withStudyResources(action) {
 if(studyResourcesReady)return action();
 const source=route;
 toast('正在读取本机资料…');
 return loadStudyResources().then(()=>{
  if(route===source)action();
 },()=>toast('资料读取失败，请重试。'));
}
