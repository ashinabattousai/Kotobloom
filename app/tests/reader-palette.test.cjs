'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');

// Use the browser's CSS parser for color-mix and alpha-composite ancestor
// backgrounds. Test rendered text, including text nodes inside open details.
function readerContrast(scope){
 const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
 const rgb=(color)=>{
  ctx.clearRect(0,0,1,1);
  ctx.fillStyle=color;ctx.fillRect(0,0,1,1);
  return Array.from(ctx.getImageData(0,0,1,1).data);
 };
 const lum=([r,g,b])=>[r,g,b].map(v=>v/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
  .reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
 const over=(a,b,alpha=a[3]/255)=>a.slice(0,3).map((value,i)=>value*alpha+b[i]*(1-alpha));
 const results=[];
 for(const el of document.querySelectorAll(scope)){
  const style=getComputedStyle(el);
  if(!el.getClientRects().length||style.visibility!=='visible'||el.closest(':disabled'))continue;
  const text=Array.from(el.childNodes).filter(n=>n.nodeType===3).map(n=>n.textContent.trim()).join('');
  const svg=el.matches('svg');
  if(!text&&!svg&&!el.matches('input'))continue;
  const layers=[];
  for(let p=el;p;p=p.parentElement){
   const layer=getComputedStyle(p);
   layers.push({bg:rgb(layer.backgroundColor),opacity:Number(layer.opacity)});
   if(layers.at(-1).bg[3]===255&&layer.opacity==='1')break;
  }
  const foreground=rgb(style.color);
  let bg=[255,255,255],opacity=1;
  for(const layer of layers.reverse()){bg=over(layer.bg,bg);opacity*=layer.opacity;}
  const a=lum(over(foreground,bg,foreground[3]/255*opacity)),b=lum(bg);
  const ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  results.push({label:text.slice(0,12)||el.closest('button')?.getAttribute('aria-label')||el.tagName,ratio,required:svg?3:4.5});
 }
 return results;
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:1120,height:800}});
  const root=path.resolve(__dirname,'../assets'),errors=[],failures=[];
  const folder=process.env.READER_PREVIEW_DIR;
  const capture=async(name,selector)=>{
   if(!folder)return;
   const target=selector?page.locator(selector):page;
   await target.screenshot({path:path.join(folder,name+'.png'),animations:'disabled'});
  };
  page.setDefaultTimeout(5000);
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('https://reading.local/**',route=>{
   const file=path.join(root,decodeURIComponent(new URL(route.request().url()).pathname));
   if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort();
   return route.fulfill({path:file});
  });
  await page.goto('https://reading.local/index.html');
  await page.waitForFunction(()=>typeof state==='object'&&typeof readerLexicon==='function');
  await page.evaluate(()=>{nav('books');openBook(null,findReadingBook('work-handoff'));});
  await page.locator('.book-prose').waitFor();
  let count=0,minText=Infinity;
  async function audit(label,scope='#book-peek *, .book-translation *'){
   const rows=await page.evaluate(readerContrast,scope);
   assert.ok(rows.length>3,label+' missing surface');
   for(const row of rows){
    count++;
    if(row.required===4.5)minText=Math.min(minText,row.ratio);
    if(row.ratio<row.required)failures.push([label,row.label,row.ratio.toFixed(2)]);
   }
  }
  for(const theme of ['light','dark']){
   await page.emulateMedia({colorScheme:theme});
   await page.waitForFunction(t=>document.body.dataset.theme===t,theme);
   for(const [paper,background] of [[''],['paper'],['sepia'],['sage'],['night'],['custom','#f3e6f2'],['custom','#101626']]){
    const name=theme+'-'+(paper||'system')+(background||'');
    await page.evaluate(([paper,bg])=>{
     closeBookPeek(false);
     readerApply({...activeBookAppearance(),paper,bg,ink:bg==='#101626'?'#e4edff':'#312538'});
     document.querySelector('.book-translation').open=true;
    },[paper,background]);
    await page.waitForFunction(()=>!bookRestore);
    await page.getByRole('button',{name:'共有フォルダー',exact:true}).first().click();
    await page.waitForFunction(()=>bookPeek?.lex);
    await page.waitForTimeout(245);
    await audit(name,'#book-peek *, .book-translation *, .book-token-selected, .book-top *, .book-toolbar *');
    if(theme==='light'||!paper)await capture(name,'#book-peek');
    if(theme==='light'&&paper==='night')await capture('night-page');
    await page.locator('[data-reader-zh]').click();
    await audit(name+' hidden');
    await page.locator('[data-reader-zh]').click();
    // Feed the real panel renderer Chinese, grammar and imported-dictionary fixtures.
    await page.evaluate(async()=>{
     const s=bookPeek.segment;
     bookPeek.segment={...s,text:'神秘',lemma:'神秘',pos:'中文'};
     bookPeek.chineseGloss={reading:'shén mì',meaning:'难以捉摸，高深莫测。',source:'离线汉语词典'};
     bookPeek.lex=await readerLexicon('神秘','神秘','','zh');
     refreshBookPeek();
     document.querySelectorAll('#book-peek details').forEach(d=>d.open=true);
    });
    assert.ok(await page.locator('#book-peek details[open]').count());
    await audit(name+' expanded');
    if(theme==='light'&&paper==='night')await capture('night-zh','#book-peek');
    await page.evaluate(()=>{
     bookPeek.dictionaries=[{word:'神秘',reading:'しんぴ',title:'词典',definition:'神秘',pitch:[]}];
     bookPeek.rules=[{label:'ように',meaning:'为了',formation:'接续',examples:[{ja:'見えるように',en:'so you can see'}]}];
     bookPeek.error='查询超时';
     refreshBookPeek();
     document.querySelector('[data-action=book-save-context]').setAttribute('aria-pressed','true');
    });
    await audit(name+' supplemental');
    await page.locator('[data-action=book-peek-pane][data-value=grammar]').click();
    await audit(name+' grammar');
    await page.evaluate(async()=>{
     bookContents();
     await Promise.all(document.querySelector('#modal').getAnimations().map(a=>a.finished));
    });
    if(theme==='light'&&paper==='night')await capture('contents','#modal');
    await audit(name+' contents','#modal *');
    await page.evaluate(()=>closeDialog());
   }
  }
  await page.setViewportSize({width:375,height:720});
  await page.evaluate(()=>setBookAppearance('paper','night'));
  await page.getByRole('button',{name:'最新版',exact:true}).first().click();
  await page.waitForFunction(()=>bookPeek?.lex);
  await page.waitForTimeout(260);
  await audit('phone');
  await capture('phone');
  assert.equal(await page.locator('#book-peek').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  assert.deepEqual(errors,[]);
  console.log(count+' checks, minimum text ratio '+minText.toFixed(2));
  assert.deepEqual(failures.slice(0,12),[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
