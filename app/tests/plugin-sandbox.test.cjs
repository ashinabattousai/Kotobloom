'use strict';

const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

const assets=path.resolve(__dirname,'../assets');
const fixture={
 id:'fixture.music',name:'本地测试音源',version:'1.0.0',capabilities:['search','stream','login'],
 domains:['api.example.test'],permissions:['network','credentials'],methods:['GET']
};

async function exerciseWorker(browser){
 const html=fs.readFileSync(path.join(assets,'lx-sandbox.html'));
 let unexpected=0;
 const server=http.createServer((request,response)=>{
  if(request.url!=='/sandbox')unexpected++;
  response.writeHead(200,{'Content-Type':'text/html'}).end(html);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const page=await browser.newPage();
 try{
  await page.goto('http://127.0.0.1:'+server.address().port+'/sandbox');
  const {result,requests}=await page.evaluate(url=>new Promise((resolve,reject)=>{
   const channel=new MessageChannel(),requests=[];
   const timer=setTimeout(()=>reject(Error('Plugin worker timed out')),8000);
   channel.port1.onmessage=event=>{
    const request=JSON.parse(event.data);
    if(request.type==='result'){
     clearTimeout(timer);resolve({result:request,requests});return;
    }
    requests.push(request);
    const result=request.type==='credentials'?{value:'test-cookie'}:
      {status:403,setCookies:['first=1; Expires=Wed, 01 Jan 2030 00:00:00 GMT','second=2']};
    channel.port1.postMessage(JSON.stringify({type:'response',id:request.id,...result}));
   };
   window.postMessage('lx-connect','*',[channel.port2]);
   const scripts={
    'main.js':`module.exports.search=async()=>{
     const {tag}=require('./helper');
     if(typeof Android!=='undefined'||typeof document!=='undefined')throw Error('unexpected host');
     try{await fetch(${JSON.stringify(url)});throw Error('should not succeed');}
     catch(error){if(error.message==='should not succeed')throw error;}
     const credentials=await koto.credentials.get('cookie');
     const response=await koto.http.request({url:'https://api.example.test/search'});
     return {tag,status:response.status,cookies:response.setCookies.length,credentials};
    };`,
    'helper.js':"module.exports={tag:'helper'};"
   };
   channel.port1.postMessage(JSON.stringify({type:'start',mode:'koto',action:'search',scripts,args:{}}));
  }), 'http://127.0.0.1:'+server.address().port+'/blocked');
  assert.deepEqual(result.value,{tag:'helper',status:403,cookies:2,credentials:'test-cookie'});
  assert.deepEqual(requests.map(x=>x.type),['credentials','http']);
  assert.equal(unexpected,0);
 }finally{await page.close();await new Promise(resolve=>server.close(resolve));}
}

async function exerciseRoom(browser){
 const page=await browser.newPage({viewport:{width:390,height:844}});
 try{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
   window.calls=[];
   window.Android={loadSettings:()=>JSON.stringify({providers:[]}),stopSpeech(){},
    musicOnlineVersion:()=>4,musicCommand:(action,value,at)=>calls.push({action,value,at}),
    musicCardInfo(id,token){queueMicrotask(()=>NativeEvent('tapeMedia',{token,available:true}));},
    captureMusicCardAudio(id,start,end,token){
     calls.push({action:'capture',id,start,end});
     queueMicrotask(()=>NativeEvent('tapeMedia',{token,name:'clip-'+'a'.repeat(64)+'.wav'}));
    }};
  });
  await page.goto(pathToFileURL(path.join(assets,'index.html')).href);
  await page.evaluate(()=>nav('music'));
  await page.locator('[data-record-action=sirenShelf]').click();
  await page.evaluate(()=>NativeEvent('musicOnline',{type:'sirenCatalog',items:[{cid:'697679',title:'午夜钟敲十三下',artist:'塞壬唱片'}]}));
  await page.locator('[data-record-action=sirenTrack]').click();
  assert.equal(await page.evaluate(()=>calls.at(-1).action),'sirenResolve');
  await page.locator('[data-record-action=localShelf]').click();
  await page.evaluate(()=>NativeEvent('musicOnline',{type:'sirenReady',cid:'697679',id:'late-result'}));
  assert.equal(await page.evaluate(()=>calls.some(call=>call.action==='sirenPlay')),false);
  assert.equal(await page.locator('#section-music').isChecked(),true);
  await page.locator('[data-record-action=online]').click();
  await page.locator('[data-online-action=showPlugins]').first().click();
  const event=data=>page.evaluate(value=>NativeEvent('musicOnline',value),data);
  await event({type:'pluginInspect',...fixture,ticket:'preview'});
  assert.equal(await page.evaluate(()=>calls.some(x=>x.action==='pluginApprove')),false);
  await page.locator('#plugin-approve').click();
  assert.equal(await page.evaluate(()=>calls.find(x=>x.action==='pluginApprove').value),'preview');
  await event({type:'pluginList',items:[fixture]});
  await page.locator('[data-online-action=pluginSelect]').click();
  await page.locator('#record-plugin-search input').fill('月');
  await page.locator('#record-plugin-search button[type=submit]').click();
  const request=await page.evaluate(()=>JSON.parse(calls.find(x=>x.action==='pluginBrowse').value));
  assert.equal(request.args.query,'月');
  await event({type:'pluginResults',id:fixture.id,epoch:request.epoch,hasMore:false,items:[
   {id:'11111111-1111-1111-1111-111111111111',title:'月の夜',type:'song',duration:150000}
  ]});
  await page.getByText('月の夜',{exact:true}).waitFor();

  await page.locator('[data-online-action=pluginLogin]').click();
  const login=await page.evaluate(()=>JSON.parse(calls.find(x=>x.action==='pluginLogin').value));
  assert.equal(login.op,'begin');
  await event({type:'pluginLogin',id:login.id,epoch:login.epoch,state:'pending',session:'test',
   pollMs:1200,qr:{content:'https://api.example.test/qr-test'}});
  await page.locator('#plugin-qr canvas').waitFor();
  await page.waitForFunction(()=>calls.some(x=>x.action==='pluginLogin'&&JSON.parse(x.value).op==='poll'));
  await event({type:'pluginLogin',id:login.id,epoch:login.epoch,state:'pending',session:'test',qr:{scanned:true}});
  assert.match(await page.locator('#plugin-qr-status').innerText(),/已扫码/);
  await event({type:'pluginLogin',id:login.id,epoch:login.epoch,state:'failed',message:'已过期'});
  await page.locator('#plugin-qr-refresh').click();
  const refresh=await page.evaluate(()=>JSON.parse(calls.filter(x=>x.action==='pluginLogin').at(-1).value));
  assert.notEqual(refresh.epoch,login.epoch);
  await event({type:'pluginLogin',id:refresh.id,epoch:refresh.epoch,state:'done',account:{loggedIn:true,name:'测试账号'}});
  assert.equal(await page.locator('#plugin-qr-status').innerText(),'已登录。');
  await page.locator('#modal [data-action=close]').first().click();
  await page.evaluate(()=>{
   const id='11111111-1111-1111-1111-111111111111';
   NativeEvent('musicCatalog',{songs:[{id,title:'月の夜',duration:150000,artist:'测试',kind:'plugin'}]});
   NativeEvent('musicPlayback',{id,duration:150000,position:1000,playing:false,loading:false,repeat:0,queue:[id]});
   NativeEvent('musicLyrics',{id,text:JSON.stringify({text:'[1000,1500](1000,800,0)月(1800,700,0)夜',
    romanization:'[00:01]tsukiyo',translation:'[00:01]月夜'})});
   recordMode('lyrics');
  });
  await page.getByLabel('歌词工具',{exact:true}).filter({visible:true}).click();
  await page.getByRole('button',{name:'罗马音'}).click();
  assert.equal(await page.locator('.record-roman').innerText(),'tsukiyo');
  await page.locator('#modal').getByRole('button',{name:'查词',exact:true}).click();
  await page.locator('[data-record-action=mine]').click();
  await page.locator('#tape-card-form [type=submit]').click();
  await page.waitForFunction(()=>state.custom.some(card=>card.sourceRef?.kind==='music'));
  assert.deepEqual(await page.evaluate(()=>calls.find(call=>call.action==='capture')),{
   action:'capture',id:'11111111-1111-1111-1111-111111111111',start:880,end:2700
  });
  assert.deepEqual(errors,[]);
 }finally{await page.close();}
}

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  await exerciseWorker(browser);
  await exerciseRoom(browser);
  console.log('PASS: isolated plugin worker, relative modules, broker contract, trust dialog and QR login states.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
