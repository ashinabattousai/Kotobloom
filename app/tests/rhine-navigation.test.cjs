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
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-transparency',value:'no-preference'}]});
  await page.addInitScript(() => {
   window.rhineCalls = [];
   window.musicCalls = [];
   window.Android = {
    loadSettings: () => '{"providers":[],"active":""}',
    stopSpeech(){}, setTheme(){}, musicCommand(action, id){musicCalls.push({action,id});}, musicOnlineVersion:() => 4,
    hasEmbeddedRhine: () => true,
    rhineControl(c){window.lastControl=c;}, setRhineIslandAllowed(show){window.islandVisible=show;},
    setRhinePanel(top, dark){rhineCalls.push({top,dark});},
    openRhinePlayer(){rhineCalls.push('activity');return true;}
   };
  });
  await page.goto('http://127.0.0.1:' + server.address().port);
  const section = id => page.locator('label[for=section-' + id + ']');
  const geometry = () => page.locator('#app-sections').evaluate(bar =>
   [bar.getBoundingClientRect().top,bar.offsetWidth,bar.offsetHeight,...[...bar.querySelectorAll('label')].map(label=>[label.offsetWidth,label.offsetHeight])]);
  const baseRail = await geometry();
  await section('food-diary').click();
  assert.deepEqual(await geometry(),baseRail);
  await section('music').click();
  assert.deepEqual(await geometry(),baseRail);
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
  const underlay=await page.evaluate(()=>({
    edge:Math.round(parseFloat(document.body.style.getPropertyValue('--record-edge'))*devicePixelRatio),
    nativeTop:rhineCalls.at(-1).top,
    mask:getComputedStyle(document.querySelector('.ambient-scene')).maskImage,
    paper:getComputedStyle(document.body).backgroundColor
  }));
  assert.equal(underlay.edge,underlay.nativeTop);
  assert.match(underlay.mask,/linear-gradient/);
  assert.equal(underlay.paper,'rgba(0, 0, 0, 0)');
  await page.evaluate(()=>window.applyAppInsets(0,31,0,0,true));
  await page.waitForFunction(()=>rhineCalls.at(-1).top===35);
  await page.evaluate(()=>window.applyAppInsets(0,0,0,0,false));
  await page.waitForFunction(()=>rhineCalls.at(-1).top>=document.querySelector('#app-sections').getBoundingClientRect().bottom &&
    document.querySelector('#app-sections').offsetHeight>0);
  const rail = await page.evaluate(() => {
   const body=document.body, before=body.dataset.tapeTheme;
   const papers=['studio','clubroom','after-school','original'].map(theme=>{
    body.dataset.tapeTheme=theme;
    const style=getComputedStyle(body);
    const bar=document.querySelector('#app-sections');
    if(getComputedStyle(bar).backgroundImage!=='none'||!getComputedStyle(document.querySelector('.sky-now[data-time=music]')).backgroundImage.includes('linear-gradient'))
      throw new Error('Expected gradient on the sky only in '+theme);
    if([...bar.querySelectorAll('label')].some(label=>getComputedStyle(label,'::before').content!=='none'))
      throw new Error('Stationary tab impressions in '+theme);
    return [style.getPropertyValue('--gallery-paper').trim(), style.getPropertyValue('--scene-paper').trim()];
   });
   body.dataset.tapeTheme=before;
   return {papers, button:document.querySelector('#header .media-stages button').getBoundingClientRect().height,
    art:getComputedStyle(document.querySelector('.ambient-scene'),'::before').backgroundImage};
  });
  assert.equal(new Set(rail.papers.map(pair=>pair[0])).size,4);
  assert.ok(rail.papers.every(([paper,scene])=>paper===scene));
  assert.match(rail.art,/scene-/);
  assert.ok(rail.button>=36 && rail.button<=44, 'avoid oversized circles in the room switcher');
  await page.locator('#header .quick-tools summary').click();
  await page.waitForTimeout(100);
  assert.ok(await page.evaluate(()=>rhineCalls.at(-1).top>0 && rhineCalls.at(-1).top/devicePixelRatio>=document.querySelector('.quick-panel').getBoundingClientRect().bottom-1),'quick menu should leave the record visible');
  await page.locator('#header .quick-tools summary').click();
  await page.evaluate(()=>NativeEvent('rhineSources',''));
  assert.equal(await page.locator('body').getAttribute('data-route'),'rhine');
  const sources=page.locator('.rhine-source-sheet');
  assert.equal(await sources.getByRole('button',{name:'导入歌单'}).isVisible(),true);
  const manage=sources.getByRole('button',{name:'管理本地音乐'});
  assert.equal(await manage.count(),0);
  await page.evaluate(()=>NativeEvent('musicCatalog',{songs:[
   {id:'online',kind:'lx',title:'在线测试'},
   {id:'local-test',kind:'local',title:'本地测试',fileName:'A & B.mp3'}
  ]}));
  await manage.click({timeout:2000});
  assert.equal(await page.locator('#modal').getByText('在线测试').count(),0);
  await page.locator('#modal').getByRole('button',{name:/移出/}).click();
  assert.match(await page.locator('#modal').innerText(),/A & B\.mp3/);
  assert.equal(await page.evaluate(()=>musicCalls.some(c=>c.action==='remove')),false);
  await page.locator('#confirm-action').click();
  assert.deepEqual(await page.evaluate(()=>musicCalls.filter(c=>c.action==='remove')),
      [{action:'remove',id:'local-test'}]);
  await page.evaluate(()=>NativeEvent('musicCatalog',{songs:[{id:'online',kind:'lx',title:'在线测试'}]}));
  await page.evaluate(()=>nav('settings'));
  await page.locator('#source-hub-open').click();
  await page.locator('[data-source-tab=music]').click();
  assert.equal(await manage.count(),0);
  await sources.getByRole('button',{name:'Navidrome',exact:true}).click();
  assert.equal(await sources.getByRole('button',{name:'连接 Navidrome'}).isVisible(),true);
  await sources.getByRole('button',{name:'自定义音源'}).click();
  assert.equal(await sources.getByRole('button',{name:'本地导入 .kotoplug'}).isVisible(),true);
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
  await page.evaluate(()=>NativeEvent('rhineSearch',''));
  const searchBox=page.locator('#all-music-query');
  assert.ok(await searchBox.isVisible(),'unified search opens');
  assert.equal(await searchBox.evaluate(el=>el===document.activeElement),false);
  await searchBox.click();
  await searchBox.blur();
  await searchBox.click();
  assert.ok(await searchBox.evaluate(el=>el===document.activeElement));
  await searchBox.fill('sun');
  await searchBox.press('Enter');
  const request=await page.evaluate(()=>JSON.parse(musicCalls.find(c=>c.action==='rhineSearch').id));
  await page.evaluate(({epoch})=>{
   const part=(id,title,serial)=>NativeEvent('musicOnline',{type:'rhineResults',epoch:serial,items:[{id,title}]});
   part('wrong','old',epoch-1);
   part('one','sun',epoch);part('two','sunrise',epoch);
  },request);
  assert.equal(await page.locator('#all-music-results button').count(),2);
  await page.locator('#all-music-results button').first().click();
  assert.ok(await page.evaluate(()=>musicCalls.some(c=>c.action==='rhineSearchPlay'&&c.id==='one')));
  await page.evaluate(()=>NativeEvent('rhineNow',{title:'A & <B>',artist:'artist',playing:true}));
  await page.evaluate(()=>NativeEvent('rhineIsland','on'));
  await section('games').click();
  assert.deepEqual(await geometry(),baseRail);
  await page.waitForFunction(()=>window.islandVisible);
  assert.equal(await page.locator('#rhine-live strong').textContent(),'A & <B>');
  await page.waitForFunction(()=>!document.body.classList.contains('is-interacting'));
  assert.match(await page.locator('#rhine-live').evaluate(el=>getComputedStyle(el).backdropFilter),/liquid-lens/);
  await page.evaluate(()=>window.dispatchEvent(new Event('scroll')));
  assert.match(await page.locator('#rhine-live').evaluate(el=>getComputedStyle(el).backdropFilter),/blur/);
  await page.locator('#rhine-live [aria-label="暂停"]').click();
  assert.equal(await page.evaluate(()=>window.lastControl),'toggle');
  assert.equal(await page.locator('#header .switch').isVisible(),false);
  await page.evaluate(()=>NativeEvent('rhineIslandHeight','68'));
  assert.ok(await page.locator('#main').evaluate(el=>parseFloat(getComputedStyle(el).paddingBottom)>=168));
  assert.equal(await page.locator('body').getAttribute('data-section'),'games');
  assert.equal(await page.evaluate(() => rhineCalls.at(-1).top),-1);
  await page.evaluate(()=>NativeEvent('rhineReturn',''));
  await page.waitForFunction(()=>window.islandVisible===false);
  assert.equal(await page.locator('body').getAttribute('data-route'),'rhine');
  await page.getByRole('button',{name:'放映室'}).click();
  assert.equal(await page.locator('body').getAttribute('data-route'),'theater');
  assert.equal(await page.locator('#header .media-stages [data-value=theater]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.evaluate(() => rhineCalls.at(-1).top),-1);
  await section('home').click();
  await section('music').click();
  assert.deepEqual(await geometry(),baseRail);
  assert.equal(await page.locator('body').getAttribute('data-route'),'theater');
  await page.getByRole('button',{name:'唱片室'}).click();
  for(const tape of ['studio','clubroom','after-school','original']) {
   for(const theme of ['light','dark']) {
    const results = await page.evaluate(({tape,theme})=>{
      state.theme=theme;
      state.tapeTheme=tape;
      applyTheme();
      return ['home','food-diary','music','theater','games'].map(target=>{
        nav(target);
        const style=getComputedStyle(document.body);
        const sections=document.querySelector('#app-sections');
        return [document.body.dataset.section,document.body.dataset.theme,
          style.getPropertyValue('--scene-paper').trim(),style.getPropertyValue('--ink').trim(),
          sections.offsetWidth,sections.offsetHeight,sections.getBoundingClientRect().top];
      });
    },{tape,theme});
    assert.deepEqual(results.map(row=>row[0]),['home','food-diary','music','music','games']);
    for(const row of results)assert.deepEqual(row.slice(1),results[0].slice(1),tape+'/'+theme+' '+row[0]);
    assert.equal(results[0][1],theme);
   }
  }
  await page.evaluate(()=>nav('music'));
  await page.evaluate(()=>NativeEvent('rhineSources',''));
  assert.ok(await sources.isVisible());
  await page.evaluate(()=>closeDialog());
  await page.evaluate(()=>nav('settings'));
  await page.locator('#glass-preview').click();
  const editor=page.frameLocator('#glass-editor');
  await editor.locator('#refract').fill('32');
  await page.locator('#glass-apply').click();
  assert.equal(await page.evaluate(()=>LiquidGlass.optics.refract),32);
  await page.locator('#glass-preview').click();
  await page.locator('#glass-apply:enabled').waitFor();
  await page.locator('#glass-reset').click();
  await page.locator('#glass-apply').click();
  assert.equal(await page.evaluate(()=>LiquidGlass.optics.refract),55);
  await page.evaluate(()=>{
    state.localBooks=Array.from({length:8},(_,i)=>({id:'grid-'+i,title:'示例'+i,author:'作者',pages:3}));
    nav('books');
  });
  assert.ok(await page.locator('.shelf-tile').count()>=8);
  await page.locator('[data-action=book-view][data-value=archive]').click();
  await page.locator('[data-action=book-view][data-value=grid]').click();
  await page.locator('.shelf-tile').first().waitFor();
  for(const width of [320,390,820,1280]){
    await page.setViewportSize({width,height:850});
    if(width>1000)assert.ok(await page.locator('.shelf-grid').evaluate(el=>el.clientWidth>700));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await page.evaluate(()=>window.appBack());
  assert.equal(await page.locator('body').getAttribute('data-route'),'home');
  await page.evaluate(()=>nav('music'));
  await page.evaluate(()=>NativeEvent('rhineUnavailable',''));
  assert.equal(await page.locator('body').getAttribute('data-route'),'music');
  assert.equal(await page.locator('#section-music').isChecked(),true);
 } finally {
  await browser?.close();
  server.close();
 }
});
