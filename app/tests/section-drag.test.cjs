'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path');
const {pathToFileURL}=require('node:url');

test('a horizontal drag moves a single lens and commits only the final section',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:1200,height:800}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  for(const [width,from,to] of [[1200,'home','games'],[360,'games','home']]){
   await page.setViewportSize({width,height:800});
   const box=async id=>page.locator('label[for=section-'+id+']').boundingBox();
   const a=await box(from),b=await box(to);
   await page.mouse.move(a.x+a.width/2,a.y+a.height/2);
   await page.mouse.down();
   await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:10});
   assert.equal(await page.locator('body').getAttribute('data-section'),from);
   await page.waitForFunction(()=>document.querySelector('#app-sections').dataset.drop==='held');
   const lens=await page.locator('#app-sections .section-glider').boundingBox();
   assert.ok(lens.height>b.height*1.1,'droplet inflates on press');
   assert.ok(Math.abs(lens.x+lens.width/2-b.x-b.width/2)<2,'selected lens follows the pointer');
   await page.mouse.up();
   await page.waitForFunction(to=>document.body.dataset.section===to,to,{timeout:2000});
   await page.waitForFunction(()=>document.querySelector('#app-sections').dataset.drop==='idle');
   const atRest=await page.locator('.section-glider').boundingBox();
   assert.ok(Math.abs(atRest.x-b.x)<2 && Math.abs(atRest.width-b.width)<2);
   assert.equal(await page.locator('#app-sections input:checked').count(),1);
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});

test('touch release bends one caption strip, settles at the nearest centre without oscillation',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const page=await browser.newPage({hasTouch:true,viewport:{width:1120,height:800}});
  await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  await page.waitForSelector('body:not(.app-booting)');
  const cdp=await page.context().newCDPSession(page);
  const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
  const b=await page.locator('label[for=section-home]').boundingBox();
  const x=b.x+b.width/2,y=b.y+b.height/2;
  await page.evaluate(()=>{
   window.commits=[];
   document.querySelector('#app-sections').addEventListener('change',e=>commits.push(e.target.value));
  });
  await touch('touchStart',x,y);
  await touch('touchMove',x+2.64*b.width,y);
  await page.waitForFunction(()=>document.querySelector('#app-sections').dataset.drop==='held',null,{timeout:4000});
  const data=await page.evaluate(()=>{
   const field=document.querySelector('.drop-field');
   return [getComputedStyle(field).filter,field.querySelectorAll('[data-caption]').length,commits.length];
  });
  assert.match(data[0],/liquid-lens/);
  assert.deepEqual(data.slice(1),[5,0]);
  await page.evaluate(()=>{
   window.samples=[];
   const lens=document.querySelector('.section-glider');
   const sample=()=>{
    const rect=lens.getBoundingClientRect();
    samples.push(rect.x+rect.width/2);
    if(lens.parentElement.dataset.drop!=='idle')requestAnimationFrame(sample);
   };
   requestAnimationFrame(sample);
  });
  await touch('touchEnd');
  await page.waitForFunction(()=>document.body.dataset.section==='music'&&document.querySelector('#app-sections').dataset.drop==='idle',null,{timeout:5000});
  const [commits,positions]=await page.evaluate(()=>[window.commits,window.samples]);
  assert.deepEqual(commits,['music']);
  assert.ok(positions.length>1);
  for(let i=1;i<positions.length;i++)assert.ok(positions[i]>=positions[i-1]-.2,'position reversed while settling');
  assert.ok(Math.abs(positions.at(-1)-(x+3*b.width))<1);
 }finally{await browser.close();}
});

test('the embedded rail hands the return to the compositor and supports interruption',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:1120,height:800}});
  await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  await page.waitForSelector('body:not(.app-booting)');
  await page.evaluate(()=>document.documentElement.classList.add('embedded-glass'));
  const select=id=>page.locator('label[for=section-'+id+']').click();
  await select('games');
  await page.waitForFunction(()=>document.querySelector('.section-glider').getAnimations().some(a=>a.playState==='running'),null,{timeout:1000});
  await select('books');
  await page.waitForFunction(()=>document.querySelector('#app-sections').dataset.drop==='idle',null,{timeout:2000});
  const lens=await page.locator('.section-glider').boundingBox();
  const book=await page.locator('label[for=section-books]').boundingBox();
  assert.ok(Math.abs(lens.x-book.x)<1);
  assert.equal(await page.locator('body').getAttribute('data-section'),'books');
  await page.emulateMedia({reducedMotion:'reduce'});
  await select('home');
  assert.equal(await page.locator('.section-glider').evaluate(el=>el.getAnimations().length),0);
 }finally{await browser.close();}
});

