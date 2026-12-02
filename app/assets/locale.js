'use strict';

// The authored Chinese strings remain the source for the Chinese UI.
const interfaceLang=()=>state.showChinese?'zh-CN':state.lang==='ja'?'ja':'en';
function localeText(zh,en,ja){return state.showChinese?zh:state.lang==='ja'?ja:en;}

const interfaceCopy=new Map(), unparsedInterfaceCopy=[];
let interfacePattern, interfaceCopyReady=false;
function loadInterfaceCopy(){
 return Promise.all(['locale-copy','locale-rooms-copy'].map(loadAssetScript)).then(()=>{interfaceCopyReady=true;});
}
function addInterfaceCopy(lines){
  unparsedInterfaceCopy.push(lines);
  interfacePattern=null;
}

function prepareInterfaceCopy(){
  if(!unparsedInterfaceCopy.length)return;
  for(const lines of unparsedInterfaceCopy){
    for(const line of lines.trim().split('\n')){
      const [zh,en,ja]=line.trim().split('|');
      if(zh&&en&&ja)interfaceCopy.set(zh,[en,ja]);
    }
  }
  unparsedInterfaceCopy.length=0;
}

function localizedCopy(value,language){
  if(language==='zh-CN'||!/[\p{Script=Han}]/u.test(value))return value;
  prepareInterfaceCopy();
  if(!interfaceCopy.size)return value;
  const i=language==='ja'?1:0;
  const exact=interfaceCopy.get(value.trim());
  if(exact)return value.replace(value.trim(),()=>exact[i]);
  interfacePattern??=new RegExp([...interfaceCopy.keys()].filter(k=>k.length>1).sort((a,b)=>b.length-a.length)
    .map(key=>key.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'g');
  return value.replace(/(?:已读至)?第\s*(\d+)\s*(?:\/\s*(\d+)\s*)?页/g,(whole,page,total)=>{
      if(language==='ja')return whole.startsWith('已读至')?'読書位置 '+page+(total?' / '+total:'')+' ページ':page+(total?' / '+total:'')+' ページ';
      return (whole.startsWith('已读至')?'Read to page ':'Page ')+page+(total?' / '+total:'');
    })
    .replace(/第\s*(\d+)\s*拍后下降/g,(_,n)=>language==='ja'?n+'拍の後に下降':'Drops after mora '+n)
    .replace(/([ァ-ヿぁ-ゟ]|助词)\s*([高低])(?=[，、, ]|$)/gu,
      (whole,unit,pitch)=>unit+' '+(language==='ja'?pitch:pitch==='高'?'high':'low'))
    .replace(/第\s*(\d+)\s*个(?:单)?词/g,(_,n)=>language==='ja'?'単語 '+n:'Word '+n)
    .replace(interfacePattern,key=>interfaceCopy.get(key)[i])
    .replace(/(\d)\s*([项组次句天页条份段个套词])(?![\p{Script=Han}])/gu,(whole,n,unit)=>n+(interfaceCopy.get(unit)?.[i]??unit))
    .replace(/([\p{Script=Latin}])  +/gu,'$1 ');
}

const originalText=new WeakMap(),originalAttributes=new WeakMap();
const copyAttributes=['aria-label','placeholder','title','alt','label'];
const userCopy='[data-user-copy], [contenteditable], script, style, .message-body, .bubble[lang], .reader-text, .book-prose, .personal-current, .personal-cue span[lang], .food-names, [lang=en]:not(html), [lang=ja]:not(html), [lang=zh-CN]:not(html), strong[lang], [data-chinese-hint], .zh-hint, .book-translation';

function translateTextNode(node,language){
  if(!node.parentElement||node.parentElement.closest(userCopy))return;
  const value=node.data, cache=originalText.get(node);
  const original=cache&&value===cache.localized?cache.original:value;
  const localized=localizedCopy(original,language);
  if(localized!==value)node.data=localized;
  if(original!==localized)originalText.set(node,{original,localized});else originalText.delete(node);
}

function translateAttributes(element,language){
  let saved=originalAttributes.get(element);
  for(const attr of copyAttributes){
    const value=element.getAttribute(attr);
    if(value===null)continue;
    const cache=saved?.[attr], original=cache&&value===cache.localized?cache.original:value;
    const localized=localizedCopy(original,language);
    if(localized!==value)element.setAttribute(attr,localized);
    if(original!==localized){
      saved??={};
      saved[attr]={original,localized};
      originalAttributes.set(element,saved);
    }else if(saved)delete saved[attr];
  }
}

function localizeTree(root,language){
  if(root.nodeType===Node.TEXT_NODE){translateTextNode(root,language);return;}
  if(root.nodeType!==Node.ELEMENT_NODE||root.closest(userCopy))return;
  if(copyAttributes.some(a=>root.hasAttribute(a)))translateAttributes(root,language);
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  for(let node=walker.nextNode();node;node=walker.nextNode())translateTextNode(node,language);
  for(const element of root.querySelectorAll(copyAttributes.map(a=>'['+a+']').join(',')))translateAttributes(element,language);
}

let activeInterfaceLang;
const observeLocales=observer=>observer.observe(document.body,{
  subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:copyAttributes
});
const localeObserver=new MutationObserver(changes=>{
  localeObserver.disconnect();
  const roots=new Set();
  for(const change of changes){
    if(change.type==='attributes'){translateAttributes(change.target,activeInterfaceLang);continue;}
    if(change.type==='characterData')roots.add(change.target);
    else for(const element of change.addedNodes)roots.add(element);
  }
  for(const root of roots)if(root.isConnected)localizeTree(root,activeInterfaceLang);
  observeLocales(localeObserver);
});

function syncInterfaceLocale(){
  const language=interfaceLang();
  if(activeInterfaceLang===language||language!=='zh-CN'&&!interfaceCopyReady)return;
  const previous=activeInterfaceLang;
  activeInterfaceLang=language;
  localeObserver.disconnect();
  if(previous){
    const notice=document.querySelector('#toast');
    notice.classList.remove('show');
    notice.replaceChildren();
  }
  document.documentElement.lang=language;
  document.body.dataset.interfaceLang=language;
  if(previous||language!=='zh-CN')localizeTree(document.body,language);
  if(language!=='zh-CN')observeLocales(localeObserver);
}
