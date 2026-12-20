"""Python 3.11+. Usage: python app/scripts/build_reader_phonetics.py en_US.txt opencc/dictionary
Sources: open-dict-data/ipa-dict data/en_US.txt and opencc-python-reimplemented 0.1.7.
"""
from pathlib import Path
import hashlib, json, gzip, string, sys

assets = Path(__file__).resolve().parents[1] / 'assets'
source, han = map(Path,sys.argv[1:])
if hashlib.sha256(source.read_bytes()).hexdigest() != '2af6f154a5c363275f052d1f85acedef38ed185ca9745aa4314be77f6b70de67':
    raise ValueError('Unexpected IPA dataset')
out = assets / 'reader-ipa'
out.mkdir(exist_ok=True)
data = {key:{} for key in string.ascii_lowercase}
for line in source.read_text('utf8').splitlines():
    word, ipa = line.split('\t',1)
    if word[:1] in data:
        data[word[0]][word] = ipa.split(',')[0].strip('/')
archive = assets.parent/'resources/upstream/wordset/allwords_wordset.json.gz'
if hashlib.sha256(archive.read_bytes()).hexdigest()!=json.loads((archive.parent/'source.json').read_text())['sha256'][archive.name]:
    raise ValueError('Unexpected Wordset dataset')
for word,entry in json.loads(gzip.decompress(archive.read_bytes())).items():
    bucket = data.get(word[:1],{})
    if word in bucket:
        senses = [m for m in entry.get('meanings',[]) if m.get('synonyms')]
        if senses:
            m = max(senses, key=lambda item:(item.get('speech_part')=='noun',len(item['synonyms'])))
            bucket[word] = [bucket[word],m['synonyms'][:4],m.get('def','')]
for key, words in data.items():
    raw = json.dumps(words,ensure_ascii=False,separators=(',',':')).encode()
    (out/(key+'.gz')).write_bytes(gzip.compress(raw,mtime=0))
maps = {}
for direction in ('ST','TS'):
    table = {}
    for line in (han/(direction+'Characters.txt')).read_text('utf8').splitlines():
        if not line or line.startswith('#'):
            continue
        a,b = line.split('\t')
        table[a] = b.split()[0]
    maps[direction] = table
(assets/'reader-han.js').write_text('const readerHan='+json.dumps(maps,ensure_ascii=False,separators=(',',':'))+';\n','utf8')
