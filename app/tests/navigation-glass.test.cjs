'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

test('normal application navigation renders optical rails and recovers after context loss',async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:1100,height:780}});
    const cdp=await page.context().newCDPSession(page);
    const preference=value=>cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-transparency',value}]});
    await preference('no-preference');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.goto(pathToFileURL(process.env.KOTOBLOOM_TEST_INDEX||path.resolve(__dirname,'../assets/index.html')).href);
    const rails=page.locator('[data-optics=webgl2]');
    await page.waitForFunction(()=>document.querySelectorAll('[data-optics=webgl2]').length===2);
    const scene=page.locator('.ambient-scene');
    const aurora=scene.locator('.aurora');
    await aurora.waitFor();
    assert.equal(await scene.locator('canvas').count(),0);
    const learningPalette=await aurora.evaluate(el=>getComputedStyle(el).backgroundImage);
    await page.locator('label[for=section-food-diary]').click();
    await page.waitForFunction(()=>document.body.dataset.section==='food-diary');
    const diaryPalette=await aurora.evaluate(el=>getComputedStyle(el).backgroundImage);
    assert.equal(diaryPalette,learningPalette);
    assert.equal(await scene.locator('.room-departure').count(),0);
    await page.locator('label[for=section-home]').click();
    await aurora.waitFor();

    // On route changes CSS paints first, then the new hero acquires its optical filter.
    await page.waitForFunction(()=>document.querySelector('.home-study')?.style.getPropertyValue('--liquid-refraction'));
    // A test-only colour boundary exposes displacement in the compositor.
    const fixture=await page.addStyleTag({content:
      '.ambient-scene{background:linear-gradient(180deg,#627cde 0px 43px,#8be6bd 43px)!important}.ambient-scene>*{visibility:hidden!important}'});
    const rail=page.locator('#app-sections');
    const setStrength=scale=>rail.evaluate((el,value)=>{
      const name=el.style.getPropertyValue('--liquid-refraction').match(/#([^"')]+)/)[1];
      const bends=document.getElementById(name).querySelectorAll('feDisplacementMap');
      bends.forEach((bend,i)=>bend.setAttribute('scale',Array.isArray(value)?value[i]:value));
    },scale);
    // Compare the actual production default against zero, without forcing
    // refraction on. A disabled default must fail this check.
    const defaults=await page.evaluate(()=>['#app-sections','#nav','.dock-search','.liquid-thumb','.home-study'].map(selector=>{
      const el=document.querySelector(selector);
      const id=el.style.getPropertyValue('--liquid-refraction').split('#')[1].split('"')[0];
      const filter=getComputedStyle(el,selector==='.liquid-thumb'?'::before':null).backdropFilter;
      return {selector,scale:Number(document.getElementById(id).querySelector('feDisplacementMap').getAttribute('scale')),linked:filter.includes(id)};
    }));
    for(const surface of defaults)assert.ok(surface.scale>0 && surface.linked,JSON.stringify(surface));
    const scales=await rail.evaluate(el=>Array.from(document.getElementById(
      el.style.getPropertyValue('--liquid-refraction').split('#')[1].split('"')[0]
    ).querySelectorAll('feDisplacementMap'),bend=>Number(bend.getAttribute('scale'))));
    assert.equal(scales.length,3);
    assert.ok(scales[0]>scales[1]&&scales[1]>scales[2]);
    await page.waitForFunction(()=>document.querySelector('#app-sections').dataset.drop==='idle');
    const bent=await rail.screenshot();
    assert.deepEqual(await rail.screenshot(),bent,'idle rail stays stable');
    await setStrength(0);
    assert.notDeepEqual(await rail.screenshot(),bent,'default bends real pixels');
    await setStrength(scales[1]);
    assert.notDeepEqual(await rail.screenshot(),bent,'dispersion changes rendered pixels');
    await setStrength(scales);
    await fixture.evaluate(el=>el.remove());
    const lens=await rail.evaluate(el=>el.style.getPropertyValue('--liquid-refraction'));
    await page.evaluate(()=>nav('books'));
    await page.waitForFunction(()=>document.querySelector('#app-sections').dataset.optics==='webgl2' &&
      !document.querySelector('#nav').dataset.optics);
    assert.equal(await rail.evaluate(el=>el.style.getPropertyValue('--liquid-refraction')),lens);
    assert.equal(await aurora.evaluate(el=>getComputedStyle(el).backgroundImage),learningPalette);
    await page.evaluate(()=>nav('home'));
    await page.waitForFunction(()=>document.querySelectorAll('[data-optics=webgl2]').length===2);
    const bar=page.locator('#app-sections');
    const before=await bar.screenshot();
    await page.locator('label[for=section-food-diary]').click();
    await page.waitForFunction(()=>document.body.dataset.section==='food-diary');
    assert.notDeepEqual(await bar.screenshot(),before);
    await page.evaluate(()=>{
      window.loss=document.querySelector('#app-sections canvas').getContext('webgl2').getExtension('WEBGL_lose_context');
      window.loss.loseContext();
    });
    await page.waitForFunction(()=>!document.querySelector('#app-sections').dataset.optics);
    await page.evaluate(()=>window.loss.restoreContext());
    await bar.locator('canvas:visible').waitFor();
    await preference('reduce');
    await page.waitForFunction(()=>!document.querySelector('[data-optics]'));
    assert.equal(await rails.count(),0);
    await page.locator('label[for=section-home]').click();
    await preference('no-preference');
    await page.waitForFunction(()=>document.querySelectorAll('[data-optics=webgl2]').length===2);
    for(const id of ['record-mini','music-mini']){
      const player=page.locator('#'+id);
      await player.evaluate(el=>{
        if(el.id==='record-mini'){
          recordRoom.track='optics-fixture';
          recordRoom.catalog.set(recordRoom.track,{id:recordRoom.track,title:'试听曲目'});
          syncRecordMini();
        }else{
          el.querySelector('strong').textContent='听力练习';
          el.hidden=false;
        }
        el.setAttribute('data-playing','');
      });
      await page.waitForFunction(id=>document.getElementById(id).dataset.optics==='webgl2',id);
      const radii=await player.evaluate(el=>{
        const gl=el.querySelector('canvas').getContext('webgl2');
        const program=gl.getParameter(gl.CURRENT_PROGRAM);
        const uniform=gl.getUniformLocation(program,'panelRadius');
        const radius=gl.getUniform(program,uniform);
        function snapshot(value){
          gl.uniform1f(uniform,value);
          gl.drawArrays(gl.TRIANGLES,0,3);
          const pixels=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
          gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
          return pixels;
        }
        const flat=snapshot(0),layered=snapshot(radius);
        return {radius,changed:layered.reduce((count,v,i)=>count+(Math.abs(v-flat[i])>5),0)};
      });
      assert.ok(radii.radius>0 && radii.changed>50,id+' '+JSON.stringify(radii));
      for(const theme of ['light','dark']){
        await page.evaluate(theme=>{state.theme=theme;applyAppearance();},theme);
        await page.waitForFunction(([id,theme])=>{
          const gl=document.querySelector('#'+id+' canvas').getContext('webgl2');
          const program=gl.getParameter(gl.CURRENT_PROGRAM);
          return gl.getUniform(program,gl.getUniformLocation(program,'dark'))===Number(theme==='dark');
        },[id,theme]);
        const contrast=await player.evaluate(el=>{
          const canvas=el.querySelector('canvas'),gl=canvas.getContext('webgl2');
          const box=canvas.getBoundingClientRect(),text=el.querySelector('strong');
          const label=text.getBoundingClientRect(),pixel=new Uint8Array(4);
          const x=(label.left+label.width/2-box.left)*canvas.width/box.width;
          const y=(box.bottom-label.top-label.height/2)*canvas.height/box.height;
          gl.drawArrays(gl.TRIANGLES,0,3);
          gl.readPixels(Math.max(0,Math.min(canvas.width-1,x)),Math.max(0,Math.min(canvas.height-1,y)),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
          function luminance(rgb){
            const [r,g,b]=Array.from(rgb,channel=>{
              const v=Number(channel)/255;
              return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
            });
            return .2126*r+.7152*g+.0722*b;
          }
          const bg=luminance(pixel),fg=luminance(getComputedStyle(text).color.match(/\d+/g));
          return (Math.max(bg,fg)+.05)/(Math.min(bg,fg)+.05);
        });
        assert.ok(contrast>=4.5,id+' '+theme+' title contrast '+contrast);
        if(id==='record-mini'&&theme==='light'&&process.env.KOTOBLOOM_GLASS_PREVIEW){
          await page.screenshot({path:process.env.KOTOBLOOM_GLASS_PREVIEW});
        }
      }
      await player.evaluate(el=>{el.hidden=true;el.removeAttribute('data-playing');});
    }
  } finally {await browser.close();}
});

