'use strict';

const assert=require('node:assert/strict');
const path=require('node:path');
const {readFile}=require('node:fs/promises');
const {createServer}=require('node:http');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const assets=path.resolve(__dirname,'../assets');
const mime={'.js':'application/javascript','.css':'text/css','.json':'application/json','.gz':'application/octet-stream'};
const server=createServer(async(request,response)=>{
 const file=new URL(request.url,'http://localhost').pathname.slice(1)||'index.html';
 try{
  const content=await readFile(path.join(assets,file));
  response.setHeader('Content-Type',mime[path.extname(file)]||'text/html');
  response.end(content);
 }catch{response.writeHead(404).end();}
});

(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const local='local-12345678-1234-1234-1234-123456789012';
  await page.addInitScript(bookId=>{
   window.musicCommands=[];
   window.localBookMissing=false;
   window.bookCommands=[];
   window.Android={
    loadSettings:()=>'{"providers":[],"active":""}',stopSpeech(){},setTheme(){},musicOnlineVersion:()=>2,
    musicCommand(action,value,position){window.musicCommands.push({action,value,position});},
    relinkLocalBook(id){
     bookCommands.push(['relink',id]);
     localBookMissing=false;
     NativeEvent('localBookImported',{id,relinked:true,title:'Fixture EPUB',author:'Fixture',kind:'EPUB'});
    },
    removeLocalBook(id){bookCommands.push(['remove',id]);},
    pickLocalBook(){
     NativeEvent('localBookImported',{id:bookId,title:'Fixture EPUB',author:'Fixture',kind:'EPUB'});
    }
   };
   const fetchAsset=window.fetch.bind(window);
   window.fetch=(url,...args)=>typeof url==='string'&&url.startsWith('/local-book-cache/')
    ? window.localBookMissing?Promise.resolve(new Response('',{status:404})):Promise.resolve(new Response(JSON.stringify({sections:[
      '<html><body><h2>第一章</h2><p><ruby>花<rt>はな</rt></ruby>が咲いた。</p></body></html>',
      '<html><body><h2>第二章</h2><p>秋の空。</p></body></html>'
     ]}))) : fetchAsset(url,...args);
  },local);
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.locator('label[for=section-music]').click();
  await page.evaluate(()=>receiveRecordEvent('musicCatalog',{songs:[
   {id:'a',title:'A track',artist:'Fixture',album:'One',kind:'local'},
   {id:'b',title:'B track',artist:'Fixture',album:'Two',kind:'local'},
   {id:'c',title:'C track',artist:'Other',album:'Two',kind:'local'}
  ]}));
  await page.locator('.record-top-actions [data-record-action=library]').click();
  await page.locator('.record-filters input').fill('Fixture');
  await page.locator('[data-record-action=select][data-record-id=b]').click();
  const request=await page.evaluate(()=>musicCommands.find(item=>item.action==='playOrdered'));
  assert.deepEqual(JSON.parse(request.value),{tracks:['a','b'],selected:'b'});

  await page.evaluate(()=>receiveRecordEvent('musicState',{
   id:'b',duration:30000,position:0,playing:true,repeat:0,rate:1.2,queue:['a','b']
  }));
  const centers=await page.locator('.record-controls').evaluate(controls=>{
   const play=controls.querySelector('.record-play');
   const center=node=>{const r=node.getBoundingClientRect();return r.left+r.width/2;};
   return [center(controls),center(play)];
  });
  assert.ok(Math.abs(centers[1]-centers[0])<2,'Desktop playback stays centered');
  await page.locator('[data-record-action=shuffle]').click();
  await page.locator('[data-record-action=sleepMenu]').click();
  await page.locator('[data-record-action=sleepSet][data-record-id="30"]').click();
  assert.ok(await page.evaluate(()=>musicCommands.some(item=>item.action==='sleep'&&item.position===30)));

  await page.locator('[data-record-action=sleepMenu]').click();
  await page.locator('[data-record-action=sleepSet][data-record-id="-1"]').click();
  assert.ok(await page.evaluate(()=>musicCommands.some(item=>item.action==='sleep'&&item.position===-1)));
  await page.locator('.record-top-actions [data-record-action=library]').click();
  await page.locator('[data-record-action=filter][data-record-id=queue]').click();
  const clearQueue=page.locator('[data-record-action=queueClear]');
  await clearQueue.click();
  assert.ok(await page.evaluate(()=>musicCommands.some(item=>item.action==='queueClear')));
  await page.evaluate(()=>receiveRecordEvent('musicState',{id:'b',position:0,duration:30000,queue:['b']}));
  assert.equal(await clearQueue.isVisible(),false);
  await page.evaluate(()=>recordLookup({text:'abandon'}));
  await page.locator('[data-record-action=word][data-record-id=abandon]').click();
  await page.locator('.record-word-result strong').getByText('abandon',{exact:true}).waitFor();
  await page.locator('#modal .modal-close').click();

  await page.locator('label[for=section-home]').click();
  await page.setViewportSize({width:360,height:640});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(()=>nav('books'));
  await page.locator('.archive-stage').waitFor();
  const [arrows,dock]=await Promise.all([page.locator('.archive-flip').boundingBox(),page.locator('.archive-dock').boundingBox()]);
  assert.ok(arrows.y+arrows.height<dock.y,'Initial shelf controls stay above the dock');
  await page.locator('[data-action=import-local-book]').click();
  await page.locator('#book-shelf-search').fill('Fixture EPUB');
  await page.locator('.bookshelf [data-action=open-online-book]').click();
  assert.equal(await page.locator('.book-chapter-title').textContent(),'第一章');
  assert.equal(await page.locator('.book-prose ruby rt').first().textContent(),'はな');
  const inline=await page.locator('.book-token').first().evaluate(node=>({
   height:node.getBoundingClientRect().height,
   line:parseFloat(getComputedStyle(node.closest('.book-prose')).lineHeight)
  }));
  assert.ok(inline.height<=inline.line,'Ruby-enabled inline words do not exceed prose line height');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('.book-chapter-title').textContent(),'第二章');
  assert.equal(await page.evaluate(()=>window.BOOK_DATA!==undefined),false);

  await page.evaluate(()=>{window.localBookMissing=true;currentBook=null;nav('words');});
  await page.locator('#library-recent-heading + .library-rows [data-action=open-online-book]').click();
  await page.locator('#confirm-action').click();
  assert.deepEqual(await page.evaluate(()=>bookCommands),[['relink',local]]);
  await page.locator('#library-recent-heading + .library-rows [data-action=open-online-book]').click();
  await page.locator('.book-chapter-title').getByText('第二章',{exact:true}).waitFor();

  await page.evaluate(()=>nav('home'));
  for(const [width,height] of [[360,640],[412,915],[800,1280],[1280,800]]){
   await page.setViewportSize({width,height});
   await page.locator('label[for=section-games]').click();
   for(const theme of ['light','dark']){
    const contrast=await page.evaluate(theme=>{
     state.theme=theme;applyAppearance();
     const label=document.querySelector('label[for=section-games]'),slider=document.querySelector('.section-glider');
     const luminance=color=>color.match(/\d+/g).slice(0,3).map(channel=>{
      const n=Number(channel)/255;
      return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;
     }).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);
     const from=luminance(getComputedStyle(label).color),to=luminance(getComputedStyle(slider).backgroundColor);
     return (Math.max(from,to)+.05)/(Math.min(from,to)+.05);
    },theme);
    assert.ok(contrast>=7,`Game tab contrast ${contrast} at ${width}x${height} in ${theme}`);
   }
   await page.locator('label[for=section-home]').click();
  }
  assert.deepEqual(errors,[]);
  console.log('PASS filtered playback bridge, sleep timer command and imported EPUB reader route');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
