/* Shared, accessible choice sheets and persistent light/dark appearance. */
(()=>{'use strict';
 const media=matchMedia('(prefers-color-scheme: dark)');
 const root=document.documentElement;
 const themeColor=document.querySelector('meta[name="theme-color"]');
 let nativeTheme=null, appliedTape=null, themeFrame=0;
 function apply(){
  const mode=state.theme||'system';
  const dark=mode==='dark'||(mode!=='light'&&media.matches);
  const theme=dark?'dark':'light';
  const {dataset}=document.body;
  if(dataset.theme!==theme||appliedTape!==dataset.tapeTheme){
   root.classList.add('theme-changing');
   dataset.theme=theme;
   root.style.colorScheme=theme;
   appliedTape=dataset.tapeTheme;
   cancelAnimationFrame(themeFrame);
   // Let the new palette paint once before restoring regular control transitions.
   themeFrame=requestAnimationFrame(()=>{
    themeFrame=requestAnimationFrame(()=>{
     themeColor.content=getComputedStyle(document.body).getPropertyValue('--bg').trim();
     root.classList.remove('theme-changing');
    });
   });
  }
  const toggle=document.querySelector('[data-action="theme-flip"]');
  if(toggle&&toggle.getAttribute('aria-checked')!==String(dark))toggle.setAttribute('aria-checked',String(dark));
  const tape=dataset.tapeTheme||'studio';
  const appearance=[mode,dark,tape].join(':');
  if(nativeTheme!==appearance){
   window.Android?.setTheme?.(dark,mode,tape);
   nativeTheme=appearance;
  }
 }
 window.applyTheme=apply;media.addEventListener('change',apply);apply();
 document.addEventListener('click',event=>{
  const toggle=event.target.closest('[data-action="theme-flip"]');
  if(!toggle)return;
  const previous=state.theme;
  state.theme=toggle.getAttribute('aria-checked')==='true'?'light':'dark';
  if(!save()){state.theme=previous;return;}
  apply();
  const select=document.getElementById('theme-mode');
  if(select){select.value=state.theme;const trigger=select.nextElementSibling;if(trigger?.matches('.choice-trigger'))sync(select,trigger);}
 });
 let owner=null,ownerId=null;
 const sheet=document.createElement('dialog');sheet.className='choice-sheet';sheet.id='choice-sheet';document.body.append(sheet);
 function close(){sheet.close();if(!owner?.isConnected&&ownerId){enhance();owner=document.getElementById(ownerId)?.nextElementSibling;}if(owner?.isConnected){owner.focus({preventScroll:true});owner.setAttribute('aria-expanded','false');}owner=null;}
 sheet.addEventListener('cancel',e=>{e.preventDefault();close();});let outsideDown=false;const outside=e=>{const r=sheet.getBoundingClientRect();return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom;};sheet.addEventListener('pointerdown',e=>outsideDown=e.target===sheet&&outside(e));sheet.addEventListener('click',e=>{if(outsideDown&&e.target===sheet&&outside(e))close();outsideDown=false;});
 function open(select,button){
  owner=button;ownerId=select.id;button.setAttribute('aria-expanded','true');
  sheet.classList.toggle('scene-picker',select.id==='tape-theme');
  sheet.dataset.route=select.closest('#modal')?.dataset.route||route;
  const label=select.getAttribute('aria-label')||select.labels?.[0]?.textContent||'选择选项';
  const option=(o,disabled=false)=>`<button type="button" data-choice="${o.index}" ${select.id==='tape-theme'?`data-scene="${esc(o.value)}"`:''} aria-pressed="${o.selected}" ${o.disabled||disabled?'disabled':''}><span>${esc(o.text)}</span>${o.selected?icon('check'):''}</button>`;
  const options=[...select.children].map((node,i)=>node.tagName==='OPTGROUP'?`<div class="choice-group" role="group" aria-labelledby="choice-group-${i}"><h3 id="choice-group-${i}">${esc(node.label)}</h3>${[...node.children].map(o=>option(o,node.disabled)).join('')}</div>`:option(node)).join('');
  sheet.innerHTML=`<div class="choice-heading"><h2 id="choice-title">${esc(label)}</h2><button class="icon-btn" aria-label="关闭选项">${icon('close')}</button></div><div class="choice-options">${options}</div>`;
  sheet.setAttribute('aria-labelledby','choice-title');sheet.querySelector('.icon-btn').onclick=close;
  sheet.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>{select.selectedIndex=Number(b.dataset.choice);select.dispatchEvent(new Event('change',{bubbles:true}));close();});
  sheet.showModal();const selected=sheet.querySelector('[aria-pressed="true"]')||sheet.querySelector('[data-choice]:not(:disabled)');selected?.focus();selected?.scrollIntoView({block:'nearest'});
 }
 sheet.addEventListener('keydown',e=>{if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;const choices=[...sheet.querySelectorAll('[data-choice]:not(:disabled)')];if(!choices.length)return;e.preventDefault();let i=choices.indexOf(document.activeElement);i=e.key==='Home'?0:e.key==='End'?choices.length-1:(i+(e.key==='ArrowDown'?1:-1)+choices.length)%choices.length;choices[i].focus();});
 function enhance(){document.querySelectorAll('#main select,#modal select').forEach(select=>{
  if(select.multiple||select.hasAttribute('data-inline-choice'))return;
  let button=select.nextElementSibling;
  if(!button?.classList.contains('choice-trigger')){
   button=document.createElement('button');button.type='button';button.className='choice-trigger';button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-expanded','false');
   select.classList.add('choice-native');select.tabIndex=-1;select.setAttribute('aria-hidden','true');select.after(button);button.onclick=()=>open(select,button);
   select.addEventListener('change',()=>{sync(select,button);});
   for(const label of select.labels||[])label.onclick=e=>{e.preventDefault();if(!button.disabled)button.click();};
  }sync(select,button);
 });}
 function sync(select,button){const value=select.selectedOptions[0]?.textContent||'请选择';const label=select.getAttribute('aria-label')||select.labels?.[0]?.textContent||'';const html=`<span>${esc(value)}</span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m7 9 5 5 5-5"/></svg>`;if(button.dataset.choiceText!==value){button.innerHTML=html;button.dataset.choiceText=value;}button.disabled=select.disabled;button.setAttribute('aria-label',label+'：'+value);}
 let player=null;
 const playerSize=new ResizeObserver(entries=>{for(const entry of entries)document.body.style.setProperty('--reader-player-height',Math.ceil(entry.target.getBoundingClientRect().height)+'px');});
 function syncStudyControls(){enhance();const moves=[];for(const strip of document.querySelectorAll('#main .catalog-tabs,#main .chips')){const active=strip.querySelector('button[aria-pressed=true],button.active');if(!active||strip.scrollWidth<=strip.clientWidth)continue;const box=strip.getBoundingClientRect(),item=active.getBoundingClientRect();if(item.left<box.left+8)moves.push([strip,strip.scrollLeft+item.left-box.left-8]);else if(item.right>box.right-8)moves.push([strip,strip.scrollLeft+item.right-box.right+8]);}for(const[strip,left]of moves)strip.scrollLeft=left;const next=document.querySelector('.reader-player');if(next!==player){playerSize.disconnect();player=next;if(player)playerSize.observe(player);else document.body.style.removeProperty('--reader-player-height');}}
 let syncFrame=0;
 function scheduleSync(){if(!syncFrame)syncFrame=requestAnimationFrame(()=>{syncFrame=0;syncStudyControls();});}
 new MutationObserver(scheduleSync).observe(document.querySelector('#main'),{subtree:true,childList:true});
 new MutationObserver(scheduleSync).observe(document.querySelector('#modal'),{subtree:true,childList:true});enhance();
 const back=window.appBack;window.appBack=()=>{if(sheet.open){close();return true;}return back();};
})();
document.body.classList.remove('app-booting');
