"""Build the original work-language course. No personal interview answers are shipped."""
from pathlib import Path
import json, hashlib

ROOT = Path(__file__).resolve().parents[1]
SOURCE = '言芽原创工作场景练习（非公司规程）'

def build():
    modules = json.loads((ROOT/'resources/work-lessons.json').read_text(encoding='utf-8'))
    modules += json.loads((ROOT/'resources/training-lessons.json').read_text(encoding='utf-8'))
    groups = {m['id']: {'words': [], 'phrases': []} for m in modules}
    lines=[]
    for name in ['work-course.tsv','training-language.tsv']:
        lines.extend((ROOT/'resources'/name).read_text(encoding='utf-8').splitlines())
    for line in lines:
        if not line or line.startswith('#'): continue
        kind, module, ja, kana, en, zh, note = line.split('|')
        groups[module]['words' if kind == 'word' else 'phrases'].append(dict(ja=ja, reading=kana, en=en, zh=zh, note=note))
    words, pairs = [], []
    for m in modules:
        group = groups[m['id']]
        m['wordIds'], m['phraseIds'], m['dialogueIds'] = [], [], []
        for i, w in enumerate(group['words'], 1):
            pair_id = f"work-{m['id']}-w{i:02}"
            example = next((p for p in group['phrases'] if w['ja'] in p['ja']), None)
            for lang, other in [('ja', 'en'), ('en', 'ja')]:
                card = dict(id=pair_id+'-'+lang, lang=lang, word=w[lang], reading=w['reading'] if lang=='ja' else '',
                            meaning=w['zh']+'\n'+w[other], counterpart=w[other], module=m['id'],
                            example=example[lang] if example else '',
                            translation=(example['zh']+'\n'+example[other]) if example else '', source=SOURCE)
                words.append(card)
                m['wordIds'].append(card['id'])
        for i, p in enumerate(group['phrases'], 1):
            p.update(id=f"work-{m['id']}-p{i:02}", module=m['id'], kind='phrase', title=p['zh'], source=SOURCE,
                     levels=[], annotated=False)
            p['long'] = len(p['en'].split())>=20 or len(p['ja'])>=45
            pairs.append(p); m['phraseIds'].append(p['id'])
        p = m.pop('reading')
        p.update(id=f"work-{m['id']}-reading", module=m['id'], kind='reading', source=SOURCE, levels=[], annotated=True)
        p['ja'], p['en'] = ''.join(p['jaParts']), ' '.join(p['enParts'])
        p['long'] = len(p['en'].split())>=20 or len(p['ja'])>=45
        pairs.append(p); m['readingId'] = p['id']
        for i, (speaker, ja, en, zh) in enumerate(m.pop('dialogue'), 1):
            p = dict(id=f"work-{m['id']}-d{i:02}", module=m['id'], kind='dialogue', speaker=speaker,
                     ja=ja, en=en, zh=zh, title=m['name']+' · '+speaker, source=SOURCE, levels=[], annotated=False)
            p['long'] = len(en.split())>=20 or len(ja)>=45
            pairs.append(p); m['dialogueIds'].append(p['id'])
    assert len(words)==512 and len(pairs)==176 and len(modules)==16
    assert len({w['id'] for w in words})==512 and len({p['id'] for p in pairs})==176
    data = '"use strict";\n'
    for name, value in [('WORK_MODULES', modules), ('WORK_WORDS', words), ('WORK_PAIRS', pairs)]:
        data += 'const '+name+'='+json.dumps(value, ensure_ascii=False, separators=(',', ':'))+';\n'
    data += """function appendWorkDecks(books,metadata) {
  books.push(...['ja','en'].map(lang=>({id:'work-'+lang,lang,name:lang==='ja'?'工作日语 · 软件与嵌入式':'工作英语 · 软件与嵌入式',ids:WORK_WORDS.filter(w=>w.lang===lang).map(w=>w.id)})));
  metadata.bookCount=books.length;
}
function appendWorkSentences(sentences,metadata) {
  sentences.push(...WORK_PAIRS);
  metadata.sentencePairs=sentences.length;
  metadata.annotatedPairs=sentences.filter(s=>s.annotated).length;
  metadata.longSentencePairs=sentences.filter(s=>s.long).length;
}
"""
    (ROOT/'assets/work-data.js').write_text(data, encoding='utf-8')
    report = dict(status='PASS', modules=len(modules), japaneseTerms=len(words)//2, englishCounterparts=len(words)//2, phrases=96,
                  annotatedReadings=16, dialogueScenes=16, dialogueTurns=64,
                  trainingSource=json.loads((ROOT/'resources/training-catalog.json').read_text(encoding='utf-8'))['source'],
                  interviewSource='Local DOCX read only; topic selection and original scenario adaptations, no personal answers',
                  sourceHashes={n: hashlib.sha256((ROOT/'resources'/n).read_bytes()).hexdigest() for n in ['work-course.tsv','work-lessons.json','training-language.tsv','training-lessons.json','training-catalog.json']})
    (ROOT/'resources/work-verification.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps(report,ensure_ascii=False,indent=2))

if __name__=='__main__': build()
