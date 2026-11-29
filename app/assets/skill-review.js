'use strict';

const skillLabels = {listen:'听力', read:'阅读', speak:'口语'};
const skillDirections = {
  listen:{empty:'在逐句练习中完整听完一句，系统就会把它加入听力复习。', prompt:'听原句，试着复述你听到的内容。'},
  read:{empty:'在英日精读中点「记下这次阅读」，就会把这句加入阅读复习。', prompt:'读完原句，试着用自己的话解释句意。'},
  speak:{empty:'完成一次逐句跟读录音，就会把原句加入口语复习。', prompt:'先说一遍原句，再对照示范或回听自己的录音。'}
};
let reviewSkill = 'listen', skillCardId = '', skillAnswerVisible = false;

function recordSkillPractice(skill, id) {
  const records = state.skillProgress[skill];
  const previous = records[id] || {step:0, due:Date.now() + 86400000, reviews:0, attempts:0};
  records[id] = {...previous, attempts:previous.attempts + 1};
  save();
}

function resolveSkillCard(skill, id) {
  if (skill === 'read') {
    const sentence = sentenceMap.get(id);
    const phrase = sentence || DAILY_PHRASES.find(item => item.id === id);
    if (!phrase) return null;
    const lang = phrase.module ? 'ja' : state.lang;
    return {
      id, title:phrase.title || '英日精读', lang, word:phrase[lang],
      reference:phrase.zh || phrase[lang === 'ja' ? 'en' : 'ja'],
      referenceLang:phrase.zh ? 'zh-CN' : lang === 'ja' ? 'en' : 'ja',
      readerKind:sentence ? 'sentence' : 'daily'
    };
  }
  if(skill==='listen'&&id.startsWith('music-'))return resolveMusicReview(id);
  const card = lessonSentenceCard(id);
  if (!card) return null;
  const lesson = LESSONS.find(item => item.id === card.lessonSource.id);
  const turn = lesson.turns?.[card.lessonSource.line];
  return {...card, title:`${card.title} · 第 ${card.lessonSource.line + 1} 句`, reference:turn?.zh || '', referenceLang:'zh-CN'};
}

function renderSkillCard(card) {
  const {prompt} = skillDirections[reviewSkill];
  const translated = card.reference ? `<p class="sub" lang="${card.referenceLang}">${esc(card.reference)}</p>` : '';
  const take = reviewSkill === 'speak' && lessonTakeFor(card.lessonSource.id, card.lessonSource.line);
  return `<section class="card skill-card" aria-labelledby="skill-card-title">
    <div class="row between wrap"><h2 id="skill-card-title" tabindex="-1">${esc(card.title)}</h2><button class="small-link" data-action="skill-source">回到原材料 ${icon('arrow',16)}</button></div>
    <p class="sub">${prompt}</p>
    ${reviewSkill !== 'listen' || skillAnswerVisible ? `<p class="skill-line" lang="${card.lang}">${esc(card.word)}</p>` : ''}
    ${skillAnswerVisible ? translated : ''}
    <div class="actions">
      ${reviewSkill !== 'read' ? `<button class="btn secondary" data-action="skill-play">${icon('sound',18)} ${reviewSkill === 'speak' ? '听示范' : '播放原句'}</button>` : ''}
      ${take ? '<button class="btn secondary" data-action="skill-take">我的录音</button>' : ''}
      ${!skillAnswerVisible ? `<button class="btn ${reviewSkill === 'listen' ? 'ghost' : ''}" data-action="skill-reveal">${reviewSkill === 'listen' ? '核对原句' : '完成后自评'}</button>` : ''}
    </div>
    ${skillAnswerVisible ? `<div class="skill-assess"><p class="sub">这句掌握得怎么样？</p><div class="actions"><button class="btn secondary" data-action="skill-rate" data-value="again">还要再练</button><button class="btn" data-action="skill-rate" data-value="good">这句掌握了</button></div></div>` : ''}
  </section>`;
}

