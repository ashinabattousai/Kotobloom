/* The private journal is namespaced by the active learning account. The theme
   observes learning data, and never modifies a review schedule or awards study time. */
const Mysteries=(()=>{
 'use strict';
 const stamp=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 function week(s,now=new Date()){
   const monday=new Date(now);
   monday.setDate(now.getDate()-(now.getDay()+6)%7);
   monday.setHours(15,0,0,0);
   if(monday>now)monday.setDate(monday.getDate()-7);
   const date=new Date(monday), result={id:stamp(monday),tasks:0,days:0};
   let ms=0;
   for(let i=7;i>0;i--){
     date.setFullYear(monday.getFullYear(),monday.getMonth(),monday.getDate()-i);
     const key=stamp(date),log=s.studyLog?.[key];
     if(i===7)result.begin=key;
     result.end=key;
     result.tasks+=s.daily?.[key]||0;
     ms+=log?.ms||0;
     if(log?.checkedIn)result.days++;
   }
   result.minutes=Math.floor(ms/60000);
   return result;
 }
 // Draw without replacement, once per scene entry. A re-render, a size
 // change or a focus change must never reshuffle the visible illustration.
 function rotation(random=Math.random){
   let last,scene;
   const bag=[];
   return id=>{
     if(id===scene&&last!==undefined)return last;
     if(!bag.length){
       for(let i=0;i<22;i++)bag.push(i);
       for(let i=bag.length-1;i>0;i--){
         const k=Math.floor(random()*(i+1));
         [bag[k],bag[i]]=[bag[i],bag[k]];
       }
       if(bag.at(-1)===last){
         const k=Math.floor(random()*(bag.length-1));
         [bag[k],bag[21]]=[bag[21],bag[k]];
       }
     }
     scene=id;
     return last=bag.pop();
   };
 }
 // Each list is ordered from sequence 9 through sequence 0.
 const paths=[
  '占卜家 小丑 魔术师 无面人 秘偶大师 诡法师 古代学者 奇迹师 诡秘侍者 愚者',
  '学徒 戏法大师 占星人 记录官 旅行家 秘法师 漫游者 旅法师 星之匙 门',
  '偷盗者 诈骗师 解密学者 盗火人 窃梦家 寄生者 欺瞒导师 命运木马 时之虫 错误',
  '秘祈人 倾听者 隐修士 蔷薇主教 牧羊人 黑骑士 三首圣堂 秽语长老 暗天使 倒吊人',
  '观众 读心者 心理医生 催眠师 梦境行者 操纵师 织梦人 洞察者 作家 空想家',
  '水手 暴怒之民 航海家 风眷者 海洋歌者 灾难主祭 海王 天灾 雷神 暴君',
  '歌颂者 祈光人 太阳神官 公证人 光之祭司 无暗者 正义导师 逐光者 纯白天使 太阳',
  '阅读者 推理学员 守知者 博学者 秘术导师 预言家 洞悉者 智天使 全知之眼 白塔',
  '战士 格斗家 武器大师 黎明骑士 守护者 猎魔者 银骑士 荣耀者 神明之手 黄昏巨人',
  '不眠者 午夜诗人 梦魇 安魂师 灵巫 守夜人 恐惧主教 隐秘之仆 厄难骑士 黑暗',
  '收尸人 掘墓人 通灵者 死灵导师 看门人 不死者 摆渡人 死亡执政官 苍白皇帝 死神',
  '猎人 挑衅者 纵火家 阴谋家 收割者 铁血骑士 战争主教 天气术士 征服者 红祭司',
  '刺客 教唆者 女巫 欢愉 痛苦 绝望 不老 灾难 末日 魔女',
  '药师 驯兽师 吸血鬼 魔药教授 深红学者 巫王 召唤大师 创生者 美神 月亮',
  '耕种者 医师 丰收祭司 生物学家 德鲁伊 古代炼金师 抬棺人 荒芜主母 自然行者 母亲',
  '囚犯 疯子 狼人 活尸 怨魂 木偶 沉默门徒 古代邪物 神孽 被缚者',
  '罪犯 折翼天使 连环杀手 恶魔 欲望使徒 魔鬼 呓语者 鲜血大公 污秽君王 深渊',
  '仲裁人 治安官 审讯者 法官 惩戒骑士 律令法师 混乱猎手 平衡者 秩序之手 审判者',
  '律师 野蛮人 贿赂者 腐化男爵 混乱导师 堕落伯爵 狂乱法师 熵之公爵 弑序亲王 黑皇帝',
  '通识者 考古学家 鉴定师 机械专家 天文学家 炼金术士 奥秘学者 知识导师 启蒙者 完美者',
  '窥秘人 格斗学者 巫师 卷轴教授 星象师 神秘学家 预言大师 贤者 知识皇帝 隐者',
  '怪物 机器 幸运者 灾祸教士 赢家 厄运法师 混乱行者 先知 巨蛇 命运之轮'
 ].map(row=>row.split(' '));
 const thresholds=[0,12,42,100,200,360,600,960,1440,2100];
 const valid=i=>Number.isInteger(i)&&i>=0&&i<22;
 function restore(source){
   const j=source||{};
   const out={path:valid(j.path)?j.path:0,ranks:paths.map((_,i)=>{
     const n=j.ranks?.[i];return Number.isInteger(n)&&n>=0&&n<=9?n:0;
   }),found:Array.isArray(j.found)?[...new Set(j.found.filter(valid))]:[]};
   for(const key of ['day','week']){
     const v=j[key];
     if(valid(v?.card)&&/^\d{4}-\d\d-\d\d$/.test(v.id))out[key]={id:v.id,card:v.card};
   }
   // Preserve any records from the earlier deck, including a signed invitation.
   out.seenWeek=/^\d{4}-\d\d-\d\d$/.test(j.seenWeek)?j.seenWeek:out.week?.id;
   return out;
 }
 function level(s,j){
   const rank=j.ranks[j.path],path=paths[j.path],start=thresholds[rank],next=thresholds[rank+1];
   let points=0;
   for(const n of Object.values(s.daily||{}))points+=Math.floor(n);
   for(const log of Object.values(s.studyLog||{}))points+=Math.floor((log.ms||0)/60000)+(log.checkedIn?5:0);
   return {name:path[rank],sequence:9-rank,points,next,ready:rank<9&&points>=next,
     percent:rank===9?100:Math.max(0,Math.min(100,Math.floor(100*(points-start)/(next-start))))};
 }
 function promote(s,j){
   if(!level(s,j).ready)return j;
   const ranks=j.ranks.slice();ranks[j.path]++;
   return {...j,ranks};
 }
 return {week,rotation,level,promote,paths,restore};
})();
if(typeof module!=='undefined')module.exports=Mysteries;
