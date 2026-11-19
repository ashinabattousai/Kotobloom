// Read public, user-supplied Baidu shares using their supplied access codes.
// No videos are downloaded, no share is saved to an account, no forms are submitted.
const fs=require('fs'),path=require('path');
const {chromium}=require('H:/CodexData/caches/user-cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{const source=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../resources/training-catalog.json'),'utf8'));
const output=path.resolve(__dirname,'../../inputs/training/baidu-course-audit.json');
const previous=process.argv.includes('--retry')&&fs.existsSync(output)?JSON.parse(fs.readFileSync(output,'utf8')).filter(a=>a.status==='file-list-visible'):[];
const courses=source.courses.filter(c=>c.url.includes('pan.baidu.com')&&!previous.some(a=>a.id===c.id));
const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const results=[...previous];let index=0;
const persist=()=>fs.writeFileSync(output,JSON.stringify(results,null,2));
async function worker(){while(index<courses.length){const c=courses[index++],p=await b.newPage();const result={id:c.id,url:c.url,title:c.title,videoBodyRead:false};try{
 p.setDefaultTimeout(5000);await p.goto(c.url,{waitUntil:'domcontentloaded',timeout:15000});await p.waitForTimeout(1000);
 const input=p.locator('#accessCode');if(await input.isVisible().catch(()=>false)){
  try{await input.fill(c.code);const submit=p.getByText('提取文件',{exact:true});if(await submit.isVisible().catch(()=>false))await submit.click({timeout:3000});}catch{}
 }
 await p.waitForTimeout(4000);for(let attempt=0;attempt<3;attempt++){try{result.pageTitle=await p.title();result.text=(await p.evaluate(()=>document.body.innerText)).slice(0,3500);break;}catch(e){if(attempt===2)throw e;await p.waitForTimeout(2000);}}
 result.status=result.text.includes('文件名')?'file-list-visible':result.text.includes('验证码')?'verification-required':result.pageTitle.includes('提取码')?'access-code-page':'unconfirmed';
 result.entries=await p.locator('a[title]').evaluateAll(es=>es.map(e=>({name:e.getAttribute('title'),text:e.innerText})).filter(e=>e.text&&e.name&&e.text.length<160).slice(0,50));
 }catch(e){result.status='unread';result.error=e.message;}finally{results.push(result);persist();console.log(c.id,result.status,result.pageTitle||'');await Promise.race([p.close(),new Promise(r=>setTimeout(r,3000))]);}}
}
try{await Promise.all([worker(),worker()]);}finally{persist();await Promise.race([b.close(),new Promise(r=>setTimeout(r,5000))]);}
process.exit(0);
})();
