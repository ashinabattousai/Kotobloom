'use strict';

const themeCoverActions={
 studio:['听力与跟读','初音未来 · 电子音轨','studio'],
 clubroom:['部室跟读','轻音少女 · 放学后的乐队','clubroom'],
 'after-school':['放学闲聊','幸运星 · 校园日常四格','after-school'],
 p5r:['听力与跟读','Persona 5 Royal','studio'],
 p3r:['听力与跟读','Persona 3 Reload','studio'],
 lotm:['灰雾之上','塔罗会 · 非凡途径','lotm'],
 original:['工作日语','培训与工作表达','original']
};
const coverTypes=['image/jpeg','image/png','image/webp'];
const coverLimit=16*1024*1024;
const coverCache=new Map();
let coverDatabase,coverEditor,pickCoverSerial=0;

function activeCoverTheme(){return state.tapeTheme||'studio';}
function coverThemeName(theme){return tapeThemes.find(([id])=>id===theme)?.[1]||'';}

function openCoverDatabase(){
 if(!coverDatabase)coverDatabase=new Promise((resolve,reject)=>{
   const request=indexedDB.open('kotobloom.theme-covers',1);
   request.onupgradeneeded=()=>request.result.createObjectStore('covers');
   request.onsuccess=()=>resolve(request.result);
   request.onerror=()=>reject(request.error);
 }).catch(error=>{coverDatabase=null;throw error;});
 return coverDatabase;
}

function isCoverImage(data){
 return typeof data==='string'&&data.length<=4*1024*1024+32&&/^data:image\/(webp|png);base64,[A-Za-z0-9+/=]+$/.test(data);
}
function cropValue(value,fallback,min,max){
 return Number.isFinite(value)?Math.min(max,Math.max(min,value)):fallback;
}
async function readThemeCover(theme){
 if(theme==='original')return null;
 if(coverCache.has(theme))return coverCache.get(theme);
 const db=await openCoverDatabase();
 const record=await new Promise((resolve,reject)=>{
   const request=db.transaction('covers').objectStore('covers').get(theme);
   request.onsuccess=()=>resolve(request.result);
   request.onerror=()=>reject(request.error);
 });
 if(coverCache.has(theme))return coverCache.get(theme);
 const cover=isCoverImage(record?.image)?{
   image:record.image,x:cropValue(record.x,50,0,100),y:cropValue(record.y,50,0,100),
   zoom:cropValue(record.zoom,100,100,240)
 }:null;
 coverCache.set(theme,cover);
 return cover;
}
async function saveThemeCover(theme,cover){
 const db=await openCoverDatabase();
 await new Promise((resolve,reject)=>{
   const transaction=db.transaction('covers','readwrite');
   transaction.oncomplete=resolve;
   transaction.onabort=()=>reject(transaction.error);
   const store=transaction.objectStore('covers');
   if(cover)store.put(cover,theme);else store.delete(theme);
 });
 coverCache.set(theme,cover);
}

function themeCoverMarkup(theme,{preview=false,compact=false}={}){
 const occult=!preview&&activeCoverTheme()==='lotm';
 const [title,subtitle,action]=occult&&theme==='lotm'?['长句精读','灰雾档案 · 英日阅读','lotm']:
   occult&&theme==='studio'?['听力与跟读','贝克兰德 · 皇家歌剧院','studio']:
   occult&&theme==='clubroom'?['日常会话','廷根 · 街角见闻','clubroom']:themeCoverActions[theme];
 const motif=theme==='studio'
   ? '<span class="tape-signal"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span><span class="tape-channel"></span>'
   : theme==='clubroom'
     ? '<span class="tape-pick"></span><span class="tape-saucer"></span><span class="tape-cup"></span>'
     : theme==='after-school'
       ? '<span class="tape-comic"><i></i><i></i><i></i><i></i></span><span class="tape-comic-star"></span>'
       : cassetteMark(52);
 const content=`<span class="tape-cover-content"><strong>${title}</strong><small>${subtitle}</small></span>
   <span class="tape-cover-art" aria-hidden="true">
     <span class="tape-cover-default">${motif}</span>
     <img class="tape-cover-photo" alt="" decoding="async" hidden>
   </span>${preview?'':icon('arrow',18)}`;
 const type=preview?'cover-preview':'study-shortcut';
 return preview?`<div class="tape-cover ${type} ${compact?'cover-preview-compact':''}" data-cover-theme="${theme}">${content}</div>`:
   `<button class="tape-cover ${type}" data-action="${occult&&theme==='lotm'?'today-reading':'theme-cover-open'}" data-value="${action}" data-cover-theme="${theme}">${content}</button>`;
}

