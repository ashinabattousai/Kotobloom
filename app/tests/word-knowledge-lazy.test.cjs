
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const vm = require('node:vm');
const {chromium} = require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const assets=path.resolve(__dirname,'../assets');
const read=name=>fs.readFileSync(path.join(assets,name),'utf8');
const reference={window:{}};
vm.runInNewContext(read('word-knowledge-data.js'),reference);
const canonical=reference.window.WORD_KNOWLEDGE;
const rebuilt=Object.create(null);
const store={register(index,data){Object.assign(rebuilt,data);}};
const {partitionCount,partitionFor}=require('../assets/word-knowledge-store.js');
for(let index=0;index<partitionCount;index++){
  vm.runInNewContext(read('word-knowledge-parts/part-'+index+'.js'),{WordKnowledgeStore:{register(number,data){
    assert.equal(index,number);
    for(const key of Object.keys(data)) assert.equal(partitionFor(key),index,key);
    store.register(number,data);
  }}});
}
assert.equal(Object.keys(rebuilt).length,Object.keys(canonical).length);
for(const [key,expected] of Object.entries(canonical))assert.equal(JSON.stringify(rebuilt[key]),JSON.stringify(expected),key);

const dictionaryContext={};
dictionaryContext.window=dictionaryContext;
vm.createContext(dictionaryContext);
for(const name of ['data','lexicon','library-data','typewords-data','work-data','word-card-defaults']){
  vm.runInContext(read(name+'.js'),dictionaryContext);
}
const words=vm.runInContext('[...WORDS,...LEXICON,...EXT_WORDS,...TYPEWORDS_WORDS,...WORK_WORDS]',dictionaryContext);
const fields=['meaning','meaningLang','example','translation','translationLang','exampleSource'];
for(const word of words){
  const entry=canonical[word.id]||(word.lang==='en'?canonical['en|'+word.word.toLowerCase()]:null);
  const expected={...word};
  if(entry?.chinese&&expected.meaningLang==='en'){
    expected.meaning=entry.chinese;
    expected.meaningLang='zh';
  }
  const first=entry?.bilingual?.[0]||entry?.examples?.[0];
  if(!expected.example&&first){
    expected.example=first.text;
    expected.translation=first.translation||'';
    expected.translationLang=first.translationLang||'';
    expected.exampleSource=first.source;
  }
  const compact={...word,...dictionaryContext.WORD_CARD_DEFAULTS[word.id]};
  assert.deepEqual(fields.map(field=>compact[field]),fields.map(field=>expected[field]),word.id);
}

const server=http.createServer((request,response)=>{
  const filename=request.url==='/'?'index.html':request.url.slice(1);
  fs.readFile(path.join(assets,filename),(error,data)=>{
    if(error)return response.writeHead(404).end();
    response.setHeader('Content-Type',filename.endsWith('.js')?'application/javascript':filename.endsWith('.css')?'text/css':'text/html');
    response.end(data);
  });
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try{
    const page=await browser.newPage({viewport:{width:390,height:850}});
    const scripts=[],errors=[];
    page.on('request',request=>{if(request.resourceType()==='script')scripts.push(request.url());});
    page.on('pageerror',error=>errors.push(error.message));
    const parts=()=>scripts.filter(url=>url.includes('/word-knowledge-parts/'));
    const click=(action,value)=>page.locator(`[data-action="${action}"]${value?`[data-value="${value}"]`:''}`).first().click();
    const url='http://127.0.0.1:'+server.address().port;
    await page.goto(url);
    await click('nav','lookup');
    await page.locator('#lookup-input').fill('abandon');
    await page.locator('#lookup-input').press('Enter');
    await page.locator('.lookup-word-list .compact-word').first().waitFor();
    assert.equal(parts().length,0);
    assert.ok(!scripts.some(url=>url.endsWith('word-knowledge-data.js')));

    let allow;
    const delayed=new Promise(resolve=>{allow=resolve;});
    let attempts=0;
    await page.route('**/word-knowledge-parts/*.js',async route=>{
      attempts++;
      if(attempts===1){
        await delayed;
        return route.fulfill({status:404,body:''});
      }
      return route.continue();
    });
    await click('word-detail');
    const meaning=await page.locator('#modal .meaning').innerText();
    assert.ok(meaning.length>0);
    await page.getByText('正在读取本机的更多词义和例句…',{exact:true}).waitFor();
    await page.keyboard.press('Escape');
    await click('word-detail');
    assert.equal(parts().length,1,'Reopened dialog shares the pending request');
    allow();
    await page.getByRole('button',{name:'重试',exact:true}).waitFor();
    assert.equal(await page.locator('#modal .meaning').innerText(),meaning);
    await click('knowledge-retry');
    await page.locator('#modal .word-senses summary').waitFor();
    assert.ok((await page.locator('#modal .word-example').count())>0);
    assert.equal(parts().length,2);
    await page.keyboard.press('Escape');
    await click('word-detail');
    await page.locator('#modal .word-senses summary').waitFor();
    assert.equal(parts().length,2,'A successful load is reused');

    await page.keyboard.press('Escape');
    await page.locator('#lookup-input').fill('歯磨き');
    await page.locator('#lookup-input').press('Enter');
    await page.locator('.lookup-word-list .compact-word').first().waitFor();
    assert.equal(parts().length,2,'Lookups after detail loading do not fetch more partitions');
    await click('word-detail');
    await page.locator('#modal .word-knowledge').waitFor();
    await page.locator('#modal .word-knowledge-status').waitFor({state:'detached'});

    await page.keyboard.press('Escape');
    await page.evaluate(()=>{library().tab='words';library().book='cet4';startReview();});
    const countBefore=parts().length;
    assert.equal(await page.locator('#main .word-knowledge').count(),0);
    assert.equal(parts().length,countBefore);
    await click('reveal');
    assert.equal(await page.locator('.ratings button').count(),4);
    await page.locator('#main .word-knowledge-status').waitFor({state:'detached'});
    assert.ok((await page.locator('#main .word-example').count())>0);
    assert.deepEqual(errors,[]);
    console.log('PASS: all '+Object.keys(canonical).length+' entries equivalent; no startup/detail data on lookup alone; shared requests, progressive fallback, retry, cache, Japanese detail and reveal.');
  } finally { await browser.close();server.close(); }
})().catch(error=>{console.error(error);server.close();process.exitCode=1});
