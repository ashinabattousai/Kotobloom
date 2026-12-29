/*
 * From Uiverse.io by NK2552003 - https://uiverse.io/NK2552003/silly-moth-73
 * MIT License, Copyright (c) NK2552003 (Nitish)
 */
'use strict';

const studyRoutes = new Set(['words','listen','reader','typing','chat','lookup','work','training',
  'books','book','personal-listening','skill-review','accent']);
const studyIdleMs = 60000;
const studyHeartbeatMs = 5000;
const studySaveMs = 15000;
const studyDateFormat = () => new Intl.DateTimeFormat(interfaceLang(),{month:'numeric',day:'numeric',weekday:'short'});
const studyRangeFormat = () => new Intl.DateTimeFormat(interfaceLang(),{month:'numeric',day:'numeric'});
const studyWeekdays = ['日','一','二','三','四','五','六'];
let studyForeground = true;
let studySample = null, studyActiveUntil = 0, studyDirty = false, lastStudySave = 0;

function studyDuration(ms=0) {
  const minutes = Math.floor(ms/60000);
  if (!minutes) return ms?'不到 1 分钟':'0 分钟';
  if (minutes<60) return minutes+' 分钟';
  return Math.floor(minutes/60)+' 小时'+(minutes%60?' '+minutes%60+' 分钟':'');
}

function studyLogMarkup() {
  return `<section class="study-log-card" aria-labelledby="study-log-title">
    <div class="study-log-card-head">
      <h2 id="study-log-title">今日学习时长（估算）</h2>
      <button type="button" class="study-log-full-stats" data-action="study-history" aria-expanded="false" aria-controls="study-log-history">学习记录 ${icon('arrow',13)}</button>
    </div>
    <p class="study-log-minutes"></p>
    <div class="study-log-chart" aria-hidden="true"></div>
    <div class="study-log-readings">
      <div class="today-status goal-ring">
        <p>已练 <strong id="study-log-practice"></strong></p>
        <div class="daily-progress" role="progressbar" aria-label="今日学习进度" aria-valuemin="0"><i></i></div>
      </div>
      <div class="study-log-check">
        <span class="stamp" id="study-log-streak"></span>
        <button type="button" class="btn secondary" data-action="study-check-in"><span>今日打卡</span></button>
      </div>
    </div>
    <div class="study-log-history" id="study-log-history" hidden></div>
  </section>`;
}

function recentStudyDays(today) {
  const date = new Date(today);
  date.setHours(12,0,0,0);
  date.setDate(date.getDate()-6);
  return Array.from({length:7},()=>{
    const day = new Date(date), key = Core.day(day);
    const {ms=0,checkedIn=false} = state.studyLog[key] || {};
    date.setDate(date.getDate()+1);
    return {day,key,ms,checkedIn};
  });
}

function studyChart(days,total) {
  const ceiling = Math.max(60000,...days.map(item=>item.ms));
  return `<div class="study-log-chart-meta"><span>${studyRangeFormat().format(days[0].day)} – ${studyRangeFormat().format(days[6].day)}</span>
    <span class="study-log-average">日均 ${studyDuration(total/7)}</span></div>
    <div class="study-log-plot">
      <div class="study-log-plot-rule"><span style="bottom:${100*total/(7*ceiling)}%"></span></div>
      ${days.map(({day,ms,checkedIn},index)=>`<div class="study-log-column" data-today="${index===6}">
        <div class="study-log-bar-frame"><div class="study-log-bar" data-empty="${!ms}" style="--study-value:${100*ms/ceiling}%">
          ${index===6&&ms?'<span class="study-log-dot study-log-dot-top"></span>':''}
          ${checkedIn?'<span class="study-log-dot study-log-dot-bottom"></span>':''}
        </div></div><span class="study-log-weekday">${state.showChinese?studyWeekdays[day.getDay()]:new Intl.DateTimeFormat(interfaceLang(),{weekday:'short'}).format(day)}</span>
      </div>`).join('')}
    </div>`;
}

function studyWeek(days,total) {
  const rows = [...days].reverse().map(({key,day,ms,checkedIn},index)=>{
    return `<li><time datetime="${key}">${index===0?'今天':studyDateFormat().format(day)}</time>
      <data value="${ms}">${studyDuration(ms)}</data><span data-checked="${checkedIn}">${checkedIn?'已打卡':'未打卡'}</span></li>`;
  }).join('');
  return `<h3>最近 7 天</h3><p class="sub">累计学习 ${studyDuration(total)}</p><ul>${rows}</ul>
    <p class="study-log-note">学习页面在前台时计时。无操作满 5 分钟会暂停，正在播放学习音频时继续计时。</p>`;
}

