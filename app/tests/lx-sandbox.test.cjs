'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const assets = path.resolve(__dirname, '../assets');
const fixture = [
  '/**',
  ' * @name Fixture',
  ' * @version 1.2.3',
  ' * @author Fixture Author',
  ' * @description Fixture source metadata',
  ' * @homepage https://music.example.com/',
  ' */',
  "const {EVENT_NAMES, send, on, request, utils}=globalThis.lx;",
  "if(typeof Android!=='undefined'||typeof document!=='undefined')throw Error('unexpected host');",
  "if(utils.crypto.md5('abc')!=='900150983cd24fb0d6963f7d28e17f72')throw Error('md5');",
  "const script=globalThis.lx.currentScriptInfo;",
  "if(script.name!=='Fixture'||script.version!=='1.2.3'||script.author!=='Fixture Author'||script.description!=='Fixture source metadata'||script.homepage!=='https://music.example.com/')throw Error('script metadata');",
  "if(!script.rawScript.startsWith('/**')||!script.rawScript.includes(script.version))throw Error('script contents');",
  "if(utils.buffer.bufToString(utils.buffer.from([0,255,128]),'hex')!=='00ff80')throw Error('buffer hex');",
  "if(utils.buffer.bufToString(String.fromCharCode(0,255,128),'base64')!=='AP+A')throw Error('binary string');",
  "on(EVENT_NAMES.request, async ({source,action,info})=>{",
  " if(source!=='wy'||info.musicInfo.songmid!=='321'||info.type!=='128k')throw Error('mapping');",
  " if(action==='pic') return {url:'https://music.example.com/321.jpg'};",
  " if(action==='lyric') return {lyric:'[00:01.00]夜の街',tlyric:'[00:01.00]夜晚的街道'};",
  " if(action!=='musicUrl')throw Error('action');",
  " try { await fetch('http://127.0.0.1:PORT/protected'); throw Error('unexpected fetch'); }",
  " catch(error){ if(error.message==='unexpected fetch')throw error; }",
  " return new Promise((resolve,reject)=>request('https://music.example.com/api',{method:'POST',form:{id:'321'}},",
  "  (err,response,body)=>{ if(err)reject(err);else if(response.statusCode===200)resolve(body.url);else reject(Error('http')); }));",
  "});",
  "send(EVENT_NAMES.inited,{sources:{wy:{type:'music',actions:['musicUrl','lyric','pic'],qualitys:['128k','320k']}}});"
].join('\n');

