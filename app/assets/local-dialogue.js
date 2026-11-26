
'use strict';

let localDialogueSelected = false;
let selectedLocalLesson = '';
let localDialoguePack = '';
const localDialogueDrafts = new Map();

function usingLocalDialogue() {
  return localDialogueSelected || !provider();
}

function localDialogueLessons() {
  if(localDialoguePack)return packLessons.filter(lesson=>lesson.packId===localDialoguePack);
  const language = pairMode()?null:state.lang;
  return packLessons.filter(lesson=>!language || lesson.lang===language);
}

function currentLocalLesson() {
  const lessons = localDialogueLessons();
  return lessons.find(lesson=>lesson.id===selectedLocalLesson) || lessons[0];
}

function localDialogueAttempt(lesson) {
  if (!localDialogueDrafts.has(lesson.id)) localDialogueDrafts.set(lesson.id,{draft:'',revealed:false,finished:false});
  return localDialogueDrafts.get(lesson.id);
}

function renderLocalDialogue() {
  const lesson = currentLocalLesson();
  const attempt = localDialogueAttempt(lesson);
  const [opening,reply] = lesson.turns;
  const options = practicePacks.map(pack=>{
    const lessons = localDialogueLessons().filter(item=>item.packId===pack.id);
    return lessons.length?`<optgroup label="${esc(pack.title)}">${lessons.map(item=>`<option value="${item.id}" ${item.id===lesson.id?'selected':''}>${esc(item.title)}</option>`).join('')}</optgroup>`:'';
  }).join('');
  $('#main').innerHTML = `<div class="local-dialogue-header">${titleWithCaption(localDialoguePack==='daily-ja'?'放学闲聊':'情景对话','トーク')}
    ${localDialoguePack?'<button class="small-link" data-action="local-all">全部场景</button>':provider()?'<button class="small-link" data-action="chat-online">切换到 AI 对话</button>':'<button class="small-link" data-action="nav" data-value="settings">设置 AI 服务</button>'}</div>
    <section class="local-dialogue" aria-label="预设场景练习">
      <div class="local-scene"><label for="local-dialogue-lesson">对话场景</label>
        <select id="local-dialogue-lesson">${options}</select>
        <p class="sub">预设对话 · ${lesson.lang==='ja'?'日语':'英语'}</p>
      </div>
      <div class="local-dialogue-stage">
        <div class="local-cue"><h2>${esc(opening.role)}想说</h2><p lang="${state.showChinese?'zh-CN':lesson.lang}">${esc(state.showChinese?opening.translation:(state.lang==='en'&&opening.equivalent?opening.equivalent:opening.text))}</p></div>
        ${attempt.revealed?`<div class="local-dialogue-exchange">
          <div class="local-line"><h3 tabindex="-1">你的表达</h3><p lang="${lesson.lang}">${esc(attempt.draft)}</p></div>
          <div class="local-line"><h3>参考表达</h3><p lang="${lesson.lang}">${esc(opening.text)}</p>
            <button class="small-link" data-action="local-listen" data-value="0">${icon('sound',17)} 听参考</button></div>
          <div class="local-line local-reply"><h3>${esc(reply.role)}接着说</h3><p lang="${lesson.lang}">${esc(reply.text)}</p>
            <p class="sub" data-chinese-hint>${esc(reply.translation)}</p>
            <button class="small-link" data-action="local-listen" data-value="1">${icon('sound',17)} 听回应</button>
          </div></div>
          <div class="local-dialogue-actions row wrap">
            ${attempt.finished?'<button class="btn" data-action="local-next">换一个场景</button><button class="small-link" data-action="local-edit">再练这段</button>':'<button class="btn" data-action="local-complete">这段练完了</button><button class="small-link" data-action="local-edit">修改我的表达</button>'}
          </div>`
        :`<form id="local-dialogue-form"><label for="local-dialogue-input">用${lesson.lang==='ja'?'日语':'英语'}说一句</label>
          <textarea id="local-dialogue-input" lang="${lesson.lang}" maxlength="4000" rows="3">${esc(attempt.draft)}</textarea>
          <div class="local-dialogue-actions row wrap">
            <button class="btn" type="submit">看对话怎么接 ${icon('arrow',17)}</button>
            ${native?'<button class="icon-btn" type="button" data-action="local-record" aria-label="语音输入">'+icon('mic',20)+'</button>':''}
          </div>
          ${native?'<p class="sub">语音识别由系统负责，可能需要联网。文字练习可离线使用。</p>':''}
        </form>`}
      </div>
    </section>`;
  $('#local-dialogue-lesson').onchange = event=>{
    stopAudio();
    selectedLocalLesson=event.target.value;
    renderLocalDialogue();
  };
  const input = $('#local-dialogue-input');
  if (input) {
    input.oninput = ()=>{attempt.draft=input.value;};
    $('#local-dialogue-form').onsubmit = event=>{
      event.preventDefault();
      if (!attempt.draft.trim()) return toast('先写一句或用语音输入。');
      attempt.revealed=true;
      renderLocalDialogue();
      $('.local-dialogue-exchange h3')?.focus({preventScroll:true});
    };
  }
}

function acceptLocalRecognition(target,text) {
  const lesson = currentLocalLesson();
  const input = $('#local-dialogue-input');
  if (route!=='chat' || !usingLocalDialogue() || target!=='local-chat:'+lesson.id || !input) {
    return toast('识别已结束，当前对话已切换。');
  }
  input.value=String(text).slice(0,4000);
  input.dispatchEvent(new Event('input'));
  input.focus({preventScroll:true});
  toast('识别完成，可以编辑文字。');
}

document.addEventListener('click',event=>{
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled || route!=='chat') return;
  const action=button.dataset.action;
  if (action==='chat-local' || action==='chat-online') {
    stopAudio();
    localDialogueSelected=action==='chat-local';
    renderChat();
    return;
  }
  if (!action.startsWith('local-') || !usingLocalDialogue()) return;
  if(action==='local-all'){
    localDialoguePack='';
    stopAudio();
    return renderLocalDialogue();
  }
  const lesson=currentLocalLesson();
  const attempt=localDialogueAttempt(lesson);
  if (action==='local-listen') {
    const turn=lesson.turns[Number(button.dataset.value)];
    if(turn)playStudyAudio(turn.text,lesson.lang,state.playbackSpeed,null,null,true);
    return;
  }
  if (action==='local-record' && native) {
    stopAudio();
    Android.listen(lesson.lang==='ja'?'ja-JP':'en-US','local-chat:'+lesson.id);
    return;
  }
  if (action==='local-complete' && attempt.revealed && !attempt.finished) {
    attempt.finished=true;
    const id='local-chat-'+lesson.id;
    if(!state.completed[id]) {
      state.completed[id]=true;
      activity();
    }
  }
  if(action==='local-edit') {
    if(attempt.finished) attempt.draft='';
    attempt.revealed=attempt.finished=false;
  }
  if(action==='local-next') {
    const lessons=localDialogueLessons();
    const samePack=lessons.filter(item=>item.packId===lesson.packId);
    selectedLocalLesson=samePack[(samePack.indexOf(lesson)+1)%samePack.length].id;
  }
  stopAudio();
  renderLocalDialogue();
  if(action==='local-edit')$('#local-dialogue-input')?.focus({preventScroll:true});
});