function refreshStudyLog() {
  const time = $('.study-log-minutes');
  if (!time) return;
  const today = new Date(), key = Core.day(today), record = state.studyLog[key];
  const duration = studyDuration(record?.ms||0);
  if (time.dataset.duration!==duration) {
    time.dataset.duration = duration;
    const parts = duration.match(/^(.*?)\b(\d+)\b(.*)$/);
    time.innerHTML = `<span>${parts[1]}</span><strong>${parts[2]}</strong><span>${parts[3]}</span>`;
  }
  const done = state.daily[key]||0, goal = state.goal;
  const practice = $('#study-log-practice'), progress = $('.study-log-card .daily-progress');
  const practiceLabel = done+' / '+goal;
  if (practice.textContent!==practiceLabel) {
    practice.textContent = practiceLabel;
    progress.setAttribute('aria-valuemax',String(goal));
    progress.setAttribute('aria-valuenow',String(Math.min(done,goal)));
    progress.parentElement.style.setProperty('--goal',Math.min(100,100*done/goal)+'%');
    progress.firstElementChild.style.width = Math.min(100,100*done/goal)+'%';
  }
  const streak = $('#study-log-streak');
  const streakLabel = '连续打卡 '+Core.studyStreak(state.studyLog,today)+' 天';
  if (streak.textContent!==streakLabel) streak.textContent = streakLabel;
  const checkIn = $('[data-action="study-check-in"]');
  const label = record?.checkedIn?'今日已打卡':'今日打卡';
  if (checkIn.firstElementChild.textContent!==label) checkIn.firstElementChild.textContent = label;
  checkIn.setAttribute('aria-disabled',String(!!record?.checkedIn));
  const history = $('#study-log-history');
  const chart = $('.study-log-chart'), days = recentStudyDays(today);
  const total = days.reduce((sum,item)=>sum+item.ms,0);
  const signature = key+'|'+days.map(({ms,checkedIn})=>ms+':'+checkedIn).join(',');
  if (chart.dataset.studyKey!==signature) {
    chart.innerHTML = studyChart(days,total);
    chart.dataset.studyKey = signature;
  }
  if (!history.hidden && history.dataset.studyKey!==signature) {
    history.innerHTML = studyWeek(days,total);
    history.dataset.studyKey = signature;
  }
}

function resetStudyClock() {
  studySample = null;
  studyActiveUntil = 0;
  studyDirty = false;
}

function syncStudyClock(interaction=false,flush=false) {
  const mono = performance.now(), wall = Date.now();
  const previous = studySample;
  if (previous) {
    const elapsed = wall-previous.wall;
    // Discard time across process suspension or a change to the device clock.
    if (elapsed>0 && elapsed<=3*studyHeartbeatMs && Math.abs(elapsed-(mono-previous.mono))<2000) {
      const available = previous.mediaActive?elapsed:Math.min(elapsed,Math.floor(studyActiveUntil-previous.mono));
      if (available>0 && Core.addStudyTime(state.studyLog,previous.wall,previous.wall+available)) studyDirty = true;
    }
  }
  const active = studyForeground && !learningReadFailed && !document.hidden &&
    (studyRoutes.has(route) || route==='home' && !!dailyScene);
  if (!active || previous?.route!==route) studyActiveUntil = 0;
  if (active && interaction) studyActiveUntil = mono+studyIdleMs;
  const mediaActive = recordingPhase==='recording' || !!personalSession?.playing ||
    (!!activeAudioToken && !audioMessage.startsWith('正在准备'));
  studySample = active?{mono,wall,mediaActive,route}:null;
  if (studyDirty && (flush || previous && !active || mono-lastStudySave>=studySaveMs)) {
    lastStudySave = mono;
    if (save()) studyDirty = false;
  }
  refreshStudyLog();
}

function setStudyForeground(active) {
  studyForeground = active;
  syncStudyClock();
}

function initStudyLog() {
  if (native && typeof Android.isStudyForeground==='function') studyForeground = Android.isStudyForeground();
  syncStudyClock();
  setInterval(syncStudyClock,studyHeartbeatMs);
  document.addEventListener('visibilitychange',()=>syncStudyClock());
  window.addEventListener('pagehide',()=>{
    studyForeground = false;
    syncStudyClock(false,true);
  });
  window.addEventListener('pageshow',()=>{
    studyForeground = !native || typeof Android.isStudyForeground!=='function' || Android.isStudyForeground();
    syncStudyClock();
  });
  for (const event of ['keydown','input','wheel','click','touchmove']) {
    document.addEventListener(event,e=>{
      if (!e.isTrusted||!studySample||!e.target.closest?.('#main, #modal'))return;
      if (event==='keydown'&&['Shift','Control','Alt','Meta','CapsLock','Tab','Escape'].includes(e.key))return;
      if (e.target.closest('[data-action="nav"],[data-action="close"]'))return;
      syncStudyClock(true);
    },{capture:true,passive:true});
  }
  document.addEventListener('click',event=>{
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action==='study-history') {
      const history = $('#study-log-history');
      history.hidden = !history.hidden;
      $('[data-action="study-history"]').setAttribute('aria-expanded',String(!history.hidden));
      refreshStudyLog();
    }
    if (action==='study-check-in') {
      if (learningReadFailed) return toast('学习记录读取失败，请先恢复学习备份。');
      const key = Core.day(), previous = state.studyLog[key];
      if (previous?.checkedIn) return;
      state.studyLog[key] = {ms:previous?.ms||0,checkedIn:true};
      if (!save()) {
        if (previous) state.studyLog[key] = previous;
        else delete state.studyLog[key];
        return;
      }
      studyDirty = false;
      refreshStudyLog();
      if(state.tapeTheme==='lotm')MysteryUI.refresh();
      const stamp=$('#study-log-streak');
      if(stamp&&!matchMedia('(prefers-reduced-motion:reduce)').matches&&!document.body.classList.contains('reduce-transparency')){
        stamp.classList.add('celebrate');
        for(let n=0;n<8;n++){const petal=document.createElement('i');petal.className='petal';petal.ariaHidden='true';petal.textContent='✦';petal.style.setProperty('--dx',Math.round(45*Math.cos(n*Math.PI/4))+'px');petal.style.setProperty('--dy',Math.round(40*Math.sin(n*Math.PI/4))+'px');stamp.append(petal);}
        setTimeout(()=>{stamp.querySelectorAll('.petal').forEach(node=>node.remove());stamp.classList.remove('celebrate');},680);
      }
      toast(PersonaUI.enabled(state.tapeTheme)?'今日已打卡':'今日已打卡。','checkin');
    }
  });
}
