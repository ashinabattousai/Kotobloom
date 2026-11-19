'use strict';
let dailyScene=null,dailyQuery='',phraseId=null,wordPage=0,browserAudio=null;
const sceneIcons=['☀','🪥','👋','♡','☕','⌂','🍽','🛍','🚃','🧺','💬','☾'];
function companion(expression='smile'){return `media/hiyori_${state.outfit||'schoolsummer'}_${expression}.webp`;}
function allWords(){return allStudyWords();}
function selectedWords(){return studyCards();}
function stopAudio(){stopStudyAudio();}
function playAsset(path,text,lang,speed=1,onEnd=null){playStudyAudio(text,lang,speed,onEnd);}
function renderDailyHome(){
 if(dailyScene){renderDailyScene();return;}
 const today=state.daily[Core.day()]||0,done=DAILY_PHRASES.filter(p=>state.completed[pairMode()?'pair-'+p.id:p.id+'-'+state.lang]).length;
 $('#main').innerHTML=heading('A LITTLE EVERYDAY',pairMode()?'一句日常，两种说法。':'把日常，说成另一种语言。',pairMode()?'英语 ↔ 日语一起学 · 从刷牙、问候到晚安':'从刷牙、问候，到睡前的一句晚安。')+`
 <section class="companion-hero"><div class="washi"></div><div class="hero-copy"><span class="eyebrow">MY LITTLE LANGUAGE DIARY</span><h2>${esc(state.nickname||'今天')}，<br>一起学一句吧。</h2><p>不用一下子学很多。<br>先从每天会说的话开始。</p><button class="btn" data-action="daily-scene" data-value="scene-1">从刷牙洗脸开始 ${icon('arrow',17)}</button><span class="hand-note">small steps, warm days ♡</span></div><img src="${companion(today?'happy':'smile')}" alt="手绘学习伙伴 Hiyori"><span class="partner-name">Hiyori · 学习伙伴</span></section>
 <div class="diary-progress"><span>今日手账 <b>${today} / ${state.goal}</b></span><span>已练 ${done} / 120 ${pairMode()?'组英日表达':'句'+langName()}</span><div class="progress"><i style="width:${Math.min(100,today/state.goal*100)}%"></i></div></div>
 <div class="section-head"><h2>从生活里挑一页</h2><span class="pill">12 个场景 · 离线可听</span></div>
 <div class="scene-grid">${DAILY_SCENES.map((s,i)=>`<button class="scene-tile" data-action="daily-scene" data-value="${s.id}"><span class="scene-icon">${sceneIcons[i]}</span><strong>${s.name}</strong><small>10 组英日表达</small><span class="scene-number">${String(i+1).padStart(2,'0')}</span></button>`).join('')}</div>
 <div class="section-head"><h2>留一点时间，慢慢记住</h2></div><div class="two-col"><button class="card entry" data-action="daily-review"><span class="tile-icon">${icon('book')}</span><div class="grow"><h3>复习日常表达</h3><p>翻卡回忆 · 按记忆安排复习</p></div>${icon('arrow',18)}</button><button class="card entry" data-action="nav" data-value="chat"><span class="tile-icon peach">${icon('chat')}</span><div class="grow"><h3>和 AI 聊聊今天</h3><p>用简单的句子，练真实的对话</p></div>${icon('arrow',18)}</button></div>`;
}
function renderDailyScene(){
 const scene=DAILY_SCENES.find(s=>s.id===dailyScene),list=DAILY_PHRASES.filter(p=>p.scene===dailyScene&&[p.zh,p.en,p.ja,p.reading].join(' ').toLowerCase().includes(dailyQuery.toLowerCase()));
 $('#main').innerHTML=`<button class="small-link" data-action="daily-home">${icon('back',16)} 回到日常手账</button>`+heading('EVERYDAY EXPRESSIONS',scene.name,pairMode()?'英日对照 · 中文提示可展开 · 连听后分别跟读':'中文理解 · 英日对照 · 点开一句，听完再跟读')+`<input id="daily-search" aria-label="搜索日常表达" placeholder="搜索这页的表达…" value="${esc(dailyQuery)}"><div id="phrase-list">${phraseRows(list)}</div>`;
 $('#daily-search').oninput=e=>{dailyQuery=e.target.value;$('#phrase-list').innerHTML=phraseRows(DAILY_PHRASES.filter(p=>p.scene===dailyScene&&[p.zh,p.en,p.ja,p.reading].join(' ').toLowerCase().includes(dailyQuery.toLowerCase())));};
}
function phraseRows(list){if(pairMode())return pairedRows(list);return list.length?list.map(p=>`<article class="card phrase-row"><button class="phrase-open" data-action="phrase" data-value="${p.id}"><span class="phrase-zh">${p.zh}</span><strong>${p[state.lang]}</strong>${state.lang==='ja'?`<small>${p.reading}</small>`:''}<span class="pill ${state.completed[p.id+'-'+state.lang]?'done':''}">${state.completed[p.id+'-'+state.lang]?'已练过这一句':'听一听 · 跟着说'}</span></button><button class="icon-btn" data-action="phrase-play" data-value="${p.id}" aria-label="朗读 ${esc(p[state.lang])}">${icon('sound',20)}</button></article>`).join(''):'<p class="empty">这一页没有匹配的表达。</p>';}
function phraseDialog(id){return openReader('daily',id,DAILY_PHRASES.filter(p=>!dailyScene||p.scene===dailyScene).map(p=>p.id));}
function renderLibrary(){
 if(pairMode())return renderPairLibrary();
 if(review){renderReview();return;}const deck=state.studyDeck||'daily';
 $('#main').innerHTML=heading('MY EXPRESSION COLLECTION','把会说的话，收进口袋。',`${langName()} · 日常为主，考试词汇可选学`)+`<div class="chips">${[['daily','日常 120 句'],['exam',state.lang==='en'?'CET-4 词库':'N2 词库'],['core','精选词卡'],['custom','我的词卡']].map(([id,name])=>`<button data-action="deck" data-value="${id}" class="${deck===id?'active':''}">${name}</button>`).join('')}</div><div class="toolbar"><button class="btn" data-action="start-review">${icon('book',18)} 开始复习</button><button class="btn secondary" data-action="add-word">${icon('plus',18)} 添加</button><button class="icon-btn" data-action="generate" aria-label="AI 主题词卡">${icon('spark')}</button></div><input id="word-search" aria-label="搜索单词" placeholder="搜索表达、释义或假名…" value="${esc(query)}"><div class="section-head"><h2>${deck==='exam'?'选学词库':'我的表达'}</h2><span class="pill">${words().length} 条 · ${dueWords().length} 待学 / 到期</span></div>${deck==='exam'&&state.lang==='ja'?'<p class="notice">N2 等级是学习参考；390 条暂用英文释义，例句翻译为英文。原始来源见设置中的素材署名。</p>':''}<div id="word-list"></div><div id="word-pager"></div>`;
 updateWordList();$('#word-search').oninput=e=>{query=e.target.value;wordPage=0;updateWordList();};
}
function updateWordList(){if(pairMode())return updatePairList();const list=words().filter(w=>[w.word,w.meaning,w.reading].join(' ').toLowerCase().includes(query.toLowerCase())),pages=Math.max(1,Math.ceil(list.length/40));wordPage=Math.min(wordPage,pages-1);$('#word-list').innerHTML=wordRows(list.slice(wordPage*40,(wordPage+1)*40));$('#word-pager').innerHTML=`<div class="row between"><button class="btn ghost" data-action="word-page" data-value="-1" ${wordPage===0?'disabled':''}>上一页</button><small>${wordPage+1} / ${pages} · ${list.length} 条</small><button class="btn ghost" data-action="word-page" data-value="1" ${wordPage>=pages-1?'disabled':''}>下一页</button></div>`;}
function personalSettings(){return `<div class="section-head"><h2>我的手账与伙伴</h2></div><section class="card"><label for="nickname">想让我怎么称呼你？</label><input id="nickname" maxlength="16" value="${esc(state.nickname||'')}" placeholder="你的昵称"><label for="outfit">Hiyori 的装扮</label><select id="outfit">${[['schoolsummer','夏日制服'],['schoolwinter','温暖针织'],['outing','轻松出门']].map(([id,n])=>`<option value="${id}" ${state.outfit===id?'selected':''}>${n}</option>`).join('')}</select><button class="btn secondary full" style="margin-top:16px" data-action="save-personal">保存我的手账</button></section>`;}
function showCredits(){dialog(`<h2>素材与署名</h2><p class="sub">文字和手绘图片随应用提供；语音按需朗读。完整许可保存在安装包的 licenses 目录和源码中。</p><div class="credits"><h3>手绘角色 Hiyori</h3><p>作者 Potat0Master · itch.io 官方免费 WEBP 包。作者标注 Human-Made / No AI；按作者许可用于应用项目，勿将图片提取后独立再分发。</p><p class="source-url">https://potat0master.itch.io/free-character-sprite-for-visual-novels-hiyori</p><h3>樱花摄影背景</h3><p>来自 Unsplash 的真实樱花摄影，按 Unsplash License 用于应用背景；不是 AI 生成图。</p><p class="source-url">https://images.unsplash.com/photo-1522383225653-ed111181a951<br>https://unsplash.com/license</p><h3>扩展资料库</h3><p>英语六本词库来自 WordTyper / ECDICT；日语 N5—N1、526 个语法点与英日例句来自 OpenJLPT，派生数据遵循 CC BY-SA 4.0。精读拆解为言芽原创学习材料。资料去重统计见首页。</p><h3>英语词义与例句</h3><p>Wordset Dictionary / Princeton WordNet 3.0。Wordset 数据及言芽派生词义数据遵循 CC BY-SA 4.0；保留 WordNet 许可。已按学习词库筛选、去重；中文释义保留 ECDICT 来源。</p><p class="source-url">https://github.com/wordset/wordset-dictionary<br>https://creativecommons.org/licenses/by-sa/4.0/</p><h3>阅读词典</h3><p>JMdict / EDICT2：James William BREEN 与 EDRDG，CC BY-SA 4.0。按本机提供的阅读材料筛选词条；保留原始英文释义与现有中文补充来源。</p><p class="source-url">https://www.edrdg.org/edrdg/licence.html</p><h3>英日词库</h3><p>CET-4：WordTyper / ECDICT（MIT）；N2：OpenJLPT / JMdict / Waller（CC BY-SA 4.0）；中文补充：lxl66566（Unlicense）；N2 例句：Tatoeba（CC BY 2.0 FR）。词卡保留来源标识；等级为非官方学习参考。</p><h3>离线语音</h3><p>Kokoro-82M v1.0（Apache 2.0），af_heart 英语、jf_alpha 日语；kokoro-onnx（MIT）。旧版离线制作脚本仍保留，轻量版不预装这些音频；使用在线 API 或系统朗读。</p><h3>日常表达</h3><p>言芽整理的 120 组日常英日表达与中文用法提示。12 篇短篇听力为应用原创练习。日常内容与考试词库单独存放。</p></div><button class="btn full" data-action="close">返回手账</button>`);}
document.addEventListener('click',e=>{const el=e.target.closest('[data-action]');if(!el||el.disabled)return;const a=el.dataset.action,v=el.dataset.value;
 if(a==='daily-scene'){dailyScene=v;dailyQuery='';nav('home');}
 if(a==='daily-home'){dailyScene=null;dailyQuery='';nav('home');}
 if(a==='daily-review'){state.library.tab='daily';state.studyDeck='daily';save();startReview();}
 if(a==='deck'){state.studyDeck=v;query='';wordPage=0;save();renderWords();}
 if(a==='word-page'){wordPage+=Number(v);updateWordList();window.scrollTo(0,0);}
 if(a==='phrase')phraseDialog(v);
 if(a==='phrase-play'){const p=DAILY_PHRASES.find(p=>p.id===v);playAsset(`audio/${v}-${state.lang}.ogg`,p[state.lang],state.lang);}
 if(a==='phrase-lang-play'||a==='phrase-slow'){const p=DAILY_PHRASES.find(p=>p.id===phraseId),lang=a==='phrase-slow'?state.lang:v;playAsset(`audio/${p.id}-${lang}.ogg`,p[lang],lang,a==='phrase-slow'?.8:1);}
 if(a==='record-daily'){listen('daily');}
 if(a==='compare-daily'){const p=DAILY_PHRASES.find(p=>p.id===phraseId),score=Core.compare(p[pairMode()?state.shadowLang:state.lang],$('#daily-shadow').value.slice(0,2000));$('#daily-result').textContent=score===null?'先说一句，或输入跟读内容。':`文本相似度 ${score}%。对照原句看看漏词和识别差异；这不是发音评分。`;}
 if(a==='phrase-done'){const id=pairMode()?'pair-'+phraseId:phraseId+'-'+state.lang;if(!state.completed[id]){state.completed[id]=true;activity();save();}closeDialog();render();toast('这一句，已经走进你的日常。');}
 if(a==='save-personal'){state.nickname=$('#nickname').value.trim();state.outfit=$('#outfit').value;save();toast('手账已保存，下次打开也会记得。');}
 if(a==='credits')showCredits();
});
