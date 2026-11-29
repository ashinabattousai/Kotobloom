'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try {
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
   const respond=(event,token,items)=>queueMicrotask(()=>NativeEvent(event,{token,items}));
   window.dictionaryRequests=[];
   window.Android={
    loadSettings:()=>JSON.stringify({providers:[],active:''}),
    stopSpeech(){},
    listUserDictionaries(token){
     respond('userDictionaryList',token,[{id:1,title:'测试词典',revision:'1',terms:12,metadata:0}]);
    },
    importUserDictionary(){NativeEvent('userDictionaryChanged',{message:'词典已导入。'});},
    lookupUserDictionaries(raw,token){
     const forms=JSON.parse(raw);
     dictionaryRequests.push(forms);
     const word=forms.some(([term])=>term==='食べる')?'食べる':'クラスメイト';
     respond('userDictionaryLookup',token,[{word,reading:'',title:'测试词典',definition:'<b>离线释义</b>',pitch:[]}]);
    }
   };
  });
  await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  await page.locator('.dock-search').click();
  await page.locator('[data-action=dictionary-manager]').click();
  await page.getByText('测试词典',{exact:true}).waitFor();
  await page.locator('#dictionary-import').click();
  await page.locator('[data-action=close]').first().click();
  await page.locator('#lookup-input').fill('食べさせられなかった');
  await page.locator('#lookup-input').press('Enter');
  const result=page.locator('#user-dictionary-results');
  await result.getByRole('heading',{name:'食べる'}).waitFor();
  assert.equal(await result.locator('.dictionary-definition').innerText(),'<b>离线释义</b>');
  assert.equal(await result.locator('b').count(),0);
  await page.evaluate(()=>openBook(3));
  await page.getByRole('button',{name:'クラスメイト',exact:true}).first().click({position:{x:2,y:12}});
  await page.locator('#book-user-dictionaries .dictionary-entry').waitFor();
  assert.ok(await page.evaluate(()=>dictionaryRequests.at(-1).some(([word])=>word==='くらすめいと')));
  await page.keyboard.press('Escape');

  await page.evaluate(()=>{
   const word={id:'custom-fsrs-test',lang:'ja',word:'食べる',reading:'たべる',meaning:'吃'};
   state.custom.push(word);
   review={ids:[word.id],cards:[word],revealed:false,index:0};
   nav('words');
  });
  await page.locator('[data-action=reveal]').click();
  assert.deepEqual(await page.locator('.ratings small').allTextContents(),['10 分钟','1 天','2 天','8 天']);
  await page.locator('[data-action=rate][data-value=good]').click();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('kotobloom.learning')).progress['custom-fsrs-test'].s),2.3065);

  await page.evaluate(()=>{
   const record=document.getElementById('record-mini');
   record.hidden=false;
   record.setAttribute('data-playing','');
  });
  await page.waitForFunction(()=>document.body.dataset.floatingPlayer==='record');
  await page.evaluate(()=>{
   const personal=document.getElementById('music-mini');
   personal.hidden=false;
   personal.setAttribute('data-playing','');
  });
  await page.waitForFunction(()=>document.body.dataset.floatingPlayer==='personal');
  assert.equal(await page.locator('#media-mini-slot > aside:visible').count(),1);
  await page.evaluate(()=>document.body.classList.add('keyboard-open'));
  assert.equal(await page.locator('#media-mini-slot').isVisible(),false);
  assert.deepEqual(errors,[]);
  console.log('PASS: Android bridge fixture, longest-form lookup, escaped definitions, real review and mini player switching.');
 } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
