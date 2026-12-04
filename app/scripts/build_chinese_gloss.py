"""Build offline lookup assets from pwxcoo/chinese-xinhua data/{word,ci}.json and LICENSE."""
import argparse
import gzip
import json
from pathlib import Path
import re

parser = argparse.ArgumentParser(description=__doc__)
for name in ("characters", "phrases", "license", "output"):
    parser.add_argument(name, type=Path)
args = parser.parse_args()
shards = [{} for _ in range(256)]


def compact(text):
    return re.sub(r"\s+", " ", text).strip()


def first_sense(word, text, reading):
    pronunciation = re.escape(reading.replace("ɡ", "g"))
    modern = re.search(re.escape(word) + r"(?:[（(][^）)\n]{1,5}[）)])?\s*" + pronunciation
                       + r"\s*[①⒈]\s*([^\n]+)", text.replace("ɡ", "g"))
    if modern:
        return compact(modern[1])
    origin = re.search(r"本义[:：]?\s*([^()（）\n]+)[）)]", text)
    for line in text.splitlines():
        line = compact(line)
        if line in ("同本义", "本义", "同本義") and origin:
            return origin[1].strip()
        if not line or re.fullmatch(re.escape(word) + r"\s*〈[^〉]+〉", line):
            continue
        line = re.sub(r"^[（(][^（）()]{1,120}[）)]\s*", "", line)
        line = re.sub(r"^本义[:：]\s*", "", line)
        line = re.sub(r"\s*\[[a-zA-Z][^\]]*\]", "", line)
        if len(line) > 1 and line != word and not line.startswith(("又如", "--", "同本义")):
            return line
    return compact(text)


def put(word, reading, meaning):
    if word and meaning:
        shards[ord(word[0]) % 256][word] = [reading, meaning]


for row in json.loads(args.characters.read_text("utf-8-sig")):
    word = row["word"]
    reading = row["pinyin"].replace("ɡ", "g")
    meaning = first_sense(word, row.get("explanation", ""), reading)
    put(word, reading, meaning)
    if len(row.get("oldword", "")) == 1 and row["oldword"] != word:
        shards[ord(row["oldword"]) % 256].setdefault(row["oldword"], [reading, meaning])
for row in json.loads(args.phrases.read_text("utf-8-sig")):
    if len(row["ci"]) > 1:
        put(row["ci"], "", compact(row.get("explanation") or ""))
compound = re.compile(r"^([\u3400-\u9fff]{2,12})\n([^\n\[\]]{2,65})\n\[[^\]\n]+\][ \t]*([^\n]+)", re.M)
for row in json.loads(args.characters.read_text("utf-8-sig")):
    for word, reading, meaning in compound.findall(row.get("more", "")):
        if re.fullmatch(r"[a-zA-ZÀ-žǍ-ǜɑɡ'’ ·，,-]+", reading):
            put(word, reading.strip().replace("ɡ", "g"), compact(meaning))
args.output.mkdir(exist_ok=True, parents=True)
for i, shard in enumerate(shards):
    data = json.dumps(shard, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    (args.output / f"{i:02x}.gz").write_bytes(gzip.compress(data.encode("utf-8"), mtime=0))
(args.output / "LICENSE.txt").write_bytes(args.license.read_bytes())
print(sum(map(len, shards)), "entries")

