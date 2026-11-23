/*
 * From Uiverse.io by ElSombrero2 - https://uiverse.io/ElSombrero2/tricky-robin-67
 * MIT License, Copyright (c) ElSombrero2 (Rakotondrasoa Nirilala)
 */
'use strict';
function intakeCards(kcal,goal,count) {
  const reference=goal ?? 2000;
  const delta=reference-kcal;
  const targetName=goal==null?'标签参考量':'个人目标';
  const difference=goal==null?'相当于标签参考量的 '+formatFood(kcal/reference*100)+'%':delta===0?'已达到'+targetName:delta>0
    ?'距'+targetName+'还差 '+formatFood(delta)+' kcal'
    :'超出'+targetName+' '+formatFood(-delta)+' kcal';
  const card=(title,value,translation,detail,symbol,valueId='')=>`<button type="button" class="intake-card"
    aria-pressed="false" aria-label="${title} ${formatFood(value)} 千卡，${detail}">
    <span class="intake-turn">
      <span class="intake-face intake-cover"><span class="intake-inner">
        ${icon(symbol,25)}<span>${title}</span><b><span${valueId}>${formatFood(value)}</span> <small>kcal</small></b>
      </span></span>
      <span class="intake-face intake-detail"><i></i><i></i><i></i>
        <span class="intake-caption">${translation}</span><span class="intake-note">${detail}</span>
      </span>
    </span></button>`;
  return '<div class="intake-pair">'+
    card(goal==null?'每日参考摄入':'个人目标摄入',reference,'目安量 · Reference intake',
      goal==null?'成人营养标签参考值':'自定目标','leaf')+
    card('当天已摄入',kcal,'摂取量 · Energy intake',count+' 条饮食记录 · '+difference,'check',' id="food-kcal"')+'</div>';
}
document.addEventListener('click',event=>{
  const card=event.target.closest('.intake-card');
  if(card)card.setAttribute('aria-pressed',String(card.getAttribute('aria-pressed')!=='true'));
});
