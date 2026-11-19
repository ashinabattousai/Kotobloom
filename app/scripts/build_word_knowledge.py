"""Offline enrichment. Keep card IDs/progress stable; never synthesize corpus sentences."""
from pathlib import Path
import collections, gzip, hashlib, json, re, shutil, subprocess, unicodedata

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'resources/upstream'
node = 'K:/Node/node.exe'
code = """const fs=require('fs'),vm=require('vm'),c={};c.window=c;vm.createContext(c);for(const f of ['data','daily','lexicon','library-data','typewords-data','work-data'])vm.runInContext(fs.readFileSync(process.argv[1]+'/'+f+'.js','utf8'),c);console.log(vm.runInContext('JSON.stringify({words:[...WORDS,...LEXICON,...EXT_WORDS,...TYPEWORDS_WORDS,...WORK_WORDS],books:BOOKS,sentences:[...SENTENCES,...DAILY_PHRASES.map(s=>({...s,source:"言芽原创日常表达",sourceUrl:""}))],work:WORK_PAIRS})',c));"""
data = json.loads(subprocess.check_output([node,'-e',code,str(ROOT/'assets')],encoding='utf-8'))
words = {w['id']:w for w in data['words']}
archive=SRC/'wordset/allwords_wordset.json.gz'
record=json.loads((SRC/'wordset/source.json').read_text('utf-8'))
if hashlib.sha256(archive.read_bytes()).hexdigest()!=record['sha256'][archive.name]:raise ValueError('Wordset source checksum mismatch')
dictionary=json.loads(gzip.decompress(archive.read_bytes()))
folded = collections.defaultdict(list)
for head, entry in dictionary.items():
    folded[head.casefold()].extend(entry.get('meanings',[]))

def tokens(text):return re.findall(r"[a-z]+(?:['’-][a-z]+)*", text.casefold())
def kana(text):return ''.join(chr(ord(c)-96) if 'ァ'<=c<='ヶ' else c for c in unicodedata.normalize('NFKC',text))
def example(text, translation='', source='', url='', translation_lang=''):
    return dict(text=text,translation=translation,source=source,url=url,translationLang=translation_lang)

corpus = collections.defaultdict(list)
for s in sorted(data['sentences'],key=lambda s:len(s['en'])):
    if not 2 <= len(tokens(s['en'])) <= 24:continue
    for word in set(tokens(s['en'])):
        if len(corpus[word]) < 3:
            corpus[word].append(example(s['en'],s.get('zh') or s['ja'],s['source'],s.get('sourceUrl',''),'zh' if s.get('zh') else 'ja'))

payload = {}
for w in words.values():
    if w['lang'] != 'en' or w['id'].startswith('work-'):continue
    head = w['word'].casefold()
    if 'en|'+head in payload:continue
    meanings = folded.get(head,[])
    senses, examples = [], []
    seen_senses = set()
    for m in meanings:
        signature=(m.get('speech_part',''),m['def'])
        if signature in seen_senses:continue
        seen_senses.add(signature)
        sense = {'pos':m.get('speech_part',''),'definition':m['def']}
        if m.get('synonyms'):sense['synonyms']=m['synonyms'][:6]
        if m.get('example'):
            sense['example']=m['example']
            examples.append(example(m['example'],source='Wordset / WordNet',url='https://github.com/wordset/wordset-dictionary'))
        senses.append(sense)
    # Exact-token bilingual usage is a separate corpus section, not a claimed sense alignment.
    bilingual = corpus.get(head,[])[:2]
    unique = list({e['text']:e for e in examples}.values())
    info = dict(senses=senses,examples=unique[:3],bilingual=bilingual)
    if senses or examples or bilingual:payload['en|'+head]=info

chinese = json.loads((SRC/'chinese-ja.json').read_text('utf-8'))
for level in ['n5','n4','n3','n2','n1']:
    for w in json.loads((SRC/(level+'.json')).read_text('utf-8')):
        info = {'pos':w.get('pos',[]),'forms':w.get('other_forms',[]),'senses':[{'definition':m} for m in w['meanings']], 'examples':[]}
        for e in w.get('examples',[]):
            if e.get('ja'):
                tid=e.get('tatoeba_id')
                info['examples'].append(example(e['ja'],e.get('en',''),'Tatoeba / OpenJLPT','https://tatoeba.org/sentences/show/'+str(tid) if tid else 'https://github.com/evanclan/OpenJLPT','en'))
        for form in [w['word']]+w.get('other_forms',[]):
            candidate = chinese.get(form,'')
            reading = re.search(r'[（(]([ぁ-ゖァ-ヶー]+)[）)]',candidate)
            if candidate and (not reading or kana(reading[1])==kana(w['reading'])):
                info['chinese']=candidate;break
        payload[level+'-'+w['id']]=info

notes={}
for name in ['work-course.tsv','training-language.tsv']:
    for line in (ROOT/'resources'/name).read_text('utf-8').splitlines():
        if not line or line.startswith('#'):continue
        kind,module,ja,reading,en,zh,note=line.split('|')
        if kind=='word':
            notes[('ja',ja)]=note;notes[('en',en)]=note
authored = {}
for line in (ROOT/'resources/work-vocabulary-examples.tsv').read_text('utf-8').splitlines():
    if not line or line.startswith('#'):continue
    module, numbers, ja, en, zh = line.split('|')
    for number in numbers.split(','):
        for lang, text, translation in [('ja',ja,zh+'\n'+en),('en',en,zh+'\n'+ja)]:
            authored[f'work-{module}-w{int(number):02}-{lang}'] = example(text,translation,'言芽原创工作词汇例句 · CC BY-SA 4.0',translation_lang='zh')
for w in words.values():
    if not w['id'].startswith('work-'):continue
    lang=w['lang'];head=w['word'].casefold()
    examples=[]
    for p in data['work']:
        if p['module'] != w['module']:continue
        text=p[lang]
        match=w['word'] in text if lang=='ja' else bool(re.search(r'(?<![a-z])'+re.escape(head)+r'(?![a-z])',text.casefold()))
        if match:examples.append(example(text,p['zh']+'\n'+p['ja' if lang=='en' else 'en'],'言芽工作场景练习',translation_lang='zh'))
    examples = ([authored[w['id']]] if w['id'] in authored else []) + examples
    payload[w['id']]={'usage':notes.get((lang,w['word']),''),'examples':list({e['text']:e for e in examples}.values())[:3]}

def knowledge(w):return payload.get(w['id'],payload.get('en|'+w['word'].casefold(),{}))
counts=[]
for book in data['books']:
    cards=[words[i] for i in book['ids']]
    counts.append(dict(id=book['id'],total=len(cards),examples=sum(bool(w.get('example') or knowledge(w).get('examples') or knowledge(w).get('bilingual')) for w in cards),senses=sum(bool(knowledge(w).get('senses')) for w in cards),usage=sum(bool(knowledge(w).get('usage')) for w in cards)))
meta={'version':'0.8.11','books':counts,'wordsetRevision':record['revision'],'policy':'Original source examples only; exact-token parallel corpus is not a sense alignment; absent translations are not generated.'}
(ROOT/'assets/word-knowledge-data.js').write_text('window.WORD_KNOWLEDGE='+json.dumps(payload,ensure_ascii=False,separators=(',',':'))+';',encoding='utf-8')
(ROOT/'resources/word-knowledge-counts.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2),encoding='utf-8')
shutil.copyfile(SRC/'wordset/LICENSE',ROOT/'assets/licenses/Wordset.txt')
print(json.dumps(meta,ensure_ascii=False,indent=2))
