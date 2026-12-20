'use strict';
const {chromium}=require('playwright');
const path=require('node:path');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(6000);
  const root=path.resolve(__dirname,'../assets');
  await page.route('https://reading.local/**',route=>{
   const file=path.join(root,decodeURIComponent(new URL(route.request().url()).pathname));
   if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort();
   return route.fulfill({path:file});
  });
  await page.goto('https://reading.local/index.html');
  await page.waitForFunction(()=>typeof readerLexicon==='function'&&typeof state==='object');
  const [coffee,study,loan,bird]=await page.evaluate(()=>Promise.all(['咖啡','学习','アルバイト','鸟'].map((w,i)=>readerLexicon(w,w,'',i===2?'ja':'zh'))));
  assert.equal(coffee.en[0],'coffee');assert.match(coffee.ipa,/^\/.+\/$/);
  assert.equal(coffee.ja[0].word,'コーヒー');assert.match(coffee.origin,/koffie/);
  assert.ok(study.ja.length>1);assert.equal(study.pinyin,'xué xí');
  assert.match(loan.origin,/德语 Arbeit/);assert.equal(bird.pinyin,'niǎo');
  await page.evaluate(()=>{nav('books');openBook(null,findReadingBook('work-handoff'));});
  await page.locator('.book-prose').waitFor();
  await page.getByRole('button',{name:'最新版',exact:true}).first().click();
  const langs=()=>page.locator('#book-peek [data-lang]').evaluateAll(all=>all.map(x=>x.dataset.lang));
  assert.deepEqual(await langs(),['zh','en','ja']);
  await page.locator('[data-reader-zh]').click();assert.deepEqual(await langs(),['en','ja']);
  assert.equal(await page.locator('#book-peek [data-action*=speak]').count(),0);
  await page.locator('[data-reader-zh]').click();
  await page.keyboard.press('Escape');
  await page.evaluate(()=>{
   const paper=document.querySelector('.book-prose');
   paper.innerHTML=Array.from({length:60},(_,i)=>'<p data-book-paragraph="'+i+'">'+('静かな夜の窓から星を眺めている。'.repeat(8))+'</p>').join('');
   window.windows=[];
   window.Android={readerWindow:raw=>windows.push(JSON.parse(raw)),readerBattery:()=>67};
  });
  const settings=page.locator('[data-action=book-reader-appearance]');
  await settings.click();
  for(const paper of ['paper','night','sage','custom','','sepia']){
   await page.locator('[data-book-pref=paper][data-value="'+paper+'"]').click();
   const ratios=await page.evaluate(()=>{
    const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
    const luminance=rgb=>{
     ctx.fillStyle=rgb;
     ctx.fillRect(0,0,1,1);
     return Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3).map(v=>v/255)
     .map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
     .reduce((sum,c,i)=>sum+c*[.2126,.7152,.0722][i],0);
    };
    const bg=luminance(getComputedStyle(document.querySelector('#modal')).backgroundColor);
    return ['h2','legend','[data-book-pref=paper][aria-pressed=true]','[data-book-pref=font][aria-pressed=true]','nav button'].map(sel=>{
     const fg=luminance(getComputedStyle(document.querySelector('#reader-settings '+sel)).color);
     return (Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05);
    });
   });
   assert.ok(ratios.every(v=>v>=4.5),paper+': '+ratios);
  }
  await page.locator('[data-reader-tab=翻页]').click();
  const trigger=page.locator('#reader-settings .choice-trigger').first();
  await trigger.waitFor();
  const row=await trigger.evaluate(el=>[el.offsetWidth/el.parentElement.offsetWidth,el.previousElementSibling.previousElementSibling.offsetHeight]);
  assert.ok(row[0]<=.5&&row[1]<32);
  await trigger.click();
  assert.equal(await page.locator('#choice-sheet').evaluate(el=>getComputedStyle(el).backgroundColor),await page.locator('#modal').evaluate(el=>getComputedStyle(el).backgroundColor));
  await page.keyboard.press('Escape');
  await page.locator('[data-book-pref=mode][data-value=page]').click();
  await page.locator('[data-book-pref=columns]').selectOption('double');
  await page.locator('[data-reader-tab=信息]').click();
  await page.locator('[data-book-pref=footer]').check();
  await page.locator('[data-book-pref=footer2]').selectOption('battery');
  await page.locator('#modal .modal-close').click();
  await page.waitForFunction(()=>readerMetrics().last>2&&!bookRestore);
  assert.equal(await page.locator('.reader-footer span').last().textContent(),'67%');
  await page.evaluate(()=>window.readerTurn(1));
  const at=await page.evaluate(()=>[readerMetrics().index,readerVisible().paragraph]);
  assert.equal(at[0],1);assert.ok(at[1]>0);
  await page.evaluate(()=>{rememberBook(); renderBook();});
  await page.waitForFunction(()=>!bookRestore);
  assert.equal(await page.evaluate(()=>readerMetrics().index),1);
  await page.evaluate(()=>setBookAppearance('mode','vertical'));
  await page.waitForFunction(()=>!bookRestore);
  await page.evaluate(()=>window.readerTurn(1));
  assert.ok(await page.evaluate(()=>readerMetrics().index>0));
  await page.evaluate(()=>{setBookAppearance('mode','scroll');setBookAppearance('brightness',56);});
  await page.waitForFunction(()=>!bookRestore);
  assert.equal(await page.evaluate(()=>windows.at(-1).brightness),56);
  await page.evaluate(()=>closeBook());
  assert.equal(await page.evaluate(()=>windows.at(-1).active),false);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
