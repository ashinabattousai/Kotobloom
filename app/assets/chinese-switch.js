/*
 * From Uiverse.io by Galahhad - https://uiverse.io/Galahhad/silent-robin-40
 * MIT License, Copyright (c) Galahhad (Galahad)
 */
'use strict';

function headerChineseSwitch(id='show-chinese') {
  return `<label class="zh-bb8-toggle header-chinese-switch">
      <input class="zh-bb8-toggle__checkbox" id="${id}" data-chinese-switch type="checkbox" role="switch" ${state.showChinese?'checked':''} aria-label="显示中文">
      <span class="zh-bb8-toggle__container" aria-hidden="true">
        <span class="chinese-switch-orbit"></span>
        <span class="zh-bb8"><span class="zh-bb8__body"><b class="chinese-stamp" data-user-copy>中</b><b class="chinese-language" data-user-copy>EN</b></span></span>
      </span>
    <span class="chinese-switch-label" aria-hidden="true">中文</span></label>`;
}

function syncChineseSwitch() {
  document.body.dataset.showChinese=String(state.showChinese);
  for(const toggle of document.querySelectorAll('[data-chinese-switch]')){
    toggle.checked=state.showChinese;
    toggle.parentElement.querySelector('.chinese-language').textContent=state.lang==='ja'?'あ':'EN';
  }
}

document.addEventListener('change',event=>{
  if(!event.target.matches('[data-chinese-switch]'))return;
  if(!updateLearning({showChinese:event.target.checked})){
    syncChineseSwitch();
    return;
  }
  if(!state.showChinese&&!pairMode())readerTranslation=false;
  const session=typingSession;
  if(session){
    for(const item of session.items){
      if(item.promptSource&&(item.meaningLanguage||'zh')==='zh')item.meaning=state.showChinese?item.promptSource.zh:item.promptSource.alternate;
    }
  }
  const id=event.target.id;
  render();
  $('#'+id)?.focus({preventScroll:true});
});
