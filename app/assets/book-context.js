
'use strict';

function bookContextId(segment) {
  return `bookctx-${currentBook.id}-${bookPage}-${segment.paragraph}-${segment.from}`;
}

function contextSentence(segments, selected) {
  const text = segments.map(item=>item.text).join('');
  let start = selected.from;
  let end = selected.to;
  while (start>0 && !/[。！？!?]/.test(text[start-1])) start--;
  const closing = /[」』）】”’]/;
  while (start<selected.from && closing.test(text[start])) start++;
  while (end<text.length && !/[。！？!?]/.test(text[end])) end++;
  if (end<text.length) end++;
  while (end<text.length && closing.test(text[end])) end++;
  const left = Math.max(start,selected.from-120);
  const right = Math.min(end,selected.to+120);
  return (left>start?'…':'') + text.slice(left,right).trim() + (right<end?'…':'');
}

function bookContextCard(id) {
  const match = /^bookctx-([a-z0-9-]+)-(\d{1,4})-(\d{1,4})-(\d{1,8})$/.exec(id);
  if (!match) return null;
  const stored=state.bookContextCards?.[id];
  if(stored)return {id,lang:'ja',...stored,bookSource:{book:match[1],page:Number(match[2]),paragraph:Number(match[3]),from:Number(match[4])}};
  const book = findReadingBook(match[1]);
  const [page,paragraph,from] = match.slice(2).map(Number);
  if (!book?.pages?.[page]?.paragraphs?.[paragraph]) return null;
  const segments = bookPageSegments(page,book)[paragraph];
  const segment = segments.find(item=>item.from===from);
  if (!segment || ['标点','符号','空白'].includes(segment.pos)) return null;
  return {
    id,lang:'ja',word:segment.text,lemma:segment.lemma,reading:segment.reading,
    meaning:bookMeaning(segment,book),sentence:contextSentence(segments,segment),
    title:book.title,bookSource:{book:book.id,page,paragraph,from}
  };
}

function sourceReviewCard(id) {
  return lessonSentenceCard(id) || bookContextCard(id) || workContextCard(id);
}

function renderBookContextAction(segment) {
  const id = bookContextId(segment);
  const saved = !!state.saved[id];
  return `<button class="btn secondary" data-action="book-save-context" data-value="${id}" aria-pressed="${saved}">
    ${icon('star',17)} ${saved?'已收藏原句':'带原句收藏'}</button>`;
}

function readingContextLabel(card) {
  return card.bookSource ? card.title+' · 第 '+(card.bookSource.page+1)+' 页' : card.title;
}

function compactReadingContext(card) {
  const openAction = card.bookSource?'open-book-context':'open-work-context';
  const saveAction = card.bookSource?'book-save-context':'work-save-context';
  return `<article class="compact-pair compact-book-context">
    <button class="compact-open" data-action="${openAction}" data-value="${card.id}">
      <span class="pair-label">${esc(readingContextLabel(card))}</span>
      <strong lang="ja">${esc(card.word)}</strong>
      <p lang="ja">${esc(card.sentence)}</p>
    </button>
    <button class="icon-btn" data-action="${saveAction}" data-value="${card.id}" aria-label="移出语境收藏">${icon('close',18)}</button>
  </article>`;
}

function renderReadingContextReview(card, ratings) {
  const openAction = card.bookSource?'open-book-context':'open-work-context';
  $('#main').innerHTML = `<div class="row between"><button class="small-link" data-action="end-review">${icon('back',16)} 结束本轮</button><span class="pill">${review.index+1} / ${review.ids.length}</span></div>
    <section class="card sentence-review book-context-review">
      <p class="sub">${esc(readingContextLabel(card))}</p>
      <h1 class="shadow-current" lang="ja">${esc(card.word)}</h1>
      <blockquote lang="ja">${esc(card.sentence)}</blockquote>
      ${review.revealed?`<div class="book-context-meaning"><p class="sub">${esc([card.lemma,card.reading].filter(Boolean).join(' · '))}</p><p>${esc(card.meaning||'可回到原文查看上下文。')}</p></div>`:''}
      <div class="row wrap">
        <button class="btn secondary" data-action="speak-word" data-value="${card.id}">${icon('sound',18)} 朗读词语</button>
        <button class="small-link" data-action="${openAction}" data-value="${card.id}">回到原文 ${icon('arrow',16)}</button>
      </div>
    </section>
    ${review.revealed?`<div class="ratings">${ratings.map(([value,label,interval])=>`<button data-action="rate" data-value="${value}">${label}<small>${interval}</small></button>`).join('')}</div>`:'<button class="btn full" data-action="reveal">显示释义</button>'}`;
  if (review.revealed) $('.ratings button')?.focus({preventScroll:true});
}

document.addEventListener('click', event=>{
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled) return;
  const {action,value} = button.dataset;
  if (action==='open-book-context') {
    const card = bookContextCard(value);
    if (card) openBookSource(card);
  }
  if (action==='book-save-context') {
    if(currentBook?.online&&route==='book'&&bookPeek&&bookContextId(bookPeek.segment)===value&&!state.saved[value]){
      const segment=bookPeek.segment;
      const card={word:segment.text,lemma:segment.lemma,reading:segment.reading,meaning:bookMeaning(segment),
        sentence:contextSentence(bookSegments[segment.paragraph],segment),title:currentBook.title};
      if(!state.bookContextCards[value]&&Object.keys(state.bookContextCards).length>=1500)return toast('原句收藏已满。');
      const previous=state.bookContextCards;
      state.bookContextCards={...previous,[value]:card};
      if(!toggleSourceCard(value)){state.bookContextCards=previous;return;}
    }else if (!bookContextCard(value) || !toggleSourceCard(value)) return;
    if (route==='book' && bookPeek) {
      bookPeek.anchor.classList.toggle('book-token-saved',!!state.saved[value]);
      refreshBookPeek();
      $('#book-peek [data-action=book-save-context]')?.focus({preventScroll:true});
    } else if (route==='words' && library().tab==='saved') {
      updateCatalog();
      $('#catalog-search')?.focus({preventScroll:true});
    }
    toast(state.saved[value]?'已收藏词语和原句。':'已移出语境收藏。');
  }
});
