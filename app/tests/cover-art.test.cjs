const {clickAction}=require('./disclosures.cjs');
'use strict';

const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const assets=path.resolve(__dirname,'../assets');
const entry=pathToFileURL(path.join(assets,'index.html')).href;
async function imageFixture(page, color) {
 const url=await page.evaluate(fill=>{
   const canvas=document.createElement('canvas');
   canvas.width=320;
   canvas.height=460;
   const ctx=canvas.getContext('2d');
   ctx.fillStyle=fill;
   ctx.fillRect(0,0,320,460);
   ctx.fillStyle='#faf3e3';
   ctx.fillRect(30,100,180,250);
   return canvas.toDataURL('image/png');
 },color);
 return {url,file:{name:'cover-test.png',mimeType:'image/png',buffer:Buffer.from(url.split(',')[1],'base64')}};
}

function actions(page){
 const click=(action,value)=>clickAction(page.locator(`[data-action="${action}"]${value?`[data-value="${value}"]`:''}`).first());
 return {
   click,
   theme:async name=>{
     if(await page.locator('body').getAttribute('data-route')!=='settings')await click('nav','settings');
     await page.locator('#tape-theme + .choice-trigger').click();
     await page.locator('#choice-sheet').getByRole('button',{name,exact:true}).click();
   },
   edit:async ()=>{
     await click('cover-edit');
     await page.locator('#cover-choose:enabled').waitFor();
   }
 };
}

async function screenshot(page,name){
 if(process.env.KOTOBLOOM_QA_OUT){
   await page.mouse.move(4,4);
   await page.evaluate(()=>scrollTo(0,0));
   await page.screenshot({path:path.join(process.env.KOTOBLOOM_QA_OUT,name+'.png'),animations:'disabled'});
 }
}

