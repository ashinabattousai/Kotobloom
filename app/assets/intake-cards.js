/*
 * From Uiverse.io by ElSombrero2 - https://uiverse.io/ElSombrero2/tricky-robin-67
 * MIT License, Copyright (c) ElSombrero2 (Rakotondrasoa Nirilala)
 */
'use strict';

const foodMacroLabels = {protein:'蛋白质',fat:'脂肪',carbs:'碳水'};

function intakeCards(values, goal, targets, known, missing) {
  const target=goal??2000;
  const delta=target-values.kcal;
  const energyIncomplete=missing.has('kcal');
  const progress=energyIncomplete?0:Math.min(100,values.kcal/target*100);
  const rows=Object.entries(foodMacroLabels).map(([key,label])=>{
    const intake=known.has(key)?formatFood(values[key])+' g'+(missing.has(key)?'（已知）':''):'—';
    return `<span class="intake-macro"><strong>${label}</strong><span>${intake}</span><span>${targets?.[key]!=null?formatFood(targets[key])+' g':'未设目标'}</span></span>`;
  }).join('');
  return `<div class="intake-pair"><section class="food-summary" aria-label="营养合计">
    <button type="button" class="intake-card" aria-pressed="false" aria-label="翻转营养卡，查看三大营养素" data-action="food-flip">
      <span class="intake-turn">
        <span class="intake-face intake-cover" aria-hidden="false">
          <span class="intake-title">当日摄入 ${icon('arrow',18)}</span>
          <span class="intake-amounts"><b id="food-kcal">${energyIncomplete&&!known.has('kcal')?'—':formatFood(values.kcal)}</b><span> / ${formatFood(target)} kcal</span></span>
          <span class="intake-meter" aria-hidden="true"><i style="width:${progress}%"></i></span>
          <span class="intake-note">${energyIncomplete?(known.has('kcal')?'已知热量，部分记录缺项':'当天记录未提供热量'):goal==null?'标签参考量':Math.abs(delta)<0.05?'已达到目标':delta>0?'距目标 '+formatFood(delta)+' kcal':'超出目标 '+formatFood(-delta)+' kcal'}</span>
        </span>
        <span class="intake-face intake-detail" aria-hidden="true">
          <span class="intake-title">三大营养素 ${icon('arrow',18)}</span>
          <span class="intake-macro intake-macro-head"><span></span><span>已摄入</span><span>目标</span></span>${rows}
        </span>
      </span>
    </button>
    <div class="food-goal-row"><button type="button" class="small-link" data-action="food-goal">编辑营养目标</button></div>
  </section></div>`;
}

function flipIntakeCard(card) {
  const flipped=card.getAttribute('aria-pressed')!=='true';
  card.setAttribute('aria-pressed',String(flipped));
  card.setAttribute('aria-label',flipped?'翻转营养卡，查看热量':'翻转营养卡，查看三大营养素');
  card.querySelector('.intake-cover').setAttribute('aria-hidden',String(flipped));
  card.querySelector('.intake-detail').setAttribute('aria-hidden',String(!flipped));
}
