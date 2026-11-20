
'use strict';

function lessonSentenceId(lessonId, line) {
  return `lesson-${lessonId}-${line}`;
}

function lessonSentenceCard(id) {
  const match = /^lesson-([a-z0-9-]+)-(\d{1,3})$/.exec(id);
  if (!match) return null;
  const lesson = LESSONS.find(item => item.id === match[1]);
  if (!lesson) return null;
  const line = Number(match[2]);
  const text = lessonLines(lesson)[line];
  return text ? {id,word:text,lang:lesson.lang,title:lesson.title,lessonSource:{id:lesson.id,line}} : null;
}

function hasLessonAudio(id) {
  return native && typeof Android.hasSavedLessonTake === 'function' && Android.hasSavedLessonTake(id);
}

function lessonSentenceSaveButton(id) {
  const saved = !!state.saved[id];
  return `<button class="small-link sentence-save" data-action="save-lesson-sentence" data-value="${id}" aria-pressed="${saved}">${icon('star',18)} ${saved?'移出复习':state.progress[id]?'收藏句子':'收藏句子 · 明天复习'}</button>`;
}

function compactLessonSentence(card) {
  return `<article class="compact-pair">
    <button class="compact-open" data-action="open-lesson-source" data-value="${card.id}">
      <span class="pair-label">${esc(card.title)} · 第 ${card.lessonSource.line+1} 句</span>
      <strong lang="${card.lang}">${esc(card.word)}</strong>
    </button>
    <div class="compact-tools"><button class="icon-btn" data-action="speak-word" data-value="${card.id}" aria-label="听示范">${icon('sound',18)}</button>${lessonSentenceSaveButton(card.id)}</div>
  </article>`;
}

function renderLessonSentenceReview(card, ratings) {
  $('#main').innerHTML = `<div class="row between"><button class="small-link" data-action="end-review">${icon('back',16)} 结束本轮</button><span class="pill">${review.index+1} / ${review.ids.length}</span></div>
    <section class="card sentence-review">
      <p class="sub">${esc(card.title)} · 第 ${card.lessonSource.line+1} 句</p>
      ${review.revealed?`<h1 class="shadow-current" lang="${card.lang}">${esc(card.word)}</h1>`:'<h1 class="page-title">先听一句，试着复述</h1>'}
      <div class="row wrap">
        <button class="btn secondary" data-action="speak-word" data-value="${card.id}">${icon('sound',18)} 听示范</button>
        ${hasLessonAudio(card.id)?`<button class="small-link" data-action="play-saved-lesson-audio" data-value="${card.id}">听上次录音</button>`:''}
        <button class="small-link" data-action="open-lesson-source" data-value="${card.id}">回到原句 ${icon('arrow',16)}</button>
      </div>
    </section>
    ${review.revealed?`<div class="ratings">${ratings.map(([value,label,interval])=>`<button data-action="rate" data-value="${value}">${label}<small>${interval}</small></button>`).join('')}</div>`:'<button class="btn full" data-action="reveal">显示原句</button>'}`;
  if (review.revealed) $('.ratings button')?.focus({preventScroll:true});
}

function toggleSourceCard(id) {
  const hadSaved = !!state.saved[id];
  const oldProgress = state.progress[id];
  if (hadSaved) delete state.saved[id];
  else {
    state.saved[id] = true;
    if (!oldProgress) {
      const tomorrow = new Date();
      tomorrow.setHours(24,0,0,0);
      state.progress[id] = {step:0,due:tomorrow.getTime(),reviews:0};
    }
  }
  if (!save()) {
    if (hadSaved) state.saved[id] = true;
    else delete state.saved[id];
    if (!oldProgress) delete state.progress[id];
    return false;
  }
  return true;
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled) return;
  const {action,value} = button.dataset;
  if (action === 'save-lesson-sentence') {
    if (!lessonSentenceCard(value) || !toggleSourceCard(value)) return;
    const saved = !!state.saved[value];
    if (route === 'listen') {
      refreshLessonRecording();
      button.outerHTML = lessonSentenceSaveButton(value);
      $('.sentence-save')?.focus({preventScroll:true});
    } else if (route === 'words' && library().tab === 'saved') {
      updateCatalog();
      $('#catalog-search')?.focus({preventScroll:true});
    }
    toast(saved?'句子已加入收藏。':'已移出复习。');
  }
  if (action === 'open-lesson-source') {
    const source = lessonSentenceCard(value)?.lessonSource;
    if (source) {
      openLesson(source.id,false,source.line);
    }
  }
  if (action === 'play-saved-lesson-audio' && hasLessonAudio(value)) {
    const current = route==='listen' && lessonMode==='shadow' && value===lessonSentenceId(lessonId,lessonLine);
    playRecording(value,current?{lessonId,line:lessonLine,speed:1,recording:true}:null);
  }
  if (action === 'delete-saved-lesson-audio' && hasLessonAudio(value)) {
    confirmDialog('删除这句的已保存录音？','收藏和复习进度会保留。',()=>{
      if (!Android.deleteSavedLessonTake(value)) return toast('录音删除失败，请重试。');
      refreshLessonRecording();
      toast('录音已删除。');
    });
  }
});
