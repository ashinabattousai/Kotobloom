
'use strict';

let lessonId = null;
let lessonLine = 0;
let lessonReturn = '';
let lessonMode = 'listen';
let showTranscript = false;
let showTranslation = false;
let answer = null;
let repeatLessonLine = false;
const lessonDrafts = new Map();
let lessonPack = 'classic';
let lessonHubFromLibrary = false;
let lessonFeature = 'all';
let lessonAudioFilter = 'all';

function lessonLines(lesson) {
  if (lesson.turns) return lesson.turns.map(turn=>turn.text);
  return lesson.text.match(/[^。！？.!?]+(?:[。！？.!?]+|$)/gu)?.map(line => line.trim()).filter(Boolean) || [lesson.text];
}

function recentLesson() {
  const last = state.lastStudy;
  return last?.kind === 'lesson' ? LESSONS.find(lesson => lesson.id === last.id) : null;
}

function preferredLessons() {
  const lang = pairMode() ? (state.pairDirection === 'ja-en' ? 'en' : 'ja') : state.lang;
  return [...LESSONS.filter(lesson => lesson.lang === lang), ...LESSONS.filter(lesson => lesson.lang !== lang)];
}

function rememberLesson(lesson) {
  recentTyping = false;
  state.lastStudy = {kind:'lesson', id:lesson.id, title:lesson.title, line:lessonLine, mode:lessonMode};
  rememberLibraryItem('lesson',lesson.id,{line:lessonLine,mode:lessonMode});
  save();
}

function openLesson(id, resume = false, sourceLine = null) {
  const lesson = LESSONS.find(item => item.id === id);
  if (!lesson) return;
  const last = resume ? (recentLesson()?.id === id ? state.lastStudy :
    library().recent?.find(item=>item.kind==='lesson'&&item.id===id)) : null;
  lessonReturn = ['words','skill-review'].includes(route) ? route : '';
  lessonId = id;
  lessonPack = lesson.packId || 'classic';
  lessonLine = Math.min(sourceLine ?? last?.line ?? 0, lessonLines(lesson).length - 1);
  lessonMode = sourceLine !== null || last?.mode === 'shadow' ? 'shadow' : 'listen';
  showTranscript = showTranslation = false;
  repeatLessonLine = false;
  answer = null;
  rememberLesson(lesson);
  nav('listen');
}

function closeLesson() {
  const back = lessonReturn || 'listen';
  lessonReturn = '';
  lessonId = null;
  nav(back);
}

function openListeningPack(pack, fromLibrary = false) {
  lessonPack = pack;
  lessonFeature = lessonAudioFilter = 'all';
  lessonId = null;
  lessonReturn = '';
  lessonHubFromLibrary = fromLibrary;
  nav('listen');
}

