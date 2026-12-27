'use strict';

const assert=require('node:assert/strict');
const path=require('node:path');
const {readFile}=require('node:fs/promises');
const {createServer}=require('node:http');
const {chromium}=require('playwright');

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
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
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
  await page.locator('.room-nav [data-record-action=library]').click();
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
  const trackMenu=async()=>{
   const details=page.locator('[data-record-action=panel][data-record-id=details]');
   if(await details.getAttribute('aria-pressed')!=='true')await details.click();
   await page.locator('[data-record-action=trackOptions]').click();
  };
  await trackMenu();
  await page.locator('#modal [data-record-action=shuffle]').click();
  await page.locator('#modal .modal-close').click();
  await trackMenu();
  await page.locator('#modal [data-record-action=sleepMenu]').click();
  await page.locator('[data-record-action=sleepSet][data-record-id="30"]').click();
  assert.ok(await page.evaluate(()=>musicCommands.some(item=>item.action==='sleep'&&item.position===30)));

  await trackMenu();
  await page.locator('#modal [data-record-action=sleepMenu]').click();
  await page.locator('[data-record-action=sleepSet][data-record-id="-1"]').click();
  assert.ok(await page.evaluate(()=>musicCommands.some(item=>item.action==='sleep'&&item.position===-1)));
  await trackMenu();
  await page.setViewportSize({width:390,height:844});
  await page.locator('#modal [data-record-action=showQueue]').click();
  const clearQueue=page.locator('#modal [data-record-action=queueClear]');
  await clearQueue.click();
  assert.ok(await page.evaluate(()=>musicCommands.some(item=>item.action==='queueClear')));
  await page.evaluate(()=>receiveRecordEvent('musicState',{id:'b',position:0,duration:30000,queue:['b']}));
  const remainingTrack=page.locator('#modal [data-record-action=queuePlay]');
  assert.equal(await remainingTrack.count(),1);
  assert.equal(await remainingTrack.getAttribute('data-record-id'),'b');
  await page.locator('#modal .modal-close').click();
  await page.evaluate(()=>recordLookup({text:'abandon'}));
  await page.locator('[data-record-action=word][data-record-id=abandon]').click();
  await page.locator('.record-word-result strong').getByText('abandon',{exact:true}).waitFor();
  await page.locator('#modal .modal-close').click();

  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.locator('.room-nav [data-record-action=player]').click();
  await page.evaluate(()=>receiveRecordEvent('musicLyrics',{
   id:'b',text:Array.from({length:20},(_,i)=>`[00:${String(i).padStart(2,'0')}.00] 夕暮れの歌 ${i}`).join('\n')
  }));
  const playbackBottom=async()=>{
   const play=await page.locator('.record-play').boundingBox();
   return play.y+play.height;
  };
  const initialBottom=await playbackBottom();
  assert.ok(initialBottom<=754,'The main play button fits above the phone dock');
  await page.locator('.record-show-lyrics').click();
  const lyrics=page.locator('.record-lyric-scroll');
  assert.ok((await lyrics.boundingBox()).height>=330,'Lyrics have their own visible viewport');
  await page.locator('.record-play').click({trial:true});
  await lyrics.dispatchEvent('wheel',{deltaY:120});
  const follow=page.getByRole('button',{name:'回到当前句'});
  await follow.waitFor();
  await page.evaluate(()=>{recordRoom.at=1000;paintRecordFrame();});
  assert.equal(await follow.isVisible(),true);
  await follow.click();
  assert.equal(await follow.isVisible(),false);
  await page.locator('.record-back-sleeve').click();
  await page.locator('.room-nav [data-record-action=library]').click();
  await page.locator('#record-mini').waitFor();

  await page.locator('label[for=section-home]').click();
  await page.setViewportSize({width:360,height:640});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(()=>nav('books'));
  await page.locator('.archive-stage').waitFor();
  assert.equal(await page.locator('.archive-flip').isVisible(),false,'A single book needs no page controls');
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
    await page.evaluate(theme=>{state.theme=theme;applyAppearance()},theme);
    await page.waitForFunction(()=>document.querySelector('#app-sections').dataset.drop==='idle');
    // The colourless lens has a transparent backgroundColor. Measure the
    // rendered rail under the caption rather than treating zero alpha as black.
    const tab=page.locator('label[for=section-games]');
    const pixels=await tab.screenshot({scale:'css',animations:'disabled'});
    const contrast=await tab.evaluate(async(label,png)=>{
     const image=new Image();
     image.src='data:image/png;base64,'+png;
     await image.decode();
     const surface=document.createElement('canvas');
     const w=surface.width=image.width,h=surface.height=image.height;
     const ctx=surface.getContext('2d');
     ctx.drawImage(image,0,0);
     const luminance=(r,g,b)=>[r,g,b].map(channel=>{
      const n=channel/255;
      return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;
     }).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);
     const ink=luminance(...getComputedStyle(label).color.match(/\d+/g).slice(0,3));
     const data=ctx.getImageData(w*.15,h*.24,w*.7,h*.52).data,values=[];
     for(let i=0;i<data.length;i+=4)values.push(luminance(data[i],data[i+1],data[i+2]));
     // The background fills most pixels. Ignore text antialiasing and edge glints.
     const bg=values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
     return (Math.max(ink,bg)+.05)/(Math.min(ink,bg)+.05);
    },pixels.toString('base64'));
    assert.ok(contrast>=7,`Game tab contrast ${contrast} at ${width}x${height} in ${theme}`);
   }
   await page.locator('label[for=section-home]').click();
  }
  assert.deepEqual(errors,[]);
  console.log('PASS filtered playback bridge, sleep timer command and imported EPUB reader route');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
