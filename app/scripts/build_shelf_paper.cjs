'use strict';
// Generate the fixed, full-size paper illustrations for the wide Android shelf.
// This renders the actual bundled books with Chromium. No media downloads or
// personal covers. Spine numbers and the reading order stay live in the app.
const {chromium}=require('playwright');
const {PNG}=require('pngjs');
const {openPhone}=require('./benchmark_sections.cjs');
const path=require('node:path');
const fs=require('node:fs/promises');
const assert=require('node:assert/strict');

const target=path.join(__dirname,'../assets/media/shelf-paper.png');
async function generate(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const {page,errors}=await openPhone(browser,'p3r',null,{width:1120,height:890});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(()=>{
   // Force the original vector artwork even with a previous atlas in place.
   state.theme='dark';applyAppearance();enterReadingSection();
  });
  await page.locator('#recent-shelf .archive-volume.illustrated').first().waitFor();
  const entries=await page.evaluate(async()=>{
   const nodes=activeArchive.nodes;
   const sheet=document.querySelector('#recent-shelf .archive-stage').cloneNode(true);
   const deck=sheet.querySelector('.archive-deck');
   deck.classList.remove('paper-ready');deck.replaceChildren();
   const list=readingBooks.filter(b=>b.jacket);
   for(const [index,b] of list.entries()){
    const found=nodes.find(n=>n.book.id===b.id);
    if(!found||b.id!=='shelf-demo-'+index)throw Error('Unexpected shelf binding');
    const item=found.element.cloneNode(true);
    item.removeAttribute('data-paper');
    item.style.removeProperty('--paper-tile');
    item.hidden=false;
    item.style.transform='none';
    item.style.left=(index%3*112+3)+'px';
    item.style.top=(Math.floor(index/3)*256+43)+'px';
    item.style.bottom='auto';
    item.querySelector('.shelf-no').textContent='';
    item.querySelector('.archive-volume-code').style.visibility='hidden';
    deck.append(item);
   }
   const temp=document.createElement('main');
   temp.id='main';
   temp.innerHTML='<section class="reading-library"><div id="recent-shelf"><div class="archive-carousel" data-shelf-size="loop"></div></div></section>';
   temp.querySelector('.archive-carousel').append(sheet);
   document.body.replaceChildren(temp);
   const style=document.createElement('style');
   style.textContent=[
    'html,body,#main,.reading-library,#recent-shelf,.archive-carousel,.archive-stage,.archive-deck{background:none!important;transform:none!important;filter:none!important;box-shadow:none!important;mask-image:none!important;border:0!important;outline:0!important;border-radius:0!important;padding:0!important;margin:0!important;overflow:visible!important;animation:none!important;transition:none!important;opacity:1!important}',
    'html,body,#main,.reading-library,#recent-shelf,.archive-carousel{display:block!important;position:static!important;width:100%!important;max-width:none!important;contain:none!important}',
    'html::before,html::after,body::before,body::after,#main::before,#main::after,.reading-library::before,.reading-library::after,.archive-stage::before,.archive-stage::after{display:none!important}',
    '.archive-stage,.archive-deck{position:absolute!important;top:0!important;left:0!important;width:336px!important;max-width:none!important;height:768px!important;contain:none!important;will-change:auto!important}',
    '.archive-stage{--archive-book-w:128px!important;--archive-spine-w:18px!important;--archive-book-h:205.93px!important}',
    '.archive-volume,.archive-volume-cover{will-change:auto!important}',
    '.shelf-art em{font-family:"Tape Japanese Serif",serif!important}',
    '*{transition:none!important;animation:none!important}'
   ].join('\n');
   document.head.append(style);
   await Promise.all([...sheet.querySelectorAll('img')].map(img=>img.decode()));
   await document.fonts.load('9px "Tape Japanese Serif"',list.map(b=>b.author).join(''));
   await document.fonts.ready;
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   return Array.from(deck.children,(e,i)=>{
    const r=e.getBoundingClientRect();
    return [r.x,r.y,r.width,r.height,list[i].title];
   });
  });
  assert.equal(entries.length,9);
  for(const [index,[x,y,w,h]] of entries.entries()){
   assert.ok(Math.abs(x-index%3*112-3)<.1&&Math.abs(y-Math.floor(index/3)*256-43)<.1&&
     Math.abs(w-18)<.1&&Math.abs(h-205.92)<.1,JSON.stringify([x,y,w,h]));
  }
  assert.deepEqual(errors,[]);
  const png=await page.screenshot({clip:{x:0,y:0,width:336,height:768},omitBackground:true,scale:'device'});
  const {data,width,height}=PNG.sync.read(png);
  assert.deepEqual([width,height],[1008,2304]);
  for(let row=0;row<3;row++)for(let col=0;col<3;col++){
   const alpha=(x,y)=>data[((row*768+y)*width+col*336+x)*4+3];
   assert.ok(alpha(1,1)===0&&alpha(36,325)===255&&alpha(190,340)===255,'Transparent gutter or paper is missing');
  }
  // GPU rounding can move a handful of edge samples by one level. Avoid
  // changing the asset on every maintenance run for those differences.
  const existing=await fs.readFile(target).catch(error=>{
   if(error.code!=='ENOENT')throw error;
   return null;
  });
  if(existing){
   const previous=PNG.sync.read(existing);
   if(previous.width===width&&previous.height===height){
    let changes=0;
    for(let i=0;i<data.length;i++){
     const d=Math.abs(data[i]-previous.data[i]);
     if(d>1){changes=Infinity;break}
     if(d)changes++;
    }
    if(changes<=256){
     console.log('Verified nine shelf jackets. Maximum difference ≤ 1 per channel.');
     return;
    }
   }
  }
  if(process.argv.includes('--check'))throw Error('Regenerate the shelf illustrations with build_shelf_paper.cjs');
  await fs.writeFile(target,png);
  console.log('Rendered',entries.length,'jackets at 3x for the landscape shelf ·',png.length,'bytes');
 }finally{await browser.close()}
}
generate().catch(e=>{console.error(e);process.exitCode=1});
