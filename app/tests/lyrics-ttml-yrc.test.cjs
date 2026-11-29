'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {parseRecordLyrics}=require('../assets/record-lyrics');
const {recordWordProgress}=require('../assets/record-lyric-formats');

const timed=parseRecordLyrics('[1000,1100](1000,300,0)風(1500,600,0)の声\n[2500,800](2500,800,0)作詞：テスト');
assert.equal(timed.length,1);
assert.deepEqual(timed[0].words,[{at:1000,end:1300,text:'風'},{at:1500,end:2100,text:'の声'}]);
assert.equal(recordWordProgress(timed[0],0,1150,2500),50);
assert.equal(recordWordProgress(timed[0],0,1400,2500),100);
assert.equal(recordWordProgress(timed[0],1,1400,2500),0);
assert.equal(parseRecordLyrics('[1000,500]<0,200,0>月<200,300,0>夜')[0].words[1].at,1200);
assert.equal(parseRecordLyrics('[1000,500]月(1000,200)夜(1200,300)')[0].words[1].end,1500);
assert.equal(parseRecordLyrics(JSON.stringify({text:'[00:01]風',romanization:'[00:01]kaze'}))[0].romanization,'kaze');

(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
  const page=await browser.newPage();
  await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  const xml=`<?xml version="1.0"?><tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata">
   <body><div><p begin="00:03.000" end="5s"><span begin="3s" end="3.400s">よ</span><span begin="3500ms" end="5s">る</span>
   <span ttm:role="x-translation">夜色</span><span ttm:role="x-roman">yoru</span></p></div></body></tt>`;
  const lines=await page.evaluate(text=>parseRecordLyrics(text),xml);
  assert.equal(lines[0].text,'よる');
  assert.equal(lines[0].translation,'夜色');
  assert.equal(lines[0].romanization,'yoru');
  assert.deepEqual(lines[0].words,[{at:3000,end:3400,text:'よ'},{at:3500,end:5000,text:'る'}]);
  assert.deepEqual(await page.evaluate(()=>parseRecordLyrics('<!DOCTYPE tt><tt/>')),[]);
  console.log('PASS: YRC/KRC/QRC explicit word windows, LRC romanization and TTML timing and auxiliary tracks.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
