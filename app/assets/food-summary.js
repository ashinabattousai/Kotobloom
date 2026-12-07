'use strict';

const foodNumber = new Intl.NumberFormat('zh-CN',{maximumFractionDigits:1});
const formatFood = value => foodNumber.format(value);
const foodAmountNumber = new Intl.NumberFormat('zh-CN',{maximumFractionDigits:3});
const formatFoodAmount = value => foodAmountNumber.format(value);
const foodEnergyLabel = (value,estimated=false) => value == null ? '热量未提供' : (estimated?'约 ':'')+formatFood(value)+' kcal';
const foodEnergyEstimated = food => food.estimatedNutrients?.includes('kcal')||food.source==='recipe';
function foodEnergyTotal(entries) {
  const {values,missing}=FoodDiary.totals(entries);
  const estimated=entries.some(entry=>entry.food.kcal!=null&&foodEnergyEstimated(entry.food));
  if (!missing.has('kcal')) return foodEnergyLabel(values.kcal,estimated);
  if (entries.every(entry=>entry.food.kcal==null)) return foodEnergyLabel(null);
  return '已知 '+foodEnergyLabel(values.kcal,estimated)+'（部分缺项）';
}

function homeFoodDiary() {
  const recorded = state.foodDiary.entries.filter(entry=>entry.day === Core.day());
  const detail = recorded.length ? '今日 '+foodEnergyTotal(recorded)
    : '';
  return '<button class="study-shortcut" data-action="nav" data-value="food-diary">'+icon('leaf',21)+
    '<span><strong>饮食记录</strong>'+(detail?'<small>'+detail+'</small>':'')+'</span>'+icon('arrow',17)+'</button>';
}
