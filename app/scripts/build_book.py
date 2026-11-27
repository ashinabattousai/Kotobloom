"""Build a local reading copy and a book-specific subset of the licensed dictionary."""
from pathlib import Path
import collections,gzip,hashlib,importlib.metadata,json,re,subprocess,unicodedata
from fugashi import Tagger
import unidic_lite
ROOT=Path(__file__).resolve().parents[1]
source=json.loads((ROOT/'resources/books/pancreas-text.json').read_text('utf-8'))
tagger=Tagger(f'-d "{unidic_lite.DICDIR}" -r "{unidic_lite.DICDIR}/mecabrc"')
def norm(s):return unicodedata.normalize('NFKC',s or '')
def hira(s):return ''.join(chr(ord(c)-96) if 'ァ'<=c<='ヶ' else c for c in norm(s))
pos_names={'名詞':'名词','動詞':'动词','形容詞':'形容词','形状詞':'形容动词','副詞':'副词','助詞':'助词','助動詞':'助动词','代名詞':'代词','連体詞':'连体词','接続詞':'接续词','感動詞':'感叹词','接頭辞':'接头词','接尾辞':'接尾词','補助記号':'标点','記号':'符号'}
wanted=set();leaves=[];characters=0
for leaf in source['leaves']:
    paragraphs=[]
    for text in leaf['paragraphs']:
        tokens=[];cursor=0
        for w in tagger(text):
            start=text.index(w.surface,cursor)
            if start>cursor:tokens.append([text[cursor:start],'','','','空白',''])
            f=w.feature;lemma=(f.lemma or w.surface).split('-')[0];reading=hira(f.kana);base=hira(getattr(f,'kanaBase',f.kana))
            pos='专有名词' if f.pos2=='固有名詞' else pos_names.get(f.pos1,f.pos1)
            tokens.append([w.surface,lemma,reading,base,pos,f.cForm if f.cForm!='*' else ''])
            wanted.update([w.surface,lemma]);cursor=start+len(w.surface)
        if cursor<len(text):tokens.append([text[cursor:],'','','','空白',''])
        assert ''.join(t[0] for t in tokens)==text
        for i in range(len(tokens)):
            joined=''
            for token in tokens[i:i+6]:
                if token[4] in ['标点','符号','空白']:break
                joined+=token[0]
                if len(joined)>14:break
                wanted.add(joined)
        paragraphs.append(tokens);characters+=len(text)
    leaves.append({'pdfPage':leaf['pdfPage'],'side':leaf['side'],'paragraphs':paragraphs,'ruby':leaf.get('ruby',{})})
code="""const fs=require('fs'),vm=require('vm'),c={};c.window=c;vm.createContext(c);for(const f of ['data','lexicon','library-data','typewords-data','work-data','word-knowledge-data'])vm.runInContext(fs.readFileSync(process.argv[1]+'/'+f+'.js','utf8'),c);console.log(vm.runInContext('JSON.stringify({words:[...WORDS,...LEXICON,...EXT_WORDS,...WORK_WORDS].filter(w=>w.lang===\"ja\"),knowledge:WORD_KNOWLEDGE})',c));"""
existing=json.loads(subprocess.check_output(['K:/Node/node.exe','-e',code,str(ROOT/'assets')],encoding='utf-8'))
index=collections.defaultdict(list);known=collections.defaultdict(set)
for w in existing['words']:
    k=existing['knowledge'].get(w['id'],{})
    for form in [w['word']]+k.get('forms',[]):
        if form in wanted and w['id'] not in index[form]:index[form].append(w['id'])
        known[form].add(hira(w['reading']))
