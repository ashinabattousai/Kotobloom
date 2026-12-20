'use strict';

const assert = require('node:assert/strict');
const {readFile} = require('node:fs/promises');
const {createServer} = require('node:http');
const path = require('node:path');
const {chromium} = require('playwright');
const {clickAction} = require('./disclosures.cjs');

const id = 'aozora-123456';
const source = '取り出した。<ruby><rb>心</rb><rp>（</rp><rt>こころ</rt><rp>）</rp></ruby>。';
const split = source.indexOf('<ruby>');
const catalog = [{id,title:'秋の手紙',author:'文庫 葵',authorReading:'ぶんこ あおい',kind:'短篇',
  summary:'日语阅读回归样本',cover:'moss',source:'青空文庫',pages:2}];
const pack = {
  version:1, chapters:[],
  pages:[
    {paragraphs:[[0,split,[5,0,1,1],{}]]},
    {paragraphs:[[split,source.length,[1,2,1,1],{'心':'こころ'}]]}
  ],
  analyses:[['取り出す','とりだした','とりだす','动词',''],['','','','标点',''],['','こころ','こころ','名词','']],
  dictionary:{'取り出す':{'とりだす':['从里面取出','zh']}}
};
const fixtures = new Map([['online-books/catalog.json',catalog],['online-books/'+id+'.json',pack]]);
const assets = path.resolve(__dirname,'../assets');
const mime = {'.js':'application/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2'};
const server = createServer(async (request,response) => {
  const file = (request.url.split('?')[0].slice(1)||'index.html');
  if (fixtures.has(file)) {
    response.setHeader('Content-Type','application/json');
    response.end(JSON.stringify(fixtures.get(file)));
    return;
  }
  try {
    const body = await readFile(path.join(assets,file));
    response.setHeader('Content-Type',mime[path.extname(file)]||'text/html');
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
});

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
  try {
    const page = await browser.newPage({viewport:{width:1120,height:800}});
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(({id,source})=>{
      window.bookDownloads = 0;
      window.Android = {
        loadSettings:()=>JSON.stringify({providers:[],active:''}),
        stopSpeech:()=>{},
        openOnlineBook:(key,token)=>{
          if (key!==id) return;
          window.bookDownloads++;
          const result = sessionStorage.failBook ? {error:'无法下载正文，请重试。'} : {body:source};
          setTimeout(()=>window.NativeEvent('onlineBook',{token,...result}),10);
        }
      };
    },{id,source});
    const css = (action,value)=>`[data-action="${action}"]${value?`[data-value="${value}"]`:''}`;
    const click = (action,value)=>clickAction(page.locator(css(action,value)).first());
    await page.goto('http://127.0.0.1:'+server.address().port);
    await click('nav','books');
    await page.locator('.bookshelf').waitFor();
    await click('book-view','list');
    assert.equal(await page.locator('.bookshelf .book-shelf-row').count(),1);
    await click('book-shelf-tab','discover');
    const result = page.locator('#main .discover-book');
    await page.locator('.edition-tile').first().click();
    await page.locator('.archive-book-detail').waitFor();
    await page.evaluate(()=>appBack());
    const discoverSearch=page.locator('#book-shelf-search');
    await discoverSearch.fill('秋の手紙');
    await page.locator('#discover-matches .discover-book').waitFor();
    assert.equal(await page.evaluate(()=>bookShelfTab),'discover');
    await page.evaluate(()=>appBack());
    assert.equal(await discoverSearch.inputValue(),'');
    await click('book-view','archive');
    await result.waitFor();
    for (const width of [320,390,800,1120]) {
      await page.setViewportSize({width,height:800});
      const fit=await page.evaluate(()=>{
        const dock=document.querySelector('.archive-dock').getBoundingClientRect();
        const stage=document.querySelector('.archive-stage').getBoundingClientRect();
        const side=matchMedia('(min-width:960px) and (orientation:landscape)').matches;
        return {center:side?Math.abs(dock.top+dock.height/2-innerHeight/2):Math.abs(dock.left+dock.width/2-innerWidth/2),
          inside:(!side||dock.right<=stage.left)&&stage.left>=0&&stage.right<=innerWidth+1,
          overflow:document.documentElement.scrollWidth>innerWidth};
      });
      assert.ok(fit.center<=1&&fit.inside&&!fit.overflow,JSON.stringify({width,...fit}));
    }
    await click('book-shelf-tab','shelf');
    const input = page.locator('#book-shelf-search');
    await input.fill('unknown');
    assert.equal(await result.count(),0);
    await input.fill('ブンコ アオイ');
    assert.equal(await result.count(),1);
    await input.press('Enter');
    assert.notEqual(await input.evaluate(node=>node===document.activeElement),true);
    await click('add-online-book',id);
    await page.locator('#book-shelf-search').fill('');
    assert.equal(await page.evaluate(()=>window.bookDownloads),0);
    await click('book-shelf-tab','shelf');
    await page.evaluate(()=>{sessionStorage.failBook='1';});
    await click('open-online-book',id);
    await page.getByText('秋の手紙 · 无法下载正文，请重试。').waitFor();
    await page.evaluate(()=>sessionStorage.removeItem('failBook'));
    await click('open-online-book',id);
    await page.locator('.book-prose').waitFor();
    assert.match(await page.locator('.book-prose').innerText(),/取り出した。/);
    for (const width of [320,800,1120]) {
      await page.setViewportSize({width,height:800});
      await page.getByRole('button',{name:'取り出した',exact:true}).click();
      assert.match(await page.locator('.book-peek-base').innerText(),/取り出す/);
      assert.match(await page.locator('.book-peek-reading').innerText(),/とりだした/);
      assert.ok((await page.locator('.book-peek-meaning').innerText()).length);
      const popup = await page.locator('#book-peek').boundingBox();
      assert.ok(popup.x>=0&&popup.y>=0&&popup.x+popup.width<=width+1&&popup.y+popup.height<=801);
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#book-peek').count(),0);
    }
    await click('book-next');
    assert.equal(await page.locator('.book-prose rt').innerText(),'こころ');
    await click('book-back');
    await page.reload();
    await click('nav','books');
    await click('book-view','list');
    await click('open-online-book',id);
    await page.locator('.book-prose').waitFor();
    assert.equal(await page.evaluate(()=>bookPage),1);
    await click('book-back');
    await page.getByLabel('秋の手紙的书架选项').click();
    await click('remove-online-book',id);
    assert.equal(await page.locator(css('open-online-book',id)).count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS online shelf: kana search, no download on add, failed download retry, popup at 3 widths, ruby, persistent shelf and progress, remove');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
