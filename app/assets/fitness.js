(function(root){
  'use strict';

  const number = (n,min,max) => Number.isFinite(n) && n>=min && n<=max;
  const parts=Object.freeze({
    chest:['胸部','Chest','胸'],back:['背部','Back','背中'],shoulders:['肩部','Shoulders','肩'],
    arms:['手臂','Arms','腕'],core:['核心','Core','体幹'],legs:['臀腿','Glutes & legs','脚・臀部'],
    fullbody:['全身','Full body','全身'],cardio_mobility:['心肺与恢复','Cardio & recovery','心肺・回復']
  });
  const categories=Object.freeze({
    cardio:['有氧耐力','Cardio','有酸素'],
    strength:['力量器械','Strength','筋力'],
    sports:['球类竞技','Sports','球技・競技'],
    mobility:['身心恢复','Recovery','回復']
  });
  const goals=Object.freeze({maintain:0,cut_mild:-300,cut:-500,bulk:250});
  const strokes=Object.freeze({
    freestyle:['自由泳','Freestyle','クロール'],breaststroke:['蛙泳','Breaststroke','平泳ぎ'],
    backstroke:['仰泳','Backstroke','背泳ぎ'],butterfly:['蝶泳','Butterfly','バタフライ']
  });
  const formats=Object.freeze({
    climb:{boulder:['抱石','Bouldering','ボルダリング'],easy:['攀岩 · 低至中等难度','Climbing · easy to moderate','クライミング・低～中難度']},
    dance:{contemporary:['现代舞','Contemporary','コンテンポラリー'],jazz:['爵士舞','Jazz dance','ジャズダンス']},

    badminton:{doubles:['双打','Doubles','ダブルス'],singles:['单打','Singles','シングルス']},
    tennis:{doubles:['双打','Doubles','ダブルス'],singles:['单打','Singles','シングルス']},
    basketball:{shooting:['投篮','Shooting drills','シュート練習'],half:['半场','Half court','ハーフコート'],full:['全场','Full court','フルコート']}
  });
  const formatLevels={climb:{boulder:8.8,easy:5.8},dance:{contemporary:3.8,jazz:4.5},badminton:{doubles:5.5,singles:7},tennis:{doubles:5,singles:7.3},
    basketball:{shooting:4.5,half:6.5,full:8}};
  const strength=['targetPart','movement','load','sets','reps','rest'];
  const kinds=Object.freeze(Object.fromEntries([
    ['run','cardio',['跑步','Running','ランニング'],['distance','pace','elevation','activeMinutes']],
    ['treadmill','cardio',['跑步机','Treadmill','トレッドミル'],['distance','pace','grade','activeMinutes']],
    ['walk','cardio',['步行','Walking','ウォーキング'],['distance','pace','grade','activeMinutes']],
    ['hiking','cardio',['徒步登山','Hiking','ハイキング'],['distance','elevation','load','activeMinutes']],
    ['outdoor_bike','cardio',['户外骑行','Outdoor cycling','サイクリング'],['distance','elevation','watts','activeMinutes']],
    ['bike','cardio',['动感单车','Stationary cycling','エアロバイク'],['distance','watts','level']],
    ['stairs','cardio',['爬楼机','Stair climber','ステアクライマー'],['floors','steps','level']],
    ['row','cardio',['划船机','Rowing machine','ローイングマシン'],['distance','watts','level']],
    ['elliptical','cardio',['椭圆机','Elliptical','クロストレーナー'],['distance','level']],
    ['jump_rope','cardio',['跳绳','Jump rope','縄跳び'],['jumpCount','sets']],
    ['swim','cardio',['游泳','Swimming','水泳'],['swimMetres','stroke']],
    ['hiit','cardio',['间歇训练','HIIT','HIITトレーニング'],['movement','sets','rest']],
    ['weights','strength',['器械或自由重量','Weights / machines','マシン・フリーウエイト'],strength],
    ['dumbbell','strength',['哑铃训练','Dumbbell training','ダンベル'],strength],
    ['barbell','strength',['杠铃训练','Barbell training','バーベル'],strength],
    ['cable','strength',['龙门架','Cable machine','ケーブルマシン'],strength],
    ['kettlebell','strength',['壶铃训练','Kettlebell training','ケトルベル'],strength],
    ['bodyweight','strength',['自重训练','Bodyweight training','自重トレーニング'],strength.filter(key=>key!=='load')],
    ['core','strength',['核心与腹肌','Core & abs','体幹・腹筋'],['movement','sets','reps','rest']],
    ['badminton','sports',['羽毛球','Badminton','バドミントン'],['movement'],[4,5.5,7]],
    ['table_tennis','sports',['乒乓球','Table tennis','卓球'],['movement'],[3,4,5.5]],
    ['basketball','sports',['篮球','Basketball','バスケットボール'],['movement'],[4.5,6.5,8]],
    ['tennis','sports',['网球','Tennis','テニス'],['movement'],[4,5,7.3]],
    ['football','sports',['足球','Football','サッカー'],['movement'],[4.5,7,10]],
    ['boxing','sports',['拳击与搏击操','Boxing','ボクシング'],['movement'],[5.5,7.8,9.8]],
    ['yoga','mobility',['瑜伽','Yoga','ヨガ'],['movement'],[2.5,3.3,4]],
    ['pilates','mobility',['普拉提','Pilates','ピラティス'],['movement'],[2.8,3,4.5]],
    ['stretching','mobility',['拉伸与放松','Stretching','ストレッチ'],['movement'],[2.3,2.3,2.3]],
    ...[
      ['trail','cardio',['越野跑','Trail running','トレイルラン']],['commute','cardio',['骑车通勤','Bicycle commute','自転車通勤']],
      ['dance','cardio',['舞蹈','Dance','ダンス']],['skate','sports',['轮滑','Inline skating','インラインスケート']],
      ['volleyball','sports',['排球','Volleyball','バレーボール']],['climb','sports',['攀岩与抱石','Climbing & bouldering','クライミング']],
      ['kayak','sports',['皮划艇','Kayaking','カヤック']],['baseball','sports',['棒球','Baseball','野球']],
      ['ski','sports',['高山滑雪（滑行时段）','Downhill skiing (active time)','アルペンスキー（滑走時間）']],['tai_chi','mobility',['太极','Tai chi','太極拳']],
      ['band','strength',['弹力带训练','Resistance bands','バンドトレーニング']],['circuit','strength',['循环训练','Circuit training','サーキット']],
      ['mobility','mobility',['关节活动度','Mobility drills','可動域運動']]
    ].map(([id,cat,label])=>[id,cat,label,cat==='strength'?strength:id==='commute'?['movement','distance']:['movement']]),
    ['square_dance','cardio',["广场舞","Chinese square dance","中国広場ダンス"],['activeMinutes']],
    ['aerobics','cardio',["健身操","Aerobic exercise","エアロビクス"],['activeMinutes']],
    ['step_aerobics','cardio',["踏板操（低踏板）","Low step aerobics","ステップエアロビクス"],['activeMinutes']],
    ['jog','cardio',["慢跑","Jogging","ジョギング"],['activeMinutes']],
    ['dog_walk','cardio',["遛狗","Walking the dog","犬の散歩"],['activeMinutes']],
    ['water_aerobics','cardio',["水中健身操","Water aerobics","水中エアロビクス"],['activeMinutes']],
    ['ballroom','cardio',["交谊舞（快节奏）","Fast ballroom dance","社交ダンス・速め"],['activeMinutes']],
    ['frisbee','sports',["休闲飞盘","Recreational frisbee","フリスビー"],['activeMinutes']],
    ['ultimate','sports',["极限飞盘","Ultimate frisbee","アルティメット"],['activeMinutes']],
    ['golf','sports',["高尔夫","Golf","ゴルフ"],['activeMinutes']],
    ['squash','sports',["壁球","Squash","スカッシュ"],['activeMinutes']],
    ['bowling','sports',["保龄球","Indoor bowling","ボウリング"],['activeMinutes']],
    ['billiards','sports',["台球","Billiards","ビリヤード"],['activeMinutes']],
    ['cricket','sports',["板球","Cricket","クリケット"],['activeMinutes']],
    ...[
      ['pickleball','sports','匹克球','Pickleball','ピックルボール'],
      ['padel','sports','板式网球','Padel','パデル'],
      ['petanque','sports','法式滚球','Pétanque','ペタンク'],
      ['bocce','sports','意式滚球','Bocce','ボッチェ'],
      ['handball','sports','手球','Handball','ハンドボール'],
      ['rugby','sports','橄榄球','Rugby','ラグビー'],
      ['american_football','sports','美式橄榄球','American football','アメリカンフットボール'],
      ['softball','sports','垒球','Softball','ソフトボール'],
      ['sepak_takraw','sports','藤球','Sepak takraw','セパタクロー'],
      ['footbag','sports','花式毽球','Footbag','フットバッグ'],
      ['jianzi','sports','踢毽子','Jianzi','ジェンズ'],
      ['lacrosse','sports','长曲棍球','Lacrosse','ラクロス'],
      ['field_hockey','sports','陆地曲棍球','Field hockey','フィールドホッケー'],
      ['ice_hockey','sports','冰球','Ice hockey','アイスホッケー'],
      ['floorball','sports','地板球','Floorball','フロアボール'],
      ['broomball','sports','冰上扫帚球','Broomball','ブルームボール'],
      ['curling','sports','冰壶','Curling','カーリング'],
      ['archery','sports','射箭','Archery','アーチェリー'],
      ['fencing','sports','击剑','Fencing','フェンシング'],
      ['judo','sports','柔道','Judo','柔道'],
      ['karate','sports','空手道','Karate','空手道'],
      ['taekwondo','sports','跆拳道','Taekwondo','テコンドー'],
      ['bjj','sports','巴西柔术','Brazilian jiu-jitsu','ブラジリアン柔術'],
      ['wrestling','sports','摔跤','Wrestling','レスリング'],
      ['kendo','sports','剑道','Kendo','剣道'],
      ['muay_thai','sports','泰拳','Muay Thai','ムエタイ'],
      ['sanda','sports','散打','Sanda','散打'],
      ['capoeira','sports','卡波耶拉','Capoeira','カポエイラ'],
      ['hula_hoop','cardio','呼啦圈','Hula hoop','フラフープ'],
      ['trampoline','cardio','蹦床','Trampoline','トランポリン'],
      ['orienteering','cardio','定向越野','Orienteering','オリエンテーリング'],
      ['nordic_walk','cardio','北欧式健走','Nordic walking','ノルディックウォーキング'],
      ['rucking','cardio','负重快走','Rucking','ラッキング'],
      ['scooter','cardio','脚蹬滑板车','Kick scooter','キックスケーター'],
      ['inline_speed','sports','速度轮滑','Inline speed skating','インラインスピードスケート'],
      ['skateboard','sports','滑板','Skateboarding','スケートボード'],
      ['parkour','sports','跑酷','Parkour','パルクール'],
      ['slackline','sports','走扁带','Slacklining','スラックライン'],
      ['unicycle','sports','独轮车','Unicycling','一輪車'],
      ['bmx','sports','小轮车 BMX','BMX','BMX'],
      ['mountain_bike','cardio','山地骑行','Mountain biking','マウンテンバイク'],
      ['e_bike','cardio','电助力骑行','E-bike','電動アシスト自転車'],
      ['snowboard','sports','单板滑雪','Snowboarding','スノーボード'],
      ['cross_country_ski','cardio','越野滑雪','Cross-country skiing','クロスカントリースキー'],
      ['snowshoe','cardio','雪鞋徒步','Snowshoeing','スノーシュー'],
      ['ice_skating','sports','滑冰','Ice skating','アイススケート'],
      ['figure_skating','sports','花样滑冰','Figure skating','フィギュアスケート'],
      ['sledding','sports','雪橇滑行','Sledding','そり滑り'],
      ['sup','sports','站立式桨板','Stand-up paddleboarding','スタンドアップパドル'],
      ['canoe','sports','划独木舟','Canoeing','カヌー'],
      ['dragon_boat','sports','划龙舟','Dragon boat racing','ドラゴンボート'],
      ['rowing_water','cardio','赛艇划船','On-water rowing','ローイング競技'],
      ['openwater_swim','cardio','公开水域游泳','Open-water swimming','オープンウォータースイミング'],
      ['water_polo','sports','水球','Water polo','水球'],
      ['artistic_swim','sports','花样游泳','Artistic swimming','アーティスティックスイミング'],
      ['surfing','sports','冲浪','Surfing','サーフィン'],
      ['windsurfing','sports','帆板','Windsurfing','ウィンドサーフィン'],
      ['kitesurfing','sports','风筝冲浪','Kitesurfing','カイトサーフィン'],
      ['snorkeling','sports','浮潜','Snorkeling','シュノーケリング'],
      ['scuba','sports','水肺潜水','Scuba diving','スクーバダイビング'],
      ['horseback','sports','骑马','Horseback riding','乗馬'],
      ['discgolf','sports','飞盘高尔夫','Disc golf','ディスクゴルフ'],
      ['wheelchair_basketball','sports','轮椅篮球','Wheelchair basketball','車いすバスケットボール'],
      ['wheelchair_tennis','sports','轮椅网球','Wheelchair tennis','車いすテニス'],
      ['handcycling','cardio','手摇自行车','Handcycling','ハンドサイクル'],
      ['boccia','sports','硬地滚球','Boccia','ボッチャ'],
      ['goalball','sports','盲人门球','Goalball','ゴールボール'],
      ['pound','cardio','鼓棒有氧','Drumstick aerobics','ドラムスティックエクササイズ'],
      ['dance_game','cardio','体感舞蹈游戏','Dance rhythm game','ダンスリズムゲーム'],
      ['boxing_game','cardio','体感拳击','Motion-control boxing','体感ボクシング'],
      ['pole_dance','sports','钢管舞','Pole dance','ポールダンス'],
      ['aerial_silks','sports','空中绸吊','Aerial silks','エアリアルシルク'],
      ['aerial_hoop','sports','空中吊环','Aerial hoop','エアリアルフープ'],
      ['qigong','mobility','气功','Qigong','気功'],
      ['baduanjin','mobility','八段锦','Baduanjin','八段錦'],
      ['foam_rolling','mobility','泡沫轴放松','Foam rolling','フォームローラー'],
      ['reformer','mobility','器械普拉提','Reformer Pilates','リフォーマーピラティス'],
      ['aerial_yoga','mobility','空中瑜伽','Aerial yoga','空中ヨガ'],
      ['dance_salsa','cardio','萨尔萨舞','Salsa dancing','サルサ'],
      ['dance_break','sports','霹雳舞','Breaking','ブレイキン'],
      ['dance_ballet','mobility','芭蕾训练','Ballet training','バレエ'],
      ['dance_tap','cardio','踢踏舞','Tap dancing','タップダンス'],
      ['dance_zumba','cardio','尊巴','Zumba','ズンバ'],
      ['battle_rope','strength','战绳','Battle ropes','バトルロープ'],
      ['sled_push','strength','推雪橇训练','Sled push','スレッドプッシュ'],
      ['sled_pull','strength','拉雪橇训练','Sled pull','スレッドプル'],
      ['farmer_carry','strength','农夫行走','Farmer carry','ファーマーズキャリー'],
      ['sandbag','strength','沙袋负重训练','Sandbag training','サンドバッグトレーニング'],
      ['strongman','strength','大力士训练','Strongman training','ストロングマン'],
      ['weightlifting','strength','奥林匹克举重','Olympic weightlifting','ウエイトリフティング'],
      ['powerlifting','strength','力量举','Powerlifting','パワーリフティング'],
      ['gymnastics','sports','体操','Gymnastics','体操競技'],
      ['rhythmic_gymnastics','sports','艺术体操','Rhythmic gymnastics','新体操'],
      ['discus','sports','掷铁饼','Discus throw','円盤投げ'],
      ['javelin','sports','掷标枪','Javelin throw','やり投げ'],
      ['shot_put','sports','推铅球','Shot put','砲丸投げ'],
      ['high_jump','sports','跳高','High jump','走高跳'],
      ['long_jump','sports','跳远','Long jump','走幅跳'],
      ['pole_vault','sports','撑杆跳','Pole vault','棒高跳'],
      ['obstacle_race','sports','障碍赛','Obstacle course racing','障害物レース'],
      ['trail_ultra','cardio','超长距离越野跑','Ultratrail running','ウルトラトレイル'],
      ['race_walk','cardio','竞走','Race walking','競歩'],
      ['stair_running','cardio','跑楼梯','Stair running','階段ランニング']
    ].map(([id,category,...label])=>[id,category,label,category==='strength'?strength:['movement'],null,true]),
    ['other','mobility',['其他运动','Other exercise','その他の運動'],['movement','activeMinutes'],[2.5,4,7]]
  ].map(([id,category,label,fields,levels,unrated=false])=>[id,{category,label,fields:category==='sports'?[...fields,'activeMinutes']:fields,levels,unrated}])));
  const ranges={activeMinutes:[0,720],distance:[0.01,300],pace:[2,60],elevation:[0,20000],grade:[-25,30],
    floors:[0,3000],steps:[0,100000],level:[0,100],load:[0,1000],sets:[1,1000],
    reps:[1,1000],rest:[0,3600],watts:[0,2000],swimMetres:[1,30000],jumpCount:[1,50000],avgHr:[40,230]};
  const factors=[1.2,1.35,1.5,1.65];
  const effortIndex={light:0,moderate:1,vigorous:2};
  const secondsPerRep=3.5;
  const durationSources=['sets','reps','distance','default'];
  const defaultMinutes={cardio:30,strength:10,sports:30,mobility:10};
  const defaultSpeed={run:8,jog:7,walk:4.8,hiking:4,outdoor_bike:15,bike:15,commute:15,trail:7,treadmill:6};
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

  function withDefaultDuration(workout){
    if(workout.minutes!=null||!Object.hasOwn(kinds,workout.kind))return workout;
    const {sets,reps,rest,distance,pace,activeMinutes,kind}=workout;
    let minutes=defaultMinutes[kinds[kind].category];
    let durationEstimate='default';
    if(number(reps,1,1000)&&Number.isInteger(reps)){
      const hasSets=Number.isInteger(sets)&&number(sets,1,1000);
      const count=hasSets?sets:Math.ceil(reps/10);
      const restSeconds=number(rest,0,3600)?rest:hasSets?60:120;
      const totalReps=hasSets?sets*reps:reps;
      minutes=(totalReps*secondsPerRep+(count-1)*restSeconds)/60;
      durationEstimate=hasSets?'sets':'reps';
    }else if(number(distance,0.01,300)&&(number(pace,2,60)||Object.hasOwn(defaultSpeed,kind))){
      minutes=distance*(number(pace,2,60)?pace:60/defaultSpeed[kind]);
      durationEstimate='distance';
    }
    return {...workout,minutes:clamp(Math.ceil(Math.max(minutes,activeMinutes??0)*10)/10,0.1,720),durationEstimate};
  }

  function profile(p){
    if(!p||!number(p.age,19,78)||!Number.isInteger(p.age)||!number(p.cm,100,250)||
       !number(p.kg,30,400)||!['male','female'].includes(p.sex)||!Number.isInteger(p.activity)||!number(p.activity,0,factors.length-1))return null;
    const split=p.split;
    if(!Array.isArray(split)||split.length!==3||
       !split.every((n,i)=>number(n,[10,20,45][i],[35,35,65][i]))||
       Math.abs(split.reduce((a,b)=>a+b,0)-100)>0.001)return null;
    const result={age:p.age,cm:p.cm,kg:p.kg,sex:p.sex,activity:p.activity,split:[...split]};
    if(p.energyMode==='tdee'||p.energyMode==='routine-plus-training')result.energyMode=p.energyMode;
    if(number(p.bodyFat,4,60)){
      result.bodyFat=p.bodyFat;
      if(typeof p.bodyFatMethod==='string'&&p.bodyFatMethod.trim())result.bodyFatMethod=p.bodyFatMethod.trim().slice(0,60);
    }
    if(number(p.restHr,35,120))result.restHr=p.restHr;
    if(Object.hasOwn(goals,p.goalMode))result.goalMode=p.goalMode;
    return result;
  }

  // A set stores the load convention explicitly so two dumbbells are counted only once.
  const loadModes=['total','pair','single','machine','body','assisted','added','band'];
  function cleanSets(rows){
    if(!Array.isArray(rows)||rows.length>250)return null;
    const clean=[];
    for(const r of rows){
      if(!r||typeof r.name!=='string'||!r.name.trim()||!loadModes.includes(r.mode)||
        !['reps','seconds','metres'].includes(r.unit)||!number(r.count,0.1,9000)||
        (r.unit==='reps'&&!Number.isInteger(r.count))||
        (r.kg!=null&&!number(r.kg,0,1000))||
        (r.side!=null&&!['left','right'].includes(r.side))||
        (r.seconds!=null&&!number(r.seconds,0.1,7200))||
        (r.rir!=null&&(!Number.isInteger(r.rir)||!number(r.rir,0,10))))return null;
      clean.push({moveId:String(r.moveId||'').slice(0,90),name:r.name.trim().slice(0,80),mode:r.mode,unit:r.unit,
        count:r.count,kg:r.kg??null,warm:r.warm===true,side:r.side||null,
        seconds:r.seconds??null,rir:r.rir??null,equipmentNote:typeof r.equipmentNote==='string'?r.equipmentNote.trim().slice(0,60):''});
    }
    return clean;
  }
  function volume(rows,includeWarm=false){
    return rows.reduce((sum,r)=>r.unit==='reps'&&(includeWarm||!r.warm)&&['pair','single','total','machine','added'].includes(r.mode)
      ?sum+(r.kg||0)*r.count*(r.mode==='pair'?2:1):sum,0);
  }
  const speedLimits = {outdoor_bike:[3,80],commute:[3,60],run:[3,35],treadmill:[1,30],walk:[0.5,10]};
  const modelSpeedLimits = {outdoor_bike:[8,45],run:[6.4,23],walk:[2,8]};
  const wattLimits = {bike:1500,outdoor_bike:1500,row:1200};
  const movingMinutes=e=>e.version===2&&e.activeMinutes>0?e.activeMinutes:e.minutes;

  function validity(e){
    if(!e||!number(e.minutes,0.1,720)||!Object.hasOwn(kinds,e.kind))return {status:'incomplete'};
    const speedField=Number.isFinite(e.distance)?'distance':Number.isFinite(e.pace)?'pace':null;
    const speed=speedField==='distance'?e.distance/movingMinutes(e)*60:speedField==='pace'?60/e.pace:null;
    const limit=speedLimits[e.kind];
    if(limit&&speed!=null&&!number(speed,...limit))return {status:'implausible',field:speedField,value:speed,limit};
    if(wattLimits[e.kind]&&e.watts!=null&&!number(e.watts,0,wattLimits[e.kind]))
      return {status:'implausible',field:'watts',value:e.watts,limit:[0,wattLimits[e.kind]]};
    const rates={swim:['swimMetres',5,120],jump_rope:['jumpCount',20,300]};
    const rate=rates[e.kind];
    if(rate){
      const [field,min,max]=rate;
      const total=e[field]??(e.kind==='swim'&&e.distance!=null?e.distance*1000:e.kind==='jump_rope'?e.reps:null);
      if(total!=null&&!number(total/e.minutes,min,max))return {status:'implausible',field,value:total/e.minutes,limit:[min,max]};
    }
    if(e.manual!=null)return {status:'ok'};
    if(e.weight==null)return {status:'incomplete'};
    const model=modelSpeedLimits[e.kind];
    if(model&&speed!=null&&!(e.kind==='outdoor_bike'&&e.watts!=null)&&!number(speed,...model))
      return {status:'out-of-model',field:speedField,value:speed,limit:model};
    return {status:'ok'};
  }

  function inputIssue(e,{historical=false}={}){
    for(const key of ['sets','reps','jumpCount','floors','steps']){
      if(e[key]!=null&&!Number.isInteger(e[key]))return key;
    }
    if(e.activeMinutes!=null&&(e.activeMinutes>e.minutes||
      (e.activeMinutes===0&&(e.distance||e.pace))))return 'activeMinutes';
    if(e.minutes!=null&&e.sets>1&&e.rest*(e.sets-1)>60*e.minutes)return 'rest';
    if(historical)return '';
    const check=validity(e);
    return check.status==='implausible'?check.field:'';
  }

  const estimateStates=['ok','out-of-model','implausible','incomplete'];
  const exerciseModel='fitness-2026.12.1';
  const cyclingModel='bike-interp-2024.3';
  const activityGroups={bicycling:'01','conditioning-exercise':'02',dancing:'03',running:'12',
    sports:'15',walking:'17','water-activities':'18','winter-activities':'19',
    'home-activities':'05','lawn-garden':'08',transportation:'16','video-games':'22'};
  function activityReference(row){
    if(!row||!Object.hasOwn(activityGroups,row.group)||typeof row.code!=='string'||
       !/^\d{5}$/.test(row.code)||!row.code.startsWith(activityGroups[row.group])||
       !number(row.met,1,25)||typeof row.title!=='string'||!row.title.trim()||row.title.length>220)return null;
    return {group:row.group,code:row.code,met:row.met,title:row.title.trim()};
  }
  const snapshotFields = ['minutes','weight','distance','pace','watts','elevation','grade','activeMinutes',
    'planMet','manual','avgHr','steps','floors','jumpCount','swimMetres','sets','reps','rest','level'];
  function snapshotInputs(data) {
    const inputs = Object.fromEntries(snapshotFields.filter(key=>Number.isFinite(data[key])).map(key=>[key,data[key]]));
    if(Object.hasOwn(kinds,data.kind))inputs.kind=data.kind;
    if(['light','moderate','vigorous'].includes(data.effort))inputs.effort=data.effort;
    if(['active','total'].includes(data.manualType))inputs.manualType=data.manualType;
    return inputs;
  }
  function cleanSnapshot(snapshot){
    if(!snapshot||![2,3].includes(snapshot.version)||!number(snapshot.intensity,0,100)||
       !Object.hasOwn(methods,snapshot.method))return null;
    const {version,net,gross,intensity,method}=snapshot;
    if(version===2)return [net,gross].every(v=>number(v,0,100000))?{version,net,gross,intensity,method}:null;
    const {resting,status,modelVersion,restingBasis}=snapshot;
    if(![net,gross,resting].every(v=>v===null||number(v,0,100000))||!estimateStates.includes(status)||
       typeof modelVersion!=='string'||!/^[-a-z0-9.]{1,40}$/i.test(modelVersion)||
       !['profile-mifflin','profile-katch','standard-1met',null].includes(restingBasis))return null;
    const compendiumCodes=Array.isArray(snapshot.compendiumCodes)
      ?snapshot.compendiumCodes.filter(code=>typeof code==='string'&&/^\d{5}$/.test(code)).slice(0,6):[];
    const inputs=snapshotInputs(snapshot.inputs||{});
    return {version,net,gross,resting,intensity,method,status,modelVersion,restingBasis,compendiumCodes,inputs};
  }

  function exercise(e,{historical=false}={}){
    const untimed=e?.version===2&&e.durationUnknown===true&&e.minutes===null;
    if(!e||!Object.hasOwn(kinds,e.kind)||(!untimed&&!number(e.minutes,0.1,720))||
       !['moderate','vigorous','light'].includes(e.effort)||(e.weight==null?e.version!==2:!number(e.weight,30,400)))return null;
    const result={kind:e.kind,minutes:e.minutes,effort:e.effort,weight:e.weight};
    if(typeof e.movementId==='string'&&/^[a-z0-9][a-z0-9-]{0,89}$/.test(e.movementId))result.movementId=e.movementId;
    if(untimed)result.durationUnknown=true;
    if(e.version===2){
      if(!untimed&&durationSources.includes(e.durationEstimate))result.durationEstimate=e.durationEstimate;
      if(inputIssue(e,{historical}))return null;
      result.version=2;
      if(e.setLog!=null){
        const rows=cleanSets(e.setLog);
        if(!rows)return null;
        result.setLog=rows;
      }
      if(number(e.pausedSeconds,0,604800))result.pausedSeconds=e.pausedSeconds;
      if(e.phases&&typeof e.phases==='object'){
        result.phases=Object.fromEntries(['warm','cool','finish'].filter(k=>number(e.phases[k],0,60)).map(k=>[k,e.phases[k]]));
      }
      if(number(e.workSeconds,0,e.minutes*60+0.01))result.workSeconds=e.workSeconds;
      const snapshot=cleanSnapshot(e.snapshot);
      if(snapshot)result.snapshot=snapshot;
    }
    if(e.kind==='swim'&&e.swimMetres==null&&number(e.distance,0.001,30))e={...e,swimMetres:e.distance*1000};
    if(e.kind==='jump_rope'&&e.jumpCount==null&&e.reps!=null)e={...e,jumpCount:e.reps};
    for(const name of kinds[e.kind].fields){
      if(e[name]==null||e[name]==='')continue;
      if(name==='movement'){if(typeof e[name]!=='string')return null;result[name]=e[name].trim().slice(0,80);}
      else if(name==='targetPart'||name==='stroke'){
        if(!Object.hasOwn(name==='targetPart'?parts:strokes,e[name]))return null;
        result[name]=e[name];
      } else {
        if(!number(e[name],...ranges[name]))return null;
        result[name]=e[name];
      }
    }
    if(number(e.avgHr,...ranges.avgHr))result.avgHr=e.avgHr;
    if(Object.hasOwn(parts,e.targetPart))result.targetPart=e.targetPart;
    if(result.load!=null&&['assisted','added'].includes(e.loadMode))result.loadMode=e.loadMode;
    if(result.version===2&&result.kind==='other'){
      const reference=activityReference(e.activityReference);
      if(reference)result.activityReference=reference;
    }
    if(result.targetPart&&number(e.planMet,1.2,15)){
      result.planMet=e.planMet;
      if(Number.isInteger(e.planItems)&&number(e.planItems,1,e.version===2?30:6))result.planItems=e.planItems;
    }
    if(e.manual!=null){
      if(!number(e.manual,0,6000)||!['active','total'].includes(e.manualType))return null;
      result.manual=e.manual;result.manualType=e.manualType;
    }
    if(result.distance&&result.pace&&Math.abs(movingMinutes(result)/result.distance-result.pace)>0.05)return null;
    if(result.minutes!=null&&result.distance&&(result.kind==='run'||result.kind==='treadmill'||result.kind==='walk')&&result.distance/movingMinutes(result)*60>35)return null;
    if(result.pace&&!result.distance&&movingMinutes(result)/result.pace>300)return null;
    if(!historical&&validity(result).status==='implausible')return null;
    return result;
  }

  const effective = (profiles,day) => {
    const key=Object.keys(profiles||{}).filter(key=>key<=day).sort().at(-1);
    return key?profiles[key]:null;
  };

  function base(p){
    const bmi=p.kg/(p.cm/100)**2;
    // Mifflin–St Jeor (PMID 2305711), kcal/day.
    const resting=number(p.bodyFat,4,60)?370+21.6*p.kg*(1-p.bodyFat/100)
      :10*p.kg+6.25*p.cm-5*p.age+(p.sex==='male'?5:-161);
    return {bmi,resting,routine:resting*factors[p.activity]};
  }

  function parsePace(raw){
    if(raw==null||String(raw).trim()==='')return null;
    const text=String(raw).trim();
    const clock=text.match(/^(\d{1,2}):([0-5]\d)$/);
    return clock?Number(clock[1])+Number(clock[2])/60:/^\d+(?:[.,]\d+)?$/.test(text)?Number(text.replace(',','.')):NaN;
  }
  const paceOf=e=>e.distance&&e.minutes?movingMinutes(e)/e.distance:(e.pace??null);
  const distanceOf=e=>e.distance??(e.pace?movingMinutes(e)/e.pace:null);
  const step=(value,bands)=>bands.find(([limit])=>value<limit)?.[1]??bands.at(-1)[1];

  const runningBands=[[6.4,4.8],[7.5,6.5],[8.85,8.5],[9.65,9],[10.78,9.3],[11.26,10.5],
    [12.07,11],[12.87,11.8],[13.84,12],[14.49,12.5],[15.1,13],[17.7,14.8],[19.3,16.8],[20.9,18.5],[22.5,19.8],[Infinity,23]];
  const cyclingWatts=[[40,3.5],[55,4],[65,5],[85,5.8],[101,6],[126,6.8],[151,8],
    [200,10.3],[230,10.8],[260,12.5],[326,13.8],[Infinity,16.3]];
  const strengthLevels={weights:[2.8,3.5,6],cable:[2.8,3.5,6],bodyweight:[2.8,3,6.5],
    dumbbell:[3,3.5,6],barbell:[3.3,4.5,6.5],kettlebell:[4,5.5,8],core:[2.8,3.5,5.2]};

  function climbingMet(e,speed){
    if(!e.elevation)return 0;
    if(!speed)return Math.min(9,0.0115*e.elevation/(0.0175*e.minutes));
    const grade=clamp(e.elevation/(speed*1000*e.minutes/60),0,0.25);
    return 0.9*speed*1000/60*grade/3.5;
  }

  function strengthMet(e,index){
    const starting=strengthLevels[e.kind][index];
    if(e.sets==null||e.reps==null||e.rest==null)return starting;
    const active=e.sets*e.reps*secondsPerRep;
    const recovery=(e.sets-1)*e.rest;
    const intervalRatio=active/(active+recovery);
    const measuredRatio=active/(e.minutes*60);
    const density=clamp(0.45*intervalRatio+0.55*measuredRatio,0.12,0.75);
    const heavy=e.version!==2&&e.load>=0.7*e.weight?1.08:1;
    return clamp((starting+(density-0.24)*4)*heavy,2.8,e.kind==='kettlebell'?9.8:6.8);
  }

  // Standard activity METs use the Adult Compendium reference resting rate.
  // 2024 Adult Compendium codes 01010, 01020, 01030, 01040, 01050 and 01060.
  // The speed anchors are representative points used for interpolation by Kotobloom.
  const outdoorBikeAnchors=[[16.09344,4],[17.6,6.8],[20.9,8],[24.1,10],[28.2,12],[35,16.8]];
  function cyclingSpeedMet(speed){
    const index=outdoorBikeAnchors.findIndex(([anchor])=>anchor>=speed);
    if(index<0)return outdoorBikeAnchors.at(-1)[1];
    if(index===0)return outdoorBikeAnchors[0][1];
    const [lowSpeed,lowMet]=outdoorBikeAnchors[index-1];
    const [highSpeed,highMet]=outdoorBikeAnchors[index];
    return lowMet+(highMet-lowMet)*(speed-lowSpeed)/(highSpeed-lowSpeed);
  }

  function activityMet(e,index){
    const format=formatLevels[e.kind];
    if(format&&Object.hasOwn(format,e.movement))return format[e.movement];
    const speed=e.distance!=null?60*e.distance/movingMinutes(e):e.pace?60/e.pace:0;
    const metresPerMinute=speed*1000/60;
    if(referenceActivities[e.kind])return referenceActivities[e.kind][1];
    // Downhill active time (19150 / 19160 / 19170); circuit (02034 / 02035 / 02040).
    if(e.kind==='ski')return [4.3,6.3,8][index];
    if(e.kind==='circuit')return [3.5,5,7.5][index];
    switch(e.kind){
      case 'run':
        return (speed?step(speed,runningBands):[6.5,7.5,10.5][index])+climbingMet({...e,minutes:movingMinutes(e)},speed);
      case 'treadmill':
        if(speed>=8.05&&speed<=20&&number(e.grade,0,20))return (3.5+metresPerMinute*(0.2+0.9*e.grade/100))/3.5;
        if(speed&&speed<8.05&&e.grade!=null)return walkingMet(metresPerMinute,e.grade);
        return speed?step(speed,runningBands):[6.5,7.5,10.5][index];
      case 'walk':
        if(speed&&number(e.grade,-15,25))return walkingMet(metresPerMinute,e.grade);
        return speed?step(speed,[[3.2,2.3],[4.8,3],[5.6,3.8],[6.4,4.8],[Infinity,5.5]]):[2.8,3.8,4.8][index];
      case 'stairs': {
        const steps=e.steps||e.floors*16;
        if(steps)return step(steps/e.minutes,[[40,4.5],[60,6.5],[80,8.8],[100,10.5],[Infinity,12.2]]);
        return e.level>0?5+(clamp(e.level,1,20)-1)/19*6.5:[5.5,9.3,11][index];
      }
      case 'hiking':
        return clamp([5.3,6,7.5][index]+Math.min(2,climbingMet({...e,minutes:movingMinutes(e)},speed))+(e.load||0)/e.weight*2,5.3,9.2);
      case 'outdoor_bike': {
        if(e.watts!=null)return step(e.watts,cyclingWatts);
        return clamp((speed?cyclingSpeedMet(speed):[4,6.8,10][index])
          +Math.min(2,climbingMet({...e,minutes:movingMinutes(e)},speed)),4,16.8);
      }
      case 'elliptical': return e.level>0?clamp(4+e.level/5,4,9):[4,5,9][index];
      case 'row': return e.watts!=null?step(e.watts,[[100,5],[150,7.5],[200,11],[Infinity,14]]):[3.5,5,7.3][index];
      case 'bike': return e.watts!=null?step(e.watts,cyclingWatts):[3.5,6.8,8][index];
      case 'jump_rope': return e.jumpCount?step(e.jumpCount/e.minutes,[[100,8.8],[120,11.8],[Infinity,12.3]]):[8.8,11.8,12.3][index];
      case 'swim': {
        const stroke={freestyle:5.8,breaststroke:5.3,backstroke:4.8,butterfly:8.5}[e.stroke]||5.8;
        const speedOffset=e.swimMetres?step(e.swimMetres/e.minutes,[[25,0],[40,1],[55,2],[Infinity,3]]):0;
        return clamp(stroke+index*1.1+speedOffset,4.8,13.8);
      }
      case 'hiit': return clamp([7.5,9,11.5][index]-(e.sets&&e.rest?1.5*clamp((e.sets-1)*e.rest/(e.minutes*60),0,1):0),6,11.5);
      default: return strengthLevels[e.kind]?strengthMet(e,index):(kinds[e.kind]?.levels||kinds.other.levels)[index];
    }
  }

  function walkingMet(speed,grade){
    return Math.max(2,(3.5+speed*(0.1+1.8*Math.max(-0.05,grade/100)))/3.5);
  }

  function met(e,p){
    if(e.planMet!=null)return e.planMet;
    const index=effortIndex[e.effort]??1;
    const estimate=e.activityReference?.met??activityMet(e,index);
    if(e.version===2&&e.activeMinutes!=null&&e.minutes)return (estimate*e.activeMinutes+(e.minutes-e.activeMinutes)*1.3)/e.minutes;
    if(e.version===2||!p||!e.avgHr||e.distance||e.pace||e.watts!=null||e.swimMetres||e.steps||e.floors||e.jumpCount||
      kinds[e.kind]?.category==='strength'||kinds[e.kind]?.category==='mobility')return estimate;
    // Tanaka et al., PMID 11153730. Age-predicted maximum supports a small intensity adjustment.
    const maximum=208-0.7*p.age;
    const hasRest=p.restHr!=null&&p.restHr<maximum;
    const ratio=hasRest?(e.avgHr-p.restHr)/(maximum-p.restHr):e.avgHr/maximum;
    const anchor=(hasRest?[0.35,0.55,0.75]:[0.55,0.70,0.85])[index];
    return estimate*clamp(1+(ratio-anchor)*0.45,0.9,1.1);
  }

  const methods={
    device:['设备活动热量','Device active energy','機器の活動量'],total:['设备总热量减静息','Device total less resting energy','機器の総量から安静時を除く'],
    plan:['按已完成训练与恢复估算','Completed work and recovery','完了分と休憩から推定'],legacy:['旧版计划摘要','Legacy plan estimate','旧プランの推定値'],
    'speed-interp':['按速度平滑估算','Interpolated cycling speed estimate','速度を補間して推定'],
    speed:['按配速或距离与时间','Pace or distance and time','ペースまたは距離と時間'],power:['按平均功率','Average power','平均出力'],
    form:['按运动形式','Activity format','種目の形式'],effort:['按项目与主观强度粗估','Activity and perceived effort','種目と主観的強度'],
    count:['按动作频率','Movement rate','運動の頻度'],level:['按器械档位粗估','Machine level estimate','機器レベルから推定'],
    density:['按强度及组间密度粗估','Effort and set density','強度とセット密度'],fixed:['按项目平均值粗估','Typical activity estimate','種目の平均値'],
    intervals:['按实打时间和休息粗估','Active play and breaks','実働と休憩から推定'],
    missing:['暂缺估算依据','Insufficient data','推定データ不足'],
    compendium:['按在线运动手册估算','Online activity reference estimate','運動資料に基づく推定']
  };
  // Adult Compendium 2024, 19–59 years. Fixed entries describe a reference activity.
  const referenceActivities={
    trail:['12140',9.3,'running'],skate:['15590',7,'sports'],commute:['01011',6.8,'bicycling'],volleyball:['15710',4,'sports'],baseball:['15620',5,'sports'],
    tai_chi:['15670',3.3,'sports'],kayak:['18100',5,'water-activities'],
    square_dance:['03028',5.5,'dancing'],
    aerobics:['02000',7.3,'conditioning-exercise'],
    step_aerobics:['02001',5.5,'conditioning-exercise'],
    jog:['12020',7.5,'running'],
    dog_walk:['17165',3.0,'walking'],
    water_aerobics:['18355',5.5,'water-activities'],
    ballroom:['03030',5.5,'dancing'],
    frisbee:['15240',3.0,'sports'],
    ultimate:['15250',8.0,'sports'],
    golf:['15255',4.5,'sports'],
    squash:['15652',7.3,'sports'],
    bowling:['15092',3.8,'sports'],
    billiards:['15080',2.5,'sports'],
    cricket:['15150',4.8,'sports']
  };
  function estimateMethod(e){
    if(e.manual!=null)return e.manualType==='active'?'device':'total';
    if(e.weight==null)return 'missing';
    if(e.planMet!=null)return e.setLog?'plan':'legacy';
    if(e.activityReference)return 'compendium';
    if(e.version===2&&e.activeMinutes!=null&&(referenceActivities[e.kind]||kinds[e.kind].levels||formatLevels[e.kind]?.[e.movement]))return 'intervals';
    if((e.version===2&&e.kind==='other')||kinds[e.kind].unrated)return 'missing';
    if(Object.hasOwn(formats[e.kind]||{},e.movement))return 'form';
    if(['bike','row','outdoor_bike'].includes(e.kind)&&e.watts!=null)return 'power';
    if(e.kind==='outdoor_bike'&&e.distance)return 'speed-interp';
    if(['run','treadmill','walk'].includes(e.kind)&&(e.distance||e.pace))return 'speed';
    if((e.kind==='stairs'&&(e.steps||e.floors))||e.jumpCount)return 'count';
    if(['stairs','elliptical'].includes(e.kind)&&e.level>0)return 'level';
    if(strengthLevels[e.kind]&&e.sets&&e.reps&&e.rest!=null)return 'density';
    if(referenceActivities[e.kind])return 'fixed';
    if(['ski','circuit'].includes(e.kind))return 'effort';
    if(e.kind==='stretching')return 'fixed';
    if(!strengthLevels[e.kind]&&!kinds[e.kind].levels&&['trail','commute','dance','skate','volleyball','climb','kayak','baseball','ski','tai_chi','band','circuit','mobility'].includes(e.kind))return 'missing';
    return 'effort';
  }
  const cyclingCodes=['01010','01020','01030','01040','01050','01060'];
  function withReferenceWeight(workout,profile){
    return workout.weight==null&&number(profile?.kg,30,400)?{...workout,weight:profile.kg}:workout;
  }
  function estimate(e,p,restingRate=p?base(p).resting/1440:null){
    if(e.snapshot)return e.snapshot;
    e=withReferenceWeight(e,p);
    const adultReference=e.activityReference||referenceActivities[e.kind]||['ski','circuit'].includes(e.kind);
    const check=validity(e);
    const method=check.status!=='ok'||(adultReference&&p?.age>=60&&e.manual==null)?'missing':estimateMethod(e);
    if(method==='missing'||(e.weight==null&&restingRate==null&&method==='total')){
      return {method:'missing',net:null,gross:null,resting:null,intensity:0,
        status:check.status==='ok'?'incomplete':check.status,modelVersion:exerciseModel,restingBasis:null,compendiumCodes:[]};
    }
    const standardRate=e.weight==null?null:0.0175*e.weight;
    const rate=restingRate??standardRate;
    const resting=rate==null?null:rate*e.minutes;
    const intensity=met(e,p);
    const gross=e.manual==null?intensity*standardRate*e.minutes
      :e.manualType==='active'?resting==null?null:e.manual+resting:e.manual;
    const net=e.manual!=null&&e.manualType==='active'?e.manual:Math.max(0,gross-resting);
    return {intensity,gross,net,resting,method,status:'ok',
      modelVersion:method==='speed-interp'?cyclingModel:exerciseModel,
      restingBasis:restingRate!=null?(p?.bodyFat!=null?'profile-katch':'profile-mifflin'):rate==null?null:'standard-1met',
      compendiumCodes:method==='compendium'?[e.activityReference.code]:method==='speed-interp'?[...cyclingCodes]:referenceActivities[e.kind]?[referenceActivities[e.kind][0]]:[]};
  }

  function snapshot(e,profile){
    if(e.snapshot)return e.snapshot;
    const inputs=snapshotInputs(withReferenceWeight(e,profile));
    return {version:3,...estimate(e,profile),inputs};
  }

  function burn(e,p){return estimate(e,p).net;}

  function summary(p,sessions){
    const result=p?base(p):null;
    const restingRate=result?result.resting/1440:null;
    const sessionBurns=sessions.map(e=>estimate(e,p,restingRate).net);
    const training=sessionBurns.reduce((sum,burn)=>sum+burn,0);
    const mode=p?.energyMode||'routine-plus-training';
    if(!result)return {training,sessionBurns,mode};
    const total=result.routine+(mode==='tdee'?0:training),goalMode=p.goalMode||'maintain';
    const adjustment=goals[goalMode]??0;
    const target=adjustment<0?Math.max(total+adjustment,result.resting,1200):total+adjustment;
    return {...result,training,sessionBurns,mode,total,target,goalMode,macro:macros(target,p.split)};
  }

  function macros(kcal,split){
    return Object.fromEntries(['protein','fat','carbs'].map((key,i)=>[key,kcal*split[i]/100/(i===1?9:4)]));
  }

  const api={activityGroups,activityReference,referenceActivities,methods,volume,cleanSets,inputIssue,validity,kinds,ranges,parts,categories,goals,strokes,formats,profile,exercise,withDefaultDuration,effective,base,burn,met,estimate,snapshot,summary,macros,parsePace,paceOf,distanceOf};
  root.Fitness=api;
  if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
