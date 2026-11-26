'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 const url=pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href;
 try{
  const games=await browser.newPage({viewport:{width:390,height:810}});
  await games.addInitScript(()=>{
   window.gameRequestsSent=[];
   window.Android={loadSettings:()=>'{"providers":[]}',stopSpeech(){},gameOrigin:()=>'',pairGames:()=>'',gameCall:(...args)=>gameRequestsSent.push(args)};
  });
  await games.goto(url);
  await games.locator('label[for=section-games]').click();
  const headers=[];
  for(const [key,title] of [['overview',/放課後ゲーセン/],['library',/游戏库/],['trophies',/成就/],['accounts',/配对服务/]]){
   const tab=games.locator('.room-nav [data-room-view='+key+']');
   await tab.click();
   assert.equal(await tab.getAttribute('aria-current'),'page');
   headers.push(await games.locator('.game-hub h2').first().innerText());
   assert.match(headers.at(-1),title);
  }
  assert.equal(new Set(headers).size,4);
  assert.deepEqual(await games.evaluate(()=>gameRequestsSent),[]);
  await games.getByRole('button',{name:'配对同步服务'}).click();
  await games.getByRole('heading',{name:'配对游戏同步服务'}).waitFor();

  const browserSpeech=await browser.newPage();
  await browserSpeech.addInitScript(()=>{
   window.testVoices=[{lang:'zh-CN',name:'Chinese',default:true},{lang:'en-US',name:'English'}];
   window.testSpoken=[];
   window.SpeechSynthesisUtterance=class {constructor(text){this.text=text;}};
   Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
    getVoices:()=>testVoices,speak:u=>testSpoken.push({text:u.text,lang:u.lang,voice:u.voice?.lang}),cancel(){}
   }});
  });
  await browserSpeech.goto(url);
  await browserSpeech.evaluate(()=>playStudyAudio('日本語','ja'));
  assert.deepEqual(await browserSpeech.evaluate(()=>testSpoken),[],'A Chinese default voice must never say Japanese kanji');
  assert.match(await browserSpeech.locator('#toast').textContent(),/日语/);
  await browserSpeech.evaluate(()=>{testVoices.push({lang:'ja-JP',name:'Japanese'});playStudyAudio('日本語','ja');});
  assert.deepEqual(await browserSpeech.evaluate(()=>testSpoken),[{text:'日本語',lang:'ja-JP',voice:'ja-JP'}]);

  const nativeSpeech=await browser.newPage();
  await nativeSpeech.addInitScript(()=>{
   window.bridgeAudio=[];
   window.Android={loadSettings:()=>'{"providers":[]}',stopSpeech(){},
    speakTracked:(text,lang)=>bridgeAudio.push({mode:'system',text,lang}),
    speakOnline:request=>bridgeAudio.push({mode:'api',...JSON.parse(request)})};
  });
  await nativeSpeech.goto(url);
  const requests=await nativeSpeech.evaluate(()=>{
   state.lang='en';
   settings.speech={mode:'api',model:'tts-1',voice:'alloy'};
   playStudyAudio('日本語','ja');
   settings.speech.japaneseVoice='jf_alpha';
   playStudyAudio('図書館','ja');
   settings.speech={mode:'api',model:'gpt-4o-mini-tts',voice:'alloy'};
   playStudyAudio('明日の会議に参加します。','ja');
   playStudyAudio('Japanese','en');
   return bridgeAudio.map(({mode,text,lang})=>({mode,text,lang}));
  });
  assert.deepEqual(requests,[
   {mode:'system',text:'日本語',lang:'ja-JP'},
   {mode:'api',text:'図書館',lang:'ja'},
   {mode:'api',text:'明日の会議に参加します。',lang:'ja'},
   {mode:'api',text:'Japanese',lang:'en'}
  ]);
  await nativeSpeech.evaluate(()=>{settings.speech={mode:'system'};return nav('lookup');});
  await nativeSpeech.locator('#lookup-input').fill('経済');
  const word=nativeSpeech.locator('.compact-word').filter({has:nativeSpeech.locator('strong[lang=ja]').filter({hasText:/^経済$/})}).first();
  await word.locator('[data-action=speak-word]').click();
  assert.deepEqual(await nativeSpeech.evaluate(()=>bridgeAudio.at(-1)),{mode:'system',text:'経済',lang:'ja-JP'});
  console.log('PASS four independent unpaired game tabs, Japanese kanji lookup, voice selection and online TTS routing');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