function renderListeningHub() {
  const last = recentLesson();
  const packs = [...practicePacks,{id:'classic',title:'短篇听力'}];
  $('#main').innerHTML = `${lessonHubFromLibrary?'<button class="small-link" data-action="nav" data-value="words">返回资料库</button>':''}${titleWithCaption("练习","トレーニング")}
    <div class="practice-hub">
      <section class="practice-hub-tools" aria-label="专项练习">
        ${last ? `<button class="btn hub-resume" data-action="resume-lesson">${icon('play',20)} <span><strong>${state.lastStudy.mode==='shadow'?'继续跟读':'继续听力'}</strong><small>${esc(last.title)}</small></span>${icon('arrow',17)}</button>` : ''}
        <div class="practice-links hub-links">
          <button class="study-shortcut" data-action="nav" data-value="typing">${icon('book',19)}<strong>拼写和翻译</strong></button>
          <button class="study-shortcut" data-action="today-reading">${icon('lines',19)}<strong>长句精读</strong></button>
          <button class="study-shortcut" data-action="nav" data-value="skill-review">${icon('check',19)}<strong>听读说复习</strong></button>
          <button class="study-shortcut" data-action="nav" data-value="accent">${icon('wave',19)}<strong>日语声调</strong></button>
          <button class="study-shortcut hub-personal" data-action="nav" data-value="personal-listening">${icon('headphones',19)}<strong>我的听力材料</strong>${icon('arrow',17)}</button>
        </div>
      </section>
      <section class="practice-hub-lessons" aria-label="听力与跟读">
    <div class="section-head"><h2>听力与跟读</h2><button class="small-link" data-action="library-tab" data-value="sentences">更多例句 ${icon('arrow',16)}</button></div>
    <div class="practice-packs" role="group" aria-label="资料包">
      ${packs.map(pack=>`<button data-action="lesson-pack" data-value="${pack.id}" aria-pressed="${lessonPack===pack.id}">
        <strong>${esc(pack.title)}</strong>${pack.description?`<small>${esc(pack.description)}</small>`:''}
      </button>`).join('')}
    </div>
    <p class="pack-summary sub"></p>
    <div class="lesson-filters">
      <div><label for="lesson-audio-filter">音源</label><select id="lesson-audio-filter">
        ${lessonFilterOptions(lessonAudioFilter,[['all','全部音源'],['offline','内置合成音频'],['tts','按需朗读']])}
      </select></div>
      <div><label for="lesson-feature-filter">学习辅助</label><select id="lesson-feature-filter">
        ${lessonFilterOptions(lessonFeature,[['all','全部材料'],['reading','有重点读音'],['translation','有逐句中文'],['equivalent','有日语对应表达']])}
      </select></div>
    </div>
    <div id="lesson-results"></div>
      </section>
    </div>`;
  $('#lesson-audio-filter').onchange = event=>{lessonAudioFilter=event.target.value;renderLessonResults();};
  $('#lesson-feature-filter').onchange = event=>{lessonFeature=event.target.value;renderLessonResults();};
  renderLessonResults();
}

function lessonFilterOptions(selected, options) {
  return options.map(([id,label])=>`<option value="${id}" ${id===selected?'selected':''}>${label}</option>`).join('');
}
function renderLessonResults() {
  const summary=$('.practice-hub .pack-summary');
  if(summary)summary.textContent=$('.practice-packs [aria-pressed=true] small')?.textContent||'';
  const result = preferredLessons().filter(lesson=>{
    if ((lesson.packId||'classic')!==lessonPack) return false;
    if (lessonAudioFilter!=='all' && lessonAudioFilter!==(hasBundledAudio(lesson)?'offline':'tts')) return false;
    if (lessonFeature==='reading') return !!lesson.reading;
    if (lessonFeature==='translation') return lesson.turns?.every(turn=>!!turn.translation);
    if (lessonFeature==='equivalent') return lesson.turns?.every(turn=>!!turn.equivalent);
    return true;
  });
  const status = result.length ? `${result.length} 段材料` : '没有符合条件的材料';
  $('#lesson-results').innerHTML = `<p class="sub lesson-result-count" role="status">${status}</p>${result.map(lesson=>`<button class="lesson-entry" data-action="lesson" data-value="${lesson.id}">
    <span class="pill">${lesson.lang==='en'?'英语':'日语'}</span>
    <span><strong>${esc(lesson.title)}</strong><small>${lessonLines(lesson).length} ${lesson.turns?'轮':'句'} · ${hasBundledAudio(lesson)?'内置合成音频':'按需朗读'}${lesson.reading?' · 有重点读音':''}${state.completed[lesson.id]?' · 理解题已完成':''}</small></span>${icon('arrow',17)}
  </button>`).join('')}${result.length?'':'<button class="small-link" data-action="reset-lesson-filters">清除筛选</button>'}`;
}

function currentLessonDraftKey() {
  return lessonMode === 'shadow' ? lessonId + ':' + lessonLine : lessonId;
}

