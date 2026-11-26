const {clickAction}=require('./disclosures.cjs');

'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async ()=>{
  const browser = await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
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
    assert.equal(await page.locator('.archive-volume:visible').count(),2,'Small shelves render one spine per book');
    assert.equal(await page.evaluate(()=>!!window.BOOK_DATA),false,'Shelf metadata does not parse the novel');
    await page.locator('.archive-stage').press('ArrowRight');
    await page.waitForFunction(()=>document.querySelector('.archive-caption')?.innerText.includes('引き継ぎの午後'));
    assert.match(await page.locator('.archive-caption').innerText(),/引き継ぎの午後/);
    assert.ok(await originalStage.evaluate(node=>node===document.querySelector('.archive-stage')));
    await page.waitForFunction(()=>!activeArchive?.motion);
    const bank=await page.locator('.archive-stage').boundingBox();
    const x=bank.x+bank.width/2, y=bank.y+bank.height/2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+40,y,{steps:8});
    await page.waitForFunction(()=>document.querySelector('.archive-caption')?.innerText.includes('君の膵臓をたべたい'));
    await page.mouse.up();
    assert.ok(await originalStage.evaluate(node=>node===document.querySelector('.archive-stage')));
    await click('book-view','list');
    assert.equal(await page.locator('.bookshelf .book-shelf-row').count(),2);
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
    assert.match(await page.locator('[data-action=book-open][data-value=pancreas]').first().innerText(),/第 8 \/ 277 页/);
    await click('book-open','work-handoff');
    assert.match(await page.locator('.book-chapter-title').innerText(),/確認する人を決める/);
    await click('book-contents');
    assert.match(await page.locator('[data-action=book-goto-mark]').innerText(),new RegExp('第 '+bookmarkPage+' 页'));
    await click('book-goto-mark');
    assert.match(await page.locator('.book-chapter-title').innerText(),/認識を合わせる/);

    await page.evaluate(()=>appBack());
    await clickAction(page.locator('.archive-dock [data-action=nav][data-value=words]'));
    await click('nav','home');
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
    assert.deepEqual(errors,[]);
    console.log('PASS: two books, old save preservation, per-book bookmark after reload, distinct contextual saves, review round trip and wide/narrow reading layout');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1});
