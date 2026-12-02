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

function fitsSessionConstraints(name,constraints){
  if(constraints.quiet&&/jump|burpee|rope wave|high pull|thruster|swing|mountain climber/i.test(name))return false;
  if(constraints.noBench&&/bench|incline dumbbell|preacher|chest.supported/i.test(name))return false;
  return true;
}
function fitnessMovementPattern(englishName,cue){
  if(/triceps|wall push.up|arm extension|rope pushdown|kickback/i.test(englishName))return 'push';
  if(/curl/i.test(englishName))return 'pull';
  if(['push','press','overhead','triceps','fly'].includes(cue))return 'push';
  if(['row','pulldown','curl'].includes(cue))return 'pull';
  return cue;
}
function buildFitnessPlan(area,equipment,minutes,effort,variation=0,constraints={}){
  const pattern=Object.hasOwn(fitnessPlanPatterns,area)?fitnessPlanPatterns[area]:null;
  const part=pattern?.parts[0]||area;
  const equipmentIndex=Object.keys(fitnessEquipment).indexOf(equipment);
  const preset=fitnessPlanLevels[minutes]||fitnessPlanLevels[25];
  const level=effort?Object.values(fitnessPlanLevels).find(l=>l.effort===effort)||preset:preset;
  const kind=part==='cardio_mobility'?'hiit':equipment==='gym'?'weights':equipment;
  const extras=minutes<=30?0:minutes<=45?2:3;
  const pool=muscle=>fitnessMoveLibrary[muscle][equipmentIndex].filter(r=>
    fitsSessionConstraints(r[1],constraints)&&(muscle!=='arms'||!pattern||fitnessMovementPattern(r[1],r[3])===area));
  const row=(muscle,index)=>{
    const choices=pool(muscle);
    return {row:choices[(index+variation)%choices.length],muscle};
  };
  const push=area==='push'&&[
    row('chest',0),row('shoulders',0),row('arms',equipment==='dumbbell'?2:1),
    row('chest',1),row('shoulders',1),equipment==='bodyweight'?row('arms',2):row('chest',2)
  ];
  const pull=area==='pull'&&[
    row('back',0),row('arms',0),row('core',0),row('back',1),
    equipment==='dumbbell'?row('arms',1):equipment==='gym'?row('arms',2):row('back',2),row('core',1)
  ];
  const candidates=pattern?(push||pull).slice(0,3+extras)
    :[...[0,1,2].map(index=>row(part,index)),...fitnessPlanSupport[part].slice(0,extras).map(muscle=>row(muscle,0))];
  const seen=new Set();
  const rows=candidates.filter(({row})=>row&&!seen.has(row[1])&&seen.add(row[1]));
  const moves=rows.map(({row,muscle},index)=>{
    const [zh,en,ja,cue,amount,timed]=row;
    const sets=minutes<=10?1:minutes<=20?2:index>=3?3:level.sets;
    const count=Math.max(5,Math.round(amount*level.scale));
    const activeSeconds=timed?count:count*3.5;
    const met=(muscle==='cardio_mobility'?5.8:muscle==='fullbody'?6.6:muscle==='core'?4.1:5.1)
      +(level.effort==='light'?-0.6:level.effort==='vigorous'?0.7:0);
    return {label:[zh,en,ja],cue:fitnessMoveCues[cue],muscle,sets,count,timed,rest:level.rest,activeSeconds,met};
  });
  // The time budget includes setup, recovery, warm-up and cool-down.
  const phases=minutes<=10?{warm:1,finish:0,cool:1}:minutes<=20?{warm:2,finish:0,cool:2}:minutes===60?{warm:6,finish:12,cool:4}:minutes===45?{warm:5,finish:0,cool:4}:{warm:4,finish:0,cool:3};
  const available=(minutes-phases.warm-phases.finish-phases.cool)*60;
  // Leave time to change movements and recover. Scale the displayed prescription too.
  const transitions=Math.max(0,moves.length-1)*15;
  const minimumRest=moves.reduce((sum,m)=>sum+(m.sets-1)*15,0);
  const workLimit=Math.max(1,available-transitions-minimumRest);
  const requested=moves.reduce((sum,m)=>sum+m.sets*m.activeSeconds,0);
  if(requested>workLimit){
    for(const m of moves){
      m.count=Math.max(1,Math.floor(m.count*workLimit/requested));
      m.activeSeconds=m.timed?m.count:m.count*3.5;
    }
  }
  const active=moves.reduce((sum,m)=>sum+m.sets*m.activeSeconds,0);
  const activeBudget=Math.min(active,available);
  const restSlots=moves.reduce((sum,move)=>sum+move.sets-1,0);
  const restBudget=Math.floor((available-transitions-activeBudget)/Math.max(1,restSlots));
  for(const move of moves)move.rest=Math.min(move.rest,Math.max(1,restBudget));
  const scale=activeBudget/active;
  const recovery=available-active*scale;
  const exertion=moves.reduce((sum,move)=>sum+move.sets*move.activeSeconds*move.met*scale,0);
  const planMet=(exertion+recovery*2.2+(phases.warm*3.3+phases.finish*4.8+phases.cool*2.3)*60)/(minutes*60);
  return {part,equipment,minutes,moves,kind,effort:level.effort,phases,planMet};
}