function renderListen() {
  const lesson = LESSONS.find(item => item.id === lessonId);
  if (!lesson) return renderListeningHub();
  const lines = lessonLines(lesson);
  $('#main').innerHTML = `<div class="lesson-header">
      <button class="icon-btn" data-action="lessons" aria-label="${lessonReturn?'返回复习或收藏':'返回练习'}">${icon('back',20)}</button>
      <div><h1 class="page-title lesson-title">${esc(lesson.title)}</h1>
        <p class="sub lesson-meta">${lesson.lang==='ja'?'日语':'英语'} · ${esc(lesson.tag)}</p></div>
    </div>
    <div class="lesson-modes" role="group" aria-label="练习方式">
      <button class="btn ${lessonMode==='listen'?'':'secondary'}" data-action="lesson-mode" data-value="listen" aria-pressed="${lessonMode==='listen'}">听整段</button>
      <button class="btn ${lessonMode==='shadow'?'':'secondary'}" data-action="lesson-mode" data-value="shadow" aria-pressed="${lessonMode==='shadow'}">逐句跟读</button>
    </div>
    ${lessonMode==='shadow' ? renderLinePractice(lesson,lines) : renderWholeLesson(lesson)}`;
  const draft = $('#shadow-text');
  if (draft) draft.oninput = () => lessonDrafts.set(currentLessonDraftKey(), draft.value);
  updateAudioStatus(audioMessage);
}

function renderWholeLesson(lesson) {
  return `<section class="card lesson-body">
      <div class="row wrap"><button class="btn" data-action="play-lesson">${icon('play',18)} 播放整段</button><button class="btn secondary" data-action="slow-lesson">0.8× 慢速</button><button class="icon-btn" data-action="stop" aria-label="停止朗读">${icon('stop',16)}</button></div>
      <div class="row wrap lesson-tools"><button class="small-link" data-action="transcript">${showTranscript?'隐藏':'显示'}原文</button><button class="small-link" data-action="translation" data-chinese-hint>${showTranslation?'隐藏':'显示'}翻译</button></div>
      <p class="sub lesson-source">${hasBundledAudio(lesson)?'内置合成音频 · 可离线播放':'按所选语音服务朗读'}</p>
      ${lesson.turns ? renderPackTranscript(lesson) : `${showTranscript?`<p class="lesson-text" lang="${lesson.lang}">${esc(lesson.text)}</p>`:''}
      ${showTranslation?`<p class="translation-block">${esc(lesson.translation)}</p>`:''}`}
    </section>
    ${lesson.turns ? renderPackPrompt(lesson) : `<section class="card lesson-body"><h2>${esc(lesson.question)}</h2>
      ${lesson.options.map((option,i)=>`<button class="choice ${answer===i?(i===lesson.answer?'selected':'wrong'):''}" data-action="answer" data-value="${i}">${String.fromCharCode(65+i)}. ${esc(option)}</button>`).join('')}
      ${answer!==null?`<div class="feedback">${answer===lesson.answer?'回答正确。':`答案是 ${String.fromCharCode(65+lesson.answer)}，可以再听一遍。`}<br>${esc(lesson.note)}</div>`:''}
    </section>`}`;
}

function renderPackTranscript(lesson) {
  if (!showTranscript && !showTranslation) return '';
  return `<div class="pack-transcript">${lesson.turns.map(turn=>`<div>
    <span class="sub">${esc(turn.role)}</span>
    ${showTranscript?`<p lang="${lesson.lang}">${esc(turn.text)}</p>`:''}
    ${showTranslation?`<p lang="zh-CN" data-chinese-hint>${esc(turn.translation)}</p>${turn.equivalent?`<p class="sub">日语表达</p><p lang="ja">${esc(turn.equivalent)}</p>`:''}`:''}
  </div>`).join('')}</div>`;
}

function renderPackPrompt(lesson) {
  return `<section class="card lesson-body pack-prompt">
    <h2>${esc(lesson.prompt)}</h2>
    <details><summary>核对我的理解</summary><p>${esc(lesson.modelAnswer)}</p></details>
    <div class="pack-expression"><strong lang="${lesson.lang}">${esc(lesson.expression)}</strong>
      ${lesson.reading?`<p class="sub" lang="ja">${esc(lesson.reading)}</p>`:''}<p>${esc(lesson.note)}</p>
    </div>
  </section>`;
}
function renderTurnNotes(turn) {
  return turn?`<details class="pack-turn-notes"><summary>中文对照${turn.equivalent?'与日语表达':''}</summary>
    <p lang="zh-CN" data-chinese-hint>${esc(turn.translation)}</p>${turn.equivalent?`<p class="sub">日语表达</p><p lang="ja">${esc(turn.equivalent)}</p>`:''}
  </details>`:'';
}

