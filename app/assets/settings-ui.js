'use strict';

const tapeThemes = [['studio','耳机试听室'],['clubroom','部室练习本'],['after-school','放学闲聊'],['original','原有配色'],['p5r','女神异闻录 5 皇家版'],['p3r','女神异闻录 3 Reload'],['lotm','诡秘之主 · 灰雾之上']];

function renderSettings(){
 const previousTab=$('#source-hub:not([hidden])')?.dataset.active;
 $('#main').innerHTML='<div id="settings-home">'+titleWithCaption('设置','セッティング')+sourceHubEntry()+accountPreviewSettings()+cloudAccountSettings()+appUpdateSettings()+
 `<div class="section-head appearance-heading"><h2>界面外观</h2><button type="button" class="small-link" id="glass-preview">调节液态玻璃</button></div><section class="card settings-fields appearance-fields"><div class="settings-field full"><label for="tape-theme">动漫主题</label><select id="tape-theme">${tapeThemes.map(([id,name])=>`<option value="${id}" ${(state.tapeTheme||'studio')===id?'selected':''}>${name}</option>`).join('')}</select></div><div id="theme-active-preview" class="settings-field full" role="region" aria-label="当前主题预览"></div><div class="settings-field"><label for="theme-mode">显示主题</label><select id="theme-mode"><option value="system" ${!state.theme||state.theme==='system'?'selected':''}>跟随系统</option><option value="light" ${state.theme==='light'?'selected':''}>浅色</option><option value="dark" ${state.theme==='dark'?'selected':''}>深色</option></select></div><div class="settings-field"><label for="appearance-mode">玻璃与透明度</label><select id="appearance-mode"><option value="glass" ${!['solid','medium'].includes(state.appearance)?'selected':''}>轻</option><option value="medium" ${state.appearance==='medium'?'selected':''}>适中</option><option value="solid" ${state.appearance==='solid'?'selected':''}>关闭 · 实色</option></select></div><div class="settings-field chinese-settings-field">${headerChineseSwitch('settings-show-chinese')}</div>${themeCoverSettings()}</section>${lyricControls()}${studyFontSettings()}${personalSettings()}<div class="section-head"><h2>学习偏好</h2></div><form id="prefs-form" class="card settings-fields"><div class="settings-field"><label for="level-en" style="margin-top:0">英语难度</label><input id="level-en" value="${esc(state.levels.en)}" maxlength="100"></div><div class="settings-field"><label for="level-ja">日语难度</label><input id="level-ja" value="${esc(state.levels.ja)}" maxlength="100"></div><div class="settings-field full"><label for="daily-goal">每日练习目标 / 单轮词卡上限</label><select id="daily-goal">${[5,10,15,20,30,50].map(n=>`<option value="${n}" ${state.goal===n?'selected':''}>${n} 次</option>`).join('')}</select></div><button type="submit" class="btn secondary full" style="margin-top:20px">保存学习偏好</button></form>
 <div class="section-head"><h2>学习数据</h2></div><section class="card"><label class="row wrap tape-autoplay"><input type="checkbox" id="tape-autoplay" ${state.tapeAutoplay?'checked':''}>复习时自动播放词卡原声</label><div class="row wrap"><button class="btn secondary" data-action="export">${icon('download',17)} 导出学习备份</button>${hasNativeTapeMedia()&&TapeCards.mediaRefs(state).length?'<button class="small-link" data-action="export-json">仅导出 JSON</button>':''}<button class="btn ghost" data-action="import">导入备份</button>${phase6Available()?'<button class="btn secondary" data-phase6="cloud">多端同步</button>':''}<button class="btn ghost" data-action="undo-learning-restore" hidden>撤销上次导入</button></div><p class="sub" style="margin-top:13px">备份包含学习、饮食和个人听力字幕、收藏与进度。请保留原音频文件。</p></section><p class="sub" style="text-align:center;margin-top:25px"><span lang="ja">放課後テープ</span><br>${STUDY_RESOURCES_PREVIEW.library.englishUnique.toLocaleString()} 英语词 · ${STUDY_RESOURCES_PREVIEW.library.japaneseUnique.toLocaleString()} 日语词<br>${STUDY_RESOURCES_PREVIEW.library.sentencePairs.toLocaleString()} 组英日例句 · ${STUDY_RESOURCES_PREVIEW.library.grammarPoints} 语法点<br><button class="small-link" data-action="credits">素材来源与许可</button></p></div>`+sourceHubMarkup(`${speechSettings()}<div class="section-head"><h2>我的 AI 服务</h2><button data-action="provider-add">${icon('plus',17)} 添加服务</button></div><p class="sub">支持 OpenAI 兼容接口。</p><div class="providers">${settings.providers.length?settings.providers.map(p=>`<div class="provider ${p.id===settings.active?'selected':''}"><div class="row between"><strong>${esc(p.name)}</strong>${p.id===settings.active?'<span class="pill done">使用中</span>':''}</div><p>${esc(p.model)}</p><p>${esc(p.url)}</p><div class="row wrap"><button class="btn secondary" data-action="provider-use" data-value="${esc(p.id)}">${p.id===settings.active?'已选中':'切换使用'}</button><button class="btn ghost" data-action="provider-test" data-value="${esc(p.id)}">测试连接</button><button class="small-link" data-action="provider-edit" data-value="${esc(p.id)}">编辑</button></div></div>`).join(''):'<section class="card empty"><h3>连接你自己的 AI</h3><button class="btn" data-action="provider-add">添加第一家服务</button></section>'}</div><p id="connection-status" class="status"></p>
 <p class="notice">AI 对话和生成词卡会发送内容至所选服务，可能计费。API 密钥加密保存在本机。</p>
 `);
 bindSourceHub(previousTab);
 if(accountPreview)$('#open-account-preview').onclick=openAccountPreview;
 if(cloudAccount)$('#open-cloud-account').onclick=openCloudAccount;
 paintAppUpdate();
 syncChineseSwitch();
 $('#tape-autoplay').onchange=event=>{
  if(!updateLearning({tapeAutoplay:event.target.checked}))event.target.checked=state.tapeAutoplay;
 };
 showLearningRecoveryButton($('[data-action="undo-learning-restore"]'));
 bindSpeechSettings();
 bindStudyFontSettings();
 previewCurrentTheme();
 updateCoverSettings();
 $('#theme-mode').onchange=e=>{state.theme=e.target.value;applyAppearance();save();};
 $('#tape-theme').onchange=e=>{
  const previous=state.tapeTheme;
  state.tapeTheme=e.target.value;
  if(!save()){
    state.tapeTheme=previous;
    e.target.value=previous||'studio';
  }
  applyAppearance();
  previewCurrentTheme();
  updateCoverSettings();
 };
 $('#glass-preview').onclick=openGlassSettings;
 $('#lyric-options').oninput=()=>{
   const prefs={size:Number($('#lyric-size').value),gap:Number($('#lyric-gap').value),translation:$('#lyric-translation').checked};
   localStorage.setItem('kotobloom.lyrics',JSON.stringify(prefs));
   $('#lyric-options').style.setProperty('--sample-size',prefs.size+'px');
   $('#lyric-options').style.setProperty('--sample-gap',prefs.gap+'px');
   $('#lyric-sample small').hidden=!prefs.translation||!state.showChinese;
   syncPlayerStyle();
 };
 $('#appearance-mode').onchange=e=>{state.appearance=e.target.value;applyAppearance();save();};
 $('#prefs-form').onsubmit=e=>{e.preventDefault();state.levels.en=$('#level-en').value.trim()||'CET-4 / B1';state.levels.ja=$('#level-ja').value.trim()||'JLPT N2';state.goal=Number($('#daily-goal').value);save();toast('学习偏好已保存。');};
}
function providerDialog(id){const p=settings.providers.find(p=>p.id===id)||{id:'provider-'+Date.now(),name:'',url:'',model:'',key:''};dialog(`<h2>${id?'编辑':'添加'} API 服务</h2><p class="sub">使用提供商的 OpenAI 兼容接口信息。</p><form id="provider-form"><label for="p-name">服务名称</label><input id="p-name" required maxlength="60" placeholder="例如：主力模型 / 备用服务" value="${esc(p.name)}"><label for="p-url">HTTPS API 地址</label><input id="p-url" type="url" required placeholder="https://你的服务地址/v1" value="${esc(p.url)}" autocapitalize="off" spellcheck="false"><label for="p-model">模型名</label><input id="p-model" required maxlength="200" placeholder="提供商指定的模型 ID" value="${esc(p.model)}" autocapitalize="off" spellcheck="false"><label for="p-key">API 密钥</label><input id="p-key" type="password" required maxlength="4000" value="${esc(p.key)}" autocomplete="off" autocapitalize="off" spellcheck="false"><p class="sub" style="margin-top:12px">密钥仅保存在本机；不会在连接测试结果中显示。</p><div class="actions"><button type="button" class="btn ghost" data-action="close">取消</button><button type="submit" class="btn">保存</button></div>${id?`<button type="button" class="small-link" style="color:var(--red);margin-top:15px" data-action="provider-delete" data-value="${esc(id)}">删除此服务与密钥</button>`:''}</form>`);
 $('#provider-form').onsubmit=e=>{e.preventDefault();let u;try{u=new URL($('#p-url').value.trim());if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error();}catch(e){return toast('请填写不含查询参数的 HTTPS 地址。');}const next={id:p.id,name:$('#p-name').value.trim(),url:u.href.replace(/\/$/,''),model:$('#p-model').value.trim(),key:$('#p-key').value.trim()};if(!next.name||!next.model||!next.key)return toast('请完整填写配置。');const previous=JSON.parse(JSON.stringify(settings));settings.providers=settings.providers.filter(x=>x.id!==p.id).concat(next);if(!settings.active)settings.active=p.id;if(!saveSettings()){settings=previous;return;}closeDialog();renderSettings();toast(native?'服务配置已加密保存。':'预览配置仅保存在本次页面会话中。');};
}

