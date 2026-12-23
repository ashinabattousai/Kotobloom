/*
 * Adapted from Uiverse.io by juyi_2230 - https://uiverse.io/juyi_2230/hot-moth-33
 * MIT License, Copyright (c) Camille Ferros
 */
'use strict';

const foodCalendarFormatter = () => new Intl.DateTimeFormat(interfaceLang(),{year:'numeric',month:'long'});
const foodDateFormatter = () => new Intl.DateTimeFormat(interfaceLang(),{month:'long',day:'numeric',weekday:'short'});
const calendarDate = day => new Date(day+'T12:00:00');
let calendarFocus = '';

function openFoodCalendar() {
  calendarFocus=foodDate();
  const today=Core.day(), label=foodDateFormatter().format(calendarDate(calendarFocus));
  dialog(`<div class="food-calendar">
    <div class="food-calendar-context">
      <h2>${localeText('选择记录日期','Choose date','記録日を選択')}</h2>
      <p class="food-calendar-selected"><time datetime="${calendarFocus}">${label}</time></p>
      <button type="button" class="small-link" data-calendar-day="${today}">${localeText('回到今天','Today','今日に戻る')}</button>
      <div class="food-calendar-legend" aria-hidden="true">
        <span><i class="calendar-food"></i>${localeText('饮食','Food','食事')}</span>
        <span><i class="calendar-workout"></i>${localeText('运动','Workout','運動')}</span>
      </div>
    </div>
    <div class="food-calendar-body"></div>
  </div>`);
  bindFoodCalendar();
}

function bindFoodCalendar(range=null) {
  const calendar=$('.food-calendar');
  calendar.onclick=event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(button.dataset.calendarMonth){
      if(range&&button.getAttribute('aria-disabled')==='true')return;
      moveCalendarMonth(Number(button.dataset.calendarMonth));
      renderFoodCalendar(range);
      calendar.querySelector(`[data-calendar-month="${button.dataset.calendarMonth}"]`).focus({preventScroll:true});
      return;
    }
    if(button.dataset.calendarDay){
      if(range){
        const day=button.dataset.calendarDay;
        if(day>Core.day())return;
        calendarFocus=day;
        if(range.end){range.start=day;range.end='';}
        else [range.start,range.end]=[range.start,day].sort();
        updateEnergyRange(range);
        renderFoodCalendar(range);
        calendar.querySelector('.food-calendar-day[tabindex="0"]').focus({preventScroll:true});
        return;
      }
      foodDay=button.dataset.calendarDay;
      closeDialog();
      renderFoodDiary();
      $('#food-date').focus({preventScroll:true});
    }
  };
  calendar.onkeydown=event=>{
    const day=event.target.closest('.food-calendar-day');
    if(!day||event.altKey||event.ctrlKey||event.metaKey)return;
    const next=calendarDate(day.dataset.calendarDay);
    const offset={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7,Home:-((next.getDay()+6)%7),End:6-((next.getDay()+6)%7)}[event.key];
    if(event.key==='PageUp'||event.key==='PageDown'){
      calendarFocus=day.dataset.calendarDay;
      const step=event.key==='PageUp'?-1:1;
      moveCalendarMonth(step*(event.shiftKey?12:1));
    }else if(Number.isInteger(offset)){
      next.setDate(next.getDate()+offset);
      calendarFocus=Core.day(next);
    }else return;
    event.preventDefault();
    if(range&&calendarFocus>Core.day())calendarFocus=Core.day();
    renderFoodCalendar(range);
    calendar.querySelector('.food-calendar-day[tabindex="0"]').focus();
  };
  renderFoodCalendar(range);
  calendar.querySelector('.food-calendar-day[tabindex="0"]').focus({preventScroll:true});
}

function moveCalendarMonth(step) {
  const next=calendarDate(calendarFocus), day=next.getDate();
  next.setDate(1);
  next.setMonth(next.getMonth()+step);
  const last=new Date(next);
  last.setMonth(last.getMonth()+1,0);
  next.setDate(Math.min(day,last.getDate()));
  calendarFocus=Core.day(next);
}

function renderFoodCalendar(range) {
  const selected=foodDate(), today=Core.day();
  const month=calendarDate(calendarFocus);
  month.setDate(1);
  const lead=(month.getDay()+6)%7;
  const first=new Date(month);
  first.setDate(1-lead);
  const weekday=new Intl.DateTimeFormat(interfaceLang(),{weekday:'short',timeZone:'UTC'});
  const week=Array.from({length:7},(_,i)=>weekday.format(new Date(Date.UTC(2024,0,1+i))));
  const foodDays=new Set(state.foodDiary.entries.map(entry=>entry.day));
  const workoutDays=new Set(state.foodDiary.workouts.map(entry=>entry.day));
  const last=new Date(month);
  last.setMonth(last.getMonth()+1,0);
  // Keep the range picker in place between taps, even when switching months.
  const cells=range?42:Math.ceil((lead+last.getDate())/7)*7;
  const days=Array.from({length:cells},(_,offset)=>{
    const date=new Date(first);
    date.setDate(first.getDate()+offset);
    const key=Core.day(date), food=foodDays.has(key), workout=workoutDays.has(key);
    const activities=[food&&localeText('有饮食记录','food recorded','食事記録あり'),
      workout&&localeText('有运动记录','workout recorded','運動記録あり')].filter(Boolean);
    const pressed=range?key>=range.start&&key<=(range.end||range.start):key===selected;
    const endpoint=range&&(key===range.start||key===range.end);
    return `<button type="button" class="food-calendar-day" data-calendar-day="${key}" ${key===today?'aria-current="date"':''}
      data-outside="${date.getMonth()!==month.getMonth()}" aria-pressed="${pressed}"
      ${endpoint?'data-endpoint':''} ${range&&key>today?'aria-disabled="true"':''}
      aria-label="${esc([key,...activities].join(' · '))}" tabindex="${key===calendarFocus?0:-1}">${date.getDate()}
      <span class="food-calendar-marks" aria-hidden="true">${food?'<i class="calendar-food"></i>':''}${workout?'<i class="calendar-workout"></i>':''}</span></button>`;
  });
  const content=$('.food-calendar-body');
  const monthLabel=foodCalendarFormatter().format(month);
  if (!content.firstElementChild) {
    content.innerHTML=`
      <div class="food-calendar-head">
        <button type="button" class="icon-btn" data-calendar-month="-1" aria-label="${localeText('上个月','Previous month','前月')}">${icon('back',20)}</button>
        <strong class="food-calendar-month" aria-live="polite"></strong>
        <button type="button" class="icon-btn" data-calendar-month="1" aria-label="${localeText('下个月','Next month','翌月')}">${icon('arrow',20)}</button>
      </div>
      <div class="food-calendar-grid" role="group" aria-label="${localeText('日期','Dates','日付')}"></div>`;
  }
  if(range)content.querySelector('[data-calendar-month="1"]').setAttribute('aria-disabled',String(calendarFocus.slice(0,7)>=today.slice(0,7)));
  const title=content.querySelector('.food-calendar-month');
  if(title.textContent!==monthLabel)title.textContent=monthLabel;
  content.querySelector('.food-calendar-grid').innerHTML=week.map(day=>'<span aria-hidden="true">'+day+'</span>').join('')+days.join('');
}
