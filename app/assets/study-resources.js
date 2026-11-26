'use strict';

const studyResources = ['lexicon','library-data','book-data','word-card-defaults','lookup-order'];
const assetScriptLoads = new Map();
let studyResourcesReady=false,studyResourceLoad=null;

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
  for(const word of WORDS.concat(LEXICON,EXT_WORDS,TYPEWORDS_WORDS,WORK_WORDS,BOOK_WORDS))studyWordMap.set(word.id,word);
  for(const sentence of SENTENCES)sentenceMap.set(sentence.id,sentence);
  for(const grammar of GRAMMAR)grammarMap.set(grammar.id,grammar);
  readingBooks.unshift(BOOK_DATA);
  currentBook ??= BOOK_DATA;
  studyResourcesReady=true;
 }).finally(()=>{studyResourceLoad=null;});
 return studyResourceLoad;
}

function withStudyResources(action) {
 if(studyResourcesReady)return action();
 const source=route;
 toast('正在读取本机资料…');
 return loadStudyResources().then(()=>{
  if(route===source)action();
 },()=>toast('资料读取失败，请重试。'));
}
