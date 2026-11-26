const {clickAction}=require('./disclosures.cjs');

'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

(async ()=>{
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try {
    const page=await browser.newPage({viewport:{width:390,height:830}});
    const errors=[],remoteRequests=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',request=>{if(/^https?:/.test(request.url()))remoteRequests.push(request.url());});
    await page.addInitScript(()=>{
      window.calls=[];
      window.Android={
        loadSettings:()=>sessionStorage.getItem('mock-settings')||JSON.stringify({active:'',providers:[]}),
        saveSettings:code=>{sessionStorage.setItem('mock-settings',code);return '';},
        stopSpeech(){},
        speakTracked(text,lang,speed,token){calls.push({method:'system',text,lang,speed});NativeEvent('audioStarted',token);NativeEvent('audioEnded',token);},
        speakOnline(code){const request=JSON.parse(code);calls.push({method:'online',...request});NativeEvent('audioStarted',request.token);NativeEvent('audioEnded',request.token);},
        listen(lang,target){calls.push({method:'listen',lang,target});},
        chat(code){
          const request=JSON.parse(code);
          calls.push({method:'chat',request});
          setTimeout(()=>NativeEvent('api',{id:request.id,text:'EN: Let us check the latest version.\nJA: 最新版を確認しましょう。'}),10);
        }
      };
    });
    await page.context().setOffline(true);
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
    const click=(action,value)=>clickAction(page.locator(`[data-action="${action}"]${value?`[data-value="${value}"]`:''}`).first());
    const choose=async (selector,label)=>{
      await page.locator(selector+' + .choice-trigger').click();
      await page.locator('#choice-sheet').getByRole('button',{name:label,exact:true}).click();
    };
    const saveShot=name=>process.env.KOTOBLOOM_QA_OUT?page.screenshot({path:path.join(process.env.KOTOBLOOM_QA_OUT,name+'.png'),animations:'disabled'}):null;

    await click('nav','chat');
    assert.match(await page.locator('.local-cue').innerText(),/两份同名资料/);
    await click('local-record');
    const recording=await page.evaluate(()=>calls.at(-1));
    assert.equal(recording.lang,'ja-JP');
    await choose('#local-dialogue-lesson','放学后去买点心');
    await page.evaluate(({target})=>NativeEvent('recognition',{target,text:'old result'}),recording);
    assert.equal(await page.locator('#local-dialogue-input').inputValue(),'');
    await page.locator('#local-dialogue-input').fill('コンビニに寄ってもいい？');
    await page.getByRole('button',{name:/看对话怎么接/}).click();
    assert.match(await page.locator('.local-dialogue-exchange').innerText(),/コンビニに寄ってもいい[？?]/);
    assert.match(await page.locator('.local-reply').innerText(),/甘いもの/);
    await click('local-listen','1');
    assert.equal((await page.evaluate(()=>calls.at(-1))).method,'system');
    await page.setViewportSize({width:1280,height:800});
    await page.evaluate(()=>window.scrollTo(0,0));
    if(process.env.KOTOBLOOM_QA_OUT)await page.locator('#toast.show').waitFor({state:'hidden'});
    await saveShot('local-dialogue');
    await click('local-complete');
    assert.equal(await page.evaluate(()=>state.completed['local-chat-pack-daily-ja-snack']),true);
    await click('local-next');
    assert.match(await page.locator('#local-dialogue-lesson').inputValue(),/rehearsal/);
    assert.deepEqual(await page.evaluate(()=>calls.filter(call=>['online','chat'].includes(call.method))),[]);

    await click('nav','settings');
    assert.equal(await page.locator('.speech-advanced').evaluate(element=>element.open),false);
    await choose('#speech-speed','0.8×');
    await click('preview-speech','en');
    assert.deepEqual(await page.evaluate(()=>calls.at(-1)),{method:'system',text:'I checked the latest version.',lang:'en-US',speed:.8});
    await choose('#speech-shadow-language','日语');
    await click('save-speech');
    assert.equal(await page.evaluate(()=>state.shadowLang),'ja');
    assert.equal(await page.evaluate(()=>state.playbackSpeed),.8);
    await saveShot('speech-settings');
    await choose('#speech-mode','在线语音 API');
    assert.equal(await page.locator('.speech-advanced').evaluate(element=>element.open),true);
    await click('save-speech');
    assert.match(await page.locator('#toast').innerText(),/请选择语音服务/);

    await page.evaluate(()=>{
      const config={active:'test',providers:[{id:'test',name:'测试语音服务',url:'https://example.test/v1',model:'chat',key:'MOCK'}],
        speech:{mode:'api',provider:'test',model:'tts-1',voice:'alloy'}};
      sessionStorage.setItem('mock-settings',JSON.stringify(config));
    });
    await page.reload();
    await click('nav','settings');
    assert.equal(await page.locator('.speech-advanced').evaluate(element=>element.open),false);
    assert.equal(await page.locator('#speech-speed').inputValue(),'0.8');
    assert.equal(await page.locator('#speech-shadow-language').inputValue(),'ja');
    await page.locator('.speech-advanced summary').click();
    await page.locator('#speech-endpoint').fill('http://example.test/speech');
    await click('save-speech');
    assert.match(await page.locator('#toast').innerText(),/HTTPS/);
    await page.locator('#speech-endpoint').fill('');
    await click('save-speech');
    assert.equal(await page.locator('.speech-advanced').evaluate(element=>element.open),false);
    await click('preview-speech','ja');
    assert.equal((await page.evaluate(()=>calls.at(-1))).method,'system','A legacy shared voice may infer Chinese from Japanese kanji');
    await page.locator('.speech-advanced summary').click();
    await page.locator('#speech-voice-ja').fill('fixture-japanese');
    await click('save-speech');
    assert.equal(await page.evaluate(()=>settings.speech.japaneseVoice),'fixture-japanese');
    await click('preview-speech','ja');
    assert.deepEqual(await page.evaluate(()=>{const {method,speed,lang}=calls.at(-1);return {method,speed,lang};}),{method:'online',speed:.8,lang:'ja'});
    await click('nav','chat');
    assert.equal(await page.locator('#chat-input').count(),1);
    await click('chat-local');
    await page.locator('#local-dialogue-input').fill('最新版を使いましょう。');
    await page.getByRole('button',{name:/看对话怎么接/}).click();
    await click('local-listen','0');
    assert.equal((await page.evaluate(()=>calls.at(-1))).method,'system','Local practice cannot use the configured online speech service');
    await click('chat-online');
    await page.locator('#chat-input').fill('Can we check the latest version?');
    await page.locator('#chat-form button[type=submit]').click();
    await page.locator('.bubble:not(.user)').waitFor();
    assert.match(await page.locator('.bubble:not(.user)').innerText(),/最新版を確認しましょう/);
    assert.match((await page.evaluate(()=>calls.at(-1))).request.messages.at(-1).content,/latest version/);
    for(const width of [320,800,1280]){
      await page.setViewportSize({width,height:650});
      for(const destination of ['settings','chat']){
        await click('nav',destination);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),destination+' at '+width);
      }
    }
    assert.deepEqual(remoteRequests,[]);
    assert.deepEqual(errors,[]);
    console.log('PASS: local dialogue without provider, stale recognition isolation, completion and next scene, offline text, persisted speech options, system/online routing, and compact/expanded settings');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1});
