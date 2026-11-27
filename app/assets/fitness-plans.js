'use strict';

// Three movements per equipment option for each of the eight training areas.
// Each row gives the three names, movement cue, and reps (or seconds when timed).
const fitnessMoveLibrary={
  chest:[
    [
      ['俯卧撑','Push-up','腕立て伏せ','push',10],
      ['跪姿俯卧撑','Knee push-up','膝つき腕立て伏せ','push',12],
      ['窄距俯卧撑','Close-grip push-up','ナロー腕立て伏せ','triceps',8]
    ],[
      ['哑铃地板卧推','Dumbbell floor press','ダンベルフロアプレス','press',10],
      ['地板哑铃飞鸟','Floor dumbbell fly','フロアダンベルフライ','fly',12],
      ['哑铃挤压推','Dumbbell squeeze press','ダンベルスクイーズプレス','press',12]
    ],[
      ['杠铃卧推','Barbell bench press','バーベルベンチプレス','press',8],
      ['上斜哑铃卧推','Incline dumbbell press','インクラインダンベルプレス','press',10],
      ['龙门架夹胸','Cable crossover','ケーブルクロスオーバー','fly',12]
    ]
  ],
  back:[
    [
      ['俯卧 W 提拉','Prone W raise','うつ伏せWレイズ','scapula',12],
      ['反向雪天使','Reverse snow angel','リバーススノーエンジェル','scapula',10],
      ['交替鸟狗式','Alternating bird dog','バードドッグ','brace',10]
    ],[
      ['单臂哑铃划船','One-arm dumbbell row','ワンハンドダンベルロウ','row',12],
      ['双臂哑铃划船','Two-arm dumbbell row','両手ダンベルロウ','row',10],
      ['哑铃反向飞鸟','Reverse dumbbell fly','ダンベルリバースフライ','scapula',12]
    ],[
      ['高位下拉','Lat pulldown','ラットプルダウン','pulldown',10],
      ['坐姿绳索划船','Seated cable row','シーテッドケーブルロウ','row',12],
      ['绳索面拉','Cable face pull','ケーブルフェイスプル','scapula',15]
    ]
  ],
  shoulders:[
    [
      ['折刀俯卧撑','Pike push-up','パイクプッシュアップ','overhead',8],
      ['墙壁天使','Wall angel','ウォールエンジェル','scapula',12],
      ['熊式肩触碰','Bear plank shoulder tap','ベアプランクタップ','brace',10]
    ],[
      ['站姿哑铃推举','Dumbbell overhead press','ダンベルショルダープレス','overhead',10],
      ['哑铃侧平举','Dumbbell lateral raise','ダンベルサイドレイズ','raise',12],
      ['俯身哑铃后束飞鸟','Bent-over rear delt raise','ダンベルリアレイズ','scapula',12]
    ],[
      ['器械推肩','Machine shoulder press','マシンショルダープレス','overhead',10],
      ['绳索侧平举','Cable lateral raise','ケーブルサイドレイズ','raise',12],
      ['反向蝴蝶机飞鸟','Reverse pec deck','リバースペックデック','scapula',12]
    ]
  ],
  arms:[
    [
      ['自阻力弯举','Self-resisted curl','セルフレジスタンスカール','curl',12],
      ['窄距跪姿俯卧撑','Close-grip knee push-up','膝つきナロープッシュアップ','triceps',10],
      ['墙面臂屈伸','Wall triceps extension','壁トライセプスエクステンション','triceps',12]
    ],[
      ['站姿哑铃弯举','Standing dumbbell curl','ダンベルカール','curl',12],
      ['锤式弯举','Hammer curl','ハンマーカール','curl',12],
      ['哑铃过顶臂屈伸','Dumbbell overhead extension','ダンベルオーバーヘッドエクステンション','triceps',12]
    ],[
      ['曲杆弯举','EZ-bar curl','EZバーカール','curl',10],
      ['绳索下压','Rope pushdown','ローププッシュダウン','triceps',12],
      ['牧师凳弯举','Preacher curl','プリーチャーカール','curl',12]
    ]
  ],
  core:[
    [
      ['死虫式','Dead bug','デッドバグ','brace',10],
      ['平板支撑','Front plank','フロントプランク','brace',30,true],
      ['仰卧反向卷腹','Reverse crunch','リバースクランチ','crunch',12]
    ],[
      ['哑铃负重卷腹','Dumbbell crunch','ダンベルクランチ','crunch',12],
      ['单手负重行走','Suitcase carry','スーツケースキャリー','carry',35,true],
      ['哑铃死虫式','Dumbbell dead bug','ダンベルデッドバグ','brace',10]
    ],[
      ['跪姿绳索卷腹','Cable crunch','ケーブルクランチ','crunch',12],
      ['帕洛夫抗旋转推','Pallof press','パロフプレス','brace',10],
      ['悬垂屈膝举腿','Hanging knee raise','ハンギングニーレイズ','crunch',10]
    ]
  ],
  legs:[
    [
      ['徒手深蹲','Bodyweight squat','自重スクワット','squat',12],
      ['后撤箭步蹲','Reverse lunge','リバースランジ','lunge',10],
      ['臀桥','Glute bridge','グルートブリッジ','bridge',15]
    ],[
      ['高脚杯深蹲','Goblet squat','ゴブレットスクワット','squat',12],
      ['哑铃罗马尼亚硬拉','Dumbbell Romanian deadlift','ダンベルルーマニアンデッドリフト','hinge',10],
      ['哑铃分腿蹲','Dumbbell split squat','ダンベルスプリットスクワット','lunge',10]
    ],[
      ['腿举机推举','Leg press','レッグプレス','squat',10],
      ['杠铃罗马尼亚硬拉','Barbell Romanian deadlift','バーベルルーマニアンデッドリフト','hinge',10],
      ['俯卧腿弯举','Lying leg curl','ライイングレッグカール','legs',12]
    ]
  ],
  fullbody:[
    [
      ['深蹲接上举','Squat to reach','スクワットリーチ','squat',12],
      ['登山者','Mountain climber','マウンテンクライマー','brace',30,true],
      ['后撤式波比','Step-back burpee','ステップバックバーピー','pace',8]
    ],[
      ['哑铃深蹲推举','Dumbbell thruster','ダンベルスラスター','squat',10],
      ['哑铃硬拉','Dumbbell deadlift','ダンベルデッドリフト','hinge',10],
      ['哑铃农夫行走','Farmer carry','ファーマーズキャリー','carry',40,true]
    ],[
      ['壶铃摆荡','Kettlebell swing','ケトルベルスイング','hinge',12],
      ['史密斯深蹲','Smith machine squat','スミスマシンスクワット','squat',10],
      ['战绳交替波','Alternating rope waves','バトルロープ交互波','pace',30,true]
    ]
  ],
  cardio_mobility:[
    [
      ['原地踏步','March in place','その場足踏み','pace',60,true],
      ['低冲击侧步开合','Low-impact step jack','低衝撃ステップジャック','pace',60,true],
      ['站姿胸椎转动','Standing thoracic rotation','立位胸椎回旋','mobility',40,true]
    ],[
      ['轻哑铃深蹲循环','Light dumbbell squat intervals','軽負荷ダンベルスクワット','squat',55,true],
      ['轻哑铃原地行走','Dumbbell march','ダンベルマーチ','carry',60,true],
      ['轻哑铃划船循环','Light dumbbell row intervals','軽負荷ダンベルロウ','row',50,true]
    ],[
      ['斜坡快走','Incline walk','傾斜ウォーキング','pace',120,true],
      ['划船机稳态划','Steady rowing','ローイングマシン','row',120,true],
      ['单车轻踩恢复','Easy cycling','バイクでクールダウン','pace',90,true]
    ]
  ]
};

