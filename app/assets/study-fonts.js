'use strict';

function applyStudyFonts(){
 const {dataset}=document.body;
 const ja=state.studyFonts?.ja||'system', en=state.studyFonts?.en||'system';
 if(dataset.jaFont!==ja)dataset.jaFont=ja;
 if(dataset.enFont!==en)dataset.enFont=en;
}

function studyFontSettings(){
 const samples={ja:'約束の時間までに、駅へ行きましょう。',en:'Let’s get to the station before the agreed time.'};
 return `<div class="section-head"><h2>学习字体</h2></div>
 <section class="card settings-fields study-font-settings">
   ${Object.entries(samples).map(([lang,sample])=>{
     const japanese=lang==='ja';
     const selected=state.studyFonts?.[lang]||'system';
     const choices=[['system','跟随系统'],['sans',japanese?'Noto Sans JP · 黑体':'Noto Sans · 无衬线'],['serif',japanese?'Noto Serif JP · 明朝体':'Noto Serif · 衬线']];
     return `<div class="settings-field study-font-field">
       <label for="study-font-${lang}">${japanese?'日语字体':'英文字体'}</label>
       <select id="study-font-${lang}" data-study-font="${lang}">${choices.map(([id,name])=>`<option value="${id}" ${id===selected?'selected':''}>${name}</option>`).join('')}</select>
       <p class="study-font-sample" lang="${lang}">${sample}</p>
     </div>`;
   }).join('')}
 </section>`;
}

function bindStudyFontSettings(){
 for(const select of document.querySelectorAll('[data-study-font]')){
   select.onchange=()=>{
     const lang=select.dataset.studyFont;
     const previous=state.studyFonts;
     state.studyFonts={ja:'system',en:'system',...previous,[lang]:select.value};
     if(!save()){
       state.studyFonts=previous;
       select.value=previous?.[lang]||'system';
     }
     applyStudyFonts();
   };
 }
}
