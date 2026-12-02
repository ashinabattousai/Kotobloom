'use strict';

window.UserDictionaries = (() => {
 const bridge = window.Android;
 const requests = new Map();
 let serial = 0;
 let revision = 0;
 let busy = false;
 let currentQuery = '';
 let results = [];
 let status = '';

 function request(method, args = []) {
  return new Promise(resolve => {
   const token = 'dictionary-' + ++serial;
   const timer = setTimeout(() => {
    requests.delete(token);
    resolve({error:'读取词典超时。'});
   }, 10000);
   requests.set(token, value => {
    clearTimeout(timer);
    resolve(value);
   });
   try { bridge[method](...args, token); }
   catch {
    clearTimeout(timer);
    requests.delete(token);
    resolve({error:'暂时无法读取词典。'});
   }
  });
 }

 function resultMarkup(items) {
  return items.map(item => `<article class="dictionary-entry" data-user-copy>
   <h3>${esc(item.word)}${item.reading&&item.reading!==item.word?` <small>${esc(item.reading)}</small>`:''}</h3>
   ${item.title?`<p class="sub">${esc(item.title)}</p>`:''}
   ${item.definition?`<p class="dictionary-definition">${esc(item.definition)}</p>`:''}
   ${item.pitch.map(p => `<p class="sub">${esc(p.reading)} 音高 ${esc(p.positions.replaceAll(',', '・'))} · ${esc(p.title)}</p>`).join('')}
   ${item.frequency!==undefined?`<p class="sub">${item.frequencyMode==='occurrence-based'?'词频':'词频排名'} ${esc(item.frequency)}</p>`:''}
  </article>`).join('');
 }

 async function refreshManager() {
  const content = document.getElementById('dictionary-list');
  if (!content) return;
  const result = await request('listUserDictionaries');
  if (!content.isConnected) return;
  content.innerHTML = result.items?.length ? result.items.map(item => `<li>
   <span><strong data-user-copy>${esc(item.title)}</strong><small>${esc(item.revision)} ${item.terms.toLocaleString()} 词条${item.metadata?` · ${item.metadata.toLocaleString()} 条音高或词频`:''}</small></span>
   <button type="button" class="small-link" data-dictionary-remove="${item.id}">移除</button>
  </li>`).join('') : `<li>${esc(result.error||'还没有导入词典。')}</li>`;
 }

 function showManager() {
  dialog(`<h2>离线词典</h2><ul id="dictionary-list" class="dictionary-list"></ul>
   <p id="dictionary-status" role="status" class="sub">${esc(status)}</p>
   <button type="button" class="btn" id="dictionary-import" ${busy?'disabled':''}>导入 Yomitan ZIP</button>`);
  refreshManager();
 }

 function changed(value) {
  busy = value.importing==='true';
  status = busy?'正在导入词典…':value.error||value.message||'';
  const button = document.getElementById('dictionary-import');
  if (button) button.disabled = busy;
  const message = document.getElementById('dictionary-status');
  if (message) message.textContent = status;
  if (value.message) {
   revision++;
   currentQuery='';
   refreshManager();
   if (route==='lookup') search(lookupQuery, lookupFilter);
  }
  if (status&&!busy) toast(status);
 }

 function managerClick(event) {
  if (event.target.closest('[data-action="dictionary-manager"]')) showManager();
  if (event.target.closest('#dictionary-import')&&!busy) {
   busy=true;
   event.target.disabled=true;
   bridge.importUserDictionary();
  }
  const remove = event.target.closest('[data-dictionary-remove]');
  if (!remove) return;
  const id = Number(remove.dataset.dictionaryRemove);
  if (!Number.isSafeInteger(id)) return;
  const title = remove.closest('li').querySelector('strong').textContent;
  confirmDialog('移除离线词典？',title,() => {
   showManager();
   bridge.removeUserDictionary(id);
  });
 }

 function lookup(text, lang, withinText) {
  const entries = Deinflect.candidates(text,lang,withinText);
  return entries.length ? request('lookupUserDictionaries',[JSON.stringify(entries)]) : Promise.resolve({});
 }

 function paintLookup() {
  const panel = document.getElementById('user-dictionary-results');
  if (panel) panel.innerHTML = results.length ? '<h2>导入的词典</h2>'+resultMarkup(results) : '';
 }

 async function search(query, lang) {
  if (!bridge?.lookupUserDictionaries) return;
  const key = JSON.stringify([query,lang,revision]);
  if (currentQuery===key) return paintLookup();
  currentQuery=key;
  results=[];
  paintLookup();
  if (!query) return;
  const result = await lookup(query,lang,false);
  if (key!==currentQuery) return;
  results=result.items||[];
  paintLookup();
  if (result.error) currentQuery='';
 }

 async function book(point, peek) {
  try {
   const items=await lookupAtPoint(point,'ja',{token:peek.segment.lemma||peek.segment.text,
    includeBuiltin:!bookMeaning(peek.segment)});
   if(bookPeek!==peek)return;
   peek.dictionaries=items;
  } catch {return;}

  paintBook();
  refreshBookPeekPosition();
 }

 function paintBook() {
  const panel = document.getElementById('book-user-dictionaries');
  if (panel) panel.innerHTML = resultMarkup(bookPeek?.dictionaries||[]);
 }

 const available = !!bridge?.importUserDictionary;
 if (available) document.addEventListener('click',managerClick);
 return {
  available, search, book, paintBook, changed,
  query:(text,lang,withinText)=>bridge?.lookupUserDictionaries?lookup(text,lang,withinText):Promise.resolve({}),
  receive(value) {
   const accept = requests.get(value.token);
   requests.delete(value.token);
   accept?.(value);
  }
 };
})();