function openGlassSettings(){
 const glass=window.LiquidGlass;
 dialog(`<h2>调节液态玻璃</h2>
 <iframe id="glass-editor" title="液态玻璃参数" src="glass-lab.html${document.body.dataset.theme==='dark'?'?dark':''}#editor"></iframe>
 <div class="glass-save"><button class="btn ghost" id="glass-reset">恢复默认</button>
 <button class="btn" id="glass-apply" disabled>应用并保存</button></div>
 <p class="sub">`+(document.body.classList.contains('reduce-transparency')?'当前为实色，切换到透明模式后生效。':'拖动上方预览观察折射。保存后应用到导航栏和悬浮播放器。')+'</p>');
 const frame=$('#glass-editor'),save=$('#glass-apply');
 frame.onload=()=>{
   if(!frame.isConnected||!frame.contentDocument)return;
   const palette=getComputedStyle(document.body);
   const preview=frame.contentDocument.documentElement;
   for(const key of ['--ink','--muted','--accent','--accent-soft','--line-strong','--scene-paper','--scene-glass','--scene-highlight']){
     preview.style.setProperty(key,palette.getPropertyValue(key));
   }
   const inputs=[...frame.contentDocument.querySelectorAll('#optics input')];
   if(inputs.length!==Object.keys(glass.ranges).length)return;
   if(!state.showChinese){
     const names=state.lang==='ja'?['屈折','色分散','ぼかし','屈折の幅','縁の幅','縁の不透明度','変形']:['Refraction','Dispersion','Blur','Band width','Rim width','Rim opacity','Deformation'];
     inputs.forEach((el,i)=>el.parentNode.firstChild.textContent=names[i]);
   }
   const name=el=>el.id.replace(/-([a-z])/g,(_,c)=>c.toUpperCase());
   function fill(params){
     for(const el of inputs){
       el.value=params[name(el)];
       el.dispatchEvent(new Event('input'));
     }
   }
   fill(glass.optics);
   $('#glass-reset').onclick=()=>fill(glass.defaults);
   save.disabled=false;
   save.onclick=()=>{
     if(glass.configure(Object.fromEntries(inputs.map(el=>[name(el),Number(el.value)])))){
       closeDialog();toast('液态玻璃已保存');
     }
   };
 };
}