const fitnessMoveCues={
  push:['头到膝或脚保持一条线，缓慢下降。','Keep a straight line from your head to your knees or heels. Lower slowly.','頭から膝または足まで一直線に保ち、ゆっくり下ろす。'],
  press:['肩胛稳定，手腕叠在肘上，缓慢下放。','Set your shoulder blades and keep wrists above elbows. Lower with control.','肩甲骨を安定させ、手首を肘の上に保ち、ゆっくり下ろす。'],
  fly:['手肘微弯，控制幅度，合拢时不耸肩。','Soften your elbows and control the range. Keep shoulders relaxed.','肘を軽く曲げ、肩をすくめずに閉じる。'],
  scapula:['肩远离耳朵，先轻收肩胛，再抬手。','Keep shoulders away from your ears and lead with your shoulder blades.','肩をすくめず、肩甲骨を寄せてから腕を上げる。'],
  row:['背部保持稳定，用肘拉动，慢慢还原。','Keep your trunk steady, lead with the elbows, and return slowly.','体幹を安定させ、肘から引き、ゆっくり戻す。'],
  pulldown:['肘向身体两侧下拉，避免借惯性后仰。','Drive your elbows down by your sides and avoid swinging back.','肘を体の横に引き下ろし、反動で後ろに倒れない。'],
  overhead:['收紧核心，缓慢推起，避免腰部代偿。','Brace your torso and press smoothly without arching your lower back.','体幹を締め、腰を反らさずにゆっくり押す。'],
  raise:['抬至舒适高度，手臂助力时避免耸肩。','Raise to a comfortable height without shrugging.','肩をすくめず、無理のない高さまで上げる。'],
  curl:['上臂贴近身体，全程保持手腕中立。','Keep upper arms close to your sides and wrists neutral.','上腕を体の近くに保ち、手首をまっすぐにする。'],
  triceps:['上臂尽量固定，控制肘部屈伸。','Keep the upper arms steady and control the bend and extension.','上腕を固定し、肘をゆっくり曲げ伸ばしする。'],
  brace:['保持呼吸，避免骨盆旋转或腰部塌陷。','Keep breathing and resist turning your hips or sagging through your back.','呼吸を続け、骨盤の回旋や腰の落ち込みを防ぐ。'],
  crunch:['呼气时收紧腹部，避免惯性甩动。','Exhale as you contract your abs and avoid using momentum.','息を吐いて腹部を締め、反動を使わない。'],
  carry:['直立，肩和髋保持平稳，用小步移动。','Stay tall, level your shoulders and hips, and take short steps.','姿勢を起こし、肩と腰を水平にして小さく歩く。'],
  squat:['全脚掌着力，膝盖朝向脚尖。','Keep your whole foot grounded and knees tracking with your toes.','足裏全体で支え、膝をつま先の方向に向ける。'],
  lunge:['前脚踩稳，缓慢下沉，左右交替。','Plant the front foot, lower slowly, and alternate sides.','前足をしっかり踏み、ゆっくり沈み、左右を交互に行う。'],
  bridge:['脚跟发力抬髋，顶端避免过度挺腰。','Press through the heels. Lift the hips without arching at the top.','かかとで押して腰を上げ、上で反りすぎない。'],
  hinge:['臀部向后，保持背部稳定，重量贴近身体。','Send your hips back, keep your back steady, and keep the load close.','お尻を後ろへ引き、背中を安定させ、重りを体に近づける。'],
  legs:['控制收缩和回程，避免靠惯性拉动配重。','Control the curl and return. Avoid swinging the weight.','曲げ伸ばしを丁寧に行い、反動で重りを動かさない。'],
  pace:['选择能持续的节奏，落地保持轻稳。','Set a sustainable pace and keep each step or stroke steady.','続けられるペースで、足運びや動作を安定させる。'],
  mobility:['在舒适范围内缓慢活动，保持自然呼吸。','Move slowly through a comfortable range and breathe normally.','無理のない範囲でゆっくり動き、自然に呼吸する。']
};