function renderLinePractice(lesson, lines) {
  const turn = lesson.turns?.[lessonLine];
  return `<div class="shadow-layout">
    <section class="card shadow-stage" aria-label="当前练习句">
      <div class="shadow-step"><span>第 ${lessonLine+1} / ${lines.length} ${turn?'轮':'句'}${turn?' · '+esc(turn.role):''}</span><span>${settings.speech?.mode==='api'?'在线朗读':'系统朗读'}</span></div>
      <p class="shadow-current" lang="${lesson.lang}">${esc(lines[lessonLine])}</p>
      <div class="row wrap shadow-controls">
        <button class="btn" data-action="play-lesson-line">${icon('play',18)} 听示范</button>
        <button class="btn secondary" data-action="lesson-repeat" aria-pressed="${repeatLessonLine}">${repeatLessonLine?'循环已开':'循环此句'}</button>
        <button class="icon-btn" data-action="stop" aria-label="停止朗读">${icon('stop',16)}</button>
      </div>
      <div class="shadow-pager">
        <button class="small-link" data-action="lesson-line" data-value="${lessonLine-1}" ${lessonLine===0?'disabled':''}>${icon('back',16)} 上一句</button>
        <button class="small-link" data-action="lesson-line" data-value="${lessonLine+1}" ${lessonLine===lines.length-1?'disabled':''}>下一句 ${icon('arrow',16)}</button>
      </div>
      ${renderLessonRecording()}
      ${renderTurnNotes(turn)}
      <div class="sentence-save-row">${lessonSentenceSaveButton(lessonSentenceId(lesson.id,lessonLine))}</div>
      <details class="shadow-transcript">
        <summary>用语音识别检查漏词</summary>
        <textarea id="shadow-text" aria-label="跟读识别文本" maxlength="4000" lang="${lesson.lang}" placeholder="可以语音输入，也可以直接写">${esc(lessonDrafts.get(currentLessonDraftKey())||'')}</textarea>
        <div class="row wrap"><button class="btn secondary" data-action="record-shadow">${icon('mic',18)} 语音识别</button><button class="small-link" data-action="compare">对照文本</button></div>
        <p id="shadow-result" role="status"></p>
      </details>
    </section>
    <section class="shadow-list" aria-label="课文句单"><h2>${lesson.turns?'对话':'句单'}</h2>
      ${lines.map((line,i)=>`<button data-action="lesson-line" data-value="${i}" ${i===lessonLine?'aria-current="step"':''}><span>${i+1}</span><span>${lesson.turns?`<small class="sub lesson-speaker">${esc(lesson.turns[i].role)}</small>`:''}<span lang="${lesson.lang}">${esc(line)}</span></span></button>`).join('')}
    </section>
  </div>`;
}

function playLessonLine(lesson, countPractice = true) {
  const line = lessonLine;
  const track = {lessonId:lesson.id,line,speed:state.playbackSpeed,countPractice};
  playStudyAudio(lessonLines(lesson)[line],lesson.lang,track.speed,()=>{
    const finished = lessonPlayback;
    if (repeatLessonLine && finished?.line===line) requestAnimationFrame(()=>{
      if (repeatLessonLine && lessonPlayback===finished && lessonId===lesson.id && lessonLine===line) playLessonLine(lesson, false);
    });
  },track);
}

