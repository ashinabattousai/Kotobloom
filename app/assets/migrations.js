'use strict';

const Migrations = (() => {
  const steps = [
    {
      id:'food-goal-by-date',
      applies:(before,after)=>before.foodDiary?.goals===undefined && Object.keys(after.foodDiary.goals).length>0,
      verify:({foodDiary},before)=>Object.values(foodDiary.goals).includes(before.foodDiary.goal)
    }
  ];

  function preservingRecords(before, after) {
    for (const key of ['entries','foods','workouts','templates']) {
      const original=before.foodDiary?.[key];
      if (!Array.isArray(original)) continue;
      const retained=new Set(after.foodDiary[key].map(item=>item.id));
      if (original.some(item=>item?.id && !retained.has(item.id))) return false;
    }
    return true;
  }

  async function persist({raw,before,after,read,backup,write}) {
    const applicable=steps.filter(step=>step.applies(before,after));
    if (!applicable.length || read()!==raw) return false;
    if (!preservingRecords(before,after) || applicable.some(step=>!step.verify(after,before)))
      throw Error('迁移保留校验未通过。');
    await backup(raw,'schema-'+applicable.map(step=>step.id).join('-'));
    if (read()!==raw) return false;
    return write(after);
  }

  return {persist};
})();