function previewCurrentTheme(){
 const box=$('#theme-active-preview');
 if(!box)return;
 const theme=activeCoverTheme();
 box.innerHTML=themeCoverMarkup(theme,{preview:true,compact:true});
 const card=box.firstElementChild;
 PersonaUI.wallpaperChoices(box,theme);
 readThemeCover(theme).then(cover=>{if(card.isConnected)paintCover(card,cover);}).catch(()=>{});
}

function paintCover(card,cover){
 const photo=card.querySelector('.tape-cover-photo');
 if(!cover){photo.hidden=true;card.classList.remove('has-cover-photo');photo.removeAttribute('src');return;}
 photo.style.setProperty('--cover-x',cover.x+'%');
 photo.style.setProperty('--cover-y',cover.y+'%');
 photo.style.setProperty('--cover-scale',cover.zoom/100);
 if(photo.getAttribute('src')===cover.image)return;
 photo.onload=()=>{
   if(photo.getAttribute('src')!==cover.image)return;
   photo.hidden=false;
   card.classList.add('has-cover-photo');
 };
 photo.onerror=()=>{
   if(photo.getAttribute('src')===cover.image){photo.hidden=true;card.classList.remove('has-cover-photo');}
 };
 photo.src=cover.image;
}

function hydrateHomeCover(){
 const active=activeCoverTheme();
 if(PersonaUI.enabled(active)){
  const poster=document.querySelector('.home-study .persona-photo');
  readThemeCover(active).then(cover=>{
   if(!cover||!poster?.isConnected||active!==activeCoverTheme())return;
   poster.style.objectPosition=cover.x+'% '+cover.y+'%';
   poster.style.transformOrigin=cover.x+'% '+cover.y+'%';
   poster.style.transform='scale('+cover.zoom/100+')';
   poster.onload=()=>{if(poster.isConnected)poster.parentNode.classList.add('custom-art')};
   poster.src=cover.image;
  }).catch(()=>{});
 }
 for(const card of document.querySelectorAll('.study-home-links .tape-cover')){
   if(active==='lotm'&&card.dataset.coverTheme!==active)continue;
   readThemeCover(card.dataset.coverTheme).then(cover=>{
     if(card.isConnected)paintCover(card,cover);
   }).catch(()=>{});
 }
}

function openThemeCover(theme){
 if(theme==='lotm')return MysteryUI.open();
 if(theme==='studio'){
   const lesson=recentLesson();
   lessonHubFromLibrary=false;
   return lesson?openLesson(lesson.id,true):openListeningPack('classic');
 }
 if(theme==='clubroom')return openListeningPack('daily-ja');
 if(theme==='after-school'){
   localDialoguePack='daily-ja';
   localDialogueSelected=true;
   return nav('chat');
 }
 nav('work');
}

function themeCoverSettings(){
 const theme=activeCoverTheme();
 return `<div class="settings-field full cover-settings">
   <span><strong>首页封面</strong><small id="cover-setting-status">${theme==='original'?'切换到新主题可编辑封面':coverThemeName(theme)}</small></span>
   <button class="btn secondary" data-action="cover-edit" ${theme==='original'?'disabled':''}>编辑封面</button>
 </div>`;
}

function updateCoverSettings(){
 const field=$('.cover-settings');
 if(!field)return;
 const theme=activeCoverTheme(),button=field.querySelector('button'),status=$('#cover-setting-status');
 button.disabled=theme==='original';
 status.textContent=button.disabled?'切换到新主题可编辑封面':coverThemeName(theme);
 if(button.disabled)return;
 readThemeCover(theme).then(cover=>{
   if(status.isConnected&&activeCoverTheme()===theme){
     status.textContent=coverThemeName(theme)+' · '+(cover?'自选图片':'内置封面');
   }
 }).catch(()=>{});
}

async function openCoverEditor(){
 const theme=activeCoverTheme();
 if(theme==='original')return;
 const editor={theme,base:null,draft:null,variant:'compact',loading:true,waiting:false,saving:false,error:''};
 coverEditor=editor;
 nav('cover');
 try{
   editor.base=await readThemeCover(theme);
   editor.draft=editor.base&&{...editor.base};
 }catch{
   editor.error='暂时无法读取本地封面，可重新选图。';
 }
 editor.loading=false;
 if(coverEditor===editor){
   renderCoverEditor();
   $('.cover-editor h1').focus({preventScroll:true});
 }
}

