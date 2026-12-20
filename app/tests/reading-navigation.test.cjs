'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const p=await browser.newPage({viewport:{width:1120,height:800},reducedMotion:'reduce'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(5000);
  await p.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  const shortcut=p.locator('.home-shelf');
  const go=async id=>{
   await p.locator('label[for=section-'+id+']').click();
   await p.waitForFunction(section=>document.body.dataset.section===section,id);
  };
  assert.deepEqual(await p.locator('#app-sections label').allTextContents(),['学习','阅读','饮食','影音','游戏']);
  assert.equal(await shortcut.getAttribute('data-action'),'nav');
  await go('books');
  await p.locator('[data-channel=web]').click();
  await p.locator('.archive-dock [data-value=discover]').click();
  await go('home');
  await go('books');
  assert.deepEqual(await p.evaluate(()=>[bookShelfTab,webMode]),['shelf',true]);
  await p.reload();
  await go('books');
  assert.equal(await p.locator('[data-channel=web]').getAttribute('aria-pressed'),'true');
  await p.locator('[data-channel=light]').click();
  await p.locator('.edition-actions [data-action=book-open]').click();
  await p.locator('.book-prose').waitFor();
  assert.equal(await p.locator('#app-sections').isVisible(),false);
  await p.locator('[data-action=book-next]').click();
  await p.locator('[data-action=book-back]').click();
  assert.equal(await p.evaluate(()=>route),'books');
  await go('home');
  await p.reload();
  assert.equal(await shortcut.locator('strong').textContent(),'继续阅读');
  assert.match(await shortcut.locator('small').textContent(),/引き継ぎの午後 · 第 2 页/);
  await shortcut.click();
  await p.locator('.book-prose').waitFor();
  assert.equal(await p.evaluate(()=>bookPage),1);
  await p.evaluate(()=>window.appBack());
  assert.equal(await p.evaluate(()=>route),'home');
  await p.evaluate(()=>{
   const id='local-1234';
   updateLearning({localBooks:[{id,local:true,title:'本地读物'.repeat(20),pages:321}],
    books:{...state.books,[id]:{page:122,updatedAt:Date.now()+100},deleted:{page:9,updatedAt:Date.now()+200}}});
   render();
  });
  assert.equal(await shortcut.getAttribute('data-value'),'local-1234');
  assert.match(await shortcut.locator('small').textContent(),/第 123 页/);
  for(const width of [320,375,760,1040,1120,1440]){
   await p.setViewportSize({width,height:850});
   await p.evaluate(()=>document.fonts.ready);
   assert.ok(await shortcut.evaluate(el=>{
    const line=el.querySelector('small'),title=el.querySelector('bdi');
    return line.scrollWidth<=line.clientWidth+1&&title.offsetWidth>0&&title.scrollWidth>title.clientWidth;
   }),'long title at '+width);
   for(const section of ['books','home']){
    await go(section);
    await p.evaluate(()=>Promise.all(document.querySelector('.section-glider').getAnimations().map(a=>a.finished)));
    const geometry=await p.evaluate(()=>{
     const box=s=>document.querySelector(s).getBoundingClientRect();
     const rail=box('#app-sections'),active=box('#app-sections input:checked+label'),slider=box('.section-glider');
     const tools=box('#header .header-actions');
     return [Math.abs(active.left-slider.left),Math.abs(active.width-slider.width),rail.right<=innerWidth,
      document.documentElement.scrollWidth<=innerWidth,tools.width===0||tools.bottom<=rail.top||tools.left>=rail.right];
    });
    assert.ok(geometry[0]<2&&geometry[1]<2&&geometry.slice(2).every(Boolean),[width,section,geometry].join(' '));
   }
  }
  for(const [width,height] of [[320,720],[375,800],[700,960],[800,400],[960,768],[1040,760],[1120,800],[1440,900]]){
   await p.setViewportSize({width,height});
   for(const theme of ['light','dark']){
    const results=await p.evaluate(async theme=>{
     state.theme=theme;
     const rect=el=>{const {x,y,width,height}=el.getBoundingClientRect();return [x,y,width,height]};
     const rows=[];
     for(const target of ['home','books','food-diary','music','theater','games']){
      await nav(target);
      const scene=document.querySelector('.ambient-scene'),rail=document.querySelector('#app-sections');
      const box=rail.getBoundingClientRect(),tools=document.querySelector('#header .header-actions').getBoundingClientRect();
      if(!box.width||tools.bottom>box.top&&tools.left<box.right&&tools.top<box.bottom)throw Error('header collision on '+target);
      if(!scene.getClientRects().length||scene.querySelector('.room-departure'))throw Error('scene changed on '+target);
      rows.push([rect(rail),rect(document.querySelector('#header')),getComputedStyle(scene,'::before').backgroundImage,
       getComputedStyle(scene.querySelector('.aurora')).backgroundImage,getComputedStyle(rail).backgroundColor,
       getComputedStyle(document.body).getPropertyValue('--ink')]);
     }
     return rows;
    },theme);
    for(const [i,row] of results.entries())assert.deepEqual(row,results[0],width+' '+theme+' section '+i);
   }
  }
  await p.evaluate(()=>{
   state.localBooks=[];nav('books');
   const source=activeArchive.books[0];
   for(const n of [1,6,7,10,2,1]){
    setArchiveBooks(activeArchive,Array.from({length:n},(_,i)=>({...source,id:'local-'+i})));
    if(activeArchive.nodes.length!==(n<7?n:n===10?20:21))throw Error('wrong volume count '+n);
   }
  });
  assert.deepEqual(errors,[]);
  console.log('PASS five sections, persisted channel, home and shelf back targets, long titles and tab geometry');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
