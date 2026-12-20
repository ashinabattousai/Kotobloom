const {clickAction}=require('./disclosures.cjs');

'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

(async ()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
  try {
    const page = await browser.newPage({viewport:{width:1280,height:800}});
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      if (!localStorage.getItem('kotobloom.learning')) {
        localStorage.setItem('kotobloom.learning',JSON.stringify({
          version:1,lang:'ja',studyMode:'single',progress:{},custom:[],
          books:{pancreas:{page:7,paragraph:0,offset:-100,fontSize:24,updatedAt:1}}
        }));
      }
    });
    await page.clock.setFixedTime(new Date(2026,10,20,11));
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
    const click = (action,value) => clickAction(page.locator(`[data-action="${action}"]${value?`[data-value="${value}"]`:''}`).first());
    const bookmarkPage = 2;
    const word = page.getByRole('button',{name:'最新版',exact:true}).first();

    await click('nav','books');
    await page.locator('.bookshelf').waitFor();
    const originalStage=await page.locator('.archive-stage').elementHandle();
    assert.equal(await page.locator('.archive-volume:visible').count(),1,'Small shelves render one spine per book');
    assert.equal(await page.evaluate(()=>!!window.BOOK_DATA),false,'Shelf metadata does not parse the novel');
    assert.match(await page.locator('.archive-caption').innerText(),/引き継ぎの午後/);
    assert.ok(await originalStage.evaluate(node=>node===document.querySelector('.archive-stage')));
    await click('book-view','list');
    assert.equal(await page.locator('.bookshelf .book-shelf-row').count(),1);
    await click('book-open','work-handoff');
    assert.match(await page.locator('.book-chapter-title').innerText(),/最新版を確認する/);
    await page.locator('.book-translation summary').click();
    assert.match(await page.locator('.book-translation p').innerText(),/同名资料/);
    await word.click();
    assert.match(await page.locator('.book-peek-meaning').innerText(),/同名资料/);
    const first = await page.locator('[data-action=book-save-context]').getAttribute('data-value');
    await click('book-save-context',first);
    assert.equal(await page.locator('#book-peek [data-action=book-save-context]').getAttribute('aria-pressed'),'true');
    const pane = await page.locator('#book-peek').boundingBox();
    const prose = await page.locator('.book-prose').boundingBox();
    assert.ok(pane.x>=prose.x+prose.width,'Wide definition pane clears prose');
    if (process.env.KOTOBLOOM_QA_OUT) await page.screenshot({path:path.join(process.env.KOTOBLOOM_QA_OUT,'reading-wide.png'),animations:'disabled'});

    await page.keyboard.press('Escape');
    await click('book-reader-appearance');
    await page.locator('[data-book-pref=paper][data-value=sage]').click();
    await page.locator('[data-book-pref=font][data-value=sans]').click();
    assert.equal(await page.locator('body').getAttribute('data-book-paper'),'sage');
    assert.match(await page.locator('.book-prose').evaluate(node=>getComputedStyle(node).fontFamily),/Tape Japanese Sans/);
    await page.locator('#modal .modal-close').click();
    const toolbar=await page.locator('.book-toolbar').elementHandle();
    await click('book-next');
    assert.ok(await toolbar.evaluate(node=>node===document.querySelector('.book-toolbar')));
    await click('book-contents');
    await click('book-mark');
    await click('book-next');
    await word.click();
    const other = await page.locator('[data-action=book-save-context]').getAttribute('data-value');
    assert.notEqual(first,other,'The same word can be saved in two contexts');
    await click('book-save-context',other);
    await click('book-back');

    await page.reload();
    await click('nav','books');
    await click('book-view','list');
    assert.equal(await page.locator('[data-action=book-open][data-value=pancreas]').count(),0);
    assert.equal(await page.evaluate(()=>state.books.pancreas.page),7,'Legacy reading progress remains in the backup data');
    await click('book-open','work-handoff');
    assert.match(await page.locator('.book-chapter-title').innerText(),/確認する人を決める/);
    await click('book-contents');
    assert.match(await page.locator('[data-action=book-goto-mark]').innerText(),new RegExp('第 '+bookmarkPage+' 页'));
    await click('book-goto-mark');
    assert.match(await page.locator('.book-chapter-title').innerText(),/認識を合わせる/);

    await page.evaluate(()=>appBack());
    assert.equal(await page.locator('.archive-dock [data-value=words]').count(),0);
    await click('app-back');
    await page.waitForFunction(()=>route==='home');
    await click('library-tab','saved');
    await page.locator('[data-action=open-book-context]').first().waitFor();
    assert.equal(await page.locator('[data-action=open-book-context]').count(),2);
    await page.clock.setFixedTime(new Date(2026,10,21,11));
    await click('nav','home');
    await click('due-review');
    assert.match(await page.locator('.book-context-review').innerText(),/どちらが最新版でしょうか/);
    await click('reveal');
    assert.match(await page.locator('.book-context-meaning').innerText(),/同名资料/);
    await click('open-book-context',first);
    await page.locator('#book-peek').waitFor();
    assert.match(await page.locator('#book-peek-title').innerText(),/最新版/);
    await page.setViewportSize({width:320,height:650});
    const bottom = await page.locator('#book-peek').boundingBox();
    assert.ok(bottom.x>=0 && bottom.y+bottom.height<=651);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    if (process.env.KOTOBLOOM_QA_OUT) await page.screenshot({path:path.join(process.env.KOTOBLOOM_QA_OUT,'reading-phone.png'),animations:'disabled'});
    await page.keyboard.press('Escape');
    await click('book-back');
    assert.match(await page.locator('.book-context-meaning').innerText(),/同名资料/);
    await click('rate','good');
    await click('nav','home');
    await click('nav','books');
    await click('book-open','work-handoff');
    assert.match(await page.locator('.book-chapter-title').innerText(),/認識を合わせる/);
    await page.evaluate(()=>{bookShelfTab='shelf';archiveModes.shelf='archive';nav('books');});
    await page.clock.install();
    const slide=async(count,start,velocity)=>{
      const target=await page.evaluate(({count,start,velocity})=>{
        const books=Array.from({length:count},(_,i)=>({id:'sample-'+i,title:'短編 '+i,author:'Fixture'}));
        renderArchiveCollection(document.querySelector('#book-shelf-list'),books,false);
        activeArchive.position=start;
        glideArchive(activeArchive,velocity);
        return activeArchive.target;
      },{count,start,velocity});
      const samples=[start];
      for(let i=0;i<22;i++){
        await page.clock.runFor(32);
        samples.push(await page.evaluate(()=>activeArchive.position));
      }
      return {target,samples};
    };
    for(const count of [6,7]){
      const {target,samples}=await slide(count,2.35,8);
      assert.equal(target,4);
      assert.equal(samples.at(-1),4);
      assert.ok(samples.every((position,i)=>!i||position>=samples[i-1]),'Both shelf sizes coast forward');
    }
    const boundary=await slide(6,4,16);
    assert.equal(boundary.samples.at(-1),5);
    assert.ok(Math.max(...boundary.samples)>5&&Math.max(...boundary.samples)<=5.3);
    const still=await slide(6,2.6,0);
    assert.equal(still.samples.at(-1),3);
    const slow=await slide(6,2.35,3);
    assert.equal(slow.samples.at(-1),3);
    assert.deepEqual(errors,[]);
    console.log('PASS: original reader, old save preservation, per-book bookmark after reload, distinct contextual saves, review round trip and wide/narrow reading layout');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1});