function renderSkillReview() {
  if(!personalItems&&Object.keys(state.skillProgress.listen).some(id=>id.startsWith('music-'))){
    $('#main').innerHTML=heading('听读说复习')+'<p role="status">正在读取本机听力材料…</p>';
    return personalRecords().then(items=>{personalItems=items;},()=>{personalItems=[];})
      .then(()=>{if(route==='skill-review')renderSkillReview();});
  }
  const now = Date.now();
  const cards = Object.entries(state.skillProgress[reviewSkill]).flatMap(([id, record]) => {
    const card = resolveSkillCard(reviewSkill, id);
    return card ? [{...card, record}] : [];
  }).sort((a,b) => a.record.due - b.record.due);
  const pending = cards.filter(card => card.record.due <= now);
  const active = cards.find(card => card.id === skillCardId);
  const attempts = cards.reduce((count, card) => count + card.record.attempts, 0);
  const remaining = cards.slice(0, state.goal);
  $('#main').innerHTML = `<div class="study-detail">
    <button class="small-link" data-action="practice-detail-back">${icon('back',18)} ${returnRoutes[route]==='home'?'返回今天':'返回练习'}</button>
    <h1 class="page-title">听读说复习</h1>
    <div class="practice-links study-detail-switch" role="group" aria-label="复习类型">
      ${Object.entries(skillLabels).map(([key,label])=>`<button class="btn ${key === reviewSkill ? '' : 'secondary'}" data-action="skill-switch" data-value="${key}" aria-pressed="${key === reviewSkill}">${label}</button>`).join('')}
    </div>
    <div class="section-head"><h2>${skillLabels[reviewSkill]}记录</h2><span class="pill">${attempts} 次练习 · ${pending.length} 句到期</span></div>
    ${active ? renderSkillCard(active) : ''}
    ${remaining.length ? `<section class="card skill-queue" aria-label="${skillLabels[reviewSkill]}复习队列">
      ${remaining.map(card => `<button class="skill-queue-row" data-action="skill-open" data-value="${esc(card.id)}" aria-pressed="${card.id === skillCardId}"><span>${esc(card.title)}</span><small>${card.record.due <= now ? '已到期' : '下次 ' + new Date(card.record.due).toLocaleDateString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}</small></button>`).join('')}
      ${cards.length > remaining.length ? `<p class="sub skill-queue-note">显示下次复习最早的 ${remaining.length} 句，共 ${cards.length} 句。</p>` : ''}
    </section>` : `<section class="empty"><p>${skillDirections[reviewSkill].empty}</p><button class="btn secondary" data-action="${reviewSkill === 'read' ? 'today-reading' : 'nav'}" data-value="listen">${reviewSkill === 'read' ? '打开精读' : '选择练习材料'}</button></section>`}
  </div>`;
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-action^="skill-"]');
  if (!button || route !== 'skill-review') return;
  const {action, value} = button.dataset;
  if (action === 'skill-switch' && Object.hasOwn(skillLabels, value)) {
    stopAudio();
    reviewSkill = value;
    skillCardId = '';
    skillAnswerVisible = false;
    renderSkillReview();
    $(`[data-action="skill-switch"][data-value="${value}"]`).focus({preventScroll:true});
    return;
  }
  if (action === 'skill-open' && Object.hasOwn(state.skillProgress[reviewSkill], value)) {
    stopAudio();
    skillCardId = value;
    skillAnswerVisible = false;
    renderSkillReview();
    $('#skill-card-title')?.focus();
    return;
  }
  if (!skillCardId) return;
  const card = resolveSkillCard(reviewSkill, skillCardId);
  if (!card) return;
  if (action === 'skill-reveal') {
    skillAnswerVisible = true;
    renderSkillReview();
    $('[data-action="skill-rate"]').focus({preventScroll:true});
  }
  if (action === 'skill-play') {
    if(card.musicSource)return openMusicCue(card.musicSource);
    playStudyAudio(card.word,card.lang,state.playbackSpeed);
  }
  if (action === 'skill-take' && reviewSkill === 'speak') {
    const take = lessonTakeFor(card.lessonSource.id, card.lessonSource.line);
    if (take) playRecording(take);
  }
  if (action === 'skill-source') {
    if(card.musicSource)return openMusicCue(card.musicSource);
    if (card.readerKind) openReader(card.readerKind, card.id);
    else openLesson(card.lessonSource.id, false, card.lessonSource.line);
  }
  if (action === 'skill-rate' && skillAnswerVisible && ['again','good'].includes(value)) {
    const records = state.skillProgress[reviewSkill];
    records[card.id] = {...records[card.id], ...Core.scheduleSkill(records[card.id], value)};
    stopAudio();
    save();
    skillCardId = '';
    skillAnswerVisible = false;
    renderSkillReview();
    $('[data-action="skill-open"]')?.focus({preventScroll:true});
    toast(value === 'again' ? '10 分钟后可以再练这句。' : '复习已记录。');
  }
});
