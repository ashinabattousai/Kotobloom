(function(root){
  'use strict';
  const foodDiary=typeof module!=='undefined'?require('./food-diary.js'):root.FoodDiary;
  const intervals=[1,3,7,14,30,60];
  function schedule(previous,rating,now=Date.now()){
    if(!['again','hard','good','easy'].includes(rating)) throw Error('Invalid rating');
    const step=Math.max(0,Math.min(5,Number(previous?.step)||0));
    if(rating==='again') return {step:0,due:now+600000,reviews:(previous?.reviews||0)+1};
    const next=rating==='hard'?Math.max(0,step-1):Math.min(5,step+(rating==='easy'?2:1));
    const days=rating==='hard'?1:intervals[Math.min(5,step+(rating==='easy'?1:0))];
    return {step:next,due:now+days*86400000,reviews:(previous?.reviews||0)+1};
  }
  function day(date=new Date()){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;}
  function normalize(s){return String(s).normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu,'');}
  function compare(a,b){a=normalize(a);b=normalize(b);if(!a||!b)return null;let row=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));row=next;}return Math.round((1-row[b.length]/Math.max(a.length,b.length))*100);}
  function emptySkillProgress(){return {listen:{},read:{},speak:{}};}
  function validateSkillProgress(source){
    const progress=emptySkillProgress();
    for(const skill of Object.keys(progress)){
      for(const [id,value] of Object.entries(source?.[skill]||{})){
        if(!/^[a-z0-9][a-z0-9-]{0,99}$/i.test(id)||Object.hasOwn(Object.prototype,id)||!value||
          !Number.isFinite(value.due)||value.due<0||value.due>8640000000000000||
          !Number.isInteger(value.step)||value.step<0||value.step>5||
          !Number.isSafeInteger(value.attempts)||value.attempts<1||
          !Number.isSafeInteger(value.reviews)||value.reviews<0)continue;
        progress[skill][id]={due:value.due,step:value.step,attempts:value.attempts,reviews:value.reviews};
      }
    }
    return progress;
  }
  function validateImport(s){
    if(!s||s.version!==1||!['en','ja'].includes(s.lang)||!Array.isArray(s.custom)||s.custom.length>5000||!s.progress||typeof s.progress!=='object'||Array.isArray(s.progress))throw Error('不是有效的言芽学习备份');
    const clean={version:1,lang:s.lang,progress:{},daily:{},custom:[],chats:{en:[],ja:[],pair:[]},scenarios:{en:'daily',ja:'daily',pair:'daily'},completed:{},levels:{en:'CET-4 / B1',ja:'JLPT N2'},goal:10};
    clean.skillProgress=validateSkillProgress(s.skillProgress);
    clean.foodDiary=foodDiary?.validate(s.foodDiary);
    for(const [k,v] of Object.entries(s.progress)){if(k.length>100||!v||!Number.isFinite(v.due)||!Number.isInteger(v.step)||v.step<0||v.step>5||!Number.isInteger(v.reviews)||v.reviews<0)throw Error('复习记录无效');clean.progress[k]={due:v.due,step:v.step,reviews:v.reviews};}
    for(const w of s.custom){if(!w||!['en','ja'].includes(w.lang)||!['id','word','meaning','example','translation'].every(k=>typeof w[k]==='string'&&w[k].length<=2000)||!/^custom-/.test(w.id))throw Error('词条无效');clean.custom.push({id:w.id,lang:w.lang,word:w.word,meaning:w.meaning,example:w.example,translation:w.translation,reading:String(w.reading||'').slice(0,200),source:String(w.source||'').slice(0,200)});}
    for(const [k,v] of Object.entries(s.daily||{}))if(/^\d{4}-\d\d-\d\d$/.test(k)&&Number.isFinite(v)&&v>=0)clean.daily[k]=v;
    for(const lang of ['en','ja','pair']){clean.chats[lang]=(Array.isArray(s.chats?.[lang])?s.chats[lang]:[]).filter(m=>m&&['user','assistant'].includes(m.role)&&typeof m.content==='string').slice(-80).map(m=>({role:m.role,content:m.content.slice(0,12000)}));if(typeof s.levels?.[lang]==='string')clean.levels[lang]=s.levels[lang].slice(0,100);}
    for(const lang of ['en','ja','pair'])if(['cafe','work','travel','opinion','daily'].includes(s.scenarios?.[lang]))clean.scenarios[lang]=s.scenarios[lang];
    for(const [k,v] of Object.entries(s.completed||{}))if(k.length<100&&v===true)clean.completed[k]=true;
    clean.studyMode=s.studyMode==='single'?'single':'pair';clean.pairDirection=s.pairDirection==='ja-en'?'ja-en':'en-ja';clean.shadowLang=s.shadowLang==='ja'?'ja':'en';
    clean.studyDeck=['daily','exam','core','custom'].includes(s.studyDeck)?s.studyDeck:'daily';clean.nickname=typeof s.nickname==='string'?s.nickname.slice(0,16):'';
    clean.library={tab:['words','sentences','grammar','daily','saved'].includes(s.library?.tab)?s.library.tab:'words',book:typeof s.library?.book==='string'?s.library.book.slice(0,40):'cet4',sentenceSet:['all','long','annotated'].includes(s.library?.sentenceSet)?s.library.sentenceSet:'annotated',level:['all','N5','N4','N3','N2','N1'].includes(s.library?.level)?s.library.level:'all',grammarLevel:['all','N5','N4','N3','N2','N1'].includes(s.library?.grammarLevel)?s.library.grammarLevel:'all'};
    clean.saved={};for(const [id,value] of Object.entries(s.saved||{}))if(id.length<100&&value===true)clean.saved[id]=true;clean.playbackSpeed=[.8,1,1.2].includes(s.playbackSpeed)?s.playbackSpeed:1;clean.lastStudy=s.lastStudy&&['daily','sentence','lesson'].includes(s.lastStudy.kind)&&typeof s.lastStudy.id==='string'?{kind:s.lastStudy.kind,id:s.lastStudy.id.slice(0,100),title:String(s.lastStudy.title||'').slice(0,200)}:null;
    if(clean.lastStudy?.kind==='lesson'){
      clean.lastStudy.mode=s.lastStudy.mode==='shadow'?'shadow':'listen';
      clean.lastStudy.line=Number.isSafeInteger(s.lastStudy.line)&&s.lastStudy.line>=0?Math.min(999,s.lastStudy.line):0;
    }
    clean.lookupHistory=(Array.isArray(s.lookupHistory)?s.lookupHistory:[]).filter(q=>typeof q==='string'&&q.trim()).map(q=>q.slice(0,160)).slice(0,12);
    clean.library.recent=Array.isArray(s.library?.recent)?s.library.recent.slice(0,8).flatMap(entry=>{
      if(!entry||!['words','daily','sentence','lesson'].includes(entry.kind)||
        typeof entry.id!=='string'||!/^[a-z0-9][a-z0-9-]{0,79}$/i.test(entry.id)||
        !Number.isFinite(entry.updatedAt)||entry.updatedAt<0) return [];
      const item={kind:entry.kind,id:entry.id,updatedAt:entry.updatedAt};
      if(entry.kind==='lesson'){
        item.line=Number.isSafeInteger(entry.line)&&entry.line>=0?Math.min(999,entry.line):0;
        item.mode=entry.mode==='shadow'?'shadow':'listen';
      }
      return [item];
    }):[];
    const typing=s.typingPrefs;
    if(typing&&typeof typing==='object'){
      const kind=['sentence','word','saved','mistakes'].includes(typing.kind)?typing.kind:'sentence';
      const modes=kind==='sentence'?['recall','open','copy','dictation']:['recall','copy','dictation'];
      clean.typingPrefs={kind,mode:modes.includes(typing.mode)?typing.mode:'recall',size:[5,10,20].includes(typing.size)?typing.size:10,sentenceSet:typing.sentenceSet==='annotated'?'annotated':'daily'};
    }
    clean.typingStats={};for(const [id,v] of Object.entries(s.typingStats||{}))if(id.length<120&&v&&Number.isInteger(v.attempts)&&v.attempts>=0&&Number.isInteger(v.errors)&&v.errors>=0)clean.typingStats[id]={attempts:v.attempts,errors:Math.min(v.errors,v.attempts),wrong:v.wrong===true};
    clean.trainingNotes={};for(const [id,text] of Object.entries(s.trainingNotes||{}))if(/^training-r\d{1,3}$/.test(id)&&typeof text==='string')clean.trainingNotes[id]=text.slice(0,4000);
    clean.books={};
    const readPosition=value=>{
      if(!value||!Number.isInteger(value.page)||value.page<0||value.page>=10000) return null;
      return {
        page:value.page,
        paragraph:Math.max(0,Math.min(2000,Number.isInteger(value.paragraph)?value.paragraph:0)),
        offset:Math.max(-200,Math.min(3000,Number(value.offset)||0))
      };
    };
    for(const [bookId,reading] of Object.entries(s.books||{}).slice(0,100)){
      if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(bookId)||bookId.length>64||Object.hasOwn(Object.prototype,bookId))continue;
      const position=readPosition(reading);
      if(!position)continue;
      const bookmark=readPosition(reading.bookmark);
      clean.books[bookId]={
        ...position,fontSize:Math.max(18,Math.min(30,Number(reading.fontSize)||22)),
        updatedAt:Number.isFinite(reading.updatedAt)?reading.updatedAt:0,
        ...(bookmark?{bookmark}:{})
      };
    }
    clean.visualStyle=['mineradio','liquid-apple'].includes(s.visualStyle)?s.visualStyle:'';
    clean.theme=['light','dark','system'].includes(s.theme)?s.theme:'system';
    clean.appearance=s.appearance==='solid'?'solid':'glass';
    const fontPreference=value=>['system','sans','serif'].includes(value)?value:'system';
    clean.studyFonts={ja:fontPreference(s.studyFonts?.ja),en:fontPreference(s.studyFonts?.en)};
    clean.tapeTheme=['studio','clubroom','after-school','original'].includes(s.tapeTheme)?s.tapeTheme:'studio';
    clean.goal=Math.max(5,Math.min(50,Number(s.goal)||10));return clean;
  }
  const api={schedule,day,compare,validateImport,emptySkillProgress};root.Core=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
