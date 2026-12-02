(function(root){
 'use strict';
 function normalize(text){
  return String(text??'').normalize('NFKC').replace(/[’]/g,"'").toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60)).trim();
 }
 const japanese=[];
 function ja(suffix,replacement,input,output,whole=false){
  japanese.push({suffix,replacement,input,output,whole});
 }
 // First undo auxiliary forms, then require a compatible verb/adjective class at each step.
 for(const [suffix,base] of [
  ['なかった','ない'],['なくて','ない'],['なくても','ない'],
  ['ませんでした','ます'],['ません','ます'],['ました','ます'],['まして','ます'],
  ['ていた','て'],['でいた','で'],['ている','て'],['でいる','で'],
  ['ていなかった','て'],['でいなかった','で'],['てない','て'],['でない','で'],
  ['ておく','て'],['でおく','で'],['てしまった','て'],['でしまった','で'],
  ['ちゃった','て'],['じゃった','で']
 ])ja(suffix,base,'surface','surface');
 for(const tail of ['る','ない','ます','た','て','れば','よう','たい']){
  ja(tail,'る','surface','v1');
 }
 for(const [suffix,base] of [
  ['させられる','る'],['させる','る'],['られる','る'],
  ['される','する'],['させる','する'],['できる','する'],
  ['こられる','くる'],['こさせる','くる'],['来られる','来る'],['来させる','来る']
 ]){
  ja(suffix,base,'v1',base==='する'?'vs':/[く来]る$/.test(base)?'vk':'v1');
 }
 for(const [ending,a,i,e,o,past,connective] of [
  ['う','わ','い','え','お','った','って'],
  ['く','か','き','け','こ','いた','いて'],
  ['ぐ','が','ぎ','げ','ご','いだ','いで'],
  ['す','さ','し','せ','そ','した','して'],
  ['つ','た','ち','て','と','った','って'],
  ['ぬ','な','に','ね','の','んだ','んで'],
  ['ぶ','ば','び','べ','ぼ','んだ','んで'],
  ['む','ま','み','め','も','んだ','んで'],
  ['る','ら','り','れ','ろ','った','って']
 ]){
  for(const suffix of [a+'ない',i+'ます',i+'たい',e+'ば',o+'う',past,connective])ja(suffix,ending,'surface','v5');
  for(const suffix of [a+'れる',a+'せる',a+'せられる',e+'る',...(ending==='す'?[]:[a+'される'])])ja(suffix,ending,'v1','v5');
 }
 for(const [base,stem] of [['行く','行'],['いく','い'],['往く','往'],['逝く','逝']]){
  for(const suffix of ['った','って'])ja(stem+suffix,base,'surface','v5',true);
 }
 for(const [base,stems] of [
  ['する',[['し','ます'],['し','た'],['し','て'],['し','ない'],['し','たい'],['す','れば'],['し','よう']]],
  ['くる',[['き','ます'],['き','た'],['き','て'],['こ','ない'],['こ','よう'],['く','れば']]],
  ['来る',[['来','ます'],['来','た'],['来','て'],['来','ない'],['来','よう'],['来','れば']]]
 ]){
  for(const [stem,tail] of stems)ja(stem+tail,base,'surface',base==='する'?'vs':'vk');
 }
 for(const tail of ['かった','くて','くない','くなかった','くなくて','ければ','すぎる','さ']){
  ja(tail,'い','surface','adj-i');
 }
 function japaneseForms(text){
  const forms=[[text,'']];
  const queue=[[text,'surface',0],[text,'v1',0]];
  const seen=new Set(queue.map(([word,rule])=>word+'\t'+rule));
  for(const [word,rule,depth] of queue){
   if(depth>=5)continue;
   for(const step of japanese){
    if(step.input!==rule||!word.endsWith(step.suffix))continue;
    const stem=word.slice(0,-step.suffix.length);
    if(!stem&&!step.whole&&!['vs','vk'].includes(step.output))continue;
    const base=stem+step.replacement,key=base+'\t'+step.output;
    if(seen.has(key))continue;
    seen.add(key);
    if(step.output!=='surface')forms.push([base,step.output]);
    queue.push([base,step.output,depth+1]);
   }
  }
  return forms;
 }

 const englishIrregular=new Map(Object.entries({
  am:'be',is:'be',are:'be',was:'be',were:'be',been:'be',went:'go',gone:'go',
  did:'do',done:'do',had:'have',has:'have',got:'get',gotten:'get',took:'take',
  taken:'take',made:'make',came:'come',saw:'see',seen:'see',said:'say',
  gave:'give',given:'give',wrote:'write',written:'write',ran:'run',ate:'eat',
  eaten:'eat',drank:'drink',drunk:'drink',bought:'buy',thought:'think',taught:'teach',
  mice:'mouse',children:'child',men:'man',women:'woman',feet:'foot',teeth:'tooth',
  chose:'choose',chosen:'choose',drove:'drive',driven:'drive',knew:'know',known:'know',
  threw:'throw',thrown:'throw',grew:'grow',grown:'grow',began:'begin',begun:'begin',
  broke:'break',broken:'break',brought:'bring',built:'build',caught:'catch',drew:'draw',drawn:'draw',
  fell:'fall',fallen:'fall',felt:'feel',found:'find',flew:'fly',flown:'fly',forgot:'forget',forgotten:'forget',
  heard:'hear',hid:'hide',hidden:'hide',held:'hold',kept:'keep',left:'leave',lent:'lend',lost:'lose',
  met:'meet',paid:'pay',rode:'ride',ridden:'ride',rang:'ring',rung:'ring',rose:'rise',risen:'rise',
  sold:'sell',sent:'send',shook:'shake',shaken:'shake',sang:'sing',sung:'sing',sat:'sit',slept:'sleep',
  spoke:'speak',spoken:'speak',stood:'stand',swam:'swim',swum:'swim',told:'tell',wore:'wear',worn:'wear',won:'win',
  better:'good',best:'good',worse:'bad',worst:'bad'
 }));
 function englishForms(text){
  const forms=[[text,'']], seen=new Set([text]);
  const add=base=>{if(base&&base.length>1&&!seen.has(base)){forms.push([base,'']);seen.add(base);}};
  const match=text.match(/^(.*?)([a-z]+)$/);
  if(!match)return forms;
  const [,prefix,word]=match;
  const addWord=base=>add(prefix+base);
  if(englishIrregular.has(word))addWord(englishIrregular.get(word));
  for(const [ending,replacement] of [
   ["'s",''],['ies','y'],['ied','y'],['es',''],['s',''],['ing',''],['ed',''],['est',''],['er','']
  ]){
   if(!word.endsWith(ending)||word.length<=ending.length+1)continue;
   const stem=word.slice(0,-ending.length);
   addWord(stem+replacement);
   if(['ing','ed','est','er'].includes(ending)){
    addWord(stem+'e');
    if(/([^aeiou])\1$/.test(stem))addWord(stem.slice(0,-1));
   }
  }
  return forms;
 }

 function candidates(raw,lang,withinText=false){
  const text=normalize(raw);
  if(!text)return [];
  const japaneseText=lang==='ja'||(lang!=='en'&&/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text));
  let prefixes=[text.slice(0,80)];
  if(withinText){
   const window=Array.from(text).slice(0,18).join('');
   if(japaneseText){
    const letters=Array.from(window.split(/[\p{P}\p{Z}\s]/u)[0]);
    prefixes=letters.map((_,i)=>letters.slice(0,i+1).join('')).reverse();
   }else{
    const phrase=text.match(/^[\p{L}]+(?:['-][\p{L}]+)*(?:[ \t]+[\p{L}]+(?:['-][\p{L}]+)*){0,3}/u)?.[0]||'';
    const words=phrase.split(/\s+/).filter(Boolean);
    prefixes=words.map((_,i)=>words.slice(0,i+1).join(' ')).reverse();
   }
  }
  return prefixes.flatMap(prefix=>(japaneseText?japaneseForms(prefix):englishForms(prefix))
   .map(([term,rule])=>[term,Array.from(prefix).length,rule])).slice(0,320);
 }

 const api={normalize,candidates};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else root.Deinflect=api;
})(globalThis);
