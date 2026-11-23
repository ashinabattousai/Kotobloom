/*
 * From Uiverse.io by chase2k25 - https://uiverse.io/chase2k25/slimy-chipmunk-97
 * MIT License, Copyright (c) chase2k25 (chandu.exe)
 */
'use strict';

const appSections = [['home','学习'], ['food-diary','饮食'], ['music','音乐'], ['games','游戏']];
let audioFromMusic = false;
function syncSections() {
  const bar = document.getElementById('app-sections');
  if (!bar.firstElementChild) {
    bar.innerHTML = appSections.map(([id,label]) =>
      `<input type="radio" name="app-section" id="section-${id}" value="${id}"><label for="section-${id}">${label}</label>`
    ).join('')+'<span class="section-glider" aria-hidden="true"></span>';
    bar.addEventListener('change', event => nav(event.target.value));
  }
  const section = route==='personal-listening' && audioFromMusic ? 'music'
    : appSections.some(([id]) => id===route) ? route : 'home';
  document.getElementById('section-'+section).checked=true;
  document.body.dataset.section=section;
}
