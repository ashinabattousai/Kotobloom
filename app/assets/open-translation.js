
'use strict';

function renderOpenTranslation(session, item) {
  const source = typingSentenceSource(item.id.replace(/^sentence-(?:ja|en)-/,''));
  const referenceNote = source?.[item.lang+'Note'] || source?.note || '';
  $('#main').innerHTML = `<div class="row between"><button class="small-link" data-action="typing-exit">结束这组</button>
      <span aria-label="本组进度">${session.index+1} / ${session.items.length}</span></div>
    <section class="open-translation">
      <h1 class="translation-prompt">${esc(item.meaning)}</h1>
      <form id="open-translation-form">
        <div class="open-translation-columns">
          <div class="open-translation-answer"><label for="typing-input">我的表达</label>
            <textarea id="typing-input" rows="4" maxlength="2000" lang="${item.lang}" ${session.checked?'readonly':''}>${esc(typingDraft)}</textarea></div>
          ${session.checked?`<div class="open-translation-reference"><h2>参考表达</h2>
            <p lang="${item.lang}">${esc(item.word)}</p>
            ${referenceNote?`<small>${esc(referenceNote)}</small>`:''}
            <button type="button" class="small-link" data-action="typing-play">${icon('sound',18)} 听参考表达</button></div>`:''}
        </div>
        ${session.checked?`<p class="sub open-translation-guide">对照意思、语气和用词，你的说法能表达原意吗？</p>
          <div class="row wrap open-translation-rate"><button type="button" class="btn" data-action="translation-rate" data-value="good">我的说法表达了原意</button>
          <button type="button" class="btn secondary" data-action="translation-rate" data-value="again">想再练一次</button></div>`
          :'<button class="btn open-translation-submit" type="submit">看参考表达</button>'}
      </form>
    </section>`;
  $('#typing-input').oninput = event=>typingDraft=event.target.value;
  $('#open-translation-form').onsubmit = event=>{
    event.preventDefault();
    if (session.checked) return;
    if (!typingDraft.trim()) return toast('先写下你的译法。');
    session.checked = true;
    renderTyping();
    $('[data-action="translation-rate"]')?.focus({preventScroll:true});
  };
}

document.addEventListener('click',event=>{
  const button = event.target.closest('[data-action="translation-rate"]');
  const session = typingSession;
  if (!button || route!=='typing' || !session?.selfAssessed || !session.checked) return;
  const item = session.items[session.index];
  const correct = button.dataset.value==='good';
  session.results.push({id:item.id,correct,assisted:false});
  if (correct) session.correct++;
  else session.errors++;
  activity();
  session.index++;
  session.checked = false;
  typingDraft = '';
  if (session.index===session.items.length) {
    session.finishFresh = true;
    session.finishedAt = Date.now();
  }
  stopAudio();
  renderTyping();
  window.scrollTo(0,0);
  focusTypingInput();
});
