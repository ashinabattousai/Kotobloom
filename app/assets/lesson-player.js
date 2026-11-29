
'use strict';

let lessonPlayback = null;
let lessonPlayerExpanded = false;
const lessonPlayerPanel = document.getElementById('lesson-player');
const lessonPlayerDock = document.querySelector('.glass-dock');

function canKeepLessonPlayback(from, to) {
  return !!lessonPlayback && lessonPlayback.lessonId===lessonId &&
    ((from==='listen' && to==='lookup') || (from==='lookup' && to==='listen'));
}

function setLessonPlayback(track, token) {
  lessonPlayback = track ? {...track, token} : null;
}

function syncLessonPlayer() {
  const track = lessonPlayback;
  lessonPlayerPanel.toggleAttribute('data-playing',!!track&&track.token===activeAudioToken);
  const isLookup = route==='lookup';
  const visible = !!track && (isLookup || route==='listen');
  const keyboard = document.body.classList.contains('keyboard-open');
  if (keyboard || !visible) lessonPlayerExpanded = false;
  document.body.classList.toggle('has-lesson-player',visible);
  lessonPlayerPanel.hidden = !visible;
  const details = $('#lesson-player-details');
  details.hidden = !visible || !lessonPlayerExpanded;
  const toggle = $('[data-action="lesson-player-toggle"]');
  toggle.setAttribute('aria-expanded',String(!details.hidden));
  if (!visible) return;

  const lesson = LESSONS.find(item=>item.id===track.lessonId);
  if (!lesson) return;
  const active = track.token===activeAudioToken;
  const lines = lessonLines(lesson);
  const part = track.line===null ? '整段' : '第 '+(track.line+1)+(lesson.turns?' 轮':' 句');
  const source = track.recording ? '我的录音' : track.line===null && hasBundledAudio(lesson) ? '内置合成音频' : '示范';
  $('#lesson-player-title').textContent = lesson.title;
  const preparing=active && audioMessage.startsWith('正在准备');
  const status=active ? (preparing?'准备中':'播放中') : audioMessage==='播放完成'?'已播完':audioMessage;
  lessonPlayerPanel.dataset.playback=active?(preparing?'preparing':'playing'):'idle';
  const caption=$('#lesson-player-caption');
  const description=[source,part,status].join(' · ');
  if(caption.textContent!==description)caption.textContent=description;
  $('#lesson-player-text').textContent = track.line===null ? '' : lines[track.line];
  $('#lesson-player-text').lang = lesson.lang;
  $('#lesson-player-text').hidden = track.line===null;
  $('[data-action="lesson-player-stop"]').setAttribute('aria-label',active?'停止播放':'关闭播放器');
  $('[data-action="lesson-player-toggle"]').disabled = keyboard;
  const previous = $('[data-action="lesson-player-previous"]');
  const next = $('[data-action="lesson-player-next"]');
  previous.hidden = next.hidden = track.line===null;
  previous.disabled = track.line===null || track.line===0;
  next.disabled = track.line===null || track.line>=lines.length-1;
  $('[data-action="lesson-player-return"]').hidden = !isLookup;
  $('[data-action="lesson-player-compare"]').hidden = track.line===null || !lessonPlayerExpanded || !lessonTakeFor(track.lessonId,track.line);
}

function collapseLessonPlayer() {
  if (!lessonPlayerExpanded) return false;
  const restoreFocus = lessonPlayerPanel.contains(document.activeElement);
  lessonPlayerExpanded = false;
  syncLessonPlayer();
  if (restoreFocus) $('[data-action="lesson-player-toggle"]').focus({preventScroll:true});
  return true;
}

function lessonTakeFor(id, line) {
  if (latestTake?.key===id+':'+line) return latestTake.token;
  const saved = lessonSentenceId(id,line);
  return hasLessonAudio(saved) ? saved : null;
}

function selectPlayerLine(lesson, index) {
  leaveLessonRecording();
  repeatLessonLine = false;
  lessonLine = index;
  lessonMode = 'shadow';
  rememberLesson(lesson);
  if (route==='listen') renderListen();
  playLessonLine(lesson);
}

function replayLessonTrack(lesson, track) {
  if (track.recording) {
    const recording = lessonTakeFor(lesson.id,track.line);
    if (recording) playRecording(recording,track);
    else toast('本机找不到这次录音。');
  } else if (track.line===null) {
    playWholeLesson(lesson,track.speed);
  } else {
    playLessonLine(lesson);
  }
}

function compareLessonLine(lesson, line) {
  const take = lessonTakeFor(lesson.id,line);
  if (!take) return;
  const track = {lessonId:lesson.id,line,speed:state.playbackSpeed,countPractice:false};
  playStudyAudio(lessonLines(lesson)[line],lesson.lang,track.speed,
    ()=>playRecording(take,{...track,recording:true}),track);
}

document.addEventListener('click', event=>{
  const button = event.target.closest('#lesson-player [data-action]');
  const track = lessonPlayback;
  lessonPlayerPanel.toggleAttribute('data-playing',!!track&&track.token===activeAudioToken);
  if (!button || button.disabled || !track) return;
  const lesson = LESSONS.find(item=>item.id===track.lessonId);
  if (!lesson) return;
  switch (button.dataset.action) {
    case 'lesson-player-toggle':
      lessonPlayerExpanded = !lessonPlayerExpanded;
      syncLessonPlayer();
      break;
    case 'lesson-player-stop':
      stopAudio();
      (route==='lookup'?$('#lookup-input'):$('#main [data-action="play-lesson-line"], #main [data-action="play-lesson"]'))?.focus({preventScroll:true});
      break;
    case 'lesson-player-replay':
      replayLessonTrack(lesson,track);
      break;
    case 'lesson-player-previous':
      selectPlayerLine(lesson,track.line-1);
      break;
    case 'lesson-player-next':
      selectPlayerLine(lesson,track.line+1);
      break;
    case 'lesson-player-return':
      collapseLessonPlayer();
      nav('listen');
      if (track.line!==null) $('.shadow-current')?.scrollIntoView({block:'nearest'});
      break;
    case 'lesson-player-compare':
      compareLessonLine(lesson,track.line);
      break;
  }
});

window.addEventListener('resize',syncLessonPlayer);
document.addEventListener('keydown',event=>{
  if (event.key==='Escape' && !document.querySelector('dialog[open]') && collapseLessonPlayer()) {
    event.preventDefault();
  }
});
const lessonPlayerResize = new ResizeObserver(entries=>{
  for(const {target} of entries){
    const property=target===lessonPlayerDock?'--glass-dock-height':'--lesson-player-height';
    document.body.style.setProperty(property,target.offsetHeight+'px');
  }
});
lessonPlayerResize.observe(lessonPlayerPanel);
lessonPlayerResize.observe(lessonPlayerDock);
