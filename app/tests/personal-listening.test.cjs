'use strict';

const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {parseStudySubtitles}=require('../assets/subtitles.js');

const entry=pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href;
const sample=[
 ['00:00:00,500','00:00:01,350','最新版はこのファイルです。'],
 ['00:00:02,000','00:00:03,400','分かりました。確認したら連絡します。'],
 ['00:00:04,500','00:00:05,600','では、明日の朝に共有しましょう。']
].map(([start,end,text],i)=>`${i+1}\r\n${start} --> ${end}\r\n${text}`).join('\r\n\r\n');

function wav(){
 const rate=16000,seconds=7,count=rate*seconds,buffer=Buffer.alloc(44+count*2);
 buffer.write('RIFF',0);
 buffer.writeUInt32LE(buffer.length-8,4);
 buffer.write('WAVEfmt ',8);
 buffer.writeUInt32LE(16,16);
 buffer.writeUInt16LE(1,20);
 buffer.writeUInt16LE(1,22);
 buffer.writeUInt32LE(rate,24);
 buffer.writeUInt32LE(rate*2,28);
 buffer.writeUInt16LE(2,32);
 buffer.writeUInt16LE(16,34);
 buffer.write('data',36);
 buffer.writeUInt32LE(count*2,40);
 for(let i=0;i<count;i++)buffer.writeInt16LE(Math.round(Math.sin(i/rate*2*Math.PI*220)*450),44+i*2);
 return buffer;
}

function ui(page){
 const click=(action,value)=>page.locator(`[data-action="${action}"]${value===undefined?'':`[data-value="${value}"]`}`).first().click();
 return {
   click,
   go:async()=>{
     await click('nav','listen');
     await click('nav','personal-listening');
     await page.locator('.personal-import').waitFor();
   },
   ready:()=>page.locator('[data-action=personal-play]:enabled').waitFor()
 };
}

async function shot(page,name){
 if(!process.env.KOTOBLOOM_QA_OUT)return;
 await page.evaluate(()=>scrollTo(0,0));
 await page.mouse.move(3,3);
 await page.screenshot({path:path.join(process.env.KOTOBLOOM_QA_OUT,name+'.png'),animations:'disabled'});
}

