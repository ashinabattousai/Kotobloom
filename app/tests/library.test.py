"""Check real content, IDs, deck membership, provenance and parallel-text integrity."""
import json,re,subprocess
from pathlib import Path
root=Path(__file__).resolve().parents[1]
data=json.loads((root/'resources/library-derived-cc-by-sa.json').read_text(encoding='utf-8'))
old=json.loads((root/'resources/lexicon-derived.json').read_text(encoding='utf-8'))
words=old+data['EXT_WORDS'];ids={w['id'] for w in words}
by_id={w['id']:w for w in words}
assert len(ids)==len(words)==21890
assert len({w['word'].casefold() for w in words if w['lang']=='en'})==14079
assert sum(w['lang']=='ja' for w in words)==7811
assert len(data['BOOKS'])==11
for book in data['BOOKS']:
 assert len(book['ids'])==len(set(book['ids'])) and set(book['ids'])<=ids
 assert all(by_id[identifier]['lang']==book['lang'] for identifier in book['ids'])
sentences=data['SENTENCES'];assert len(sentences)==len({s['id'] for s in sentences})==14173
assert len({(s['en'],s['ja']) for s in sentences})==len(sentences)
assert len(data['GRAMMAR'])==526
grammar_ids={g['id'] for g in data['GRAMMAR']}
for s in sentences:
 assert s['en'].strip() and s['ja'].strip() and s['source'] and s['license']
 if s.get('grammarId'):assert s['grammarId'] in grammar_ids
 if s.get('annotated'):
  assert ' '.join(s['enParts'])==s['en'] and ''.join(s['jaParts'])==s['ja']
  assert all(s.get(k) for k in ['zh','enNote','jaNote'])
 assert s['long']==bool(s.get('annotated') or len(s['en'].split())>=20 or len(s['ja'])>=45)
assert sum(bool(s.get('annotated')) for s in sentences)==32
assert sum(s['long'] for s in sentences)==108
assert all(w.get('sourceUrl','').startswith('https://') for w in words)
# Ensure the browser bundle is exactly the independently delivered dataset.
browser=json.loads(subprocess.check_output(['node','-e',"const fs=require('fs'),vm=require('vm'),s={window:{}};for(const file of process.argv.slice(1))vm.runInNewContext(fs.readFileSync(file,'utf8'),s);console.log(JSON.stringify(s.window))",str(root/'assets/library-data.js'),str(root/'assets/grammar-data.js'),str(root/'assets/sentence-data.js')],encoding='utf-8'))
assert browser==data
report={'status':'PASS','version':'0.4.0',**data['LIBRARY_META'],'checks':['unique IDs and English headwords','all deck references and languages','parallel-sentence deduplication and attribution','annotated chunks reconstruct full text','grammar references','browser data equals delivered derived dataset']}
(root/'resources/library-verification.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(report,ensure_ascii=False,indent=2))
