(function(root){
  'use strict';
  const foodDiary=typeof module!=='undefined'?require('./food-diary.js'):root.FoodDiary;
  // FSRS-6 model with the published default weights and 90% target retention.
  // https://github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm
  const weights=[0.212,1.2931,2.3065,8.2956,6.4133,0.8334,3.0194,0.001,
    1.8722,0.1666,0.796,1.4835,0.0614,0.2629,1.6483,0.6014,1.8729,0.5425,0.0912,0.0658,0.1542];
  const ratingNames=['again','hard','good','easy'];
  const dayMs=86400000;
  const legacyStability=[0.5,1,3,7,14,30];
  const factor=0.9**(-1/weights[20])-1;
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
  const initialDifficulty=grade=>weights[4]-Math.expm1((grade-1)*weights[5]);
  function hasMemory(p){
    return p&&Number.isFinite(p.s)&&p.s>=0.01&&p.s<=36500&&
      Number.isFinite(p.d)&&p.d>=1&&p.d<=10&&Number.isFinite(p.lastReview)&&p.lastReview>=0&&
      Number.isSafeInteger(p.lapses)&&p.lapses>=0&&p.lapses<=p.reviews;
  }
  function memoryState(previous,now){
    if(hasMemory(previous))return previous;
    if(!previous?.reviews)return null;
    const step=clamp(Math.trunc(previous.step)||0,0,5);
    // Estimate the last review from the legacy interval. Preserve its stored due date.
    const s=legacyStability[step];
    const lastReview=Number.isFinite(previous.due)?clamp(previous.due-s*dayMs,0,now):Math.max(0,now-s*dayMs);
    return {s,d:5,lastReview,lapses:0};
  }
  function retrievability(previous,now=Date.now()){
    const memory=memoryState(previous,now);
    if(!memory)return null;
    const elapsedDays=Math.max(0,now-memory.lastReview)/dayMs;
    return (1+factor*elapsedDays/memory.s)**-weights[20];
  }
  function nextMemory(memory,grade,now){
    if(!memory)return {s:weights[grade-1],d:clamp(initialDifficulty(grade),1,10)};
    const {s,d,lastReview}=memory;
    const r=(1+factor*Math.max(0,now-lastReview)/dayMs/s)**-weights[20];
    let stability;
    if(now-lastReview<dayMs){
      const growth=Math.exp(weights[17]*(grade-3+weights[18]))*s**-weights[19];
      stability=s*(grade>=2?Math.max(1,growth):growth);
    }else if(grade===1){
      const forgotten=weights[11]*d**-weights[12]*((s+1)**weights[13]-1)*Math.exp((1-r)*weights[14]);
      stability=Math.min(s/Math.exp(weights[17]*weights[18]),forgotten);
    }else{
      const modifier=grade===2?weights[15]:grade===4?weights[16]:1;
      stability=s*(1+Math.exp(weights[8])*(11-d)*s**-weights[9]*Math.expm1((1-r)*weights[10])*modifier);
    }
    const damped=d-weights[6]*(grade-3)*(10-d)/9;
    return {s:clamp(stability,0.01,36500),d:clamp(weights[7]*initialDifficulty(4)+(1-weights[7])*damped,1,10)};
  }
  function reviewOptions(previous,now=Date.now()){
    const memory=memoryState(previous,now);
    const states=ratingNames.map((_,index)=>nextMemory(memory,index+1,now));
    // At 90% retention, stability equals the interval in days. Keep rounded grades ordered.
    const days=states.map(({s})=>clamp(Math.round(s),1,36500));
    days[1]=Math.min(days[1],days[2]);
    days[2]=Math.min(36500,Math.max(days[1]+1,days[2]));
    days[3]=Math.min(36500,Math.max(days[2]+1,days[3]));
    const reviews=Math.min(Number.MAX_SAFE_INTEGER,(previous?.reviews||0)+1);
    return Object.fromEntries(ratingNames.map((name,index)=>{
      const interval=index===0?600000:days[index]*dayMs;
      const step=legacyStability.reduce((best,value,i)=>value<=interval/dayMs?i:best,0);
      const lapses=Math.min(reviews,(memory?.lapses||0)+Number(index===0&&!!memory));
      return [name,{...states[index],step,due:now+interval,reviews,lastReview:now,lapses}];
    }));
  }
  function schedule(previous,rating,now=Date.now()){
    if(!ratingNames.includes(rating))throw Error('Invalid rating');
    return reviewOptions(previous,now)[rating];
  }
  function reviewIntervalText(ms){
    if(ms<dayMs)return String(Math.round(ms/60000))+' 分钟';
    return String(Math.round(ms/dayMs))+' 天';
  }
  const tapeCards=typeof module!=='undefined'?require('./context-card-data.js'):root.TapeCards;
  const intervals=[1,3,7,14,30,60];
  function scheduleSkill(previous,rating,now=Date.now()){
    if(!ratingNames.includes(rating)) throw Error('Invalid rating');
    const step=Math.max(0,Math.min(5,Number(previous?.step)||0));
    if(rating==='again') return {step:0,due:now+600000,reviews:(previous?.reviews||0)+1};
    const next=rating==='hard'?Math.max(0,step-1):Math.min(5,step+(rating==='easy'?2:1));
    const days=rating==='hard'?1:intervals[Math.min(5,step+(rating==='easy'?1:0))];
    return {step:next,due:now+days*86400000,reviews:(previous?.reviews||0)+1};
  }
  function day(date=new Date()){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;}
  const maxStudyDayMs=26*60*60*1000;
  function validateStudyLog(source){
    const clean={};
    for(const [key,value] of Object.entries(source||{})){
      if(!/^\d{4}-\d{2}-\d{2}$/.test(key)||!value||!Number.isFinite(Date.parse(key))||
        new Date(key).toISOString().slice(0,10)!==key)continue;
      const ms=Number.isSafeInteger(value.ms)&&value.ms>0?Math.min(value.ms,maxStudyDayMs):0;
      const checkedIn=value.checkedIn===true;
      if(ms||checkedIn)clean[key]={ms,checkedIn};
    }
    return clean;
  }
  function addStudyTime(log,start,end){
    let changed=false;
    while(start<end){
      const date=new Date(start),key=day(date);
      const stop=Math.min(end,date.setHours(24,0,0,0));
      const previous=log[key];
      const ms=Math.min(maxStudyDayMs,(previous?.ms||0)+stop-start);
      if(ms!==previous?.ms){log[key]={ms,checkedIn:previous?.checkedIn===true};changed=true;}
      start=stop;
    }
    return changed;
  }
  function studyStreak(log,today=new Date()){
    const date=new Date(today);
    date.setHours(12,0,0,0);
    if(!log[day(date)]?.checkedIn)date.setDate(date.getDate()-1);
    let streak=0;
    while(log[day(date)]?.checkedIn){streak++;date.setDate(date.getDate()-1);}
    return streak;
  }
  function normalize(s){return String(s).normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu,'');}
  function compare(a,b) {
    a=normalize(a);
    b=normalize(b);
    if(!a||!b)return null;
    if(a===b)return 100;
    if(a.length<b.length)[a,b]=[b,a];
    let row=Int32Array.from({length:b.length+1},(_,i)=>i);
    let next=new Int32Array(row.length);
    for(let i=1;i<=a.length;i++){
      next[0]=i;
      for(let j=1;j<=b.length;j++)
        next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));
      [row,next]=[next,row];
    }
    return Math.round((1-row[b.length]/a.length)*100);
  }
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
  function emptyLearning() {
    return validateImport({version:1,lang:'en',custom:[],progress:{}});
  }
  function validateImport(s){
    if(!s||s.version!==1||!['en','ja'].includes(s.lang)||!Array.isArray(s.custom)||s.custom.length>5000||!s.progress||typeof s.progress!=='object'||Array.isArray(s.progress))throw Error('不是有效的言芽学习备份');
    const clean={version:1,lang:s.lang,progress:{},daily:{},custom:[],chats:{en:[],ja:[],pair:[]},scenarios:{en:'daily',ja:'daily',pair:'daily'},completed:{},levels:{en:'CET-4 / B1',ja:'JLPT N2'},goal:10};
    clean.skillProgress=validateSkillProgress(s.skillProgress);
    clean.foodDiary=foodDiary?.validate(s.foodDiary,day());
    clean.studyLog=validateStudyLog(s.studyLog);
    for(const [k,v] of Object.entries(s.progress)){if(k.length>100||!v||!Number.isFinite(v.due)||!Number.isInteger(v.step)||v.step<0||v.step>5||!Number.isSafeInteger(v.reviews)||v.reviews<0)throw Error('复习记录无效');if(Object.hasOwn(Object.prototype,k))throw Error('复习记录无效');clean.progress[k]={due:v.due,step:v.step,reviews:v.reviews,...(hasMemory(v)?{s:v.s,d:v.d,lastReview:v.lastReview,lapses:v.lapses}:{})};}
    for(const w of s.custom){if(!w||!['en','ja'].includes(w.lang)||!['id','word','meaning','example','translation'].every(k=>typeof w[k]==='string'&&w[k].length<=2000)||!/^custom-/.test(w.id))throw Error('词条无效');clean.custom.push({id:w.id,lang:w.lang,word:w.word,meaning:w.meaning,example:w.example,translation:w.translation,reading:String(w.reading||'').slice(0,200),source:String(w.source||'').slice(0,200),...tapeCards?.cardMetadata(w)});}
    clean.syncDeleted={};
    for(const [id,at] of Object.entries(s.syncDeleted||{}).slice(0,10000))
      if(id.startsWith('custom-')&&id.length<=2000&&Number.isSafeInteger(at)&&at>0)clean.syncDeleted[id]=at;
    for(const [k,v] of Object.entries(s.daily||{}))if(/^\d{4}-\d\d-\d\d$/.test(k)&&Number.isFinite(v)&&v>=0)clean.daily[k]=v;
    for(const lang of ['en','ja','pair']){clean.chats[lang]=(Array.isArray(s.chats?.[lang])?s.chats[lang]:[]).filter(m=>m&&['user','assistant'].includes(m.role)&&typeof m.content==='string').slice(-80).map(m=>({role:m.role,content:m.content.slice(0,12000)}));if(typeof s.levels?.[lang]==='string')clean.levels[lang]=s.levels[lang].slice(0,100);}
    for(const lang of ['en','ja','pair'])if(['cafe','work','travel','opinion','daily'].includes(s.scenarios?.[lang]))clean.scenarios[lang]=s.scenarios[lang];
    for(const [k,v] of Object.entries(s.completed||{}))if(k.length<100&&v===true)clean.completed[k]=true;
    clean.showChinese=s.showChinese!==false;
    clean.tapeAutoplay=s.tapeAutoplay!==false;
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
    clean.onlineBooks=Array.isArray(s.onlineBooks)
      ? [...new Set(s.onlineBooks.slice(0,100).filter(id=>typeof id==='string'&&/^(?:aozora-\d{1,8}|ln-[a-f0-9-]{36})$/.test(id)))] : [];
    clean.bookContextCards={};
    for(const [id,item] of Object.entries(s.bookContextCards||{}).slice(0,1500)){
      if(!/^bookctx-(pancreas|aozora-[0-9]{1,8}|(?:local|ln)-[a-f0-9-]{36})-\d{1,4}-\d{1,4}-\d{1,8}$/.test(id)||!item||typeof item.word!=='string')continue;
      clean.bookContextCards[id]=Object.fromEntries(Object.entries({word:160,lemma:160,reading:160,meaning:600,sentence:300,title:160})
        .map(([field,limit])=>[field,String(item[field]||'').slice(0,limit)]));
    }
    clean.localBooks=(Array.isArray(s.localBooks)?s.localBooks:[]).slice(0,40)
      .filter(item=>item&&/^local-[a-f0-9-]{36}$/.test(item.id)&&typeof item.title==='string'&&item.title.trim())
      .map(item=>({id:item.id,title:item.title.trim().slice(0,160),author:String(item.author||'').slice(0,120),
        kind:['EPUB','PDF'].includes(item.kind)?item.kind:'TXT',source:'本地读物',cover:'indigo',local:true,
        ...(Number.isInteger(item.pages)&&item.pages>0&&item.pages<10000?{pages:item.pages}:{})}));
    clean.onlineBookInfo={};
    for(const id of clean.onlineBooks){
      const item=s.onlineBookInfo?.[id];
      if(!item||typeof item.title!=='string'||!item.title.trim())continue;
      if(id.startsWith('ln-')){
        clean.onlineBookInfo[id]={id,title:item.title.slice(0,160),author:String(item.author||'').slice(0,120),
          ...(item.web===true?{source:'网文书源',kind:'网文',web:true,bid:/^(?:b7-)?\d{1,15}$/.test(item.bid)?item.bid:''}:{source:'轻小说书源',kind:'轻小说'}),summary:String(item.summary||'').slice(0,600),cover:'plum',dynamic:true,
          ...(Number.isInteger(item.pages)&&item.pages>0&&item.pages<10000?{pages:item.pages}:{})};
        continue;
      }
      if(typeof item.sourceUrl!=='string'||!/^https:\/\/www\.aozora\.gr\.jp\/cards\/\d{6}\/card\d+\.html$/.test(item.sourceUrl))continue;
      clean.onlineBookInfo[id]={id,title:item.title.slice(0,160),author:String(item.author||'').slice(0,120),
        source:'青空文庫',kind:String(item.kind||'').slice(0,32),summary:String(item.summary||'').slice(0,230),
        cover:['moss','plum','indigo'].includes(item.cover)?item.cover:'moss',sourceUrl:item.sourceUrl,dynamic:item.dynamic===true,
        ...(Number.isInteger(item.pages)&&item.pages>0&&item.pages<10000?{pages:item.pages}:{})};
    }
    const readPosition=value=>{
      if(!value||!Number.isInteger(value.page)||value.page<0||value.page>=10000) return null;
      return {
        page:value.page,
        paragraph:Math.max(0,Math.min(2000,Number.isInteger(value.paragraph)?value.paragraph:0)),
        ...(Number.isInteger(value.fragment)?{fragment:Math.min(3000,Math.max(0,value.fragment))}:{}),
        offset:Math.max(-200,Math.min(3000,Number(value.offset)||0))
      };
    };
    for(const [bookId,reading] of Object.entries(s.books||{}).slice(0,150)){
      if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(bookId)||bookId.length>64||Object.hasOwn(Object.prototype,bookId))continue;
      const position=readPosition(reading);
      if(!position)continue;
      const bookmark=readPosition(reading.bookmark);
      const bookmarkList=(Array.isArray(reading.bookmarks)?reading.bookmarks:bookmark?[bookmark]:[])
        .map(item=>{
          const mark=readPosition(item);
          return mark?{...mark,excerpt:String(item.excerpt||'').slice(0,140)}:null;
        }).filter(Boolean).slice(0,40);
      clean.books[bookId]={
        ...position,fontSize:Math.max(16,Math.min(32,Number(reading.fontSize)||22)),
        updatedAt:Number.isFinite(reading.updatedAt)?reading.updatedAt:0,
        ...(reading.favorite===true?{favorite:true}:{}),
        ...(bookmarkList.length?{bookmark:bookmarkList[0],bookmarks:bookmarkList}:{})
      };
    }
    clean.localGames=(Array.isArray(s.localGames)?s.localGames:[]).slice(0,250)
      .filter(item=>item&&/^local-[a-z0-9-]{1,40}$/.test(item.id)&&typeof item.name==='string'&&item.name.trim())
      .map(item=>({id:item.id,name:item.name.trim().slice(0,120),
        platform:['PC','Switch','PlayStation','Xbox','Mobile','Other'].includes(item.platform)?item.platform:'Other',
        ...(Number.isInteger(item.minutes)&&item.minutes>=0&&item.minutes<=600000?{minutes:item.minutes}:{}),
        ...(Number.isSafeInteger(item.steamAppId)&&item.steamAppId>0&&item.steamAppId<2**32?{steamAppId:item.steamAppId}:{}),
        ...(['ja','en','other'].includes(item.lang)?{lang:item.lang}:{})}));
    clean.gameNotes={};
    for(const [id,item] of Object.entries(s.gameNotes||{}).slice(0,500)){
      if(!/^(steam-[1-9]\d{0,9}|local-[a-z0-9-]{1,40})$/.test(id)||!item||typeof item!=='object')continue;
      clean.gameNotes[id]={
        status:['backlog','playing','completed','paused','dropped'].includes(item.status)?item.status:'backlog',
        rating:Number.isInteger(item.rating)?Math.max(0,Math.min(10,item.rating)):0,
        note:String(item.note||'').slice(0,2400),
        words:[...new Set((Array.isArray(item.words)?item.words:[]).filter(id=>typeof id==='string'&&/^custom-[a-z0-9-]{1,80}$/.test(id)))].slice(0,50)
      };
    }
    clean.visualStyle=['mineradio','liquid-apple'].includes(s.visualStyle)?s.visualStyle:'';
    clean.theme=['light','dark','system'].includes(s.theme)?s.theme:'system';
    clean.appearance=['solid','medium'].includes(s.appearance)?s.appearance:'glass';
    const fontPreference=value=>['system','sans','serif'].includes(value)?value:'system';
    clean.studyFonts={ja:fontPreference(s.studyFonts?.ja),en:fontPreference(s.studyFonts?.en)};
    const prefs=s.readerPrefs;
    if(prefs&&typeof prefs==='object')clean.readerPrefs=typeof cleanReaderPrefs==='function'?cleanReaderPrefs(prefs):{
      paper:['paper','sepia','sage','night'].includes(prefs.paper)?prefs.paper:'',
      font:['serif','sans','system'].includes(prefs.font)?prefs.font:'',
      lineHeight:['compact','normal','relaxed'].includes(prefs.lineHeight)?prefs.lineHeight:'normal',
      showRuby:prefs.showRuby!==false,
      showNotes:prefs.showNotes!==false
    };
    clean.tapeTheme=['studio','clubroom','after-school','original','p5r','p3r','lotm'].includes(s.tapeTheme)?s.tapeTheme:'studio';
    // Cover choices are per theme. Never import a path, URL or image into a backup.
    for(const theme of ['p5r','p3r']){
      const index=s.personaCovers?.[theme];
      if(Number.isInteger(index)&&index>=0&&index<4)(clean.personaCovers??={})[theme]=index;
    }
    clean.goal=Math.max(5,Math.min(50,Number(s.goal)||10));return clean;
  }
  const api={schedule,scheduleSkill,reviewOptions,reviewIntervalText,retrievability,day,compare,emptyLearning,validateImport,emptySkillProgress,addStudyTime,studyStreak};root.Core=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
