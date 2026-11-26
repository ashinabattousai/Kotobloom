// Real library content and expanded study states, including foreground contrast.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(__dirname,'../assets'),out=process.env.KOTOBLOOM_QA_OUT||path.join(process.env.TEMP,'kotobloom-v089/qa');fs.mkdirSync(out,{recursive:true});
const server=http.createServer((q,r)=>fs.readFile(path.join(root,q.url==='/'?'index.html':q.url.split('?')[0]),(e,d)=>{if(e)return r.writeHead(404).end();r.setHeader('Content-Type',q.url.endsWith('.js')?'application/javascript':q.url.endsWith('.css')?'text/css':'text/html');r.end(d)}));
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1200,height:950}}),errors=[],failures=[];let states=0;
 p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:'+server.address().port);
 const click=(action,value)=>p.locator(`[data-action="${action}"]${value===undefined?'':`[data-value="${value}"]`}`).first().click();
 async function inspect(label){await p.waitForTimeout(90);states++;assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,label+' overflow');const bad=await p.evaluate(()=>{
  const rgba=s=>{const a=s.match(/[\d.]+/g)?.map(Number)||[0,0,0,0];return [a[0],a[1],a[2],a[3]??1]};
  const mix=(a,b)=>[0,1,2].map(i=>a[i]*a[3]+b[i]*(1-a[3])).concat(1);
  const luminance=c=>c.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
  const found=[],seen=new Set(),scope=document.querySelector('#choice-sheet[open]')||document.querySelector('#modal[open]')||document.querySelector('#main');
  for(const el of scope.querySelectorAll('*')){const placeholder=el.matches('input,textarea')&&!el.value&&el.placeholder;if(!placeholder&&![...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())||el.closest('[aria-hidden=true],.sr-only,[disabled]'))continue;const st=getComputedStyle(el),textStyle=placeholder?getComputedStyle(el,'::placeholder'):st,rect=el.getBoundingClientRect();if(!rect.width||!rect.height||st.visibility==='hidden'||Number(st.opacity)===0)continue;
   const chain=[];for(let n=el;n;n=n.parentElement)chain.unshift(n);let bg=[255,255,255,1],hidden=false;for(const n of chain){const s=getComputedStyle(n);if(Number(s.opacity)<.99)hidden=true;bg=mix(rgba(s.backgroundColor),bg)}if(hidden)continue;
   const fg=mix(rgba(textStyle.color),bg),a=luminance(fg),z=luminance(bg),ratio=(Math.max(a,z)+.05)/(Math.min(a,z)+.05),large=parseFloat(st.fontSize)>=24||(parseFloat(st.fontSize)>=18.66&&Number(st.fontWeight)>=700),min=large?3:4.5;
   const key=el.className+'|'+st.color+'|'+bg.slice(0,3).join(',');if(ratio+.02<min&&!seen.has(key)){seen.add(key);found.push({selector:el.tagName+'.'+el.className,text:el.textContent.trim().slice(0,45),ratio:+ratio.toFixed(2),fg:st.color,bg:bg.slice(0,3)})}
  }return found;
 });if(bad.length){failures.push({label,bad});if(failures.length<=4)console.log(JSON.stringify({label,bad}));}}
 const switchTab=async tab=>{
  await p.locator('#nav [data-value=words]').click();
  if(tab==='words'){
    await p.locator('#library-book-picker + .choice-trigger').click();
    await p.locator('#choice-sheet').getByRole('button',{name:/^CET-4/}).click();
  }else {
    await click('library-tab',tab);
    await p.locator('.library-detail').waitFor();
  }
 };
 const shot=async name=>{await p.waitForTimeout(550);await p.screenshot({path:path.join(out,'言芽-0.8.9-'+name+'.png'),animations:'disabled'});};
 for(const width of [320,390,800,1200]){await p.setViewportSize({width,height:950});for(const theme of ['dark','light']){
  const label=width+'/'+theme;await p.evaluate(theme=>{state.theme=theme;applyAppearance();review=null;nav('words');},theme);
  for(const tab of ['words','sentences','grammar','daily','saved']){await switchTab(tab);await inspect(label+'/'+tab);if(tab==='words'){
   if(width===1200)await shot(theme+'资料库');await click('word-detail');await inspect(label+'/word-detail');await p.keyboard.press('Escape');
   await p.locator('#catalog-search').fill('zzzz-no-such-learning-item');assert.equal(await p.locator('#catalog-list .empty').count(),1);await inspect(label+'/empty');await p.locator('#catalog-search').fill('');
   await click('start-review');await inspect(label+'/word-review');await click('reveal');await inspect(label+'/word-answer');await click('end-review');
   await click('save-item');await switchTab('saved');await p.locator('.compact-word').first().waitFor();await click('save-item');await switchTab('words');
   await p.locator('#book-select + .choice-trigger').click();assert.equal(await p.locator('#choice-sheet').evaluate(e=>e.open),true);assert.equal(await p.locator('.choice-group').count(),2);await inspect(label+'/book-menu');await p.keyboard.press('Escape');assert.equal(await p.locator('#book-select + .choice-trigger').evaluate(e=>e===document.activeElement),true);
   await p.locator('#nav [data-value=words]').click();await click('catalog-add');await click('add-word');await inspect(label+'/add-word');await p.keyboard.press('Escape');
  }if(tab==='grammar'){await click('grammar-detail');await inspect(label+'/grammar-detail');await p.keyboard.press('Escape');}}
  await switchTab('sentences');await click('start-review');await click('reveal');await inspect(label+'/sentence-review');await p.locator('.zh-hint summary').click();await inspect(label+'/sentence-answer');await click('end-review');await click('open-sentence');await click('reader-analysis');await click('reader-shadow');await p.locator('.zh-hint summary').click();await inspect(label+'/reader-expanded');
  await p.evaluate(()=>scrollTo(0,0));await p.waitForTimeout(100);assert.equal(await p.locator('body').evaluate(e=>getComputedStyle(e,'::before').content),'none',label+' no header mask on reader');assert.equal(await p.locator('[data-action=reader-back]').isVisible(),true);
  assert.equal(await p.locator('.sentence-chunk').count()>0,true);assert.equal(await p.locator('#reader-speed + .choice-trigger').evaluate(e=>e.getBoundingClientRect().width<=90),true);
  const reserved=await p.locator('main').evaluate(e=>parseFloat(getComputedStyle(e).paddingBottom));const height=await p.locator('.reader-player').evaluate(e=>e.getBoundingClientRect().height);assert.ok(reserved>height+24,label+' reader bottom reserve');
  await p.locator('#reader-speed + .choice-trigger').click();await p.getByRole('button',{name:'1.2×',exact:true}).click();assert.equal(await p.locator('#reader-speed').inputValue(),'1.2');
  if(width===1200||width===390)await shot((width===390?'手机':'平板')+theme+'精读');
  await p.locator('#reader-shadow-text').fill('My reading draft');await p.evaluate(()=>document.body.classList.add('keyboard-open'));assert.equal(await p.locator('.reader-player').isVisible(),false);await p.evaluate(()=>document.body.classList.remove('keyboard-open'));await p.waitForTimeout(100);assert.equal(await p.locator('.reader-player').isVisible(),true);await click('reader-analysis');assert.equal(await p.locator('#reader-shadow-text').inputValue(),'My reading draft');await click('reader-back');assert.equal(await p.locator('.library-detail').isVisible(),true);
  await p.evaluate(()=>nav('work'));await p.locator('[data-action=work-tab]').first().waitFor();await inspect(label+'/work');for(const tab of ['word','dialogue','reading','task']){await click('work-tab',tab);await inspect(label+'/work-'+tab)}
  await p.evaluate(()=>{trainingSelected='';trainingQuery='';nav('training')});await inspect(label+'/training');await p.locator('#training-search').fill('商务邮件写作');await click('training-detail');await p.locator('.training-guide summary').click();await inspect(label+'/training-detail');
  await p.evaluate(()=>nav('lookup'));await p.locator('#lookup-input').fill('abandon');await p.locator('#lookup-form').evaluate(f=>f.requestSubmit());await p.locator('#lookup-results [data-action=word-detail]').first().waitFor();await inspect(label+'/lookup-result');
  await p.evaluate(()=>nav('listen'));await inspect(label+'/listen');await p.evaluate(()=>nav('chat'));await inspect(label+'/chat');await p.evaluate(()=>nav('settings'));await inspect(label+'/settings');await click('provider-add');await inspect(label+'/provider-dialog');await p.keyboard.press('Escape');
 }}
 await p.setViewportSize({width:390,height:844});await p.evaluate(()=>{state.theme='dark';applyAppearance();nav('home')});await shot('手机玻璃首页');await p.evaluate(()=>nav('words'));await p.evaluate(()=>scrollTo(0,660));await shot('滚动透色导航');await p.evaluate(()=>{state.theme='light';applyAppearance();nav('home')});await shot('浅色玻璃首页');assert.deepEqual(errors,[]);if(failures.length){console.log(JSON.stringify(failures,null,2));assert.fail(failures.length+' states have low-contrast text');}
 console.log('PASS '+states+' detailed route/theme/width states; library tabs/search/empty/save/detail, reader analysis/shadow/draft/speed/clearance/back, work tabs, training guide, lookup, listening, chat and settings. Browser rendering; no native speech/API validation.');
 }finally{await b.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
