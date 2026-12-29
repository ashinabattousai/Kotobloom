'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const Core=require('../assets/core.js');
test('灰雾之上可随学习设置导出并恢复，未知主题仍回退',()=>{
  const learning=Core.emptyLearning();
  assert.equal(Core.validateImport({...learning,tapeTheme:'lotm'}).tapeTheme,'lotm');
  assert.equal(Core.validateImport({...learning,tapeTheme:'missing'}).tapeTheme,'studio');
});
const M=require('../assets/mysteries.js');
test('本地周一 15 点开放新一轮，跨年周报按自然周计算，保留旧牌记录',()=>{
  const s={daily:{'2026-12-28':2,'2027-01-03':6,'2027-01-04':1},studyLog:{'2027-01-03':{ms:180000,checkedIn:true}}};
  assert.equal(M.week(s,new Date(2027,0,4,14,59)).id,'2026-12-28');
  const w=M.week(s,new Date(2027,0,4,15));
  assert.deepEqual([w.id,w.begin,w.end,w.tasks,w.minutes,w.days],['2027-01-04','2026-12-28','2027-01-03',8,3,1]);
  const old={day:{id:w.id,card:0},week:{id:w.id,card:18},found:[18,0]};
  const log=M.restore({...old,seenWeek:'2027-01-11'});
  assert.deepEqual([log.day,log.week,log.found],[old.day,old.week,old.found]);
  assert.equal(M.restore(log).seenWeek,'2027-01-11');
  assert.equal(M.restore(old).seenWeek,w.id);
});
test('场景轮换不随重绘抖动，每轮 22 张无重复，交界不连抽',()=>{
  for(const random of [Math.random,()=>0,()=>.99999]){
    const pick=M.rotation(random);
    let previous;
    for(let cycle=0;cycle<6;cycle++){
      const seen=new Set();
      for(let j=0;j<22;j++){
        const scene=j%2?'home':'books',card=pick(scene);
        assert.equal(pick(scene),card);
        assert.notEqual(previous,card);
        assert.ok(Number.isInteger(card)&&card>=0&&card<22);
        seen.add(card);previous=card;
      }
      assert.equal(seen.size,22);
    }
  }
});
test('22 条途径从序列9到0，学习、打卡及有效时长共享，晋升分途径存档',()=>{
  assert.equal(new Set(M.paths.map(p=>p[9])).size,22);
  assert.ok(M.paths.every(p=>p.length===10));
  const log={daily:{'2026-12-27':5},studyLog:{'2026-12-27':{ms:120000,checkedIn:true}}};
  const j=M.restore(null);
  assert.equal(M.level(log,j).points,12);
  assert.equal(M.promote({},j),j);
  const next=M.promote(log,j);
  assert.equal(M.level(log,next).name,'小丑');
  assert.equal(M.level(log,{...next,path:1}).sequence,9);
  assert.equal(M.promote(log,next),next);
  assert.equal(M.level(log,M.restore(JSON.parse(JSON.stringify(next)))).sequence,8);
  assert.equal(M.level(log,M.restore({path:45,ranks:[90],day:{id:'x',card:22}})).sequence,9);
  assert.equal(M.level({daily:{a:9999}},M.restore({ranks:[9]})).name,'愚者');
});
