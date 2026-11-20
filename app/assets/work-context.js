
'use strict';

function workContextTerms(pair, module) {
  return module.wordIds.map(id=>studyWordMap.get(id)).filter(word=>word?.lang==='ja' && pair.ja.includes(word.word))
    .sort((a,b)=>pair.ja.indexOf(a.word)-pair.ja.indexOf(b.word) || b.word.length-a.word.length)
    .filter((word,index,words)=>!words.slice(0,index).some(other=>other.word.includes(word.word)));
}

function workContextCard(id) {
  const match = /^workctx-(work-[a-z0-9-]+)~(work-[a-z0-9-]+)$/.exec(id);
  if (!match) return null;
  const pair = sentenceMap.get(match[1]);
  const module = pair && WORK_MODULES.find(item=>item.id===pair.module);
  const term = module && workContextTerms(pair,module).find(word=>word.id===match[2]);
  if (!term) return null;
  return {
    id,word:term.word,lang:term.lang,reading:term.reading,meaning:term.meaning,
    sentence:pair.ja,title:'工作手册 · '+module.name,
    workSource:{pair:pair.id,term:term.id,module:module.id}
  };
}

function workContextButton(id, word) {
  const saved = !!state.saved[id];
  return `<button class="small-link" data-action="work-save-context" data-value="${id}" aria-pressed="${saved}"
    aria-label="${saved?'移出原句收藏':'带原句收藏'}：${esc(word)}">${icon('star',18)} ${saved?'已收藏原句':'带原句收藏'}</button>`;
}

function renderWorkContextTerms(pair) {
  const module = WORK_MODULES.find(item=>item.id===pair.module);
  const terms = module ? workContextTerms(pair,module) : [];
  if (!terms.length) return '';
  return `<section class="work-context-terms" aria-labelledby="work-terms-heading">
    <h2 id="work-terms-heading">本句用语</h2>
    ${terms.map(term=>`<div><span><strong lang="ja">${esc(term.word)}</strong><small>${esc(term.reading)} · ${esc(term.meaning)}</small></span>
      ${workContextButton('workctx-'+pair.id+'~'+term.id,term.word)}</div>`).join('')}
  </section>`;
}

function openWorkContext(card) {
  const source = card.workSource;
  const module = WORK_MODULES.find(item=>item.id===source.module);
  const ids = [module.phraseIds,module.dialogueIds,[module.readingId]].find(list=>list.includes(source.pair)) || [source.pair];
  openReader('sentence',source.pair,ids);
  const button = [...document.querySelectorAll('[data-action="work-save-context"]')].find(element=>element.dataset.value===card.id);
  if (button) {
    button.focus({preventScroll:true});
    requestAnimationFrame(()=>{if(button.isConnected)button.scrollIntoView({block:'center'});});
  }
}

document.addEventListener('click', event=>{
  const button = event.target.closest('[data-action="work-save-context"],[data-action="open-work-context"]');
  if (!button || button.disabled) return;
  const card = workContextCard(button.dataset.value);
  if (!card) return;
  if (button.dataset.action==='open-work-context') return openWorkContext(card);
  if (!toggleSourceCard(card.id)) return;
  if (route==='reader') {
    button.outerHTML=workContextButton(card.id,card.word);
    [...document.querySelectorAll('[data-action="work-save-context"]')].find(element=>element.dataset.value===card.id)?.focus({preventScroll:true});
  } else if (route==='words' && library().tab==='saved') {
    updateCatalog();
    $('#catalog-search')?.focus({preventScroll:true});
  }
  toast(state.saved[card.id]?'已收藏工作原句和用语。':'已移出语境收藏。');
});
