'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
   const page=await browser.newPage({viewport:{width:1280,height:880}});
   const errors=[];
   page.on('pageerror',error=>errors.push(error.message));
   await page.addInitScript(()=>{
     if(!localStorage.getItem('kotobloom.learning')){
       localStorage.setItem('kotobloom.learning',JSON.stringify({
         version:1,lang:'en',custom:[],progress:{'cet4-1':{step:2,due:1950000000000,reviews:3}},
         saved:{'cet4-1':true},books:{pancreas:{page:7,paragraph:0,offset:-100,fontSize:24,
           bookmark:{page:4,paragraph:0,offset:-100}}},theme:'light'
       }));
     }
   });
   await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
   const button=(action,value)=>page.locator(`[data-action="${action}"]${value?`[data-value="${value}"]`:''}`).first();
   const click=(action,value)=>button(action,value).click();
   const library=async()=>{
     await page.locator('#nav [data-value=words]').click();
     await page.locator('.library-overview').waitFor();
   };
   const saveShot=async name=>{
     if(process.env.KOTOBLOOM_QA_OUT){
       await page.evaluate(()=>scrollTo(0,0));
       await page.mouse.move(4,4);
       await page.screenshot({path:path.join(process.env.KOTOBLOOM_QA_OUT,name+'.png'),animations:'disabled'});
     }
   };
   await library();
   assert.equal(await page.locator('h1').innerText(),'资料库');
   assert.equal(await page.locator('#catalog-search').count(),0);
   await page.locator('#library-recent-heading + .library-rows [data-value=pancreas]').click();
   assert.match(await page.locator('.book-page-count').innerText(),/8\s*\/\s*277/);
   await click('book-contents');
   assert.match(await button('book-goto-mark').innerText(),/第 5 页/);
   await page.keyboard.press('Escape');
   await page.evaluate(()=>appBack());
   assert.equal(await page.locator('h1').innerText(),'资料库');

   await page.locator('#library-book-picker + .choice-trigger').click();
   assert.equal(await page.locator('.choice-group').count(),2);
   await page.locator('#choice-sheet').getByRole('button',{name:/^JLPT N2/}).click();
   assert.match(await page.locator('h1').innerText(),/N2/);
   assert.equal(await page.evaluate(()=>document.activeElement===document.querySelector('h1')),true);
   assert.match(await page.locator('#catalog-search').getAttribute('placeholder'),/^在 .*N2.* 中查找$/);
   const word=await page.evaluate(()=>studyWordMap.get(BOOKS.find(book=>book.id==='n2').ids[0]).word);
   await page.locator('#catalog-search').fill(word);
   assert.ok(await page.locator('.compact-word').count());
   assert.equal(await page.evaluate(()=>catalogResultIds.every(id=>BOOKS.find(book=>book.id==='n2').ids.includes(id))),true);
   await page.locator('#catalog-search').fill('abandon');
   assert.match(await page.locator('.catalog-empty').innerText(),/没有找到匹配内容/);
   await page.locator('.dock-search').click();
   await page.locator('#lookup-input').fill('abandon');
   await page.locator('#lookup-form').evaluate(form=>form.requestSubmit());
   await page.locator('#lookup-results [data-action=word-detail]').first().waitFor();
   await page.evaluate(()=>appBack());
   assert.equal(await page.locator('#catalog-search').inputValue(),'abandon');
   await click('catalog-reset');
   await saveShot('library-book');
   await click('start-review');
   assert.equal(await page.evaluate(()=>review.cards.every(word=>BOOKS.find(book=>book.id==='n2').ids.includes(word.id))),true);
   await click('end-review');
   await click('catalog-typing');
   assert.match(await page.locator('#typing-setup-summary').innerText(),/N2/);
   await click('typing-start');
   assert.equal(await page.evaluate(()=>typingSession.items.every(word=>BOOKS.find(book=>book.id==='n2').ids.includes(word.id))),true);
   await click('typing-exit');
   await page.evaluate(()=>appBack());
   assert.match(await page.locator('h1').innerText(),/N2/);

   await library();
   await click('catalog-add');
   assert.equal(await page.locator('#modal [data-action=add-word]').count(),1);
   assert.equal(await page.locator('#modal [data-action=generate]').count(),1);
   await page.locator('#modal [data-action=add-word]').click();
   await page.locator('#new-word').fill('仮の語彙');
   await page.locator('#new-meaning').fill('测试词条');
   await page.locator('#new-example').fill('仮の語彙を記録した。');
   await page.locator('#new-translation').fill('记了一条测试词汇。');
   await page.locator('#word-form button[type=submit]').click();
   assert.equal(await page.locator('h1').innerText(),'我的自建词卡');
   assert.match(await page.locator('.compact-word').innerText(),/仮の語彙/);
   await library();
   await click('practice-materials');
   await page.locator('#lesson-results [data-action=lesson]').first().click();
   await click('lesson-mode','shadow');
   await click('lesson-line','1');
   const checkpoint=await page.evaluate(()=>({id:lessonId,line:lessonLine}));
   assert.equal(checkpoint.line,1);
   await library();
   await click('library-tab','sentences');
   await click('open-sentence');
   await click('reader-move','1');
   const phrase=await page.evaluate(()=>currentReading().id);
   await page.reload();
   await library();
   assert.equal(await page.locator('[data-action=catalog-reading]').count(),1);
   await click('catalog-reading',phrase);
   await page.locator('[data-action=reader-back]').waitFor();
   assert.equal(await page.evaluate(()=>currentReading().id),phrase);
   await click('reader-back');
   await click('catalog-lesson',checkpoint.id);
   assert.deepEqual(await page.evaluate(()=>[lessonId,lessonLine,lessonMode]),[checkpoint.id,1,'shadow']);
   await click('lessons');
   assert.equal(await page.locator('h1').innerText(),'资料库');
   await click('library-tab','saved');
   assert.equal(await page.evaluate(()=>state.progress['cet4-1'].reviews),3);
   assert.ok(await page.locator('[data-action=word-detail][data-value=cet4-1]').count());
   await page.evaluate(()=>appBack());

   for(const width of [320,390,800,1280]){
     await page.setViewportSize({width,height:880});
     for(const theme of ['light','dark']){
       await page.evaluate(theme=>{state.theme=theme;showLibraryOverview()},theme);
       assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+'/'+theme);
       if(width===1280&&theme==='light')await saveShot('library-wide');
       if(width===390&&theme==='dark')await saveShot('library-phone');
       await click('catalog-book','n2');
       await page.locator('#book-select + .choice-trigger').waitFor();
       const fits=await page.evaluate(()=>{
         const layout=['.library-detail h1','.library-word-tools .btn','#book-select + .choice-trigger','#catalog-search'];
         const elements=[...document.querySelectorAll(layout.join(','))];
         for(const element of elements){
           element.style.fontSize=(parseFloat(getComputedStyle(element).fontSize)*1.3)+'px';
         }
         return elements.length===5&&elements.every(element=>{
           const bounds=element.getBoundingClientRect();
           return bounds.left>=0&&bounds.right<=innerWidth&&element.scrollWidth<=element.clientWidth+1;
         });
       });
       assert.ok(fits,width+'/'+theme+' word page at 130%');
     }
   }
   assert.deepEqual(errors,[]);
   console.log('PASS library overview, real book picker, scope separation, scoped review/typing, add menu, saved data and checkpoint resume after reload, 16 overview and enlarged word page states');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
