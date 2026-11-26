'use strict';

const accentSamples = [['雨','あめ'],['飴','あめ'],['箸','はし'],['橋','はし'],['端','はし']];
let accentByWord=null;
let accentLoad=null;
function loadPitchAccents(){
  if(accentByWord)return Promise.resolve();
  accentLoad??=loadAssetScript('pitch-accent-data').then(()=>{
    const index=new Map();
    for(const row of window.PITCH_ACCENTS){
      if(!index.has(row[0]))index.set(row[0],[]);
      index.get(row[0]).push(row);
    }
    accentByWord=index;
  }).finally(()=>{accentLoad=null;});
  return accentLoad;
}

function accentKana(text) {
  return text.normalize('NFKC').trim().replace(/[ァ-ヶ]/g, kana => String.fromCharCode(kana.charCodeAt(0) - 96));
}

function accentMorae(pronunciation) {
  const morae = [];
  for (const kana of accentKana(pronunciation)) {
    if (morae.length && /[ぁぃぅぇぉゃゅょゎ]/.test(kana)) morae[morae.length - 1] += kana;
    else morae.push(kana);
  }
  return morae;
}

function accentDiagram(pronunciation, accent) {
  const morae = accentMorae(pronunciation);
  const levels = [...morae,'助词'].map((_,index)=>accent === 1 ? index === 0 : index > 0 && (accent === 0 || index < accent));
  const pattern = accent === 0 ? '平板型' : accent === 1 ? '头高型' : accent === morae.length ? '尾高型' : '中高型';
  const label = accent === 0 ? '接助词时音高延续' : `第 ${accent} 拍后下降`;
  return `<figure class="accent-figure">
    <figcaption><strong>${pattern} ${accent}</strong><span>${label}</span></figcaption>
    <div class="accent-track" role="img" aria-label="${esc([...morae,'助词'].map((mora,index)=>`${mora} ${levels[index] ? '高' : '低'}`).join('，'))}">
      ${[...morae,'助词'].map((mora,index)=>`<span class="accent-beat ${levels[index] ? 'accent-high' : ''} ${index === morae.length ? 'accent-particle' : 'study-text'}" aria-hidden="true" ${index < morae.length ? 'lang="ja"' : ''}>
        <span class="accent-dot"></span>
        ${index < morae.length ? `<span class="accent-segment ${levels[index] === levels[index+1] ? '' : levels[index] ? 'accent-fall' : 'accent-rise'}"></span>` : ''}
        <span class="accent-kana">${esc(mora)}</span>
      </span>`).join('')}
    </div>
  </figure>`;
}

function wordAccent(word) {
  if (word.lang !== 'ja') return '';
  if (!accentByWord) return '<div data-word-accent></div>';
  const expression = word.word.normalize('NFKC').trim();
  const reading = accentKana(word.reading || expression);
  const matches = accentByWord.get(expression)?.filter(row => row[1] === reading);
  if (!matches?.length) return '';
  return `<div class="word-accent" aria-label="日语声调">${matches.map(([, , pronunciation, accents])=>accents.map(accent=>accentDiagram(pronunciation,accent)).join('')).join('')}<small class="sub">UniDic · 单词声调与助词示意</small></div>`;
}

function hydrateWordAccent(container,word){
  const slot=container.querySelector('[data-word-accent]');
  if(!slot)return;
  loadPitchAccents().then(()=>{
    if(slot.isConnected)slot.outerHTML=wordAccent(word);
  },()=>{
    if(slot.isConnected)slot.remove();
  });
}

function renderAccentResults(query) {
  const word = query.normalize('NFKC').trim();
  const kana = accentKana(word);
  const rows = word ? window.PITCH_ACCENTS.filter(row=>row[0].includes(word) || row[1].includes(kana))
    : accentSamples.flatMap(([sample,reading])=>accentByWord.get(sample)?.filter(row => row[1] === reading) || []);
  if (word) rows.sort((a,b)=>Number(b[0] === word) - Number(a[0] === word) || Number(b[1] === kana) - Number(a[1] === kana));
  $('#accent-status').textContent = word ? `${rows.length} 条匹配${rows.length > 12 ? '，显示前 12 条' : ''}` : '先看这几组同音词';
  $('#accent-results').innerHTML = rows.length ? rows.slice(0,12).map(([expression,reading,pronunciation,accents])=>
    `<article class="card accent-result"><h2 class="study-text" lang="ja">${esc(expression)} <small>${esc(reading)}</small></h2>
      ${accents.map(accent=>accentDiagram(pronunciation,accent)).join('')}</article>`).join('')
    : '<div class="empty"><p>离线词表没有匹配。可以换成假名，或去 OJAD 查活用和句子。</p></div>';
}

function renderAccentSearch() {
  $('#main').innerHTML = `<div class="study-detail">
    <button class="small-link" data-action="practice-detail-back">${icon('back',18)} ${returnRoutes[route]==='home'?'返回今天':'返回练习'}</button>
    <h1 class="page-title">日语声调</h1>
    <p class="sub">离线查单词声调。每个圆点是一拍，末尾加助词，便于分辨平板型和尾高型。</p>
    <div class="accent-search">
      <label for="accent-query">日语词形或假名</label>
      <input type="search" id="accent-query" placeholder="例如 橋、はし" maxlength="100" autocomplete="off" spellcheck="false">
    </div>
    <div class="section-head"><p id="accent-status" class="sub" role="status"></p><button class="small-link" data-action="accent-ojad">查 OJAD ${icon('arrow',16)}</button></div>
    <div class="accent-results" id="accent-results"></div>
    <p class="sub accent-credit">资料来自 UniDic 2.1.2。同一词可能收录多个型。实际句中的音高会随语境变化。</p>
  </div>`;
  const input=$('#accent-query'), results=$('#accent-results'), status=$('#accent-status');
  const update=()=>{if(accentByWord)renderAccentResults(input.value);};
  input.oninput=event=>{if(!event.isComposing)update();};
  input.oncompositionend=update;
  function load(){
    if(accentByWord){update();return;}
    status.textContent='正在读取本机声调资料…';
    results.replaceChildren();
    return loadPitchAccents().then(()=>{
      if(input.isConnected)update();
    },()=>{
      if(!input.isConnected)return;
      status.textContent='声调资料读取失败。';
      results.innerHTML='<button class="btn secondary" type="button">重试</button>';
      results.firstElementChild.onclick=load;
    });
  }
  return load();
}

document.addEventListener('click', event => {
  if (!event.target.closest('[data-action="accent-ojad"]')) return;
  const url = 'https://www.gavo.t.u-tokyo.ac.jp/ojad/';
  if (native && typeof Android.openExternal === 'function') Android.openExternal(url);
  else window.open(url,'_blank','noopener,noreferrer');
});
