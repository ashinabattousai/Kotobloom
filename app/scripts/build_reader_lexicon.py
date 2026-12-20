"""Generate reader dictionary assets using Python 3.11+, no installed modules.
Run python app/scripts/build_reader_lexicon.py [cedict-json-1.3.20251213.tgz].
Only the checked JSON member of that archive is read. No third party code runs.
"""
import gzip
import hashlib
import io
import json
from pathlib import Path
import re
import sys
import tarfile
from urllib.request import urlopen

APP = Path(__file__).resolve().parents[1]
UP = APP / "resources/upstream"
OUT = APP / "assets/reader-lexicon"
URL = "https://registry.npmjs.org/cedict-json/-/cedict-json-1.3.20251213.tgz"
SHA256 = "9a1857e4eb6f1cfd558eee6b31fe55bf850765b1fa7c5bc640af5b703b5f8949"
ORIGINS = set("eng ger fre chi por dut lat kor ita rus san spa ara grc gre vie tur tha ain hin fin mon may heb swe wasei".split())
ORIGIN = re.compile(r'(?:\(|, )([a-z]{3,5}): ([^,)]+)')
TONE = dict(zip("aeiouü", ("āáǎà", "ēéěè", "īíǐì", "ōóǒò", "ūúǔù", "ǖǘǚǜ")))
HAN = re.compile(r'^[\u3400-\u9fff]+$')
LABEL = re.compile(r'\([^()]*\)')
ENTRY = re.compile(r'^(.+?) (?:\[(.+?)\] )?/(.+)/$')


def tone(m):
    syllable, number = m[1].lower().replace("u:", "ü").replace("v", "ü"), int(m[2])
    if number == 5:
        return syllable
    index = next((syllable.find(v) for v in ("a", "e", "ou") if v in syllable), -1)
    if index == -1:
        index = max(syllable.rfind(v) for v in TONE)
    if index < 0:
        return syllable
    return syllable[:index] + TONE[syllable[index]][number-1] + syllable[index+1:]


def cedict():
    data = Path(sys.argv[1]).read_bytes() if len(sys.argv) > 1 else urlopen(URL, timeout=40).read()
    if hashlib.sha256(data).hexdigest() != SHA256:
        raise ValueError("Unexpected cedict-json checksum")
    with tarfile.open(fileobj=io.BytesIO(data)) as tar:
        rows = json.load(tar.extractfile("package/cedict.json"))
    primary = {}
    # Use the same modern reading as the Chinese side panel for polyphones.
    for shard in (APP/'assets/chinese-gloss').glob('*.gz'):
        with gzip.open(shard, "rt", encoding="utf8") as f:
            for key,row in json.load(f).items():
                if len(key)==1:
                    primary[key]=row[0]
    words = {}
    ranks = {}
    chars = {}
    # Ordinary senses should precede surname and place-name entries.
    for item in sorted(rows, key=lambda x:x["pinyin"][:1].isupper()):
        word = item["simplified"]
        if not HAN.fullmatch(word):
            continue
        pinyin = re.sub(r"([a-zA-Z:ü]+)([1-5])", tone, item["pinyin"])
        en = []
        for gloss in item["english"]:
            if re.match(r"(?:CL:|also pr\.|variant of|see |also written|old variant)", gloss):
                continue
            gloss = re.sub(r'\s*\(CL:.*?\)', '', gloss).strip()
            if gloss and len(gloss) <= 110:
                en.append(gloss)
        rank = (primary.get(word)==pinyin, bool(en), not item['pinyin'][:1].isupper(), len(en))
        if word not in ranks or ranks[word] < rank:
            ranks[word]=rank
            words[word]=[pinyin,en[:4]]
        if len(word) == 1:
            chars[word]=words[word][0]
            chars.setdefault(item["traditional"], pinyin)
    for item in rows:
        key = item["simplified"]
        if key in words and item["traditional"] != key:
            words.setdefault(item["traditional"], words[key])
    return words, chars


def hira(text):
    return "".join(chr(ord(c) - 96) if "ァ" <= c <= "ヶ" else c for c in text)


def thesaurus():
    lookup = {}
    reverse = {}
    for word, meaning in json.loads((UP/"chinese-ja.json").read_text("utf8")).items():
        match = re.match(r"[（(]([ぁ-ゖァ-ヶー]+)", meaning)
        text = re.sub(r'^(?:[（(][^）)]*[）)]|\[[^]]*\]|【[^】]*】|[⓪①-⑳\d\s])+', '', meaning)
        senses = [s for s in re.split(r"[，；、,;]", text) if HAN.fullmatch(s) and len(s) <= 8]
        if senses:
            lookup[word] = (hira(match[1]) if match else "", senses[:3])
            if len(word) <= 12 and re.fullmatch(r'[一-鿿ぁ-ゖァ-ヶー]+',word):
                reverse.setdefault(senses[0], []).append(word)
    return lookup, reverse


