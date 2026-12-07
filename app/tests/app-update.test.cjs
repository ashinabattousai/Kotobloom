'use strict';

const assert=require('node:assert/strict');
const path=require('node:path');
const {test}=require('node:test');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

test('the app checks quietly and offers download, progress and installation through its settings',async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const page=await browser.newPage({viewport:{width:390,height:800},colorScheme:'dark'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
   window.updateCalls=[];
   const old={current:'0.14.11',auto:true};
   const newer={...old,latest:'0.14.12',notes:'第一行\n<img src=x> 第二行',size:66000000};
   window.Android={loadSettings:()=>'{ "providers": [] }',stopSpeech(){},setTheme(){},musicCommand(){},
    appUpdateState:()=>JSON.stringify({...old,status:'idle'}),
    appUpdateCommand(action){
     updateCalls.push(action);
     const post=state=>queueMicrotask(()=>NativeEvent('appUpdate',state));
     if(action==='auto')post({...newer,status:'available'});
     if(action==='check')post({...old,status:'current'});
     if(action==='download')post({...newer,status:'downloading',progress:47});
     if(action==='autoOff')post({...newer,status:'ready',auto:false,progress:100});
    }
   };
   window.releaseReady=()=>NativeEvent('appUpdate',{...newer,status:'ready',progress:100});
  });
  await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
  await page.getByText('有新版本 0.14.12',{exact:true}).waitFor();
  assert.equal(await page.locator('#modal').evaluate(dialog=>dialog.open),false);
  await page.getByRole('button',{name:'查看更新',exact:true}).click();
  const panel=page.locator('#app-update-settings');
  await panel.getByRole('heading',{name:'应用更新'}).waitFor();
  assert.equal(await panel.locator('img').count(),0);
  assert.match(await panel.locator('#app-update-notes').textContent(),/<img src=x>/);
  await panel.getByRole('button',{name:'下载安装包'}).click();
  assert.equal(await panel.locator('progress').evaluate(progress=>progress.value),47);
  assert.equal(await panel.getByRole('button',{name:'检查更新'}).isDisabled(),true);
  await page.evaluate(()=>releaseReady());
  await panel.getByRole('button',{name:'安装更新'}).click();
  await panel.getByLabel('在非计费网络自动下载更新').uncheck();
  assert.deepEqual(await page.evaluate(()=>updateCalls),['auto','download','install','autoOff']);
  await page.getByRole('button',{name:'暂时隐藏更新提示'}).click();
  assert.equal(await page.locator('#app-update-banner').isVisible(),false);
  await panel.getByRole('button',{name:'检查更新'}).click();
  await panel.getByText('当前已是最新版本。',{exact:true}).waitFor();
  assert.equal(await panel.getByRole('button',{name:'安装更新'}).count(),0);
  assert.ok(await panel.evaluate(element=>element.scrollWidth<=element.clientWidth));
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
