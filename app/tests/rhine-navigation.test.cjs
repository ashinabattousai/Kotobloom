'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {readFile} = require('node:fs/promises');
const {createServer} = require('node:http');
const {test} = require('node:test');
const {chromium} = require('playwright');

test('the embedded player follows the shared section navigation', async () => {
 const mime = {'.js':'application/javascript','.css':'text/css','.json':'application/json'};
 const assets = process.env.KOTOBLOOM_ASSET_ROOT || path.resolve(__dirname,'../assets');
 const server = createServer(async (request, response) => {
  const asset = new URL(request.url, 'http://localhost').pathname.slice(1) || 'index.html';
  try {
   const content = await readFile(path.join(assets, asset));
   response.setHeader('Content-Type', mime[path.extname(asset)] || 'text/html');
   response.end(content);
  } catch { response.writeHead(404).end(); }
 });
 await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
 let browser;
 try {
  browser = await chromium.launch({executablePath:process.env.CHROME_PATH || undefined});
  const page = await browser.newPage({viewport:{width:390,height:844}});
  await page.addInitScript(() => {
   window.rhineCalls = [];
   window.musicCalls = [];
   window.Android = {
    loadSettings: () => '{"providers":[],"active":""}',
    stopSpeech(){}, setTheme(){}, musicCommand(action, id){musicCalls.push({action,id});}, musicOnlineVersion:() => 4,
    hasEmbeddedRhine: () => true,
    setRhinePanel(top, dark){rhineCalls.push({top,dark});},
    openRhinePlayer(){rhineCalls.push('activity');return true;}
   };
  });
  await page.goto('http://127.0.0.1:' + server.address().port);
  const section = id => page.locator('label[for=section-' + id + ']');
  await section('food-diary').click();
  await section('music').click();
  assert.equal(await page.locator('body').getAttribute('data-route'),'rhine');
  assert.equal(await page.locator('#section-music').isChecked(),true);
  assert.equal(await page.locator('#header .media-stages').isVisible(),true);
  assert.equal(await page.locator('#header [aria-label="学习语言"]').isVisible(),false);
  assert.equal(await page.locator('.glass-dock').isVisible(),false);
  await page.waitForFunction(() => rhineCalls.some(call => call.top > 0));
  assert.equal(await page.evaluate(() => rhineCalls.includes('activity')),false);
  const panelBelowNavigation = await page.evaluate(() =>
   rhineCalls.at(-1).top >= document.querySelector('#app-sections').getBoundingClientRect().bottom);
  assert.equal(panelBelowNavigation,true);
  await page.locator('#header .quick-tools summary').click();
  await page.getByRole('button',{name:'在线音源',exact:true}).click();
  assert.equal(await page.locator('body').getAttribute('data-route'),'rhine');
  const sources=page.locator('.rhine-source-sheet');
  assert.equal(await sources.getByRole('button',{name:'连接 Navidrome'}).isVisible(),true);
  await sources.getByRole('button',{name:'自定义音源'}).click();
  assert.equal(await sources.getByRole('button',{name:'导入插件'}).isVisible(),true);
  await sources.getByRole('button',{name:'洛雪音源'}).click();
  assert.equal(await sources.getByRole('button',{name:'导入音源'}).isVisible(),true);
  await page.evaluate(()=>NativeEvent('musicOnline',{
   type:'lxSearch',query:'',items:[{id:'fixture-track',title:'示例曲目'}]
  }));
  await sources.getByRole('button',{name:'示例曲目'}).click();
  assert.equal(await page.locator('body').getAttribute('data-route'),'rhine');
  assert.equal(await sources.isVisible(),false);
  assert.equal(await page.evaluate(()=>musicCalls.some(call=>call.action==='rhineLxPlay'&&call.id==='fixture-track')),true);
  assert.equal(await page.evaluate(()=>musicCalls.some(call=>call.action==='lxPlay')),false);
  await section('games').click();
  assert.equal(await page.locator('body').getAttribute('data-section'),'games');
  assert.equal(await page.evaluate(() => rhineCalls.at(-1).top),-1);
  await section('music').click();
  await page.getByRole('button',{name:'放映室'}).click();
  assert.equal(await page.locator('body').getAttribute('data-route'),'theater');
  assert.equal(await page.locator('#header .media-stages [data-value=theater]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.evaluate(() => rhineCalls.at(-1).top),-1);
  await section('home').click();
  await section('music').click();
  assert.equal(await page.locator('body').getAttribute('data-route'),'theater');
  await page.getByRole('button',{name:'唱片室'}).click();
  await page.evaluate(()=>NativeEvent('rhineUnavailable',''));
  assert.equal(await page.locator('body').getAttribute('data-route'),'music');
  assert.equal(await page.locator('#section-music').isChecked(),true);
 } finally {
  await browser?.close();
  server.close();
 }
});
