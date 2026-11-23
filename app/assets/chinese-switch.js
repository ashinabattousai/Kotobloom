/*
 * From Uiverse.io by Galahhad - https://uiverse.io/Galahhad/silent-robin-40
 * MIT License, Copyright (c) Galahhad (Galahad)
 */
'use strict';

function headerChineseSwitch() {
  return `<label class="zh-bb8-toggle header-chinese-switch">
      <input class="zh-bb8-toggle__checkbox" id="show-chinese" type="checkbox" role="switch" aria-label="显示中文">
      <span class="zh-bb8-toggle__container" aria-hidden="true">
        <span class="zh-bb8-toggle__scenery">
          <span class="zh-bb8-toggle__star"></span>
          <span class="zh-bb8-toggle__star"></span>
          <span class="zh-bb8-toggle__star"></span>
          <span class="zh-bb8-toggle__star"></span>
          <span class="zh-bb8-toggle__star"></span>
          <span class="zh-bb8-toggle__star"></span>
          <span class="zh-bb8-toggle__star"></span>
          <span class="zh-tatto-1"></span>
          <span class="zh-tatto-2"></span>
          <span class="zh-gomrassen"></span>
          <span class="zh-hermes"></span>
          <span class="zh-chenini"></span>
          <span class="zh-bb8-toggle__cloud"></span>
          <span class="zh-bb8-toggle__cloud"></span>
          <span class="zh-bb8-toggle__cloud"></span>
        </span>
        <span class="zh-bb8">
          <span class="zh-bb8__head-container">
            <span class="zh-bb8__antenna"></span>
            <span class="zh-bb8__antenna"></span>
            <span class="zh-bb8__head"></span>
          </span>
          <span class="zh-bb8__body"></span>
        </span>
        <span class="zh-artificial__hidden">
          <span class="zh-bb8__shadow"></span>
        </span>
      </span>
    <span class="chinese-switch-label" aria-hidden="true">中文</span></label>`;
}

function syncChineseSwitch() {
  document.body.dataset.showChinese=String(state.showChinese);
  const toggle=$('#show-chinese');
  if(toggle)toggle.checked=state.showChinese;
}

document.addEventListener('change',event=>{
  if(event.target.id!=='show-chinese')return;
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
  render();
});
