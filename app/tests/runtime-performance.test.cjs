'use strict';

const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium}=require('playwright');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
  try{
    const page=await browser.newPage({viewport:{width:390,height:820}});
    await page.addInitScript(()=>{
      window.settingsReads=0;
      window.Android={loadSettings(){settingsReads++;return '{"providers":[],"active":""}';},stopSpeech(){},setTheme(){}};
    });
    const files=[];
    page.on('request',request=>files.push(new URL(request.url()).pathname.split('/').at(-1)));
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
    await page.locator('.welcome-strip').waitFor();
    assert.equal(files.includes('pitch-accent-data.js'),false,'Do not load pitch data to open the home screen');

    assert.equal(await page.evaluate(()=>settingsReads),0,'Home does not read encrypted provider settings');
    for(const [route,selector] of [['books','.archive-stage'],['training','#training-list'],
        ['words','.library-overview'],['typing','.typing-setup']]){
      await page.evaluate(route=>nav(route),route);
      await page.locator(selector).waitFor();
    }
    await page.locator('[data-action=typing-start]').click();
    await page.locator('#typing-form').waitFor();
    for(const name of ['lexicon.js','library-data.js','word-card-defaults.js','work-data.js','lookup-order.js']){
      assert.equal(files.includes(name),false,'Browsing summaries does not request '+name);
    }
    const workRenders=await page.evaluate(async()=>{
      const renderWorkPage=routeViews.work;
      let renders=0;
      routeViews.work=()=>{renders++;return renderWorkPage();};
      const earlier=nav('work');
      nav('home');
      const latest=nav('work');
      await Promise.all([earlier,latest]);
      routeViews.work=renderWorkPage;
      return renders;
    });
    assert.equal(workRenders,1,'Only the latest navigation renders after a shared load');
    assert.equal(files.includes('library-data.js'),false,'The work room uses its own corpus');

    await page.evaluate(()=>nav('books'));
    await page.evaluate(()=>openBook(null,findReadingBook('work-handoff')));
    await page.locator('.book-chapter-title').waitFor();
    assert.equal(files.includes('library-data.js'),false,'Reader opens with grammar without the main vocabulary');

    await page.evaluate(()=>nav('home'));
    await page.locator('.dock-search').click();
    await page.locator('.lookup-empty').waitFor();
    assert.equal(await page.locator('#lookup-input').evaluate(e=>e===document.activeElement),false,'Opening does not summon the keyboard');
 await page.locator('#lookup-input').click();assert.equal(await page.locator('#lookup-input').evaluate(node=>node===document.activeElement),true);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(files.includes('library-data.js'),false,'Focusing an empty lookup must leave time for the keyboard');

    await page.locator('#lookup-input').fill('abandon');
    await page.locator('.lookup-word-list .compact-word').first().waitFor();
    assert.equal(files.filter(name=>name==='library-data.js').length,1);
    assert.equal(files.includes('sentence-data.js'),false,'Word lookup does not load the bilingual sentence corpus');
    assert.equal(files.includes('book-data.js'),false,'Word lookup does not load novel pages');
    assert.equal(await page.locator('#lookup-input').evaluate(node=>node===document.activeElement),true,'Loading results preserves focus');

    await page.evaluate(()=>nav('settings'));
    assert.equal(await page.evaluate(()=>settingsReads),1,'Settings load lazily on first use');
    await page.evaluate(()=>nav('settings'));
    assert.equal(await page.evaluate(()=>settingsReads),1,'Re-rendering settings reuses the loaded configuration');

    await page.evaluate(()=>nav('accent'));
    await page.locator('.accent-result').first().waitFor();
    assert.equal(files.filter(name=>name==='pitch-accent-data.js').length,1);
    await page.locator('#accent-query').fill('橋');
    await page.locator('.accent-result').filter({hasText:'橋'}).first().waitFor();

    const changes=await page.evaluate(()=>{
      const root=document.documentElement;
      let windowResize=0,viewportChanges=0;
      addEventListener('resize',()=>{windowResize++;});
      addEventListener('app-insets-change',()=>{viewportChanges++;});
      window.applyAppInsets(6,48,12,20,false);
      const afterFirst=viewportChanges;
      window.applyAppInsets(6,48,12,20,false);
      return {windowResize,afterFirst,viewportChanges,top:root.style.getPropertyValue('--safe-top')};
    });
    assert.deepEqual(changes,{windowResize:0,afterFirst:1,viewportChanges:1,top:'48px'});
    await page.reload();
    await page.evaluate(()=>{
      state.saved['bookctx-work-handoff-1-0-0']=true;
      state.progress['bookctx-work-handoff-1-0-0']={due:0,step:1};
      state.progress['pair-en-ja-reading-1']={due:0,step:1};
      nav('home');
    });
    await page.locator('[data-action=due-review]').click();
    await page.waitForFunction(()=>review?.cards.length>0);
    assert.deepEqual(new Set(await page.evaluate(()=>review.ids)),
      new Set(['bookctx-work-handoff-1-0-0','pair-en-ja-reading-1']),'Cold due review includes book context and ordinary sentences');
    console.log('PASS startup payloads, lookup focus and deduped inset updates');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