def edict(lookup):
    dictionary = UP/"edict2.gz"
    if hashlib.sha256(dictionary.read_bytes()).hexdigest() != json.loads((UP/"edict2-source.json").read_text("utf8"))["sha256"]:
        raise ValueError("Unexpected EDICT2 checksum")
    entries = {}
    with gzip.open(dictionary, "rt", encoding="euc_jp") as f:
        for line in f:
            entry = ENTRY.match(line.rstrip("\n"))
            if not entry:
                continue
            forms = list(dict.fromkeys(LABEL.sub('',form) for form in entry[1].split(';')))
            readings = list(dict.fromkeys(LABEL.sub('',part) for part in (entry[2] or entry[1]).split(';')))
            common = '/(P)/' in line
            origins = [lang+': '+value for lang, value in ORIGIN.findall(entry[3]) if lang in ORIGINS]
            senses = []
            for gloss in entry[3].split('/'):
                if gloss.startswith("EntL") or "(2)" in gloss:
                    break
                gloss = re.sub(r'^(?:\([^)]*\)|\{[^}]*\}|\s)+', '', gloss)
                gloss = re.sub(r'\s*\([a-z]{3,5}: [^)]*\)', '', gloss).strip()
                if gloss and len(gloss) <= 95:
                    senses.append(gloss)
            if not senses:
                continue
            keys = forms + [r for r in readings if re.fullmatch(r'[ァ-ヶー・]+',r) and r not in forms]
            for word in keys:
                if not word or len(word)>28:
                    continue
                target, zh = lookup.get(word, ("",[]))
                reading = next((r for r in readings if hira(r)==target),readings[0])
                score = int(common)*2 + int(target==hira(reading))*3 + int(word in forms)
                if word in entries and entries[word][0]>=score:
                    continue
                row = [reading,senses[:4],zh if not target or target==hira(reading) else [],origins[:3]]
                entries[word] = (score, row)
    return {k:v[1] for k,v in entries.items()}


def write(name, data):
    raw = json.dumps(data,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()
    (OUT/name).write_bytes(gzip.compress(raw, compresslevel=6, mtime=0))


def build():
    OUT.mkdir(parents=True,exist_ok=True)
    zh, chars = cedict()
    lookup, reverse = thesaurus()
    ja = edict(lookup)
    # Supply explicit common readings for ambiguous headwords. EDICT order
    # alone is not a frequency ranking (e.g. 風 can also be read ふり).
    ja.update({
        '風':['かぜ',['wind','breeze'],['风'],[]],
        '読む':['よむ',['to read'],['读','阅读'],[]],
        '共有フォルダー':['きょうゆうフォルダー',['shared folder'],['共享文件夹'],[]],
        '最新版':['さいしんばん',['latest version','latest edition'],['最新版本'],[]]
    })
    for key,values in {'风':['風'],'读':['読む'],'阅读':['読む','読書'],'爱':['愛','愛情'],'书':['本','書物'],
                       '天空':['空','大空'],'高兴':['嬉しい','喜ぶ'],'夜':['夜','夜間'],'学校':['学校','スクール'],
                       '诡秘':['怪しい','謎めく'],'最新版本':['最新版'],'共享文件夹':['共有フォルダー']}.items():
        reverse[key]=values
    # Index only synonyms sharing the primary gloss and the Chinese sense.
    # Keep a second signal so that English homonyms do not create false pairs.
    groups = {}
    for k,(kana,en,cn,origins) in ja.items():
        if cn and en:
            groups.setdefault((cn[0],en[0]),[]).append(k)
    for (cn,_),group in groups.items():
        if len(group)>1 and cn in reverse:
            reverse[cn]=list(dict.fromkeys(reverse[cn]+group))
    shards = [{} for _ in range(128)]
    for word in set(zh)|set(ja)|set(reverse):
        key = 0
        for ch in word:
            key = (key*31+ord(ch))%len(shards)
        item = [zh.get(word),ja.get(word),[s for s in reverse.get(word,[]) if s in ja][:3]]
        while not item[-1]:
            item.pop()
            if not item:
                break
        if item:
            shards[key][word] = item
    write("chars.gz",chars)
    for i,shard in enumerate(shards):
        write("%02x.gz"%i,shard)
    print("ZH forms",len(zh),"JA forms",len(ja),"characters",len(chars),"origin tags",sum(bool(v[3]) for v in ja.values()))


if __name__=='__main__':
    build()
