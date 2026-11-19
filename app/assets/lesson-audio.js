
'use strict';

const bundledLessonIds = new Set([
  'en-coffee','en-meeting','en-travel','en-opinion','en-return','en-study',
  'ja-reservation','ja-work','ja-housing','ja-learning','ja-culture','ja-boundary'
]);

function hasBundledAudio(lesson) {
  return bundledLessonIds.has(lesson.id);
}

function playWholeLesson(lesson, speed) {
  if (!hasBundledAudio(lesson)) return playStudyAudio(lesson.text,lesson.lang,speed);
  stopAudio();
  const token = 'lesson-audio-' + (++audioSerial);
  activeAudioToken = token;
  audioLanguage = '内置合成音频';
  updateAudioStatus('正在准备内置音频…');
  audioTimer = setTimeout(()=>{
    if (activeAudioToken===token) handleAudioEvent('audioError',{token,error:'未能打开内置音频。'});
  },15000);
  if (native && typeof Android.playLessonAudio==='function') {
    Android.playLessonAudio(lesson.id,speed,token);
  } else {
    const audio = new Audio('lesson-audio/'+lesson.id+'.ogg');
    browserAudio = audio;
    audio.playbackRate = speed;
    audio.onplaying = ()=>handleAudioEvent('audioStarted',token);
    audio.onended = ()=>{if(browserAudio===audio)browserAudio=null;handleAudioEvent('audioEnded',token);};
    audio.onerror = ()=>handleAudioEvent('audioError',{token,error:'未能打开内置音频。'});
    audio.play().catch(()=>handleAudioEvent('audioError',{token,error:'未能播放内置音频。'}));
  }
}