test('solid rails stop a running release, keep drag selection and never stretch',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:1120,height:800}});
  await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  await page.waitForSelector('body:not(.app-booting)');
  const bar=page.locator('#app-sections');
  const lens=bar.locator('.section-glider');
  const snapped=async id=>{
   const target=await bar.locator('label[for=section-'+id+']').boundingBox();
   const at=await lens.boundingBox();
   assert.equal(await bar.getAttribute('data-drop'),'idle');
   assert.equal(await lens.evaluate(el=>el.getAnimations().length),0);
   assert.equal(await lens.evaluate(el=>el.style.getPropertyValue('--pressure')),'0.00');
   assert.ok(Math.abs(at.x-target.x)<1&&Math.abs(at.width-target.width)<1);
  };
  const inFlight=await page.evaluate(()=>{
   document.documentElement.classList.add('embedded-glass');
   nav('games');
   const started=document.querySelector('#app-sections').dataset.drop;
   state.appearance='solid';applyAppearance();
   return started;
  });
  assert.equal(inFlight,'coasting');
  await snapped('games');
  for(const embedded of [true,false]){
   await page.evaluate(on=>document.documentElement.classList.toggle('embedded-glass',on),embedded);
   const from=embedded?'games':'home',to=embedded?'home':'games';
   const labels=id=>bar.locator('label[for=section-'+id+']').boundingBox();
   const a=await labels(from),b=await labels(to);
   await page.mouse.move(a.x+a.width/2,a.y+a.height/2);
   await page.mouse.down();
   await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:4});
   await snapped(from);
   await page.mouse.up();
   assert.equal(await page.locator('body').getAttribute('data-section'),to);
   await snapped(to);
  }
 }finally{await browser.close();}
});

test('Water B follows visible selectors in both layouts and all eight palettes',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:1190,height:850}});
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-transparency',value:'no-preference'}]});
  await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  await page.waitForSelector('body:not(.app-booting)');
  await page.evaluate(async()=>{
   document.documentElement.classList.add('embedded-glass');
   const image=new Image();image.src='media/water-lens.png';await image.decode();
   if(image.width!==9*324||image.height!==2*198)throw Error('Incomplete water atlas');
  });
  const check=async selectors=>{
   for(const selector of selectors){
    const lens=page.locator(selector);
    await lens.waitFor({state:'visible',timeout:3500});
    assert.equal(await lens.count(),1);
    assert.match(await lens.evaluate(el=>getComputedStyle(el,'::after').backgroundImage),/water-lens\.png/);
   }
  };
  await check(['#app-sections .section-glider','#nav .liquid-thumb','#header .switch .drop-lens']);
  const colors=await page.evaluate(async()=>{
   const rail=document.querySelector('#app-sections'),rows=[];
   for(const theme of ['light','dark'])for(const tape of ['studio','clubroom','after-school','original']){
    document.body.dataset.theme=theme;document.body.dataset.tapeTheme=tape;
    const surface=getComputedStyle(rail.querySelector('.section-glider'),'::after');
    const image=new Image();image.src=surface.backgroundImage.slice(5,-2);await image.decode();
    const drop=rail.querySelector('.section-glider');
    for(const fill of [getComputedStyle(drop),getComputedStyle(drop,'::before')]){
     if(fill.backgroundColor!=='rgba(0, 0, 0, 0)')throw Error('Painted water fill: '+fill.backgroundColor);
    }
    rows.push([image.src,surface.backgroundPositionY,getComputedStyle(rail).backgroundColor].join('|'));
   }
   document.body.dataset.theme='light';document.body.dataset.tapeTheme='studio';
   return rows;
  });
  assert.equal(new Set(colors).size,8);
  await page.locator('label[for=section-books]').click();
  const reading=['.archive-dock .drop-lens','.novel-channel .drop-lens','.archive-view-controls .drop-lens'];
  await check(reading);
  await page.locator('.archive-view-controls [data-value=list]').click();
  await page.waitForFunction(()=>{
   const controls=document.querySelector('.archive-view-controls');
   const selected=controls.querySelector('[aria-pressed=true]'),drop=controls.querySelector('.drop-lens');
   return selected.dataset.value==='list'&&Math.abs(selected.getBoundingClientRect().x-drop.getBoundingClientRect().x)<1;
  },null,{timeout:3000});
  await page.setViewportSize({width:390,height:840});
  await page.waitForFunction(()=>!document.querySelector('.archive-dock').classList.contains('fluid-column'),null,{timeout:3000});
  await check(reading);
  await page.evaluate(()=>{state.appearance='solid';applyAppearance()});
  assert.doesNotMatch(await page.locator('.section-glider').evaluate(el=>getComputedStyle(el,'::after').backgroundImage),/water-lens/);
 }finally{await browser.close();}
});