async function testSandbox(browser) {
  let unexpectedRequests = 0;
  const html = fs.readFileSync(path.join(assets, 'lx-sandbox.html'));
  const server = http.createServer((request, response) => {
    if (request.url !== '/sandbox') unexpectedRequests++;
    response.writeHead(200, {'Content-Type':'text/html'});
    response.end(html);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const page = await browser.newPage();
  try {
    async function run(action, code = fixture.replace('PORT',port),qualities=['128k']) {
      await page.goto('http://127.0.0.1:' + port + '/sandbox');
      return page.evaluate(({code,action,qualities}) => new Promise((resolve,reject) => {
        const channel = new MessageChannel();
        const httpCalls = [];
        const timeout = setTimeout(() => reject(new Error('Sandbox did not answer')), 5000);
        channel.port1.onmessage = ({data}) => {
          const answer = JSON.parse(data);
          if (answer.type === 'http') {
            httpCalls.push(answer);
            channel.port1.postMessage(JSON.stringify({
              type:'response',id:answer.id,status:200,headers:{},
              body:JSON.stringify({url:'https://music.example.com/321.mp3'})
            }));
          } else if (answer.type === 'result') {
            clearTimeout(timeout);
            resolve({answer,httpCalls});
          }
        };
        window.postMessage('lx-connect','*',[channel.port2]);
        channel.port1.postMessage(JSON.stringify({
          type:'start',name:'fixture',action,code,source:'wy',qualities,musicInfo:{songmid:'321'}
        }));
      }), {code,action,qualities});
    }
    const inspection = await run('inspect');
    assert.deepEqual(inspection.answer.value, {wy:{qualitys:['128k','320k'],lyric:true,pic:true}});
    const audio = await run('musicUrl');
    assert.equal(audio.answer.value, 'https://music.example.com/321.mp3');
    assert.equal(audio.httpCalls.length, 1);
    assert.equal(audio.httpCalls[0].method, 'POST');
    assert.equal(audio.httpCalls[0].body, 'id=321');
    const retry=`
     let calls=[];
     lx.on(lx.EVENT_NAMES.request,async({info})=>{
       calls.push(info.type);
       if(info.type==='320k')throw Error('Unavailable');
       return calls.join(',');
     });
     lx.send(lx.EVENT_NAMES.inited,{status:true,sources:{wy:{actions:['musicUrl','pic'],qualitys:['128k','320k']}}});`;
    assert.equal((await run('musicUrl',retry,['128k','320k'])).answer.value,'320k,128k');
    assert.equal((await run('musicUrl',retry,['320k'])).answer.error,'script');
    assert.equal((await run('pic',retry,['320k','128k'])).answer.error,'script');
    assert.equal((await run('musicUrl',retry,['128k'])).answer.value,'128k');
    const cover = await run('pic');
    assert.equal(cover.answer.value, 'https://music.example.com/321.jpg');
    assert.equal(cover.httpCalls.length, 0);
    const lyrics = await run('lyric');
    assert.equal(lyrics.answer.value.lyric, '[00:01.00]夜の街');
    assert.equal(lyrics.answer.value.tlyric, '[00:01.00]夜晚的街道');
    const rejected = await run('inspect', "Promise.resolve().then(()=>{throw Error('initialization fixture')});");
    assert.equal(rejected.answer.error, 'init');
    assert.equal(unexpectedRequests, 0);
  } finally {
    await page.close();
    await new Promise(resolve => server.close(resolve));
  }
}

async function testMusicRoom(browser) {
  const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  try {
    await page.addInitScript(() => {
      window.lxTestCalls = [];
      window.Android = {
        loadSettings:()=>JSON.stringify({providers:[]}), stopSpeech(){},
        musicOnlineVersion:()=>2,
        musicCommand:(action, value, at) => window.lxTestCalls.push([action,value,at])
      };
    });
    await page.goto(pathToFileURL(path.join(assets, 'index.html')).href);
    await page.locator('label[for=section-music]').click();
    assert.equal(await page.locator('[data-record-action=online]').count(),0);
    await page.evaluate(()=>nav('settings'));
    await page.locator('#source-hub-open').click();
    await page.locator('[data-source-tab=music]').click();
    await page.locator('[data-online-action=showLx]').click();
    await page.locator('[data-online-action=lxAdd]').click();
    await page.locator('[data-online-form=lxScript] textarea').fill('music.example.com');
    await page.locator('[data-online-form=lxScript] [type=submit]').click();
    assert.ok(await page.evaluate(()=>lxTestCalls.some(([name,value])=>name==='lxScriptFile'&&value==='music.example.com')));
    await page.evaluate(()=>NativeEvent('musicOnline',{
      type:'lxInstalled',name:'Fixture',hosts:['music.example.com'],platforms:{wy:{}},
      active:'source-1',sources:[{id:'source-1',name:'Fixture'},{id:'source-2',name:'Alternate'}],imported:2,failed:[]
    }));
    await page.locator('[data-lx-select]').selectOption('source-2',{force:true});
    assert.ok(await page.evaluate(()=>lxTestCalls.some(([name,value])=>name==='lxSelect'&&value==='source-2')));
    await page.locator('[data-online-form=lxSearch] input').fill('夜');
    await page.locator('[data-online-form=lxSearch] [type=submit]').click();
    assert.ok(await page.evaluate(()=>lxTestCalls.some(([name,value])=>name==='lxSearch'&&value==='夜')));
    await page.evaluate(()=>NativeEvent('musicOnline',{type:'lxSearch',query:'夜',items:[{id:'fixture',title:'夜の街',artist:'Fixture',duration:10000}]}));
    await page.locator('[data-online-action=lxPlay]').click();
    assert.ok(await page.evaluate(()=>lxTestCalls.some(([name,value])=>name==='lxPlay'&&value==='fixture')));
  } finally { await page.close(); }
}

(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
  try {
    await testSandbox(browser);
    await testMusicRoom(browser);
    console.log('PASS LX initialization, musicUrl, lyric, MD5, broker-only network and narrow-screen music room');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
