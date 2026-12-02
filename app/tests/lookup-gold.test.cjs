'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const queries = require('./fixtures/lookup-gold.json');

test('bundled dictionary ranks the expected lemma in the first three results',async()=>{
  assert.ok(new Set(queries.map(([query])=>query)).size>=300);
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
  try {
    const page=await browser.newPage();
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
    await page.locator('.header-search').click();
    await page.evaluate(()=>loadLookupResources());
    const misses=await page.evaluate(cases=>cases.flatMap(([query,expected])=>{
      const top=lookupMatches(query).slice(0,3).map(word=>word.word);
      return top.some(word=>lookupNorm(word)===lookupNorm(expected))?[]:[{query,expected,top}];
    }),queries);
    const sample=await page.evaluate(async()=>{
      const errors=[];
      const words=Array.from(studyWordMap.values());
      for(const lang of ['en','ja']){
        const available=words.filter(w=>w.lang===lang && w.example && w.translation);
        if(available.length<50)throw Error('Missing examples for '+lang);
        for(let i=0;i<50;i++){
          const w=available[Math.floor(i*available.length/50)];
          const template=document.createElement('template');
          template.innerHTML=wordKnowledgeHTML(w);
          const row=template.content.querySelector('.word-example');
          const original=row?.querySelector('.word-example-line p');
          const translations=[...(row?.querySelectorAll('.word-example-translation')||[])];
          const langs=w.id.startsWith('work-')&&w.translation.includes('\n')?['zh',lang==='en'?'ja':'en']:[w.translationLang||'und'];
          if(original?.textContent!==w.example || original.lang!==(w.exampleLang||w.lang)
             || translations.map(p=>p.textContent).join('\n')!==w.translation || translations.some((p,j)=>p.lang!==langs[j])
             || /\uFFFD|&(?:amp|lt|gt|quot);/.test(row?.textContent||''))errors.push(w.id);
        }
      }
      return errors;
    });
    assert.deepEqual(sample,[]);
    const kanaLemma=await page.evaluate(async()=>({
      search:lookupMatches('かけました')[0]?.word,
      tap:(await lookupAtPoint('かけました。','ja'))[0]?.word
    }));
    assert.deepEqual(kanaLemma,{search:'かける',tap:'かける'});
    const workTags=await page.evaluate(()=>{
      const card=WORK_WORDS.find(w=>w.lang==='en'&&w.translation?.includes('\n'));
      const template=document.createElement('template');
      template.innerHTML=wordKnowledgeHTML(card);
      return Array.from(template.content.querySelector('.word-example').querySelectorAll('.word-example-translation'),
        p=>[p.lang,p.hasAttribute('data-chinese-hint')]);
    });
    assert.deepEqual(workTags,[['zh',true],['ja',false]]);
    assert.equal(await page.evaluate(async()=>(await lookupAtPoint('wrote a note','en'))[0]?.word),'write');
    assert.equal(await page.evaluate(async()=>(await lookupAtPoint('食べました。','ja'))[0]?.word),'食べる');
    console.log('Top 3:',queries.length-misses.length,'/',queries.length);
    assert.ok(misses.length<=queries.length*.05,JSON.stringify(misses));
  } finally {await browser.close();}
});
