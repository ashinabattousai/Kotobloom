'use strict';
const readerInfo={none:'留空',name:'书名',chapter:'章名',time:'时间',battery:'电量',progress:'总进度',page:'页码',count:'章节序号',both:'时间与电量'};
const readerTap={off:'无',prev:'向前',next:'向后',menu:'工具栏',toc:'目录',style:'设置',mark:'书签'};
const readerKeys={0:'关闭',19:'↑',20:'↓',21:'←',22:'→',62:'空格',92:'Page Up',93:'Page Down',87:'下一曲',88:'上一曲',89:'快退',90:'快进',102:'L1',103:'R1'};
const readerSchema={
 paper:['纸张','',{'':'跟随',paper:'暖白',sepia:'羊皮',sage:'松霜',night:'暗夜',custom:'自定'}],
 font:['字体','',{'':'跟随',serif:'宋明',sans:'黑体',system:'系统'}],
 lineHeight:['行距','normal',{compact:'紧凑',normal:'标准',relaxed:'宽松',custom:'自定'}],
 size:['字号',20,12,48],weight:['字重',400,300,900,100],spacing:['字间距',0.02,-.04,.32,.01],
 leading:['自定行高',1.96,1.35,3,.01],para:['段间距',.95,0,2.5,.05],indent:['首行缩进',0,0,4],
 showRuby:['振假名',true],showNotes:['中文注释',true],justify:['两端对齐',false],strict:['严格避头尾标点',true],
 convert:['中文简繁','',{'':'原文',TS:'简体',ST:'繁体'}],
 underline:['正文下划线',false],rule:['划线颜色','#a6b2aa'],bg:['自定纸色','#f4efe2'],ink:['自定墨色','#282b28'],
 wallpaper:['使用背景图片',false],opacity:['图片不透明度 %',18,0,100],fit:['图片适配','cover',{cover:'铺满',contain:'完整',stretch:'拉伸'}],
 width:['版心宽度（字）',38,14,80],top:['上边距',0,0,80],bottom:['下边距',0,0,80],left:['左边距',0,0,100],right:['右边距',0,0,100],
 title:['章节标题','start',{start:'靠前',center:'居中',end:'靠后',hide:'隐藏'}],
 titleSize:['标题大小 %',132,80,220],titleTop:['标题上距',4,0,80],titleBottom:['标题下距',20,0,80],
 header:['页眉',false],footer:['页脚',false],infoSize:['信息字号',12,10,22],infoColor:['信息颜色','#808882'],separator:['分隔线',false],separatorColor:['分隔线颜色','#b6b8b3'],
 mode:['阅读方向','scroll',{scroll:'滚动',page:'横向翻页',vertical:'竖排'}],
 columns:['横向分栏','single',{single:'单页',wide:'横屏双页',double:'双页'}],
 effect:['翻页效果','slide',{slide:'滑动',cover:'覆盖',paper:'纸页',fade:'淡入',none:'无'}],
 duration:['翻页时长 ms',200,60,600,20],threshold:['滑动阈值',56,20,150],
 rtl:['向右滑到下一页',false],wheel:['滚轮翻页',false],tap:['启用九宫格点按',false],
 select:['允许长按选字',true],reverseToc:['倒序目录',false],lockBack:['禁用系统返回退出阅读',false],
 volume:['音量键翻页',false],reverseVolume:['反转音量键',false],repeat:['长按连续翻页',false],
 prevKey:['上一页按键','0',readerKeys],nextKey:['下一页按键','0',readerKeys],
 autoSeconds:['自动翻页间隔（秒）',12,2,60],speed:['自动滚动（像素/秒）',22,5,120],
 brightness:['亮度（−1 跟随系统）',-1,-1,100],nightLevel:['夜间亮度（−1 跟随上项）',-1,-1,100],edge:['左侧滑动调亮度',false],
 keep:['保持亮屏','0',{'0':'系统','1':'1 分钟','5':'5 分钟','10':'10 分钟','-1':'常亮'}],
 orientation:['屏幕方向','system',{system:'系统',portrait:'竖屏',landscape:'横屏',sensor:'自由旋转',reversePortrait:'倒置'}],
 statusHidden:['隐藏状态栏',false],navHidden:['隐藏导航栏',false],cutout:['延伸到挖孔区',false],
 darkIcons:['深色系统图标',true],follow:['工具栏跟随纸张',true]
};
for(const [part,defaults] of [['header',['name','none','time']],['footer',['chapter','page','progress']]]){
 defaults.forEach((v,i)=>readerSchema[part+i]=[['左','中','右'][i],v,readerInfo]);
 for(const [key,label] of Object.entries({T:'上',B:'下',L:'左',R:'右'}))readerSchema[part+key]=[label+'边距',8,0,60];
}
['prev','menu','next','prev','menu','next','prev','menu','next'].forEach((v,i)=>readerSchema['tap'+i]=['位置 '+(i+1),v,readerTap]);
function cleanReaderPrefs(raw){
 const result={};
 for(const [key,[,fallback,a,b]] of Object.entries(readerSchema)){
  let v=raw?.[key];
  if(typeof fallback==='number')v=Number.isFinite(v)?Math.max(a,Math.min(b,v)):fallback;
  else if(typeof fallback==='boolean')v=typeof v==='boolean'?v:fallback;
  else if(typeof v!=='string'||!(a?Object.hasOwn(a,v):/^#[\da-f]{6}$/i.test(v)))v=fallback;
  result[key]=v;
 }
 return result;
}
function activeBookAppearance(){
 const p=cleanReaderPrefs(state.readerPrefs);
 if(state.readerPrefs?.size==null&&currentBook)p.size=bookRecord().fontSize;
 return p;
}
const readerGroups={
 排版:'paper font size lineHeight showRuby showNotes weight spacing leading para indent justify strict convert underline rule',
 页面:'title titleSize titleTop titleBottom width top bottom left right bg ink wallpaper opacity fit',
 信息:'header header0 header1 header2 headerT headerB headerL headerR footer footer0 footer1 footer2 footerT footerB footerL footerR infoSize infoColor separator separatorColor',
 翻页:'mode columns effect duration rtl threshold wheel autoSeconds speed tap',
 屏幕:'brightness nightLevel edge keep orientation statusHidden navHidden cutout darkIcons follow',
 操作:'volume reverseVolume repeat prevKey nextKey select reverseToc lockBack',
 方案:''
};
function readerControl(p,key){
 const [label,def,a,b,step]=readerSchema[key],v=p[key],attr=`data-book-pref="${key}"`;
 if(['paper','font','lineHeight','mode','effect'].includes(key)){
  return `<fieldset class="reader-choice" data-group="${key}"><legend>${label}</legend><div>${Object.entries(a).map(([id,text])=>`<button ${attr} data-value="${id}" aria-pressed="${id===v}">${text}</button>`).join('')}</div></fieldset>`;
 }
 if(key==='size')return `<div class="reader-line"><span>字号</span><div class="archive-font-control"><button class="archive-icon book-font" data-action="book-font" data-value="-2">A−</button><output id="archive-font-size">${v}</output><button class="archive-icon book-font" data-action="book-font" data-value="2">A＋</button></div></div>`;
 let input;
 if(typeof def==='boolean')input=`<input type="checkbox" role="switch" ${attr} ${v?'checked':''}>`;
 else if(typeof def==='number')input=`<input type="range" style="--fill:${(v-a)*100/(b-a)}%" ${attr} min="${a}" max="${b}" step="${step||1}" value="${v}"><output>${v}</output>`;
 else if(a)input=`<select ${attr} aria-label="${label}">${Object.entries(a).map(([id,name])=>`<option value="${id}" ${id===v?'selected':''}>${name}</option>`).join('')}</select>`;
 else input=`<input type="color" ${attr} value="${v}">`;
 return `<label class="reader-line"><span>${label}</span>${input}</label>`;
}
function readerSettingsPage(tab){
 const p=activeBookAppearance(),box=$('#reader-settings');
 for(const el of box.querySelectorAll('[data-reader-tab]'))el.setAttribute('aria-pressed',String(el.dataset.readerTab===tab));
 let html=readerGroups[tab].split(' ').filter(Boolean).map(key=>readerControl(p,key)).join('');
 if(tab==='翻页')html+=`<div class="reader-grid">${Array.from({length:9},(_,i)=>readerControl(p,'tap'+i)).join('')}</div><p class="sub">点按区域开启后，轻点翻页，长按查词。双页仅用于横向翻页。</p><button class="btn" data-reader-do="auto">${readerAuto?'停止自动阅读':p.mode==='scroll'?'自动滚动':'自动翻页'}</button>`;
 if(tab==='页面')html+='<button class="btn secondary" data-reader-do="picture">选择背景图片</button>';
 if(tab==='操作')html+='<button class="btn secondary" data-reader-do="find">查找本章文字</button>';
 if(tab==='方案')html=`<p class="sub">在本机保存排版与操作偏好。分享的设置不包含背景图片。</p><div class="reader-profiles">${Object.keys(readerProfiles()).map((n,i)=>`<div class="reader-line"><button data-reader-do="load" data-index="${i}">${esc(n)}</button><button data-reader-do="delete" data-index="${i}">删除</button></div>`).join('')}</div>
 <div class="reader-save"><input id="reader-name" maxlength="30" aria-label="方案名称" placeholder="方案名称"><button class="btn" data-reader-do="save">保存方案</button></div>
 <div class="reader-transfer">
  <button class="btn secondary" data-reader-do="export">复制当前设置</button>
  <button class="btn secondary" data-reader-do="paste" aria-expanded="false" aria-controls="reader-transfer-box">导入设置</button>
 </div>
 <div id="reader-transfer-box" hidden>
  <label for="reader-json">粘贴从另一台设备复制的阅读设置</label>
  <textarea id="reader-json" rows="4" spellcheck="false" placeholder="在这里粘贴设置文本"></textarea>
  <button class="btn" data-reader-do="import">应用设置</button>
 </div>
 <button class="small-link" data-reader-do="reset">恢复默认</button>`;
 box.querySelector('.reader-controls').innerHTML=html;
 box.querySelector('.reader-controls').scrollTop=0;
}
function bookReaderAppearance(){
 closeBookPeek(false);
 dialog(`<section id="reader-settings"><h2>阅读设置</h2><nav>${Object.keys(readerGroups).map(t=>`<button data-reader-tab="${t}">${t}</button>`).join('')}</nav><div class="reader-controls"></div></section>`);
 readerSettingsPage('排版');
}
function readerApply(prefs){
 rememberBook();
 const p=cleanReaderPrefs(prefs);
 if(!updateLearning({readerPrefs:p}))return false;
 if(bookRecord().fontSize!==p.size)storeBookRecord({...bookRecord(),fontSize:p.size});
 renderBook();
 return true;
}
function setBookAppearance(key,value){
 const p=activeBookAppearance();
 p[key]=value;
 if(key==='leading')p.lineHeight='custom';
 if(key==='bg'||key==='ink')p.paper='custom';
 if(key==='paper')p.darkIcons=value!=='night';
 if(key==='columns')p.mode='page';
 if(!readerApply(p))return;
 for(const el of document.querySelectorAll('button[data-book-pref]'))el.setAttribute('aria-pressed',String(p[el.dataset.bookPref]===el.dataset.value));
}
function readerProfiles(){
 try{return JSON.parse(localStorage.getItem('reader-profiles'))||{};}catch{return {};}
}
let readerPictureToken='';
function readerAcceptCover(result){
 if(!readerPictureToken||readerPictureToken!==result.token)return false;
 readerPictureToken='';
 if(isCoverImage(result.image))webStore('reader-wall',result.image).then(()=>{
  if(route==='book'){readerWall=result.image;setBookAppearance('wallpaper',true);if($('#reader-settings'))readerSettingsPage('页面');}
 }).catch(()=>toast('图片保存失败'));
 return true;
}
function readerAction(el){
 const action=el.dataset.readerDo,profiles=readerProfiles(),name=Object.keys(profiles)[Number(el.dataset.index)];
 if(action==='paste'||action==='export'){
  const box=$('#reader-transfer-box'),field=$('#reader-json');
  const toggle=$('[data-reader-do=paste]');
  if(action==='paste'){
   box.hidden=!box.hidden;
   toggle.setAttribute('aria-expanded',String(!box.hidden));
   if(!box.hidden)field.focus();
  }else{
   const text=JSON.stringify(activeBookAppearance());
   const manual=()=>{
    if(!box.isConnected)return;
    box.hidden=false;
    toggle.setAttribute('aria-expanded','true');
    field.value=text;field.focus();field.select();
    toast('已选中设置文本，请长按复制');
   };
   if(navigator.clipboard?.writeText)navigator.clipboard.writeText(text).then(()=>toast('已复制阅读设置'),manual);
   else manual();
  }
  return;
 }
 if(action==='picture'){
  if(!window.Android?.pickCover)return toast('请在安卓端选择图片');
  readerPictureToken=String(Date.now()).slice(-12);
  return Android.pickCover(readerPictureToken);
 }
 if(action==='find'){
  dialog('<h2>查找本章文字</h2><input id="reader-query" placeholder="输入文字"><div id="reader-results"></div>');
  $('#reader-query').oninput=e=>{
   const term=e.target.value.trim();
   $('#reader-results').innerHTML=term?[...document.querySelectorAll('[data-book-paragraph]')].filter(n=>n.textContent.includes(term)).slice(0,100).map(n=>{
    const text=n.textContent,i=text.indexOf(term);
    return `<button class="book-chapter" data-reader-do="locate" data-index="${n.dataset.bookParagraph}">${esc(text.slice(Math.max(0,i-12),i+36))}</button>`;
   }).join('')||'<p class="sub">本章没有匹配文字</p>':'';
  };
  return;
 }
 if(action==='locate'){closeDialog();return openBook(bookPage,currentBook,{paragraph:Number(el.dataset.index),offset:-110});}
 if(action==='auto'){closeDialog();return readerStartAuto();}
 if(action==='save'){
  const n=$('#reader-name').value.trim();
  if(!n||Object.hasOwn(Object.prototype,n))return toast('请输入方案名称');
  if(Object.hasOwn(profiles,n))return toast('已有同名方案');
  profiles[n]=activeBookAppearance();
 }else if(action==='delete')delete profiles[name];
 else if(action==='load')readerApply(profiles[name]);
 else if(action==='reset')readerApply({});
 else if(action==='import'){
  try{
   const raw=JSON.parse($('#reader-json').value);
   if(!raw||!Object.keys(readerSchema).some(k=>Object.hasOwn(raw,k)))throw Error();
   readerApply(raw);
  }catch{return toast('无法识别设置文本');}
 }
 localStorage.setItem('reader-profiles',JSON.stringify(profiles));
 readerSettingsPage('方案');
 toast('已更新');
}
document.addEventListener('click',e=>{
 if(route!=='book')return;
 const el=e.target.closest('#reader-settings button,[data-reader-do]');
 if(!el)return;
 if(el.dataset.readerTab)readerSettingsPage(el.dataset.readerTab);
 if(el.dataset.bookPref)setBookAppearance(el.dataset.bookPref,el.dataset.value);
 if(el.dataset.readerDo)readerAction(el);
});
document.addEventListener('input',e=>{
 const el=e.target;
 if(!el.matches('#reader-settings input[type=range]'))return;
 el.nextElementSibling.textContent=el.value;
 el.style.setProperty('--fill',(el.value-el.min)*100/(el.max-el.min)+'%');
});
document.addEventListener('change',e=>{
 const el=e.target;
 if(route==='book'&&el.matches('#reader-settings [data-book-pref]'))setBookAppearance(el.dataset.bookPref,el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value);
});