test('themes tint the rails while the moving water stays clear in light and dark mode',async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
  try {
    const page=await browser.newPage({viewport:{width:360,height:780}});
    const session=await page.context().newCDPSession(page);
    await session.send('Emulation.setEmulatedMedia',{features:[
      {name:'prefers-reduced-transparency',value:'no-preference'}
    ]});
    await page.goto(pathToFileURL(path.resolve(__dirname,'../assets/index.html')).href);
    for(const mode of ['light','dark']){
      const samples=await page.evaluate(mode=>{
        state.theme=mode;
        return ['studio','clubroom','after-school','original'].map(tape=>{
          state.tapeTheme=tape;
          nav('home');
          const top=getComputedStyle(document.querySelector('#app-sections'));
          const dock=getComputedStyle(document.querySelector('#nav'));
          const thumb=getComputedStyle(document.querySelector('.liquid-thumb'),'::before');
          const slider=getComputedStyle(document.querySelector('#app-sections .section-glider'));
          const outlines=[top,slider].some(style=>style.boxShadow!=='none'||
            (parseFloat(style.borderTopWidth)>0&&style.borderTopColor!=='rgba(0, 0, 0, 0)'));
          return [top.backgroundColor,dock.backgroundColor,outlines,thumb.backgroundColor];
        });
      },mode);
      assert.ok(samples.every(row=>!row[2]),mode+' top rail has a visible border or inset shadow');
      assert.ok(samples.every(row=>row[3]==='rgba(0, 0, 0, 0)'),'no tint on water');
      for(const index of [0,1]){
        assert.equal(new Set(samples.map(row=>row[index])).size,4,mode+' '+JSON.stringify(samples));
      }
    }
  } finally {await browser.close();}
});