(async()=>{
 assert.deepEqual(parseStudySubtitles('\uFEFF'+sample).map(cue=>cue.start),[500,2000,4500]);
 const vtt='WEBVTT\n\nNOTE ignore\ntext --> metadata\n\nintro\n00:01.250 --> 00:02.500 align:start\n<v Speaker><i>Take &amp; listen.</i>';
 assert.deepEqual(parseStudySubtitles(vtt),[{start:1250,end:2500,text:'Take & listen.'}]);
 assert.throws(()=>parseStudySubtitles('00:03.000 --> 00:01.000\nInvalid'),/时间/);
 assert.throws(()=>parseStudySubtitles('plain text'),/时间戳/);

 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
   const errors=[];
   const page=await browser.newPage({viewport:{width:1280,height:880}});
   page.on('pageerror',error=>errors.push(error.message));
   await page.goto(entry);
   await page.context().setOffline(true);
   const {click,go,ready}=ui(page);
   await go();
   assert.equal(await page.locator('[data-value=audio]').isEnabled(),true);
   await page.locator('#personal-subtitle-file').setInputFiles({name:'invalid.srt',mimeType:'text/plain',buffer:Buffer.from('bad subtitle')});
   await page.getByRole('status').filter({hasText:'找不到带时间戳'}).waitFor();
   const utf16=Buffer.concat([Buffer.from([255,254]),Buffer.from(sample,'utf16le')]);
   await page.locator('#personal-language').selectOption('ja',{force:true});
   await page.locator('#personal-subtitle-file').setInputFiles({name:'交接前的确认.srt',mimeType:'text/plain',buffer:utf16});
   await page.locator('[data-value=audio]:enabled').waitFor();
   await page.locator('#personal-audio-file').setInputFiles({name:'交接前的确认.wav',mimeType:'audio/wav',buffer:wav()});
   await page.getByRole('status').filter({hasText:'已导入 3 句'}).waitFor();
   await click('personal-open');
   await ready();
   assert.equal(await page.locator('h1').innerText(),'交接前的确认');
   assert.equal(await page.locator('.personal-current').getAttribute('lang'),'zh-CN');
   await page.locator('.personal-timing summary').click();
   await click('personal-adjust','250');
   assert.equal(await page.locator('#personal-offset').inputValue(),'0.25');
   await click('personal-cue','1');
   await page.waitForFunction(()=>personalSession.playing&&personalSession.audio.currentTime>2.27);
   assert.equal(await page.locator('.personal-current').getAttribute('lang'),'ja');
   assert.match(await page.locator('.personal-current').innerText(),/確認したら連絡/);
   await click('personal-mark');
   assert.equal(await page.locator('[data-action=personal-mark]').getAttribute('aria-pressed'),'true');
   await shot(page,'personal-listening-tablet');
   await page.waitForFunction(()=>!personalSession.playing&&personalSession.position>=3650);
   await page.setViewportSize({width:390,height:850});
   await page.locator('.personal-timing summary').click();
   await shot(page,'personal-listening-phone');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await click('personal-marked');
   assert.equal(await page.locator('.personal-cue').count(),1);
   await page.evaluate(()=>appBack());
   await page.reload();
   await go();
   await click('personal-open');
   await ready();
   await page.waitForFunction(()=>personalSession.audio.currentTime>=3.6);
   assert.equal(await page.locator('#personal-offset').inputValue(),'0.25');
   await click('personal-marked');
   assert.equal(await page.locator('.personal-cue').count(),1);
   assert.equal(await page.locator('.personal-cue').getAttribute('data-value'),'1');
   assert.ok(!await page.evaluate(()=>localStorage.getItem('kotobloom.learning').includes('交接前的确认')));
   await page.evaluate(()=>appBack());
   await click('personal-remove');
   await page.locator('#confirm-action').click();
   await page.locator('.personal-material').waitFor({state:'detached'});

   // The Music room supports audio-first import, keyed playback and a cross-room mini player.
   await page.evaluate(()=>nav('music'));
   await page.locator('.empty-tape [data-room-view="import"]').click();
   await page.locator('#personal-audio-file').setInputFiles({name:'music.wav',mimeType:'audio/wav',buffer:wav()});
   await page.locator('.import-cover-preview').waitFor();
   await page.locator('[data-import-finish]').click();
   await ready();
   assert.equal(await page.locator('.audio-wave rect').count(),100);
   const subtitlePicker=page.waitForEvent('filechooser');
   await page.locator('[data-add-subtitle]').first().click();
   await (await subtitlePicker).setFiles({
     name:'music.srt',mimeType:'text/plain',buffer:Buffer.from(sample)
   });
   await page.waitForFunction(()=>personalSession.material.cues.length===3);
   await page.locator('.lyrics-handle').click();
   await page.locator('#personal-cue-list .personal-cue').first().waitFor();
   await page.locator('[data-music-control="speed"]').click();
   assert.equal(await page.evaluate(()=>personalSession.audio.playbackRate),1.2);
   await click('personal-cue','2');
   await page.waitForFunction(()=>personalSession.playing);
   await click('personal-mark');
   await page.locator('.cue-pin').waitFor();
   await page.evaluate(()=>nav('home'));
   await page.locator('#music-mini:not([hidden])').waitFor();
   await page.locator('[data-mini=return]').click();
   assert.equal(await page.evaluate(()=>route),'personal-listening');
   await page.locator('.room-nav [data-room-view=saved]').click();
   await page.locator('[data-music-review]').click();
   await page.getByRole('heading',{name:'听读说复习'}).waitFor();
   assert.match(await page.locator('#main').innerText(),/music/);

   const android=await browser.newPage({viewport:{width:320,height:680}});
   android.on('pageerror',error=>errors.push(error.message));
   await android.addInitScript(()=>{
     window.personalCalls=[];
     window.Android={loadSettings:()=>JSON.stringify({providers:[],active:''}),stopSpeech(){},
       pickPersonalFile(...args){personalCalls.push(['pick',...args]);},
       openPersonalAudio(...args){personalCalls.push(['open',...args]);},
       seekPersonalAudio(...args){personalCalls.push(['seek',...args]);},
       pausePersonalAudio(){personalCalls.push(['pause']);},
       releasePersonalAudio(){personalCalls.push(['release']);},
       forgetPersonalAudio(id){personalCalls.push(['forget',id]);}
     };
   });
   await android.goto(entry);
   const native=ui(android);
   await native.go();
   await native.click('personal-file','subtitle');
   await android.evaluate(()=>NativeEvent('personalFile',{token:personalCalls.at(-1)[1],kind:'subtitle',name:''}));
   assert.equal(await android.locator('#personal-import-status').textContent(),'');
   assert.equal(await android.locator('[data-value=subtitle]').isEnabled(),true);
   await native.click('personal-file','subtitle');
   await android.evaluate(text=>NativeEvent('personalFile',{token:personalCalls.at(-1)[1],kind:'subtitle',name:'sample.srt',text}),sample);
   await native.click('personal-file','audio');
   await android.evaluate(()=>NativeEvent('personalFile',{token:personalCalls.at(-1)[1],kind:'audio',id:'sample-id',name:'sample.mp3'}));
   await native.click('personal-open');
   const failedToken=await android.evaluate(()=>personalCalls.at(-1)[2]);
   await android.evaluate(token=>NativeEvent('personalPlayback',{token,status:'error',error:'打不开源文件'}),failedToken);
   assert.match(await android.locator('#personal-play-status').textContent(),/打不开源文件/);
   await native.click('personal-retry');
   const token=await android.evaluate(()=>personalCalls.at(-1)[2]);
   assert.notEqual(token,failedToken);
   await android.evaluate(token=>NativeEvent('personalPlayback',{token,status:'ready',duration:7000,position:0}),token);
   await native.ready();
   await native.click('personal-cue','2');
   assert.deepEqual(await android.evaluate(()=>personalCalls.at(-1)),['seek',token,4500,5600,true]);
   await android.evaluate(()=>appBack());
   assert.deepEqual(await android.evaluate(()=>personalCalls.at(-1)),['release']);
   assert.deepEqual(errors,[]);
   console.log('PASS: SRT/WebVTT and BOM, real offline WAV seek/playback, offset and bookmarks after restart, delete, and Android bridge simulation');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
