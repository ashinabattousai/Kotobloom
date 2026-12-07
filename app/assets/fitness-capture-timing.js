'use strict';

const captureDatePattern=/(?<!\d)(\d{4})[-/.年]\s*(\d{1,2})[-/.月]\s*(\d{1,2})日?(?!\d)|(?<!\d)(\d{1,2})月\s*(\d{1,2})[日号號]|(上|本|这|這|下)(?:周|週|星期)([一二三四五六日天])|(\d{1,3})\s*天前|今天|今日|昨天|昨日|前天|一昨日|明天|明日|\b(?:today|yesterday|tomorrow)\b/gi;
const captureClockPattern=/(?<![\d:])(?:(凌晨|清晨|早上|早晨|上午|中午|下午|傍晚|晚上|夜里|夜裡|午前|午後)\s*)?(\d{1,2}|[零〇一二两兩三四五六七八九十]{1,3})\s*(?:[:：](\d{2})(?![\d:])|[点點時](?!間|间)\s*(?:(半|一刻|三刻)|(\d{1,2})\s*分(?!钟|鐘))?|(?=a\.?m\.?\b|p\.?m\.?\b))\s*(a\.?m\.?|p\.?m\.?)?/gi;

function captureLogDay(match,today){
  const [label,year,month,date,shortMonth,shortDate,week,weekday,ago]=match;
  if(month||shortMonth){
    const value=[year||today.slice(0,4),String(month||shortMonth).padStart(2,'0'),String(date||shortDate).padStart(2,'0')].join('-');
    if(FoodDiary.validDate(value))return value;
    throw Error('日期「'+label+'」无效，请检查后重试。');
  }
  const relative={今天:0,今日:0,today:0,昨天:-1,昨日:-1,yesterday:-1,前天:-2,一昨日:-2,明天:1,明日:1,tomorrow:1};
  const day=calendarDate(today);
  const offset=week?(({上:-7,下:7}[week]||0))
    +'一二三四五六日'.indexOf(weekday==='天'?'日':weekday)-((day.getDay()+6)%7):ago?-Number(ago):relative[label.toLowerCase()];
  day.setDate(day.getDate()+offset);
  return Core.day(day);
}

function captureSpokenNumber(text){
  if(/^\d+$/.test(text))return Number(text);
  const digits={零:0,〇:0,一:1,二:2,两:2,兩:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9};
  if(!text.includes('十'))return digits[text];
  const [tens,ones]=text.split('十');
  return (digits[tens]??1)*10+(digits[ones]??0);
}

function captureLogTime(match){
  const [label,period,hour,digits,quarter,spokenMinutes,meridiem]=match;
  let h=captureSpokenNumber(hour);
  const m=Number(digits??spokenMinutes??({半:30,一刻:15,三刻:45}[quarter]??0));
  const afternoon=/^(?:下午|傍晚|晚上|夜里|夜裡|午後)$/.test(period)||/^p/i.test(meridiem);
  const morning=/^(?:凌晨|清晨|早上|早晨|上午|午前)$/.test(period)||/^a/i.test(meridiem);
  if((afternoon&&h<12)||(period==='中午'&&h<6))h+=12;
  if(morning&&h===12)h=0;
  if(!Number.isInteger(h)||h>23||m>59)throw Error('时间「'+label.trim()+'」无效，请检查后重试。');
  return [h,m].map(value=>String(value).padStart(2,'0')).join(':');
}

function captureLogTiming(note,day,today){
  const source=note.normalize('NFKC');
  const dates=[...source.matchAll(captureDatePattern)];
  const clocks=[...source.matchAll(captureClockPattern)];
  const inText=(markers,original)=>[...original.normalize('NFKC').matchAll(markers)].at(-1);
  const preceding=(markers,start)=>markers.findLast(match=>match.index<start);
  const quoted=(item,key,pattern)=>{
    const quote=item[key];
    if(typeof quote!=='string'||!quote.trim()||!note.includes(quote))return null;
    return inText(pattern,quote);
  };
  return item=>{
    const evidence=item.evidence.normalize('NFKC');
    const start=source.indexOf(evidence);
    const date=inText(captureDatePattern,evidence)||quoted(item,'dateEvidence',captureDatePattern)||preceding(dates,start);
    let clock=inText(captureClockPattern,evidence)||quoted(item,'timeEvidence',captureClockPattern);
    if(!clock){
      const previous=preceding(clocks,start);
      if(previous){
        const between=source.slice(previous.index+previous[0].length,start);
        if(!/[。；;\n！？!?]/.test(between)&&![...between.matchAll(captureDatePattern)].length)clock=previous;
      }
    }
    return {day:date?captureLogDay(date,today):day,...(clock?{time:captureLogTime(clock)}:{})};
  };
}

function captureLoggedDuration(evidence){
  const value=evidence.normalize('NFKC');
  const hours=value.match(/(\d+(?:\.\d+)?)\s*(?:小时|小時|時間)(?:\s*(\d{1,2})\s*(?:分钟|分鐘|分)(?!钟|鐘))?/);
  if(hours)return Number(hours[1])*60+Number(hours[2]||0);
  const minutes=value.match(/(\d+(?:\.\d+)?)\s*(?:分钟|分鐘)(?:\s*(\d{1,2})\s*秒)?/);
  return minutes?Number(minutes[1])+Number(minutes[2]||0)/60:null;
}