(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
   const errors=[];
   const page=await browser.newPage({viewport:{width:1280,height:880},colorScheme:'light'});
   page.on('pageerror',error=>errors.push(error.message));
   await page.goto(entry);
   const fixture=await imageFixture(page,'#208b81');
   const secondFixture=await imageFixture(page,'#8e4c48');
   const {click,theme,edit}=actions(page);
   await page.context().setOffline(true);
   await click('nav','settings');
   await edit();
   assert.equal(await page.locator('.cover-preview').count(),2);
   assert.equal(await page.locator('#cover-save').isDisabled(),true);
   await page.locator('#cover-file').setInputFiles(fixture.file);
   await page.locator('.cover-preview.has-cover-photo').last().waitFor();
   assert.equal(await page.locator('.cover-preview.has-cover-photo').count(),2);
   await page.locator('#cover-zoom').press('End');
   const art=await page.locator('.cover-preview .tape-cover-art').first().boundingBox();
   await page.mouse.move(art.x+art.width/2,art.y+art.height/2);
   await page.mouse.down();
   await page.mouse.move(art.x+art.width*.7,art.y+art.height*.65,{steps:4});
   await page.mouse.up();
   const crop=await page.locator('#cover-x').inputValue();
   assert.ok(Number(crop)<50);
   assert.equal(await page.locator('#cover-zoom').inputValue(),'240');
   await page.locator('#cover-y').press('Home');
   await page.locator('#cover-zoom').press('Home');
   for(let i=0;i<10;i++)await page.keyboard.press('ArrowRight');
   await page.locator('#cover-zoom').blur();
   await screenshot(page,'cover-editor-wide');
   await page.setViewportSize({width:390,height:900});
   assert.equal(await page.locator('.cover-preview:visible').count(),1);
   await click('cover-variant','wide');
   assert.equal(await page.locator('.cover-preview-compact').isVisible(),false);
   await click('cover-variant','compact');
   assert.equal(await page.locator('.cover-preview-compact').isVisible(),true);
   await screenshot(page,'cover-editor-phone');
   await click('cover-save');
   await page.locator('#cover-setting-status').getByText(/自选图片/).waitFor();
   await click('nav','home');
   const homePhoto=page.locator('.study-home-links .tape-cover:first-child.has-cover-photo .tape-cover-photo');
   const studioPhoto=await homePhoto.getAttribute('src');
   assert.ok(studioPhoto.startsWith('data:image/webp;base64,'));
   assert.equal(await homePhoto.evaluate(el=>el.style.getPropertyValue('--cover-x')),crop+'%');
   assert.equal(await page.evaluate(()=>(localStorage.getItem('kotobloom.learning')||'').includes('data:image/')),false);
   const before=await page.evaluate(()=>[state.lang,state.studyMode]);
   await click('theme-cover-open','studio');
   assert.equal(await page.evaluate(()=>lessonPack),'classic');
   await theme('部室练习本');
   await edit();
   assert.equal(await page.locator('.cover-preview.has-cover-photo').count(),0);
   await page.locator('#cover-file').setInputFiles({name:'bad.png',mimeType:'image/png',buffer:Buffer.from('invalid image')});
   await page.getByRole('status').filter({hasText:'无法处理这张图片'}).waitFor();
   assert.equal(await page.locator('#cover-save').isDisabled(),true);
   await page.locator('#cover-file').setInputFiles(secondFixture.file);
   await page.locator('.cover-preview.has-cover-photo').last().waitFor();
   await click('cover-save');
   await page.locator('#cover-setting-status').getByText(/自选图片/).waitFor();
   await click('nav','home');
   const clubPhoto=await homePhoto.getAttribute('src');
   assert.notEqual(clubPhoto,studioPhoto);
   await click('theme-cover-open','clubroom');
   assert.equal(await page.evaluate(()=>lessonPack),'daily-ja');
   await theme('放学闲聊');
   await click('nav','home');
   assert.equal(await page.locator('.study-home-links [data-cover-theme=after-school].has-cover-photo').count(),0);
   await click('theme-cover-open','after-school');
   assert.equal(await page.evaluate(()=>currentLocalLesson().packId),'daily-ja');
   assert.deepEqual(await page.evaluate(()=>[state.lang,state.studyMode]),before);
   await click('local-all');
   assert.equal(await page.locator('h1').innerText(),'情景对话');

   await theme('耳机试听室');
   await page.reload();
   assert.equal(await homePhoto.getAttribute('src'),studioPhoto);
   await click('nav','settings');
   await edit();
   await click('cover-reset');
   assert.equal(await page.locator('.cover-preview.has-cover-photo').count(),0);
   await page.evaluate(()=>appBack());
   await page.locator('#cover-setting-status').getByText(/自选图片/).waitFor();
   await edit();
   await click('cover-reset');
   await click('cover-save');
   await page.locator('#cover-setting-status').getByText(/内置封面/).waitFor();
   await theme('部室练习本');
   await click('nav','home');
   assert.equal(await homePhoto.getAttribute('src'),clubPhoto);
   await theme('原有配色');
   assert.equal(await page.locator('[data-action=cover-edit]').isDisabled(),true);
   await click('nav','home');
   await click('theme-cover-open','original');
   assert.equal(await page.locator('body').getAttribute('data-route'),'work');

   const native=await browser.newPage({viewport:{width:320,height:760},colorScheme:'dark'});
   native.on('pageerror',error=>errors.push(error.message));
   await native.addInitScript(()=>{
     window.Android={loadSettings:()=>JSON.stringify({providers:[],active:''}),stopSpeech(){},
       pickCover:token=>{window.coverRequest=token;}};
   });
   await native.goto(entry);
   const android=actions(native);
   await android.click('nav','settings');
   await android.edit();
   await android.click('cover-choose');
   const old=await native.evaluate(()=>window.coverRequest);
   await native.evaluate(()=>appBack());
   await android.edit();
   await android.click('cover-choose');
   const image=fixture.url;
   await native.evaluate(({old,image})=>NativeEvent('coverPickResult',{token:old,image,error:''}),{old,image});
   assert.equal(await native.locator('#cover-save').isDisabled(),true);
   await native.evaluate(()=>NativeEvent('coverPickResult',{token:window.coverRequest,image:'',error:''}));
   assert.equal(await native.locator('#cover-choose').isEnabled(),true);
   await android.click('cover-choose');
   await native.evaluate(image=>NativeEvent('coverPickResult',{token:window.coverRequest,image,error:''}),image);
   await native.locator('.cover-preview.has-cover-photo').last().waitFor();
   assert.equal(await native.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.equal(await native.locator('#cover-save').isEnabled(),true);

   assert.deepEqual(errors,[]);
   console.log('PASS: offline local image, both previews, pointer/keyboard crop, per-theme storage, failure/cancel/reset, theme entry points and Android callback simulation');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