function lyricPreferences(){
 let stored;
 try{stored=JSON.parse(localStorage.getItem('kotobloom.lyrics'));}catch{}
 return {size:Math.min(25,Math.max(15,Number(stored?.size)||18)),gap:Math.min(34,Math.max(8,Number(stored?.gap)||20)),translation:stored?.translation!==false};
}
function syncPlayerStyle(){
 if(!window.Android?.playerStyle)return;
 const p=lyricPreferences();
 Android.playerStyle(interfaceLang(),p.size,p.gap,p.translation&&state.showChinese);
}
function lyricControls(){
 const p=lyricPreferences();
 return `<div class="section-head"><h2>歌词显示</h2></div>
 <section class="card" id="lyric-options" style="--sample-size:${p.size}px;--sample-gap:${p.gap}px">
 <div id="lyric-sample"><span lang="ja">窓辺の光</span><strong lang="ja">風に揺れる音</strong>
 <small ${p.translation&&state.showChinese?'':'hidden'}>风中摇曳的声音</small></div>
 <label>歌词字号<input type="range" min="15" max="25" id="lyric-size" value="${p.size}"></label>
 <label>歌词间距<input type="range" min="8" max="34" id="lyric-gap" value="${p.gap}"></label>
 <label>显示译文<input type="checkbox" id="lyric-translation" ${p.translation?'checked':''} ${state.showChinese?'':'disabled'}></label>
 </section>`;
}
