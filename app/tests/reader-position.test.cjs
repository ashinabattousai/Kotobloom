'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');

test('long chapters find the visible paragraph without measuring every prior line',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const page=await browser.newPage();
  await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  await page.waitForSelector('body:not(.app-booting)');
  const results=await page.evaluate(()=>{
   readerPrefsNow={mode:'scroll'};
   const paper=document.createElement('article');
   paper.className='book-prose';
   paper.innerHTML=Array.from({length:2400},(_,i)=>'<p data-book-paragraph="'+i+'">一行</p>').join('');
   document.querySelector('#main').replaceChildren(paper);
   let reads=0;
   for(const [i,node] of Array.from(paper.children).entries()){
    node.getBoundingClientRect=()=>{reads++;return {bottom:(i-2300)*20+120,top:(i-2300)*20+100}};
   }
   const pos=bookOnscreenPosition();
   paper.innerHTML='<p data-book-paragraph="7">新章节</p>';
   const next=bookOnscreenPosition();
   paper.replaceChildren();
   return [pos.paragraph,pos.offset,next.paragraph,bookOnscreenPosition().paragraph,reads];
  });
  assert.deepEqual(results.slice(0,4),[2300,-100,7,0]);
  assert.ok(results[4]<16,'rectangle reads: '+results[4]);
 }finally{await browser.close();}
});