const fitnessEquipment={
  bodyweight:['徒手','Bodyweight','自重'],
  dumbbell:['哑铃','Dumbbells','ダンベル'],
  gym:['健身房','Gym','ジム']
};
const fitnessPlanLevels={
  25:{label:['入门','Beginner','入門'],effort:'light',sets:3,rest:60,scale:0.85},
  45:{label:['标准','Standard','標準'],effort:'moderate',sets:4,rest:75,scale:1},
  60:{label:['强化','Extended','強化'],effort:'vigorous',sets:4,rest:90,scale:1.15}
};
const fitnessPlanSupport={
  chest:['shoulders','arms','core'],back:['arms','shoulders','core'],
  shoulders:['arms','core','back'],arms:['back','shoulders','core'],
  core:['legs','back','fullbody'],legs:['core','fullbody','back'],
  fullbody:['legs','back','core'],cardio_mobility:['fullbody','core','legs']
};

const fitnessPlanPatterns={
  push:{label:['推类组合','Push day','プッシュ'],parts:['chest','shoulders','arms']},
  pull:{label:['拉类组合','Pull day','プル'],parts:['back','arms','core']}
};

function buildFitnessPlan(area,equipment,minutes){
  const pattern=Object.hasOwn(fitnessPlanPatterns,area)?fitnessPlanPatterns[area]:null;
  const part=pattern?.parts[0]||area;
  const equipmentIndex=Object.keys(fitnessEquipment).indexOf(equipment);
  const level=fitnessPlanLevels[minutes];
  const kind=part==='cardio_mobility'?'hiit':equipment==='gym'?'weights':equipment;
  const extras=minutes===25?0:minutes===45?2:3;
  const row=(muscle,index)=>({row:fitnessMoveLibrary[muscle][equipmentIndex][index],muscle});
  const push=area==='push'&&[
    row('chest',0),row('shoulders',0),row('arms',equipment==='dumbbell'?2:1),
    row('chest',1),row('shoulders',1),equipment==='bodyweight'?row('arms',2):row('chest',2)
  ];
  const pull=area==='pull'&&[
    row('back',0),row('arms',0),row('core',0),row('back',1),
    equipment==='dumbbell'?row('arms',1):equipment==='gym'?row('arms',2):row('back',2),row('core',1)
  ];
  const rows=pattern?(push||pull).slice(0,3+extras)
    :[...[0,1,2].map(index=>row(part,index)),...fitnessPlanSupport[part].slice(0,extras).map(muscle=>row(muscle,0))];
  const moves=rows.map(({row,muscle},index)=>{
    const [zh,en,ja,cue,amount,timed]=row;
    const sets=index>=3?3:level.sets;
    const count=Math.max(5,Math.round(amount*level.scale));
    const activeSeconds=timed?count:count*3.5;
    const met=(muscle==='cardio_mobility'?5.8:muscle==='fullbody'?6.6:muscle==='core'?4.1:5.1)
      +(minutes===25?-0.6:minutes===60?0.7:0);
    return {label:[zh,en,ja],cue:fitnessMoveCues[cue],muscle,sets,count,timed,rest:level.rest,activeSeconds,met};
  });
  const active=moves.reduce((sum,move)=>sum+move.sets*move.activeSeconds,0);
  // The time budget includes setup, recovery, warm-up and cool-down.
  const phases=minutes===60?{warm:6,finish:12,cool:4}:minutes===45?{warm:5,finish:0,cool:4}:{warm:4,finish:0,cool:3};
  const available=(minutes-phases.warm-phases.finish-phases.cool)*60;
  const activeBudget=Math.min(active,available);
  const restSlots=moves.reduce((sum,move)=>sum+move.sets-1,0);
  const restBudget=Math.floor((available-activeBudget)/Math.max(1,restSlots));
  for(const move of moves)move.rest=Math.min(move.rest,Math.max(1,restBudget));
  const scale=activeBudget/active;
  const recovery=available-active*scale;
  const exertion=moves.reduce((sum,move)=>sum+move.sets*move.activeSeconds*move.met*scale,0);
  const planMet=(exertion+recovery*2.2+(phases.warm*3.3+phases.finish*4.8+phases.cool*2.3)*60)/(minutes*60);
  return {part,equipment,minutes,moves,kind,effort:level.effort,phases,planMet};
}

