'use strict';

const foodNumber = new Intl.NumberFormat('zh-CN',{maximumFractionDigits:1});
const formatFood = value => foodNumber.format(value);
const foodEnergyLabel = value => value == null ? '热量未提供' : formatFood(value)+' kcal';
function foodEnergyTotal(entries) {
  const {values,missing}=FoodDiary.totals(entries);
  if (!missing.has('kcal')) return foodEnergyLabel(values.kcal);
  if (entries.every(entry=>entry.food.kcal==null)) return foodEnergyLabel(null);
  return '已知 '+foodEnergyLabel(values.kcal)+'（部分缺项）';
}

function homeFoodDiary() {
  const recorded = state.foodDiary.entries.filter(entry=>entry.day === Core.day());
  const detail = recorded.length ? '今日 '+foodEnergyTotal(recorded)
    : '';
  return '<button class="study-shortcut" data-action="nav" data-value="food-diary">'+icon('leaf',21)+
    '<span><strong>饮食记录</strong>'+(detail?'<small>'+detail+'</small>':'')+'</span>'+icon('arrow',17)+'</button>';
}
