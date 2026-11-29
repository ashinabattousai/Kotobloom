'use strict';

const studyResources=['lexicon','library-data'];
const assetScriptLoads = new Map();
let studyResourcesReady=false,studyResourceLoad=null;
let vocabularyReady=false,vocabularyLoad=null;
let workResourcesReady=false,workResourceLoad=null;
let bookDataReady=false,bookDataLoad=null;
let bookWordsReady=false,bookWordsLoad=null;
let lookupResourcesReady=false,lookupResourcesLoad=null;
let grammarReady=false,grammarLoad=null;

function loadAssetScript(name) {
  if(assetScriptLoads.has(name))return assetScriptLoads.get(name);
  const script=document.createElement('script');
  script.src=name+'.js';
  const request=new Promise((resolve,reject)=>{
   script.onload=()=>{script.remove();resolve();};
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

function loadWorkResources(){
 if(workResourcesReady)return Promise.resolve();
 if(workResourceLoad)return workResourceLoad;
 workResourceLoad=Promise.all(['work-data','word-card-defaults'].map(loadAssetScript)).then(()=>{
  applyWordCardDefaults(WORK_WORDS);
  for(const word of WORK_WORDS)studyWordMap.set(word.id,word);
  for(const sentence of WORK_PAIRS)sentenceMap.set(sentence.id,sentence);
  workResourcesReady=true;
 }).finally(()=>{workResourceLoad=null;});
 return workResourceLoad;
}

function loadGrammarResources(){
 if(grammarReady)return Promise.resolve();
 if(grammarLoad)return grammarLoad;
 grammarLoad=loadAssetScript('grammar-data').then(()=>{
  for(const grammar of GRAMMAR)grammarMap.set(grammar.id,grammar);
  grammarReady=true;
 }).finally(()=>{grammarLoad=null;});
 return grammarLoad;
}

function loadStudyVocabulary(){
 if(vocabularyReady)return Promise.resolve();
 if(vocabularyLoad)return vocabularyLoad;
 const library=Promise.all(studyResources.map(loadAssetScript)).then(()=>loadAssetScript('typewords-data'));
 vocabularyLoad=Promise.all([library,loadWorkResources()]).then(()=>{
  appendWorkDecks(BOOKS,LIBRARY_META);
  const vocabulary=WORDS.concat(LEXICON,EXT_WORDS,TYPEWORDS_WORDS);
  applyWordCardDefaults(vocabulary);
  releaseWordCardDefaults();
  studyWordMap.clear();
  for(const word of vocabulary.concat(WORK_WORDS))studyWordMap.set(word.id,word);
  vocabularyReady=true;
 }).finally(()=>{vocabularyLoad=null;});
 return vocabularyLoad;
}

function loadStudyResources() {
 if(studyResourcesReady)return Promise.resolve();
 if(studyResourceLoad)return studyResourceLoad;
 studyResourceLoad=Promise.all([loadStudyVocabulary(),loadGrammarResources(),loadAssetScript('sentence-data')]).then(()=>{
  appendWorkSentences(SENTENCES,LIBRARY_META);
  for(const sentence of SENTENCES)sentenceMap.set(sentence.id,sentence);
  studyResourcesReady=true;
 }).finally(()=>{studyResourceLoad=null;});
 return studyResourceLoad;
}

function loadBookWords() {
 if(bookWordsReady)return Promise.resolve();
 if(bookWordsLoad)return bookWordsLoad;
 bookWordsLoad=Promise.all([loadStudyVocabulary(),loadAssetScript('book-lookup')]).then(()=>{
  for(const word of BOOK_WORDS)studyWordMap.set(word.id,word);
  bookWordsReady=true;
 }).finally(()=>{bookWordsLoad=null;});
 return bookWordsLoad;
}

function loadLookupResources(){
 if(lookupResourcesReady)return Promise.resolve();
 if(lookupResourcesLoad)return lookupResourcesLoad;
 lookupResourcesLoad=Promise.all([loadBookWords(),loadAssetScript('lookup-order')]).then(()=>{
  lookupResourcesReady=true;
 }).finally(()=>{lookupResourcesLoad=null;});
 return lookupResourcesLoad;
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

function prepareStudyRoute(){
 if(route==='words'&&typeof tapeLibraryOpen!=='undefined'&&tapeLibraryOpen)return null;
 if(route==='words'&&!catalogOverview&&library().tab==='saved'&&!bookDataReady&&
    Object.keys(state.saved).some(id=>state.saved[id]&&requiresBookData(id))){
  return {load:loadBookData,message:'正在读取已收藏的小说词句…'};
 }
 if(route==='work'&&!workResourcesReady)return {load:loadWorkResources,message:'正在读取本机资料…'};
 const catalogDetail=route==='words'&&!catalogOverview&&!review?.cards;
 const wordList=catalogDetail&&library().tab==='words';
 if(wordList&&!vocabularyReady)return {load:loadStudyVocabulary,message:'正在读取本机词库…'};
 const needsCorpus=catalogDetail&&!wordList&&library().tab!=='daily'||
  route==='reader'&&reader?.kind!=='daily'&&!reader?.ids.every(id=>sentenceMap.has(id))||
  route==='skill-review';
 return needsCorpus&&!studyResourcesReady?{load:loadStudyResources,message:'正在读取本机资料…'}:null;
}

function afterResources(load,action,error){
 const version=navigationVersion;
 return load().then(()=>{
  if(version===navigationVersion)return action();
 },()=>{if(version===navigationVersion)toast(error);});
}
function withBookData(action) {
 return afterResources(loadBookData,action,'小说资料读取失败，请重试。');
}
function withStudyResources(action) {
 if(studyResourcesReady)return action();
 toast('正在读取本机资料…');
 return afterResources(loadStudyResources,action,'资料读取失败，请重试。');
}
