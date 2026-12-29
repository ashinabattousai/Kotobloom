const {clickAction}=require('./disclosures.cjs');

'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

function luminance(color){
  if(/^#[\da-f]{3}$/i.test(color))color=color.replace(/[\da-f]/gi,value=>value.repeat(2));
  const values=/^#[\da-f]{6}$/i.test(color)
    ? color.slice(1).match(/../g).map(pair=>parseInt(pair,16))
    : color.match(/\d+(?:\.\d+)?/g).slice(0,3).map(Number);
  return values.map(value=>{
    const channel=value/255;
    return channel<=0.04045?channel/12.92:((channel+0.055)/1.055)**2.4;
  }).reduce((n,channel,index)=>n+channel*[0.2126,0.7152,0.0722][index],0);
}
function contrast(a,b){
  const levels=[luminance(a),luminance(b)].sort((first,second)=>second-first);
  return (levels[0]+.05)/(levels[1]+.05);
}

(async()=>{
  const app=path.resolve(__dirname,'..');
  assert.equal(fs.readdirSync(path.join(app,'assets/media')).some(name=>/^hiyori_/i.test(name)),false);
  const manifest=fs.readFileSync(path.join(app,'AndroidManifest.xml'),'utf8');
  assert.match(manifest,/package="com\.kotobloom\.app"/);
  assert.match(manifest,/android:label="@string\/app_name"/);
  assert.match(manifest,/android:icon="@mipmap\/ic_launcher"/);
  assert.match(fs.readFileSync(path.join(app,'res/values/brand.xml'),'utf8'),/放課後テープ/);
  assert.match(fs.readFileSync(path.join(app,'res/mipmap-anydpi-v33/ic_launcher.xml'),'utf8'),/<monochrome\b/);
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:850},colorScheme:'light'});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      if(!localStorage.getItem('kotobloom.learning'))localStorage.setItem('kotobloom.learning',JSON.stringify({
        version:1,lang:'ja',studyMode:'single',custom:[],progress:{'n2-test':{step:1,due:12345,reviews:2}},
        books:{pancreas:{page:7,paragraph:0,offset:-100,fontSize:24}},appearance:'solid',theme:'dark'
      }));
    });
    const go=destination=>clickAction(page.locator(`[data-action=nav][data-value="${destination}"]`).first());
    await page.goto(pathToFileURL(path.join(app,'assets/index.html')).href);
    assert.equal(await page.title(),'放課後テープ');
    assert.equal(await page.locator('.brand-wordmark').innerText(),'放課後テープ');
    assert.equal(await page.locator('body').getAttribute('data-tape-theme'),'studio');
    assert.equal(await page.locator('body').getAttribute('data-theme'),'dark');
    assert.equal(await page.locator('body').evaluate(element=>element.classList.contains('reduce-transparency')),true);
    await go('settings');

    const choice=async (selector,label)=>{
      await page.locator(selector+' + .choice-trigger').click();
      await page.locator('#choice-sheet').getByRole('button',{name:label,exact:true}).click();
    };
    await page.locator('#tape-theme + .choice-trigger').click();
    const samples=page.locator('#choice-sheet [data-scene]');
    assert.deepEqual((await samples.evaluateAll(items=>items.map(el=>el.dataset.scene))).sort(),
      ['after-school','clubroom','lotm','original','p3r','p5r','studio']);
    assert.equal(await samples.evaluateAll(async items=>Promise.all(items.map(async el=>{
      const image=new Image();
      image.src='media/scene-'+el.dataset.scene+(['p5r','p3r'].includes(el.dataset.scene)?'.svg':'.webp');
      await image.decode();
      return image.naturalWidth>900 && getComputedStyle(el).backgroundImage.includes(image.src);
    })).then(results=>results.every(Boolean))),true);
    await page.locator('#choice-sheet').getByRole('button',{name:'部室练习本',exact:true}).click();
    await choice('#theme-mode','浅色');
    await choice('#appearance-mode','轻');
    await page.waitForFunction(()=>document.body.dataset.tapeTheme==='clubroom');
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(learningKey)).tapeTheme),'clubroom');
    await page.reload();
    await page.waitForFunction(()=>!document.body.classList.contains('app-booting'));
    assert.equal(await page.locator('body').getAttribute('data-tape-theme'),'clubroom');
    assert.equal(await page.locator('body').getAttribute('data-theme'),'light');
    assert.equal(await page.evaluate(()=>state.books.pancreas.page),7);
    assert.equal(await page.evaluate(()=>state.progress['n2-test'].reviews),2);

    const styles=['studio','clubroom','after-school','original'];
    for(const theme of ['light','dark']){
      for(const style of styles){
        await page.evaluate(({style,theme})=>{state.theme=theme;state.tapeTheme=style;nav('home');},{style,theme});
        const scene=await page.evaluate(()=>['.home-study','.ambient-scene'].map((s,i)=>
          getComputedStyle(document.querySelector(s),i?'::before':'::after').backgroundImage));
        assert.ok(scene.every(value=>value.includes('scene-'+style+'.webp')),style+' scene layers');
        for(const width of [320,390,800,1280]){
          await page.setViewportSize({width,height:850});
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),style+'/'+theme+'/'+width);
          assert.ok(await page.locator('.brand-wordmark').evaluate(element=>element.scrollWidth<=element.clientWidth),style+'/'+theme+'/'+width+' wordmark');
          assert.equal(await page.locator('.tape-cover').first().isVisible(),true);
        }
        assert.equal(await page.locator('.tape-cover').first().getAttribute('data-cover-theme'),style);
        if(style!=='original'){
          const motif={studio:'.tape-signal',clubroom:'.tape-cup','after-school':'.tape-comic'}[style];
          assert.equal(await page.locator('.tape-cover '+motif).isVisible(),true);
        }
        const colors=await page.evaluate(()=>{
          const body=getComputedStyle(document.body);
          return Object.fromEntries(['--ink','--muted','--panel','--accent','--accent-soft','--action','--on-action'].map(key=>[key,body.getPropertyValue(key).trim()]));
        });
        assert.ok(contrast(colors['--ink'],colors['--panel'])>=4.5,style+' body');
        assert.ok(contrast(colors['--muted'],colors['--panel'])>=4.5,style+' secondary');
        if(style!=='original'){
          assert.ok(contrast(colors['--accent'],colors['--accent-soft'])>=4.5,style+' secondary action');
          assert.ok(contrast(colors['--action'],colors['--on-action'])>=4.5,style+' primary action');
        }
        if(theme==='light'&&style!=='original'&&process.env.KOTOBLOOM_QA_OUT){
          await page.screenshot({path:path.join(process.env.KOTOBLOOM_QA_OUT,`tape-${style}.png`),animations:'disabled'});
        }
      }
    }
    await page.setViewportSize({width:360,height:720});
    await page.evaluate(()=>{state.theme='light';state.tapeTheme='studio';nav('home');});
    const order=await page.evaluate(()=>[...document.querySelector('#main').children].map(el=>el.className));
    assert.ok(order.indexOf('home-dashboard study-home-layout')<order.indexOf('home-more'));
    const coverButton=page.locator('.study-home-links .tape-cover').first();
    await coverButton.scrollIntoViewIfNeeded();
    const cover=await coverButton.boundingBox();
    const dock=await page.locator('.glass-dock').boundingBox();
    assert.ok(cover.y+cover.height<dock.y,'Theme shortcut fits above the mobile dock');
    await page.locator('[data-action=nav][data-value=skill-review]').first().click();
    assert.equal(await page.locator('[data-action=practice-detail-back]').innerText(),'返回今天');
    await page.evaluate(()=>appBack());
    assert.equal(await page.locator('body').getAttribute('data-route'),'home');
    await clickAction(page.locator('[data-action=daily-scene]').first());
    assert.equal(await page.locator('#phrase-list').isVisible(),true);
    await page.locator('#nav [data-value=home]').click();
    assert.equal(await page.locator('.study-home-layout').isVisible(),true);
    await page.locator('#nav [data-value=listen]').click();
    await page.locator('#lesson-audio-filter').selectOption('offline',{force:true});
    await go('accent');
    await page.locator('[data-action=practice-detail-back]').click();
    assert.equal(await page.locator('#lesson-audio-filter').inputValue(),'offline');
    await go('settings');
    assert.equal(await page.locator('#theme-active-preview [data-cover-theme=studio]').isVisible(),true);
    assert.equal(await page.locator('#outfit').count(),0);

    assert.deepEqual(errors,[]);
    console.log('PASS: launcher resources, upgraded backup and theme migration, three palettes plus original, dark/light contrast and 32 responsive appearance states');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
