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
  dialog('<div class="food-calendar"><h2>选择日期</h2><div class="food-calendar-body"></div></div>');
  renderFoodCalendar();
  $('.food-calendar-day[tabindex="0"]').focus({preventScroll:true});
}

function renderFoodCalendar() {
  const view=calendarDate(calendarFocus), selected=foodDate(), today=Core.day();
  const month=new Date(view);
  month.setDate(1);
  const lead=(month.getDay()+6)%7;
  const first=new Date(month);
  first.setDate(1-lead);
  const weekday=new Intl.DateTimeFormat(interfaceLang(),{weekday:'short',timeZone:'UTC'});
  const week=Array.from({length:7},(_,i)=>weekday.format(new Date(Date.UTC(2024,0,1+i))));
  const days=Array.from({length:42},(_,offset)=>{
    const date=new Date(first);
    date.setDate(first.getDate()+offset);
    const key=Core.day(date);
    return `<button type="button" class="food-calendar-day" data-calendar-day="${key}" ${key===today?'aria-current="date"':''}
      data-outside="${date.getMonth()!==month.getMonth()}" aria-pressed="${key===selected}"
      aria-label="${key}" tabindex="${key===calendarFocus?0:-1}">${date.getDate()}</button>`;
  });
  const content=$('.food-calendar-body');
  content.innerHTML=`
    <div class="food-calendar-head">
      <button type="button" class="icon-btn" data-calendar-month="-1" aria-label="上个月">${icon('back',20)}</button>
      <strong class="food-calendar-month" aria-live="polite">${foodCalendarFormatter().format(month)}</strong>
      <button type="button" class="icon-btn" data-calendar-month="1" aria-label="下个月">${icon('arrow',20)}</button>
    </div>
    <div class="food-calendar-grid" role="group" aria-label="日期">${week.map(day=>'<span aria-hidden="true">'+day+'</span>').join('')}${days.join('')}</div>
    <button type="button" class="small-link" data-calendar-day="${today}">回到今天</button>`;
  content.onclick=event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(button.dataset.calendarMonth){
      const next=new Date(month);
      next.setMonth(month.getMonth()+Number(button.dataset.calendarMonth));
      calendarFocus=Core.day(next);
      renderFoodCalendar();
      content.querySelector('[tabindex="0"]').focus({preventScroll:true});
      return;
    }
    if(button.dataset.calendarDay){
      foodDay=button.dataset.calendarDay;
      closeDialog();
      renderFoodDiary();
      $('#food-date').focus({preventScroll:true});
    }
  };
  content.onkeydown=event=>{
    const day=event.target.closest('.food-calendar-day');
    const offset={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[event.key];
    if(!day||offset===undefined)return;
    event.preventDefault();
    const next=calendarDate(day.dataset.calendarDay);
    next.setDate(next.getDate()+offset);
    calendarFocus=Core.day(next);
    renderFoodCalendar();
    content.querySelector('[tabindex="0"]').focus({preventScroll:true});
  };
}
