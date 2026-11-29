'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const Core=require('../assets/core.js');

const day=86400000;
const now=Date.UTC(2026,10,29);
const legacy={due:now,step:3,reviews:12};
const backup=progress=>({version:1,lang:'ja',custom:[],progress:{a:progress}});

test('v0.14.0 backup keeps its original due date until a rating is applied',()=>{
 const imported=Core.validateImport(backup(legacy)).progress.a;
 assert.deepEqual(imported,legacy);
 const preview=Core.reviewOptions(imported,now);
 assert.deepEqual(imported,legacy);
 assert.equal(Core.retrievability(imported,now),0.9);
 for(const [rating,next] of Object.entries(preview)){
  assert.deepEqual(Core.schedule(imported,rating,now),next);
  assert.equal(next.reviews,13);
  assert.equal(next.lastReview,now);
  assert.ok(next.step>=0&&next.step<=5);
  assert.deepEqual(Core.validateImport(backup(JSON.parse(JSON.stringify(next)))).progress.a,next);
 }
 assert.equal(preview.again.lapses,1);
 assert.equal(preview.good.lapses,0);
 assert.ok(preview.again.due<preview.hard.due&&preview.hard.due<preview.good.due&&preview.good.due<preview.easy.due);
});

test('initial FSRS-6 values, forgetting curve, same-day review and lapse',()=>{
 const options=Core.reviewOptions(null,now);
 assert.deepEqual(Object.values(options).map(p=>p.s),[0.212,1.2931,2.3065,8.2956]);
 assert.deepEqual(Object.values(options).map(p=>Core.reviewIntervalText(p.due-now)),['10 分钟','1 天','2 天','8 天']);
 assert.equal(Core.retrievability(null,now),null);
 assert.ok(Math.abs(Core.retrievability(options.good,now+options.good.s*day)-0.9)<1e-12);
 const near=Core.schedule(options.good,'good',now+600000);
 assert.ok(near.s>=options.good.s);
 const forgotten=Core.schedule(options.good,'again',now+3*day);
 assert.ok(forgotten.s<options.good.s);
 assert.equal(forgotten.due,now+3*day+600000);
 assert.deepEqual(Core.validateImport(backup({...legacy,s:0,d:NaN,lastReview:now,lapses:1})).progress.a,legacy);
});

test('intervals and exported state stay valid at the stability limit',()=>{
 const max={...legacy,s:36500,d:1,lastReview:now-day,lapses:1};
 for(const p of Object.values(Core.reviewOptions(max,now))){
  assert.ok(p.s>=0.01&&p.s<=36500&&p.d>=1&&p.d<=10);
  assert.ok(p.due-now<=36500*day);
 }
});