extra=[];chinese=json.loads((ROOT/'resources/upstream/chinese-ja.json').read_text('utf-8'));curated=json.loads((ROOT/'resources/books/reading-glosses.json').read_text('utf-8'))
archive=ROOT/'resources/upstream/edict2.gz';record=json.loads((ROOT/'resources/upstream/edict2-source.json').read_text('utf-8'))
assert hashlib.sha256(archive.read_bytes()).hexdigest()==record['sha256']
for line in gzip.decompress(archive.read_bytes()).decode('euc_jp').splitlines():
    m=re.match(r'^(.+?) (?:\[(.+?)\] )?/(.+)/$',line)
    if not m:continue
    forms=[re.sub(r'\([^)]*\)','',x) for x in m[1].split(';')]
    matches=[f for f in forms if f in wanted]
    if not matches:continue
    readings=[re.sub(r'\([^)]*\)','',x) for x in (m[2] or m[1]).split(';')]
    if all(hira(readings[0]) in known[f] for f in matches):continue
    eid=re.search(r'EntL(\d+)',m[3]);identifier='book-ja-'+(eid[1] if eid else hashlib.sha1(line.encode()).hexdigest()[:12])
    glosses=[g for g in m[3].split('/') if g and not re.match(r'^(EntL|\(P\))',g)]
    english='; '.join(glosses);word=matches[0];zh=next((chinese[f] for f in forms if chinese.get(f)),'');r=re.search(r'[（(]([ぁ-ゖァ-ヶー]+)[）)]',zh)
    if r and hira(r[1]) not in [hira(s) for s in readings]:zh=''
    if curated.get(word):zh=curated[word]
    w={'id':identifier,'word':word,'reading':' / '.join(readings),'lang':'ja','meaning':zh or english,'meaningLang':'zh' if zh else 'en','englishMeaning':english,'example':'','translation':'','source':'JMdict / EDICT2 · EDRDG · CC BY-SA 4.0','sourceUrl':'https://www.edrdg.org/edrdg/licence.html'}
    extra.append(w)
    for form in matches:
        if identifier not in index[form]:index[form].append(identifier)
chapters=[{'title':'扉页与出版信息','page':0},{'title':'序章','page':3}]
for i,leaf in enumerate(source['leaves']):
    if leaf['paragraphs'][0].isdigit():chapters.append({'title':'第 '+leaf['paragraphs'][0]+' 章','page':i})
book={k:source[k] for k in ['id','title','author','pdfPages','sourceSha256']}
# A book repeats the same inflected tokens thousands of times. Intern them once;
# pages keep only token IDs, without changing any text, reading or morphology.
token_pool=[];token_ids={}
for leaf in leaves:
    for i,paragraph in enumerate(leaf['paragraphs']):
        ids=[]
        for token in paragraph:
            key=tuple(token)
            if key not in token_ids:token_ids[key]=len(token_pool);token_pool.append(token)
            ids.append(token_ids[key])
        leaf['paragraphs'][i]=ids
book.update(pages=leaves,tokens=token_pool,chapters=chapters,startPage=3,characters=characters,glosses=curated)
payload='window.BOOK_DATA='+json.dumps(book,ensure_ascii=False,separators=(',',':'))+';\nwindow.BOOK_FORM_INDEX='+json.dumps(index,ensure_ascii=False,separators=(',',':'))+';'
(ROOT/'assets/book-data.js').write_text(payload+'\n',encoding='utf-8')
(ROOT/'assets/book-lookup.js').write_text('window.BOOK_WORDS='+json.dumps(extra,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf-8')
meta={'book':source['title'],'pdfPages':source['pdfPages'],'readingPages':len(leaves),'characters':characters,'chapters':len(chapters),'supplementalWords':len(extra),'sourceSha256':source['sourceSha256'],'dictionarySha256':record['sha256'],'dependencies':{n:importlib.metadata.version(n) for n in ['fugashi','unidic-lite']},'extractionDependencies':source['dependencies']}
(ROOT/'resources/books/build.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2),encoding='utf-8')
(ROOT/'assets/licenses/JMdict.txt').write_text('JMdict / EDICT2\nCopyright James William BREEN and The Electronic Dictionary Research and Development Group.\nCC BY-SA 4.0.\nhttps://www.edrdg.org/edrdg/licence.html\nhttps://creativecommons.org/licenses/by-sa/4.0/\nKotobloom derives a subset for words appearing in the user-provided reading copy; Chinese supplements retain their existing attribution.\n',encoding='utf-8')
print(json.dumps(meta,ensure_ascii=False),flush=True)
