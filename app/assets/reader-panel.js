'use strict';
function bookWordPane(s){
 const cn=s.pos==='中文',w=studyWordMap.get(s.wordId),g=bookPeek.chineseGloss;
 const d=bookPeek.lex,meaning=cn?'':bookMeaning(s)||'';
 const en=d?.en?.length?d.en:/^[A-Za-z(]/.test(meaning)&&!/[一-鿿]/.test(meaning)?[meaning]:[];
 const reading=s.reading||w?.reading?.split(' / ')[0]||'';
 const translation=cn?g?.meaning:(d?.zh?.[0]||(/[一-鿿]/.test(meaning)?meaning:''));
 const missing=d?'暂未收录':'正在查词…';
 const row=(label,code,html)=>`<section class="reader-language" data-lang="${code}"><header>${label}</header>${html}</section>`;
 const sub=(label,value)=>value?`<div class="reader-detail"><span>${label}</span> ${esc(value)}</div>`:'';
 const japanese=entry=>entry?esc(entry.word)+(entry.kana&&entry.word!==entry.kana?' <span class="reader-kana">〈'+esc(entry.kana)+'〉</span>':''):'';
 const jp=d?.ja||[];
 const showChinese=state.showChinese;
 return `<div class="book-peek-lexical">
 ${showChinese?row('中文','zh',`<p class="book-peek-meaning" lang="zh-CN">${esc(translation?.slice(0,92)||missing)}</p>
 ${translation?.length>92?'<details><summary>完整释义</summary>'+esc(translation)+'</details>':''}
 ${sub(d?.individual&&!(cn&&g?.reading)?'单字读音':'拼音',cn?g?.reading||d?.pinyin:d?.pinyin?d.pivot+'  '+d.pinyin:'')}${g?.source?'<small>'+esc(g.source)+'</small>':''}`):''}
 ${row('英语','en',`<p lang="en">${esc(en[0]||missing)} ${d?.ipa?'<span class="reader-ipa">美 '+esc(d.ipa)+'</span>':''}</p>
 ${sub('其他释义',en.slice(1,4).join(' · '))}
 ${d?.syn?.length?`<details class="reader-detail"><summary>近义词　${esc(d.syn.join(' · '))}</summary>${esc(d.sense||'')}</details>`:''}`)}
 ${row('日语','ja',`<p lang="ja">${japanese(jp[0])||esc(cn?missing:s.lemma||s.text)}</p>
 ${cn?'':`<div class="book-peek-reading">${esc(jp[0]?.kana===reading?'':reading)}${s.pos?(jp[0]?.kana===reading?'':' · ')+esc(s.pos):''}</div>
 ${s.lemma!==s.text?`<div class="book-peek-base">原形 <strong lang="ja">${esc(s.lemma)}</strong>${s.conjugation?' · '+esc(s.conjugation):''}</div>`:''}`}
 ${jp.length>1?`<div class="reader-detail"><span>近义表达</span> ${jp.slice(1).map(japanese).join(' · ')}</div>`:''}
 ${sub('词源',d?.origin)}`)}
 ${w?.example?`<details><summary>例句</summary><p lang="ja">${esc(w.example)}</p>${showChinese?'<p class="sub">'+esc(w.translation||'')+'</p>':''}</details>`:''}
 ${w?savedButton(w.id):''}</div>`;
}
function bookPeekHTML(){
 const p=bookPeek,s=p.segment,zh=state.showChinese;
 return `<div class="book-peek-heading"><h2 id="book-peek-title" lang="${s.pos==='中文'?'zh':'ja'}">${esc(s.text)}</h2>
 <button class="reader-zh" aria-pressed="${zh}" aria-label="显示中文" data-reader-zh>中文</button>
 <button class="icon-btn" data-action="book-peek-close" aria-label="关闭解释">${icon('close',19)}</button></div>
 ${zh&&p.rules.length?`<div class="book-peek-tabs"><button data-action="book-peek-pane" data-value="word" aria-pressed="${p.pane==='word'}">词语</button><button data-action="book-peek-pane" data-value="grammar" aria-pressed="${p.pane==='grammar'}">语法 · ${p.rules.length}</button></div>`:''}
 <div class="book-peek-content">${zh&&p.pane==='grammar'?bookGrammarPane(s,p.rules):bookWordPane(s)+(zh?'<div class="dictionary-results" id="book-user-dictionaries"></div>':'')}</div>
 <div class="book-peek-context">${renderBookContextAction(s)}<button class="small-link" data-action="tape-mine-book">收进磁带词卡</button></div>
 <div class="book-peek-footer"><button class="small-link" data-action="book-lookup">查词</button>${zh?`<button class="small-link" data-action="book-online" ${p.busy?'disabled':''}>${p.busy?'查询中…':'在线解释'}</button>`:''}</div>
 ${zh&&p.answer?`<div class="book-peek-answer">${esc(p.answer)}</div>`:''}${zh&&p.error?`<p class="error">${esc(p.error)}</p>`:''}`;
}
document.addEventListener('click',e=>{
 if(!bookPeek||!e.target.closest('[data-reader-zh]'))return;
 if(!updateLearning({showChinese:!state.showChinese}))return;
 syncChineseSwitch();
 bookPeek.pane='word';
 refreshBookPeek();
 if(state.showChinese&&bookPeek.segment.pos==='中文'&&!bookPeek.chineseGloss)loadChineseGloss(bookPeek);
});
