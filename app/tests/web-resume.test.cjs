'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const p=await browser.newPage({viewport:{width:1120,height:800}});
  p.setDefaultTimeout(3500);
  const errors=[];
  p.on('pageerror',error=>errors.push(error.message));
  await p.addInitScript(()=>{
   window.requests=[];
   window.Android={loadSettings:()=>'{}',stopSpeech(){},setTheme(){},novelCommand(action,raw,token){
    const {url}=JSON.parse(raw);
    const source={id:'b7',adapter:'legado-b7',base:'https://www.biquge7.xyz/',
     ruleContent:{content:'.text@html',nextContentUrl:'text.下一页@href'}};
    const reply=data=>setTimeout(()=>receiveNovelResult({token,...data}),5);
    if(action==='webCatalog')return reply({items:[source]});
    if(action!=='webPage')return reply({});
    requests.push(url);
    if(window.offline||url.endsWith('/88'))return reply({error:'书源请求超时。'});
    const text='<meta name="description" content="全文免费在线阅读"><div class="text"><p>'+
      ('第'+url.split('/').pop()+'章正文。').repeat(10)+'</p></div>';
    reply({url,text:window.blank?'':text});
   }};
  });
  await p.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  const id=await p.evaluate(async()=>{
   const id='ln-'+crypto.randomUUID();
   const book={web:true,official:true,id,bid:'b7-88',title:'测试网文',author:'甲',provider:'b7',
    chapters:Array.from({length:1432},(_,i)=>({title:'第'+(i+1)+'章',url:'https://www.biquge7.xyz/88/'+(i+1)}))};
   await webStore(id,book);
   await webStore('web-book:'+book.bid,id);
   updateLearning({onlineBooks:[id],onlineBookInfo:{[id]:novelMetadata(book)},books:{...state.books,
    [id]:{page:553,paragraph:2,offset:0,fontSize:20,updatedAt:Date.now()}}});
   localStorage.setItem('kotobloom.channel','web');
   return id;
  });
  const resume=p.locator('.edition-actions [data-action=open-online-book]');
  const prose=p.locator('.book-prose p').first();
  const retry=p.locator('[data-action=retry-live-book-page]');
  async function start(mode){
   await p.reload();
   await p.evaluate(mode=>{window[mode]=true;nav('books')},mode);
   assert.match(await resume.innerText(),/继续阅读/);
   await resume.click();
   await p.waitForFunction(()=>requests.length||document.querySelector('.book-prose p'));
   const first=await p.evaluate(()=>requests[0]);
   assert.ok(!first||first.endsWith('/88/554'),'Unexpected network request before resume: '+first);
  }
  await start('blank');
  await retry.waitFor();
  assert.doesNotMatch(await p.locator('body').innerText(),/删除|移除/);
  await p.evaluate(()=>appBack());
  assert.equal(await p.evaluate(id=>state.books[id].paragraph,id),2,'failed chapter must not reset position');
  await resume.waitFor();
  await start('offline');
  await retry.waitFor();
  await p.evaluate(()=>window.offline=false);
  await retry.click();
  await prose.waitFor();
  assert.match(await prose.innerText(),/第554章正文/);
  await p.locator('.book-token').first().waitFor();
  await p.evaluate(()=>appBack());
  await start('offline');
  await prose.waitFor();
  assert.match(await prose.innerText(),/第554章正文/);
  assert.equal(await p.evaluate(()=>requests.some(url=>!url.endsWith('/555'))),false);
  await p.evaluate(()=>appBack());
  await resume.waitFor();
  await p.locator('[data-channel=light]').click();
  await p.locator('label[for=section-home]').click();
  await p.reload();
  await p.evaluate(()=>window.offline=true);
  const shortcut=p.locator('.home-shelf');
  assert.equal(await shortcut.locator('small').textContent(),'测试网文 · 第 554 章');
  await shortcut.click();
  await prose.waitFor();
  assert.match(await prose.innerText(),/第554章正文/);
  await p.locator('[data-action=book-back]').click();
  assert.equal(await p.evaluate(()=>route),'home');
  await p.locator('label[for=section-books]').click();
  assert.equal(await p.locator('[data-channel=light]').getAttribute('aria-pressed'),'true');
  await p.locator('[data-channel=web]').click();
  await resume.waitFor();
  await p.evaluate(()=>{webReject('b7-88');refreshOnlineShelf();});
  await resume.waitFor();
  assert.deepEqual(await p.evaluate(async id=>{
   const key=webResumeKey(id,553);
   const cached=await webStore(key);
   updateOnlineShelf(id,false);
   return [cached.url,await webStore(key),state.onlineBooks.includes(id)];
  },id),['https://www.biquge7.xyz/88/554',undefined,false]);
  assert.deepEqual(errors,[]);
  console.log('PASS web resume: local TOC, retained shelf and position, retry and cached cold restart');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
