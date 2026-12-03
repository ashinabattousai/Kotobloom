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
    await page.goto(pathToFileURL(process.env.KOTOBLOOM_TEST_INDEX||path.resolve(__dirname,'../assets/index.html')).href);
    const rails=page.locator('[data-optics=webgl2]');
    await page.waitForFunction(()=>document.querySelectorAll('[data-optics=webgl2]').length===2);
    await page.locator('.ambient-scene[data-scene-optics=webgl2]').waitFor();
    const backdropStep=await page.locator('.navigation-optics-scene').evaluate(canvas=>{
      const gl=canvas.getContext('webgl2');
      gl.drawArrays(gl.TRIANGLES,0,3);
      const {width,height}=canvas;
      const pixels=new Uint8Array(width*height*4);
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      let maxStep=0;
      for(let y=0;y<height-1;y+=3){
        for(let x=0;x<width-1;x+=3){
          const p=4*(y*width+x);
          for(let c=0;c<3;c++)maxStep=Math.max(maxStep,
            Math.abs(pixels[p+c]-pixels[p+c+4]),Math.abs(pixels[p+c]-pixels[p+c+width*4]));
        }
      }
      return maxStep;
    });
    assert.ok(backdropStep<=2,'Ambient field has an abrupt colour step: '+backdropStep);
    const shared=await page.evaluate(()=>{
      const canvas=document.querySelector('#app-sections canvas');
      const scene=document.querySelector('.navigation-optics-scene');
      function sample(el,screenX,screenY,flat){
        const gl=el.getContext('webgl2'),box=el.getBoundingClientRect();
        const program=gl.getParameter(gl.CURRENT_PROGRAM);
        const radius=gl.getUniformLocation(program,'panelRadius');
        const lenses=gl.getUniformLocation(program,'lensCount');
        const oldRadius=gl.getUniform(program,radius),count=gl.getUniform(program,lenses);
        if(flat){gl.uniform1f(radius,0);gl.uniform1i(lenses,0);}
        gl.drawArrays(gl.TRIANGLES,0,3);
        const pixel=new Uint8Array(4);
        gl.readPixels(Math.floor((screenX-box.left)*el.width/box.width),
          Math.floor((box.bottom-screenY)*el.height/box.height),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        if(flat){gl.uniform1f(radius,oldRadius);gl.uniform1i(lenses,count);gl.drawArrays(gl.TRIANGLES,0,3);}
        return [...pixel];
      }
      const rect=canvas.getBoundingClientRect();
      const differences=[];
      for(const part of [.12,.38,.62,.86]){
        const x=rect.left+rect.width*part,y=rect.top+rect.height*.48;
        const source=sample(scene,x,y,false);
        const flat=sample(canvas,x,y,true);
        differences.push(Math.max(...flat.map((v,i)=>Math.abs(v-source[i]))));
      }
      return differences;
    });
    assert.ok(shared.filter(delta=>delta<=5).length>=3,'Glass samples the shared canvas: '+shared);
    await page.evaluate(()=>nav('books'));
    await page.waitForFunction(()=>!document.querySelector('[data-scene-optics]')&&!document.querySelector('[data-optics]'));
    await page.evaluate(()=>nav('home'));
    await page.waitForFunction(()=>document.querySelectorAll('[data-optics=webgl2]').length===2);
    const bar=page.locator('#app-sections');
    await page.evaluate(()=>nav('food-diary'));
    let first=true;
    for(const [action,target] of [['food-calendar','.food-calendar-head'],['food-add','.food-scopes'],['fitness-plan','.fitness-session-save']]){
      await page.locator('[data-action="'+action+'"]').first().click();
      const surface=page.locator('#modal '+target);
      await surface.scrollIntoViewIfNeeded();
      await surface.locator('canvas:visible').waitFor();
      const reused=await surface.evaluate(el=>{
        const canvas=el.querySelector('canvas');
        const same=canvas===window.previousSheetLens;
        window.previousSheetLens=canvas;
        const gl=canvas.getContext('webgl2');
        const program=gl.getParameter(gl.CURRENT_PROGRAM);
        return {same,markers:gl.getUniform(program,gl.getUniformLocation(program,'lensCount'))};
      });
      assert.equal(reused.same,!first);
      assert.ok(reused.markers>=2);
      first=false;
      if(process.env.KOTOBLOOM_SHEET_PREVIEW && action==='food-calendar'){
        await page.screenshot({path:process.env.KOTOBLOOM_SHEET_PREVIEW,animations:'disabled'});
      }
      await page.keyboard.press('Escape');
    }
    await page.evaluate(()=>nav('home'));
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