test('Android reuses sky bitmaps and never paints a coloured drop interior',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:1190,height:850}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{window.Android={
  startupInsets:()=>'[0,0,0,0,0]',loadSettings:()=>'{"providers":[],"active":""}',
  stopSpeech(){},setTheme(){},musicCommand(){},setRhineIslandAllowed(){},setRhinePanel(){},hasEmbeddedRhine:()=>true
 }});
  await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  await page.waitForSelector('.sky-now.sky-textured canvas',{timeout:4000});
  await page.waitForSelector('#app-sections .section-reflection',{timeout:4000});
  const result=await page.evaluate(()=>{
   const original=document.querySelector('.sky-now canvas');
   for(const to of ['books','rhine','books','home'])nav(to);
   return [original===document.querySelector('.sky-now canvas'),
    document.querySelectorAll('.ambient-scene canvas').length,!!document.querySelector('.drop-aperture')];
  });
  assert.deepEqual(result,[true,2,false]);
  await page.waitForFunction(()=>!document.querySelector('.sky-old'),null,{timeout:2500});
  await page.evaluate(()=>{window.prevSky=document.querySelector('.sky-now canvas');state.theme='dark';applyTheme()});
  await page.waitForFunction(()=>document.querySelector('.sky-now canvas')&&window.prevSky!==document.querySelector('.sky-now canvas'),null,{timeout:3000});
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});

test('all water poses are colorless with a transparent centre and gutter',()=>{
 const data=require('node:fs').readFileSync(path.join(__dirname,'../assets/media/water-lens.png'));
 const w=data.readUInt32BE(16),h=data.readUInt32BE(20),stride=w*4+1;
 const pixels=require('node:zlib').inflateSync(data.subarray(41,41+data.readUInt32BE(33)));
 const cell=w/9,row=h/2;
 for(let y=0;y<h;y++){
  assert.equal(pixels[y*stride],0);
  for(let x=0;x<w;x++){
   const i=y*stride+1+x*4;
   assert.equal(pixels[i],pixels[i+1]);assert.equal(pixels[i],pixels[i+2]);
   if(x%cell<2||x%cell>=cell-2||y%row<2||y%row>=row-2||
      (Math.abs(x%cell-cell/2)<16&&Math.abs(y%row-row/2)<8))assert.equal(pixels[i+3],0);
  }
 }
});

test('focus rail expands the nearest name without moving the five tap targets',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const p=await browser.newPage({viewport:{width:1120,height:800},hasTouch:true});
  await p.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  await p.waitForSelector('body:not(.app-booting)');
  const rail=p.locator('#app-sections');
  assert.equal(await rail.locator('label svg').count(),5);
  const open=()=>rail.evaluate(el=>[...el.querySelectorAll('.section-caption')].filter(n=>Number(getComputedStyle(n).opacity)>.9).map(n=>n.textContent));
  await p.evaluate(()=>document.documentElement.classList.add('embedded-glass'));
  for(const width of [1120,320]){
   await p.setViewportSize({width,height:800});
   const labels=rail.locator('label');
   const slots=()=>labels.evaluateAll(nodes=>nodes.map(n=>[n.offsetLeft,n.offsetWidth]));
   const initial=await slots();
   for(const i of [4,0,1]){
    const icon=await labels.nth(i).locator('svg').boundingBox();
    await p.touchscreen.tap(icon.x+icon.width/2,icon.y+icon.height/2);
    await p.waitForFunction(i=>document.querySelector('#app-sections').dataset.drop==='idle'&&
      document.querySelectorAll('#app-sections input')[i].checked,i,{timeout:3500});
    assert.deepEqual(await open(),[['学习','阅读','饮食','影音','游戏'][i]]);
    assert.deepEqual(await slots(),initial);
   }
  }
  const box=await rail.locator('label').nth(3).boundingBox();
  await p.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await p.mouse.down();
  await p.waitForFunction(()=>document.querySelector('#app-sections').dataset.drop==='held');
  assert.deepEqual(await open(),['影音']);
  assert.equal(await p.locator('#section-books').isChecked(),true);
  await p.mouse.up();
 }finally{await browser.close();}
});