function closeCoverEditor(){
 coverEditor=null;
 nav('settings');
 document.querySelector('[data-action=cover-edit]')?.focus();
}

function coverEditorMessage(){
 const editor=coverEditor;
 const status=$('#cover-editor-status');
 if(!editor||!status)return;
 status.textContent=editor.error||(editor.saving?'正在保存…':editor.waiting?'正在读取图片…':editor.loading?'正在读取封面…':'');
 const disabled=editor.loading||editor.waiting||editor.saving;
 const changed=editor.draft?.image!==editor.base?.image||
   (editor.draft&&['x','y','zoom'].some(key=>editor.draft[key]!==editor.base?.[key]));
 $('#cover-save').disabled=disabled||!changed;
 $('#cover-choose').disabled=disabled;
 $('#cover-reset').disabled=disabled||!editor.draft;
 for(const slider of document.querySelectorAll('[data-cover-crop]'))slider.disabled=disabled;
}

function renderCoverEditor(){
 const editor=coverEditor;
 if(!editor)return;
 $('#main').innerHTML=`<div class="cover-editor">
   <button class="small-link cover-back" data-action="cover-back">${icon('back',18)} 设置</button>
   <h1 class="page-title" tabindex="-1">编辑首页封面</h1>
   <p class="cover-editor-theme">${coverThemeName(editor.theme)}</p>
   <div class="cover-layout">
     <section class="cover-previews" aria-label="封面预览" data-variant="${editor.variant}">
       <div class="cover-preview-switch" role="group" aria-label="预览尺寸">
         <button class="btn ghost" data-action="cover-variant" data-value="compact" aria-pressed="${editor.variant==='compact'}">竖屏</button>
         <button class="btn ghost" data-action="cover-variant" data-value="wide" aria-pressed="${editor.variant==='wide'}">横屏</button>
       </div>
       <figure><figcaption>横屏</figcaption>${themeCoverMarkup(editor.theme,{preview:true})}</figure>
       <figure><figcaption>竖屏</figcaption>${themeCoverMarkup(editor.theme,{preview:true,compact:true})}</figure>
     </section>
     <section class="cover-controls" aria-label="图片和裁切">
       <div class="cover-file-actions">
         <button id="cover-choose" class="btn secondary" data-action="cover-choose">${icon('plus',18)} ${editor.draft?'更换图片':'选择图片'}</button>
         <button id="cover-reset" class="btn ghost" data-action="cover-reset">恢复默认</button>
       </div>
       <input id="cover-file" type="file" accept="image/jpeg,image/png,image/webp" hidden>
       ${editor.draft?`<fieldset class="cover-crop"><legend>调整裁切</legend>
         <p class="sub">拖动预览中的图片，或用下方滑条微调。</p>
         ${[['x','水平位置',0,100],['y','垂直位置',0,100],['zoom','缩放',100,240]].map(([key,label,min,max])=>`
           <label class="cover-slider" for="cover-${key}"><span>${label}</span><output id="cover-value-${key}">${editor.draft[key]}%</output></label>
           <input id="cover-${key}" type="range" data-cover-crop="${key}" min="${min}" max="${max}" step="1" value="${editor.draft[key]}">
         `).join('')}
       </fieldset>`:'<p class="sub">支持 JPEG、PNG 和 WebP，最大 16 MB。</p>'}
       <p id="cover-editor-status" class="status" role="status"></p>
       <button id="cover-save" class="btn" data-action="cover-save">保存封面</button>
       <p class="sub">自选图片保存在本机，学习备份不含封面。</p>
     </section>
   </div>
 </div>`;
 $('#cover-file').onchange=event=>{const file=event.target.files[0];if(file)acceptCoverFile(editor,file);};
 for(const slider of document.querySelectorAll('[data-cover-crop]')){
   slider.oninput=()=>{editor.draft[slider.dataset.coverCrop]=Number(slider.value);paintCoverEditor();coverEditorMessage();};
 }
 for(const art of document.querySelectorAll('.cover-preview .tape-cover-art'))wireCoverDrag(art,editor);
 paintCoverEditor();
 coverEditorMessage();
}

function paintCoverEditor(){
 const draft=coverEditor?.draft;
 for(const card of document.querySelectorAll('.cover-preview'))paintCover(card,draft);
 if(draft)for(const key of ['x','y','zoom']){
   $('#cover-'+key).value=draft[key];
   $('#cover-value-'+key).textContent=draft[key]+'%';
 }
}