document.addEventListener('click', e => {
  const button = e.target.closest('[data-action]');
  if (!button || button.disabled) return;
  const {action,value} = button.dataset;
  if (action === 'lesson') return openLesson(value);
  if (action === 'practice-materials') return openListeningPack('work-ja',true);
  if (action === 'lesson-pack') {
    lessonPack = value;
    document.querySelectorAll('[data-action=lesson-pack]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
    return renderLessonResults();
  }
  if (action === 'reset-lesson-filters') {
    lessonFeature = lessonAudioFilter = 'all';
    $('#lesson-audio-filter').value = $('#lesson-feature-filter').value = 'all';
    $('#lesson-audio-filter').dispatchEvent(new Event('change',{bubbles:true}));
    $('#lesson-feature-filter').dispatchEvent(new Event('change',{bubbles:true}));
    ($('#lesson-audio-filter + .choice-trigger')||$('#lesson-audio-filter'))?.focus({preventScroll:true});
    return;
  }
  if (action === 'resume-lesson' && recentLesson()) return openLesson(recentLesson().id,true);
  if (route !== 'listen' || !lessonId) return;
  const lesson = LESSONS.find(item => item.id === lessonId);
  if (!lesson) return;
  if (action === 'lessons') return closeLesson();
  if (action === 'lesson-mode') {
    leaveLessonRecording();
    stopAudio();
    repeatLessonLine = false;
    lessonMode = value === 'shadow' ? 'shadow' : 'listen';
    rememberLesson(lesson);
    renderListen();
  }
  if (action === 'lesson-line') {
    const index = Number(value);
    if (!Number.isInteger(index) || index < 0 || index >= lessonLines(lesson).length || index === lessonLine) return;
    leaveLessonRecording();
    stopAudio();
    lessonLine = index;
    rememberLesson(lesson);
    renderListen();
    const selected = $('.shadow-list button[aria-current]');
    const target = button.closest('.shadow-list') ? selected : $('.shadow-current');
    if (target) {
      if (!button.closest('.shadow-list')) target.tabIndex = -1;
      target.focus({preventScroll:true});
      target.scrollIntoView({block:'nearest'});
    }
  }
  if (action === 'lesson-repeat') {
    repeatLessonLine = !repeatLessonLine;
    button.setAttribute('aria-pressed',String(repeatLessonLine));
    button.textContent = repeatLessonLine ? '循环已开' : '循环此句';
  }
  if (action === 'play-lesson-line' && !recordingToken) playLessonLine(lesson);
  if (action === 'play-lesson' || action === 'slow-lesson') playWholeLesson(lesson,action==='slow-lesson'?.8:1);
  if (action === 'transcript' || action === 'translation' || action === 'answer') {
    if (action === 'transcript') showTranscript = !showTranscript;
    if (action === 'translation') showTranslation = !showTranslation;
    if (action === 'answer') {
      answer = Number(value);
      if (answer === lesson.answer && !state.completed[lesson.id]) {
        state.completed[lesson.id] = true;
        activity();
      }
    }
    renderListen();
    $('#main').querySelector(`[data-action="${action}"]${action==='answer'?`[data-value="${answer}"]`:''}`)?.focus({preventScroll:true});
  }
  if (action === 'record-shadow') listen('shadow:' + currentLessonDraftKey());
  if (action === 'compare') {
    const score = Core.compare(lessonLines(lesson)[lessonLine],$('#shadow-text').value);
    $('#shadow-result').textContent = score===null?'请先输入或识别一句。':`文本相似度 ${score}%。可以检查漏词和识别差异。`;
  }
});

let recordingToken = '';
let recordingPhase = '';
let latestTake = null;
let recordingSerial = 0;

function renderLessonRecording() {
  const canRecord = native && typeof Android.startLessonTake === 'function';
  const take = latestTake?.key === currentLessonDraftKey() ? latestTake : null;
  if (!canRecord) return '<p class="sub">本地录音可在 Android 应用中使用。</p>';
  const recording = recordingPhase === 'recording';
  const id = lessonSentenceId(lessonId,lessonLine);
  const archived = hasLessonAudio(id);
  return `<section class="lesson-recording" aria-label="跟读录音">
    <button class="btn secondary" data-action="${recording?'finish-lesson-take':'start-lesson-take'}" ${recordingToken&&!recording?'disabled':''}>${icon('mic',18)} ${recording?'结束录音':recordingToken?'正在准备录音…':take?'重录':'录一遍'}</button>
    ${take&&!recordingToken?`<button class="btn secondary" data-action="play-lesson-take">听自己</button><button class="small-link" data-action="compare-lesson-take">示范和我的录音</button>`:''}
    ${take&&!recordingToken&&typeof Android.keepLessonTake==='function'?`<button class="small-link" data-action="keep-lesson-take">${archived?'替换已保存录音':'保留这次录音'}</button>`:''}
    ${archived&&!recordingToken?`<button class="small-link" data-action="play-saved-lesson-audio" data-value="${id}">听已保存录音</button><button class="small-link" data-action="delete-saved-lesson-audio" data-value="${id}">删除已保存录音</button>`:''}
    <p role="status">${recording?'正在录音，最长 30 秒。':archived?(state.saved[id]?'已保存在本机，可在复习时回听。':'已保存在本机。'):take&&!recordingToken?'已录一遍，可以对照示范。':''}</p>
  </section>`;
}

function refreshLessonRecording(focusAction) {
  const panel = $('.lesson-recording');
  if (!panel) return;
  const focused = panel.contains(document.activeElement);
  panel.outerHTML = renderLessonRecording();
  if (focused) {
    const selector = focusAction ? `[data-action="${focusAction}"]` : 'button:not(:disabled)';
    $('.lesson-recording')?.querySelector(selector)?.focus({preventScroll:true});
  }
  document.querySelectorAll('[data-action="play-lesson-line"],[data-action="record-shadow"]').forEach(button => button.disabled=!!recordingToken);
}

function leaveLessonRecording() {
  if (!recordingToken) return;
  recordingToken = recordingPhase = '';
  Android.cancelLessonTake();
}

function handleLessonRecording(value) {
  if (!recordingToken || recordingToken !== value.token) return;
  if (value.status === 'started') {
    recordingPhase = 'recording';
    return refreshLessonRecording('finish-lesson-take');
  }
  if (value.status === 'ready') {
    latestTake = {key:currentLessonDraftKey(), token:recordingToken};
    recordSkillPractice('speak', lessonSentenceId(lessonId, lessonLine));
  }
  recordingToken = recordingPhase = '';
  refreshLessonRecording(value.status === 'ready' ? 'play-lesson-take' : 'start-lesson-take');
  if (value.error) toast(value.error);
}

function playLessonTake() {
  const take = lessonTakeFor(lessonId,lessonLine);
  if (take) playRecording(take,{lessonId,line:lessonLine,speed:1,recording:true});
}

function playRecording(recordingId,lessonTrack=null) {
  stopStudyAudio('已停止',!!lessonTrack&&lessonPlayback?.lessonId===lessonTrack.lessonId);
  const token = 'take-play-' + (++audioSerial);
  setLessonPlayback(lessonTrack,token);
  activeAudioToken = token;
  audioLanguage = '我的录音';
  audioTimer = setTimeout(()=>{
    if (activeAudioToken===token) handleAudioEvent('audioError',{token,error:'录音未能播放，可以重试。'});
  },15000);
  updateAudioStatus('正在准备录音回放…');
  Android.playLessonTake(recordingId,token);
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled || route !== 'listen' || lessonMode !== 'shadow') return;
  switch (button.dataset.action) {
    case 'start-lesson-take':
      if (recordingToken) return;
      stopAudio();
      recordingToken = 'take-' + (++recordingSerial);
      recordingPhase = 'starting';
      repeatLessonLine = false;
      const repeat = $('[data-action="lesson-repeat"]');
      if (repeat) { repeat.textContent = '循环此句'; repeat.setAttribute('aria-pressed','false'); }
      refreshLessonRecording();
      Android.startLessonTake(recordingToken);
      break;
    case 'finish-lesson-take':
      Android.finishLessonTake(recordingToken);
      break;
    case 'play-lesson-take':
      playLessonTake();
      break;
    case 'keep-lesson-take': {
      const id = lessonSentenceId(lessonId,lessonLine);
      if (!lessonSentenceCard(id) || latestTake?.key !== currentLessonDraftKey()) return;
      if (Android.keepLessonTake(latestTake.token,id)) {
        refreshLessonRecording('play-saved-lesson-audio');
        toast('录音已保存到本机。');
      } else {
        toast('录音没有保存成功，请检查存储空间或重新录一遍。');
      }
      break;
    }
    case 'compare-lesson-take': {
      const lesson = LESSONS.find(item => item.id === lessonId);
      if (lesson) {
        compareLessonLine(lesson,lessonLine);
      }
      break;
    }
  }
});