// Additional entries share the same movement cues, equipment filters and session editor.
const extraMovements={
  chest:[
    ['墙壁俯卧撑|Wall push-up|壁腕立て','上斜俯卧撑|Incline push-up|インクラインプッシュアップ'],
    ['交替地板卧推|Alternating floor press|交互フロアプレス','单臂地板卧推|Single arm floor press|片腕フロアプレス'],
    ['坐姿推胸|Machine chest press|チェストプレス','蝴蝶机夹胸|Pec deck|ペックデック']],
  back:[
    ['俯卧 Y 提拉|Prone Y raise|プローンYレイズ','俯卧 T 提拉|Prone T raise|プローンTレイズ'],
    ['双哑铃俯身划船|Bent over dumbbell row|ダンベルベントロウ','哑铃上拉|Dumbbell pullover|ダンベルプルオーバー'],
    ['坐姿窄握划船|Close grip seated row|ナローシーテッドロウ','直臂下压|Straight arm pulldown|ストレートアームプルダウン']],
  shoulders:[
    ['肩胛俯卧撑|Scapular push-up|スキャプラプッシュアップ','靠墙滑臂|Wall slide|ウォールスライド'],
    ['哑铃前平举|Dumbbell front raise|ダンベルフロントレイズ','阿诺德推举|Arnold press|アーノルドプレス'],
    ['绳索肩外旋|Cable external rotation|ケーブル外旋','杠铃耸肩|Barbell shrug|バーベルシュラッグ']],
  arms:[
    ['窄距墙推|Close grip wall push-up|ナローウォールプッシュアップ','自阻力臂伸展|Self resisted triceps extension|自己抵抗トライセプス伸展'],
    ['交替旋后弯举|Alternating supinating curl|交互回外カール','哑铃腕弯举|Dumbbell wrist curl|リストカール'],
    ['绳索弯举|Cable curl|ケーブルカール','绳索过顶臂屈伸|Overhead cable extension|ケーブルオーバーヘッドエクステンション']],
  core:[
    ['仰卧交替触踵|Heel touches|ヒールタッチ','侧卧卷腹|Side lying crunch|サイドクランチ'],
    ['哑铃侧屈|Dumbbell side bend|ダンベルサイドベンド','哑铃俄罗斯转体|Dumbbell Russian twist|ダンベルツイスト'],
    ['绳索伐木|Cable wood chop|ケーブルウッドチョップ','器械卷腹|Machine crunch|マシンクランチ']],
  legs:[
    ['单腿臀桥|Single leg glute bridge|片脚ヒップリフト','站姿提踵|Standing calf raise|スタンディングカーフレイズ'],
    ['哑铃侧弓步|Dumbbell lateral lunge|ダンベルサイドランジ','哑铃提踵|Dumbbell calf raise|ダンベルカーフレイズ'],
    ['坐姿腿屈伸|Leg extension|レッグエクステンション','坐姿腿弯举|Seated leg curl|シーテッドレッグカール']],
  fullbody:[
    ['熊爬|Bear crawl|ベアクロール','侧向爬行|Lateral crawl|ラテラルクロール'],
    ['哑铃相扑硬拉|Dumbbell sumo deadlift|ダンベルスモウデッドリフト','哑铃交替提拉|Alternating dumbbell high pull|交互ダンベルハイプル'],
    ['壶铃硬拉|Kettlebell deadlift|ケトルベルデッドリフト','地雷杆推举|Landmine press|ランドマインプレス']],
  cardio_mobility:[
    ['站姿侧移|Standing side step|サイドステップ','站姿交替提膝|Standing knee lifts|交互ニーリフト'],
    ['单哑铃原地踏步|Single dumbbell march|片手ダンベルマーチ','轻哑铃交替前伸|Light alternating reach|軽負荷交互リーチ'],
    ['椭圆机热身|Elliptical warm-up|クロストレーナー準備運動','跑步机平地步行|Level treadmill walk|トレッドミル平地歩行']]
};
for(const [part,groups] of Object.entries(extraMovements)){
  groups.forEach((entries,i)=>{
    for(const names of entries){
      const timed=part==='cardio_mobility';
      fitnessMoveLibrary[part][i].push([...names.split('|'),'general',timed?40:10,timed]);
    }
  });
}
const loadLabels={
  total:['总重量 kg','Total kg','合計 kg'],pair:['两只哑铃 · 每只 kg','Two dumbbells · kg each','両手・片手あたり kg'],
  single:['单侧 kg','Single side kg','片側 kg'],machine:['器械标重 kg','Machine stack kg','マシン表示 kg'],
  body:['自重','Bodyweight','自重'],added:['额外负重 kg','Added kg','追加負荷 kg'],
  assisted:['辅助减重 kg','Assistance kg','補助 kg'],band:['弹力带','Resistance band','バンド']
};
const rowUnits={reps:['次','reps','回'],seconds:['秒','seconds','秒'],metres:['米','metres','m']};
const fitnessMoves=Object.entries(fitnessMoveLibrary).flatMap(([part,groups])=>groups.flatMap((rows,i)=>rows.map(row=>({
  id:row[1].toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''),part,equipment:Object.keys(fitnessEquipment)[i],
  label:row.slice(0,3),count:row[4],unit:row[5]?'seconds':'reps',cue:fitnessMoveCues[row[3]],pattern:fitnessMovementPattern(row[1],row[3])
}))));
// Bar movements are selected explicitly so the gym plan never assumes a particular station.
const pullupCue=['稳定躯干，控制下降。','Keep your trunk steady and lower with control.','体幹を安定させ、ゆっくり下ろす。'];
const pullupMovements=[
  ['pull-up','标准引体向上','Pull-up','懸垂','body', 'reps',6],
  ['wide-grip-pull-up','宽握引体向上','Wide-grip pull-up','ワイドグリップ懸垂','body','reps',6],
  ['close-grip-pull-up','窄握引体向上','Close-grip pull-up','ナローグリップ懸垂','body','reps',6],
  ['chin-up','反握引体向上','Chin-up','逆手懸垂','body','reps',6],
  ['neutral-grip-pull-up','中立握引体向上','Neutral-grip pull-up','ニュートラルグリップ懸垂','body','reps',6],
  ['band-assisted-pull-up','弹力带辅助引体向上','Band-assisted pull-up','バンド補助懸垂','band','reps',6],
  ['machine-assisted-pull-up','器械辅助引体向上','Machine-assisted pull-up','マシン補助懸垂','assisted','reps',6,
    ['配重越大，辅助越多。','A heavier counterweight provides more assistance.','カウンターウエイトが重いほど補助が大きくなる。']],
  ['kipping-pull-up','借力引体向上','Kipping pull-up','キッピング懸垂','body','reps',5,
    ['按借力技术单独记录。','Log this separately from strict pull-ups.','反動なしの懸垂と分けて記録する。']],
  ['butterfly-pull-up','蝶式引体向上','Butterfly pull-up','バタフライ懸垂','body','reps',5,
    ['按蝶式技术单独记录。','Log this separately from kipping and strict reps.','キッピングや反動なしの懸垂と分けて記録する。']],
  ['weighted-pull-up','负重引体向上','Weighted pull-up','加重懸垂','added','reps',5],
  ['eccentric-pull-up','离心引体向上','Eccentric pull-up','ネガティブ懸垂','body','reps',4],
  ['dead-hang','悬垂','Dead hang','デッドハング','body','seconds',20,
    ['按悬垂时长记录。','Record the duration of the hang.','ぶら下がった時間を記録する。']]
];
for(const [id,zh,en,ja,loadMode,unit,count,cue] of pullupMovements){
  fitnessMoves.push({id,part:'back',equipment:'gym',label:[zh,en,ja],loadMode,unit,count,cue:cue||pullupCue,
    pattern:'vertical-pull',activityType:loadMode==='assisted'?'weights':'bodyweight'});
}
const movementById=new Map(fitnessMoves.map(m=>[m.id,m]));
const fitnessAliases={'引体':'yinti yt pull-up pullup','悬垂':'xuanchui xc hang 懸垂','卧推':'wotui wt chest press','下拉':'xiala xl pull down','深蹲':'shendun sd squat','划船':'huachuan hc rowing','硬拉':'yingla yl deadlift','俯卧撑':'fuwocheng fwc pushup','侧平举':'cepingju cpj','跑步':'paobu pb','步行':'buxing bx','游泳':'youyong yy','羽毛球':'yumaoqiu ymq'};
const catalogFitness=typeof module!=='undefined'?require('./fitness.js'):Fitness;
const catalogFood=typeof module!=='undefined'?require('./food-diary.js'):FoodDiary;
const catalogue=fitnessMoves.map(m=>({...m,type:'move'})).concat(Object.entries(catalogFitness.kinds).map(([id,k])=>({id,type:'activity',label:k.label,equipment:'',part:''})));
for(const item of catalogue){
  item.terms=[...item.label,...Object.entries(fitnessAliases).filter(([zh])=>item.label[0].includes(zh)).flatMap(([,a])=>a.split(' '))].map(catalogFood.normalize);
}
const fitnessFavorites=()=>state.foodDiary.favoriteMoves||[];
function showFitnessCatalog(query='',equipment='',favoritesOnly=false,adding=false){
  const title=fl(['搜运动或动作','Search activities and movements','運動・種目を検索']);
  dialog(`<h2>${title}</h2><div class="fitness-library"><input type="search" id="move-query" aria-label="${title}" placeholder="${esc(fl(['名称、拼音或英文','Name, pinyin or English','名前・英語で検索']))}" value="${esc(query)}">
    <div class="fitness-library-tools">${fselect('equipment',fl(['可用器材','Equipment','器具']),[['',fl(['全部','All','すべて'])],...byLabel(fitnessEquipment)],equipment)}
    <button type="button" class="fitness-chip" id="move-favorites" aria-pressed="${favoritesOnly}">${fl(['我的收藏','Favourites','お気に入り'])}</button></div><div class="fitness-search-results"></div></div>`);
  const field=$('#move-query'),filter=$('#modal [name=equipment]'),results=$('#modal .fitness-search-results');
  let limit=12;
  function render(){
    const text=FoodDiary.normalize(field.value.trim()),fav=fitnessFavorites();
    const ranked=catalogue.flatMap(item=>{
      if(adding&&item.type!=='move')return [];
      if(filter.value&&item.equipment!==filter.value||favoritesOnly&&!fav.includes(item.id))return [];
      const rank=!text?3:item.terms.includes(text)?0:item.terms.some(s=>s.startsWith(text))?1:item.terms.some(s=>s.includes(text))?2:4;
      return rank===4?[]:[{item,rank}];
    }).sort((a,b)=>a.rank-b.rank||Number(fav.includes(b.item.id))-Number(fav.includes(a.item.id)));
    results.innerHTML=ranked.slice(0,limit).map(({item})=>`<div class="fitness-result"><button type="button" data-choose="${item.id}"><strong>${esc(fl(item.label))}</strong><small>${item.part?fl(Fitness.parts[item.part])+' · '+fl(fitnessEquipment[item.equipment]):fl(Fitness.categories[Fitness.kinds[item.id].category])}</small></button><button type="button" class="fitness-chip" data-star="${item.id}" aria-pressed="${fav.includes(item.id)}" aria-label="${esc(fl(['收藏','Favourite','お気に入り'])+' '+fl(item.label))}">${fav.includes(item.id)?'★':'☆'}</button></div>`).join('')||
      `<p>${fl(['没有匹配项','No matches','該当なし'])}</p><button class="btn secondary" data-custom>${(adding?fl(['清空筛选','Clear filters','絞り込みを解除']):fl(['自定义运动','Log a custom activity','自由入力で記録']))}</button>`;
    if(ranked.length>limit)results.insertAdjacentHTML('beforeend',`<button class="btn ghost" data-more>${fl(['更多结果','More results','さらに表示'])}</button>`);
  }
  field.oninput=filter.onchange=()=>{limit=12;render();};
  $('#move-favorites').onclick=e=>{favoritesOnly=!favoritesOnly;e.currentTarget.setAttribute('aria-pressed',favoritesOnly);render();};
  results.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-more')){limit+=24;render();return;}
    if(b.dataset.star){const fav=fitnessFavorites(),id=b.dataset.star;updateFoodDiary({...state.foodDiary,favoriteMoves:fav.includes(id)?fav.filter(x=>x!==id):[...fav,id]});render();return;}
    const item=catalogue.find(x=>x.id===b.dataset.choose);
    if(item?.type==='move'){showFitnessPlan('',item);return;}
    if(adding&&!item){field.value='';filter.value='';favoritesOnly=false;render();return;}
    showFitnessWorkout({kind:item?.id||'other',movement:item?'':field.value,effort:'moderate'});
  };
  render();field.focus();
}


if(typeof module!=='undefined')module.exports={buildFitnessPlan,fitnessMoveLibrary,fitnessMoves};