if(typeof module!=='undefined')module.exports={buildFitnessPlan,fitnessMoveLibrary};

function showFitnessPlan(requestedPart){
  const day=foodDate(), profile=Fitness.effective(state.foodDiary.profiles,day);
  const parts={...Fitness.parts,...Object.fromEntries(Object.entries(fitnessPlanPatterns).map(([key,pattern])=>[key,pattern.label]))};
  const initial=Object.hasOwn(parts,requestedPart)?requestedPart:'fullbody';
  const levels=Object.entries(fitnessPlanLevels).map(([value,level])=>[value,value+' min · '+fl(level.label)]);
  dialog(`<h2>${localeText('训练计划','Training plan','運動プラン')}</h2>
    <p class="sub">${esc(day)}</p>
    <form id="fitness-plan-form" class="fitness-form">
      <div class="fitness-fields">
        ${fselect('area',localeText('训练部位','Training area','トレーニング部位'),byLabel(parts),initial)}
        ${fselect('equipment',localeText('器械','Equipment','器具'),byLabel(fitnessEquipment),'bodyweight')}
        ${fselect('duration',localeText('训练时长','Plan duration','予定時間'),levels,25)}
        ${fnumber('weight',localeText('运动时体重 kg','Weight during exercise (kg)','運動時体重 (kg)'),profile?.kg,30,400,0.1,true)}
      </div>
      <div class="fitness-plan-content"></div>
      <div class="fitness-form-footer fitness-plan-footer">
        <div class="fitness-rest" hidden>
          <p><span>${localeText('组间休息','Rest between sets','セット間の休憩')}</span> <strong data-rest-time></strong></p>
          <button type="button" class="fitness-chip" data-rest-action="extend">+15 s</button>
          <button type="button" class="fitness-chip" data-rest-action="skip">${localeText('跳过','Skip','スキップ')}</button>
        </div>
        <output class="fitness-estimate fitness-plan-status" role="status"></output>
        <div class="fitness-actions">
          <button type="submit" class="btn" disabled>${localeText('完成并计入当天消耗','Finish and log workout','完了して運動を記録')}</button>
          <button type="button" class="btn ghost" data-rest-action="reset" hidden>${localeText('重置进度','Reset progress','進捗をリセット')}</button>
        </div>
      </div>
    </form>`);
  const form=$('#fitness-plan-form');
  const controls=form.elements;
  const selectors=[controls.area,controls.equipment,controls.duration];
  const content=form.querySelector('.fitness-plan-content');
  const status=form.querySelector('output');
  const estimateLabel=localeText('计划净消耗','Estimated plan burn','プランの推定追加消費');
  const loggedLabel=localeText('已完成净消耗','Completed net burn','完了分の推定追加消費');
  const timerPanel=form.querySelector('.fitness-rest');
  const timerValue=timerPanel.querySelector('[data-rest-time]');
  const submit=form.querySelector('[type=submit]');
  const reset=form.querySelector('[data-rest-action=reset]');
  const modal=$('#modal');
  let plan, finished, startedAt=0, deadline=0, timer;

  function stopRest(){
    clearTimeout(timer);
    deadline=0;
    timerPanel.hidden=true;
  }

  function tick(){
    if(!modal.open||!form.isConnected){stopRest();return;}
    const remaining=Math.max(0,Math.ceil((deadline-Date.now())/1000));
    timerValue.textContent=remaining+' s';
    if(!remaining){
      stopRest();
      if(native&&typeof Android.haptic==='function')Android.haptic();
      return;
    }
    timer=setTimeout(tick,Math.min(1000,Math.max(30,deadline-Date.now()-(remaining-1)*1000)));
  }

  modal.addEventListener('close',stopRest,{once:true});

  function actualWorkout(){
    if(!startedAt)return null;
    const completed=plan.moves.filter((_,index)=>finished[index].size);
    if(!completed.length)return null;
    let active=0, weighted=0;
    for(const [index,move] of plan.moves.entries()){
      const seconds=finished[index].size*move.activeSeconds;
      active+=seconds;
      weighted+=seconds*move.met;
    }
    const duration=Math.min(plan.minutes,Math.max(active/60,(Date.now()-startedAt)/60000));
    const minutes=Math.ceil(duration*10)/10;
    const idle=Math.max(0,minutes*60-active);
    return Fitness.exercise({
      kind:plan.kind,effort:plan.effort,weight:controls.weight.valueAsNumber,minutes,
      targetPart:plan.part,planMet:(weighted+idle*2.2)/(active+idle),planItems:completed.length
    });
  }

  function updateStatus(){
    const weight=controls.weight.valueAsNumber;
    const total=plan.moves.reduce((sum,move)=>sum+move.sets,0);
    const completed=finished.reduce((sum,sets)=>sum+sets.size,0);
    const estimate=actualWorkout();
    const expected=Fitness.exercise({...plan,targetPart:plan.part,weight});
    submit.disabled=!estimate;
    reset.hidden=!completed;
    for(const selection of selectors)selection.disabled=completed>0;
    const count=localeText('已完成 '+completed+' / '+total+' 组',completed+' / '+total+' sets completed',completed+' / '+total+' セット完了');
    const energy=estimate?loggedLabel+' +'+cal(Fitness.burn(estimate,profile))
      :expected?estimateLabel+' +'+cal(Fitness.burn(expected,profile))
      :localeText('输入体重后显示热量估算','Enter your weight for a calorie estimate','体重を入力すると消費量を推定');
    status.textContent=count+' · '+energy;
  }

  function setupPlan(){
    stopRest();
    startedAt=0;
    plan=buildFitnessPlan(controls.area.value,controls.equipment.value,Number(controls.duration.value));
    finished=plan.moves.map(()=>new Set());
    const phase=(label,minutes,cue)=>`<div class="fitness-plan-phase"><div><strong>${label}</strong><span>${minutesLabel(minutes)}</span></div><p>${cue}</p></div>`;
    content.innerHTML=phase(localeText('热身','Warm-up','ウォームアップ'),plan.phases.warm,localeText(
      '轻步走，活动本次训练涉及的关节，再做一轮轻负荷动作。','Walk gently, move the joints you will use, then rehearse the first move at an easy load.','軽く歩き、使う関節を動かしてから、最初の動作を軽い負荷で試します。'
    ))+`<ol class="fitness-plan-moves">${plan.moves.map((move,index)=>{
      const unit=move.timed?' s':localeText(' 次',' reps',' 回');
      const text=`${move.sets} × ${move.count}${unit} · ${localeText('休息','Rest','休憩')} ${move.rest} s`;
      return `<li><div class="fitness-plan-move-head"><strong>${fl(move.label)}</strong><span>${fl(Fitness.parts[move.muscle])}</span></div>
        <p class="fitness-plan-volume">${text}</p><p class="fitness-plan-cue">${fl(move.cue)}</p>
        <div class="fitness-set-checks" role="group" aria-label="${esc(fl(move.label))}">
          ${Array.from({length:move.sets},(_,set)=>`<button type="button" class="fitness-chip" data-move="${index}" data-set="${set}" aria-pressed="false"
            aria-label="${localeText('第 '+(set+1)+' 组','Set '+(set+1),'セット '+(set+1))}">${set+1}</button>`).join('')}
        </div></li>`;
    }).join('')}</ol>`+(plan.phases.finish?phase(localeText('有氧收尾','Cardio finish','有酸素の仕上げ'),plan.phases.finish,
      localeText('选择快走或单车，保持可持续的节奏。','Walk briskly or cycle at a sustainable pace.','速歩またはバイクを続けられるペースで行います。')):'')+
      phase(localeText('放松','Cool-down','クールダウン'),plan.phases.cool,localeText(
        '放慢节奏，让呼吸恢复，再轻柔拉伸训练部位。','Slow down, recover your breath, and gently stretch the muscles you used.','ペースを落として呼吸を整え、使った筋肉をやさしく伸ばします。'));
    updateStatus();
  }

  form.addEventListener('change',event=>{if(selectors.includes(event.target))setupPlan();});
  controls.weight.addEventListener('input',updateStatus);
  form.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(button.hasAttribute('data-set')){
      const index=Number(button.dataset.move), set=Number(button.dataset.set), checks=finished[index];
      const wasChecked=checks.has(set);
      if(wasChecked)checks.delete(set);
      else{
        if(!startedAt)startedAt=Date.now()-plan.moves[index].activeSeconds*1000;
        checks.add(set);
      }
      button.setAttribute('aria-pressed',String(!wasChecked));
      const hasCompleted=finished.some(group=>group.size);
      if(!hasCompleted)startedAt=0;
      stopRest();
      if(!wasChecked&&checks.size<plan.moves[index].sets){
        deadline=Date.now()+plan.moves[index].rest*1000;
        timerPanel.hidden=false;
        tick();
      }
      updateStatus();
    }else if(button.dataset.restAction==='skip'){
      stopRest();
    }else if(button.dataset.restAction==='extend'&&deadline){
      clearTimeout(timer);
      deadline+=15000;
      tick();
    }else if(button.dataset.restAction==='reset'){
      setupPlan();
      selectors[0].focus();
    }
  });
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const data=actualWorkout();
    if(data)saveFitnessWorkout(day,data);
  });
  setupPlan();
}
