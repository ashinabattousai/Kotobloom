
'use strict';

function onlineSpeechSupportsLanguage(speech,lang){
  return lang==='en'||!!speech?.japaneseVoice?.trim()||/^gpt-4o-mini-tts(?:-[0-9]{4}-[0-9]{2}-[0-9]{2})?$/.test(speech?.model||'');
}

function speechSettings() {
  const saved = settings.speech || {mode:'system',model:'tts-1',voice:'alloy'};
  const providerName = settings.providers.find(service=>service.id===saved.provider)?.name;
  return `<div class="section-head"><h2>语音</h2></div><section class="card speech-settings">
    <div class="speech-basics">
      <div><label for="speech-mode">朗读方式</label><select id="speech-mode">
        <option value="system" ${saved.mode!=='api'?'selected':''}>系统朗读</option>
        <option value="api" ${saved.mode==='api'?'selected':''}>在线语音 API</option>
      </select></div>
      <div><label for="speech-shadow-language">默认跟读语言</label><select id="speech-shadow-language">
        <option value="en" ${state.shadowLang==='en'?'selected':''}>英语</option>
        <option value="ja" ${state.shadowLang==='ja'?'selected':''}>日语</option>
      </select></div>
      <div><label for="speech-speed">语速</label><select id="speech-speed">
        ${[.8,1,1.2].map(speed=>`<option value="${speed}" ${state.playbackSpeed===speed?'selected':''}>${speed}×</option>`).join('')}
      </select></div>
    </div>
    <div class="speech-preview">
      <div><h3>试听</h3><p class="sub" id="speech-current">${esc(saved.mode==='api'?(providerName?providerName+' · '+saved.voice:'在线语音待配置'):'系统语音')} · 使用已保存的音源</p></div>
      <div class="row wrap">
        <button class="btn secondary" data-action="preview-speech" data-value="en">${icon('sound',16)} 听英语</button>
        <button class="btn secondary" data-action="preview-speech" data-value="ja">${icon('sound',16)} 听日语</button>
      </div>
    </div>
    <details class="speech-advanced"><summary>语音服务参数</summary>
      <div class="speech-parameters settings-fields">
        <div class="settings-field"><label for="speech-provider">使用哪家服务</label><select id="speech-provider">
          <option value="">请选择</option>${settings.providers.map(service=>`<option value="${esc(service.id)}" ${saved.provider===service.id?'selected':''}>${esc(service.name)}</option>`).join('')}
        </select></div>
        <div class="settings-field"><label for="speech-voice">音色名称</label><input id="speech-voice" value="${esc(saved.voice||'alloy')}"></div>
        <div class="settings-field"><label for="speech-model">语音模型</label><input id="speech-model" value="${esc(saved.model||'tts-1')}"></div>
        <div class="settings-field"><label for="speech-voice-ja">日语音色（选填）</label><input id="speech-voice-ja" value="${esc(saved.japaneseVoice||'')}" placeholder="语音服务提供的日语音色名称"></div>
        <div class="settings-field full"><label for="speech-endpoint">语音 HTTPS 地址（选填）</label><input id="speech-endpoint" value="${esc(saved.endpoint||'')}" placeholder="留空使用服务的 /audio/speech"></div>
      </div>
      <p class="sub">在线语音会发送朗读文字。请填写服务支持的日语音色，或使用支持语言指令的模型。其他在线音源的日语朗读使用系统日语音色。</p>
      <button class="small-link" data-action="clear-speech-cache">清理临时语音</button>
    </details>
    <div class="row wrap speech-actions">
      <button class="btn" data-action="save-speech">保存语音设置</button>
      <button class="small-link" data-action="tts-settings">系统语音包</button>
      ${native?`<button class="small-link" data-action="japanese-voice-data">日语语音包</button>`:''}
    </div>
  </section>`;
}

function bindSpeechSettings() {
  $('#speech-mode').onchange = event=>{
    if (event.target.value==='api') $('.speech-advanced').open=true;
  };
}

function saveSpeechFromForm() {
  const previous = settings.speech;
  const next = {mode:$('#speech-mode').value,provider:$('#speech-provider').value,
    endpoint:$('#speech-endpoint').value.trim(),model:$('#speech-model').value.trim(),voice:$('#speech-voice').value.trim(),japaneseVoice:$('#speech-voice-ja').value.trim()};
  if (next.mode==='api' && (!next.provider||!next.model||!next.voice)) {
    $('.speech-advanced').open=true;
    return toast('请选择语音服务，并填写模型和音色。');
  }
  if (next.endpoint) {
    try {
      const url = new URL(next.endpoint);
      if (url.protocol!=='https:'||url.username||url.password||url.search||url.hash) throw Error();
    } catch {
      if (next.mode==='api') {
        $('.speech-advanced').open=true;
        return toast('请填写有效的 HTTPS 语音接口地址。');
      }
      // A draft API address must not prevent returning to system speech.
      next.endpoint=previous?.endpoint||'';
    }
  }
  settings.speech=next;
  if (!saveSettings()) { settings.speech=previous; return; }
  const oldSpeed=state.playbackSpeed;
  const oldLanguage=state.shadowLang;
  state.playbackSpeed=Number($('#speech-speed').value);
  state.shadowLang=$('#speech-shadow-language').value;
  if(!save()){
    state.playbackSpeed=oldSpeed;
    state.shadowLang=oldLanguage;
    return;
  }
  stopAudio();
  renderSettings();
  $('[data-action="save-speech"]')?.focus({preventScroll:true});
  toast('语音设置已保存。');
}

document.addEventListener('click',event=>{
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled || route!=='settings') return;
  const {action,value} = button.dataset;
  if(action==='save-speech') return saveSpeechFromForm();
  if(action==='japanese-voice-data'){
    stopAudio();
    if(native&&Android.japaneseVoiceData)Android.japaneseVoiceData();
    else if(native)Android.ttsSettings();
  }
  if(action==='clear-speech-cache'){
    stopAudio();
    if(native)Android.clearSpeechCache();
    else toast('浏览器未保存语音文件。');
  }
  if(action==='preview-speech'){
    const lang=value==='ja'?'ja':'en';
    if(settings.speech?.mode==='api'&&onlineSpeechSupportsLanguage(settings.speech,lang)&&!settings.providers.some(service=>service.id===settings.speech.provider)){
      $('.speech-advanced').open=true;
      return toast('请先选择并保存语音服务。');
    }
    playStudyAudio(lang==='ja'?'最新版の資料を確認しました。':'I checked the latest version.',lang,Number($('#speech-speed').value));
  }
});
