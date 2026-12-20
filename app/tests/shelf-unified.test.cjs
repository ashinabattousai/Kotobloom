'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try {
 const p=await browser.newPage({viewport:{width:1120,height:800}});
 p.setDefaultTimeout(4500);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{
  window.queries=[];window.zoomed=0;
  const animate=Element.prototype.animate;
  Element.prototype.animate=function(...args){if(this.matches('.archive-stage'))zoomed++;return animate.apply(this,args)};
  window.Android={stopSpeech(){},loadSettings:()=>'{}',setTheme(){},novelCommand(a,raw,token){
   const {id,query,href}=JSON.parse(raw);queries.push([a,id,query]);
   const result=a==='sources'?{plugins:['a','b','c'].map(id=>({id,name:'Source-'+id})),opds:[{id:'books'}]}:
    a==='opdsBrowse'?{items:href?[{kind:'epub',title:'雨の道',href:'book'}]:[{kind:'folder',href:'shelf'}]}:
    a==='detail'?{id:'ln-test',title:'雨の日',chapters:[{title:'一'}]}:
    id==='c'?{error:'offline'}:{items:[{title:query+'の日',path:'book'}]};
   setTimeout(()=>receiveNovelResult({token,...result}),query==='古'?700:10);
  }};
 });
 await p.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
 await p.evaluate(()=>{state.localBooks=Array.from({length:10},(_,i)=>({id:'local-'+i,title:'本'+i,author:'著者',pages:5}));nav('books')});
 assert.equal(await p.locator('[data-action=book-all-sources]').count(),0);
 assert.equal(await p.locator('.reading-library input[type=search]').count(),1);
 const stage=await p.locator('.archive-stage').boundingBox();
 await p.mouse.move(stage.x+250,stage.y+130);await p.mouse.down();await p.mouse.move(stage.x+120,stage.y+130,{steps:12});await p.mouse.up();
 assert.equal(await p.evaluate(()=>zoomed),0);
 const input=p.locator('#book-shelf-search');
 const width=async()=>Math.round((await input.boundingBox()).width);
 const initialWidth=await width();
 assert.match(await p.locator('.archive-stage').evaluate(el=>getComputedStyle(el).maskImage),/linear-gradient/);
 await input.fill('古');await p.waitForTimeout(410);assert.equal(await width(),initialWidth,'pending search must keep shelf width');await input.fill('雨');
 await p.locator('.unified-match').getByRole('heading',{name:'雨の日',exact:true}).first().waitFor();
 await p.locator('.unified-match').getByRole('heading',{name:'雨の道',exact:true}).waitFor();await p.waitForTimeout(450);
 assert.equal(await p.locator('.unified-match').getByRole('heading',{name:'雨の日',exact:true}).count(),1);
 assert.equal(await p.locator('.unified-match').getByRole('heading',{name:'古の日',exact:true}).count(),0);
 assert.equal(await width(),initialWidth,'results must keep shelf width');
 assert.equal(await p.evaluate(()=>queries.filter(([a,id,q])=>a==='search'&&q==='雨').length),3);
 assert.equal(await p.locator('.reading-library').getByText(/Source-/).count(),0);
 await p.locator('[data-shelf-result]').first().click();await p.locator('[data-novel=shelf]').waitFor();
 assert.equal(await p.evaluate(()=>bookShelfTab),'shelf');
 await p.evaluate(()=>window.appBack());
 assert.equal(await input.inputValue(),'雨');
 await input.fill('');await p.locator('.archive-stage').waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS unified source results, duplicate/stale/offline handling, nested OPDS, inline detail, no stage press scaling');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