function wireCoverDrag(art,editor){
 let drag=null;
 art.onpointerdown=event=>{
   if(!editor.draft||editor.saving||editor.waiting||!event.isPrimary||event.button!==0)return;
   event.preventDefault();
   drag={pointer:event.pointerId,x:event.clientX,y:event.clientY,focusX:editor.draft.x,focusY:editor.draft.y};
   art.setPointerCapture(event.pointerId);
 };
 art.onpointermove=event=>{
   if(drag?.pointer!==event.pointerId)return;
   const {width,height}=art.getBoundingClientRect();
   editor.draft.x=Math.round(cropValue(drag.focusX-(event.clientX-drag.x)/width*100,50,0,100));
   editor.draft.y=Math.round(cropValue(drag.focusY-(event.clientY-drag.y)/height*100,50,0,100));
   paintCoverEditor();
   coverEditorMessage();
 };
 art.onlostpointercapture=()=>{drag=null;};
}

function finishCoverPick(editor,image,error=''){
 if(coverEditor!==editor)return;
 editor.waiting=false;
 editor.error=error;
 if(image){
   editor.draft={image,x:50,y:50,zoom:100};
   renderCoverEditor();
   $('#cover-x')?.focus({preventScroll:true});
 }else coverEditorMessage();
}

async function acceptCoverFile(editor,file){
 if(!coverTypes.includes(file.type))return finishCoverPick(editor,'','请选择 JPEG、PNG 或 WebP 图片。');
 if(file.size>coverLimit)return finishCoverPick(editor,'','图片超过 16 MB，请换一张。');
 editor.waiting=true;
 editor.error='';
 coverEditorMessage();
 try{finishCoverPick(editor,await localCoverImage(file));}
 catch{finishCoverPick(editor,'','无法处理这张图片，请换一张较小的图片。');}
}

async function localCoverImage(file){
 if(!coverTypes.includes(file.type)||file.size>coverLimit)throw Error('请选择 16 MB 以内的 JPEG、PNG 或 WebP 图片。');
 let bitmap;
 try{
   bitmap=await createImageBitmap(file);
   if(bitmap.width*bitmap.height>64_000_000)throw Error();
   const scale=Math.min(1,1440/Math.max(bitmap.width,bitmap.height));
   const canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));
   canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
   const image=canvas.toDataURL('image/webp',.85);
   if(!isCoverImage(image))throw Error();
   return image;

 }finally{bitmap?.close();}
}

function acceptNativeCover(result){
 const editor=coverEditor;
 if(!editor||editor.token!==result.token)return;
 editor.token=null;
 if(result.image&&!isCoverImage(result.image))return finishCoverPick(editor,'','无法读取选中的图片。');
 finishCoverPick(editor,result.image,result.error);
}

async function commitCoverEditor(){
 const editor=coverEditor;
 const cover=editor.draft&&{...editor.draft};
 editor.saving=true;
 editor.error='';
 coverEditorMessage();
 try{
   await saveThemeCover(editor.theme,cover);
   if(coverEditor===editor){closeCoverEditor();toast('封面已保存。');}
 }catch{
   editor.error='封面保存失败，请检查设备存储空间后重试。';
 }finally{
   editor.saving=false;
   if(coverEditor===editor)coverEditorMessage();
 }
}

document.addEventListener('click',event=>{
 const button=event.target.closest('[data-action]');
 if(!button||button.disabled)return;
 const {action,value}=button.dataset;
 if(action==='theme-cover-open')return openThemeCover(value);
 if(action==='cover-edit')return openCoverEditor();
 if(action==='cover-back')return closeCoverEditor();
 if(action==='cover-save')return commitCoverEditor();
 if(action==='cover-variant'){
   coverEditor.variant=value;
   $('.cover-previews').dataset.variant=value;
   for(const item of document.querySelectorAll('[data-action=cover-variant]')){
     item.setAttribute('aria-pressed',String(item===button));
   }
 }
 if(action==='cover-reset'){
   coverEditor.draft=null;
   coverEditor.error='';
   renderCoverEditor();
   return $('#cover-choose').focus({preventScroll:true});
 }
 if(action==='cover-choose'){
   if(!native||!Android.pickCover){$('#cover-file').value='';return $('#cover-file').click();}
   coverEditor.token=String(++pickCoverSerial);
   coverEditor.waiting=true;
   coverEditor.error='';
   coverEditorMessage();
   Android.pickCover(coverEditor.token);
 }
});
