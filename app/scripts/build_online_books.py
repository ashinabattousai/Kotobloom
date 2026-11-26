"""Prepare offline Japanese annotations for the curated Aozora shelf.

The app fetches and caches the official XHTML. These assets describe its text
offsets and dictionary lookups. Run with the same UniDic environment as build_book.py.
"""
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
import gzip
import html
import json
import re
import subprocess

from fugashi import Tagger
import unidic_lite


APP = Path(__file__).resolve().parents[1]
OUTPUT = APP / "assets" / "online-books"
AOZORA = "https://www.aozora.gr.jp/cards/"
WORKS = (
    ("1567", "000035", "1567_14913", "走れメロス", "太宰 治", "だざい おさむ",
     "短篇", "梅洛斯必须在日落前回城，兑现对朋友的承诺。", "plum"),
    ("456", "000081", "456_15050", "銀河鉄道の夜", "宮沢 賢治", "みやざわ けんじ",
     "童话", "两个少年乘上银河列车，向着星光深处驶去。", "indigo"),
    ("92", "000879", "92_14545", "蜘蛛の糸", "芥川 竜之介", "あくたがわ りゅうのすけ",
     "短篇", "一根蛛丝从极乐世界垂下，给了犍陀多离开地狱的机会。", "moss"),
)
TAG = re.compile(r"<[^>]+>")
RUBY_READING = re.compile(r"<(?:rt|rp)>.*?</(?:rt|rp)>", re.S)
RUBY = re.compile(r"<rb>(.*?)</rb>.*?<rt>(.*?)</rt>", re.S)
BODY = re.compile(r'<div class="main_text">(.*?)<div class="bibliographical_information">', re.S)
BREAK = re.compile(r"<br\s*/?>|<h[2-5]\b[^>]*>.*?</h[2-5]>", re.S)
GAIJI = re.compile(r'<img\b[^>]*src="[^"]*/([12])-([0-9]{2})-([0-9]{2})\.png"[^>]*>')
POS = {
    "名詞": "名词", "動詞": "动词", "形容詞": "形容词", "形状詞": "形容动词",
    "副詞": "副词", "助詞": "助词", "助動詞": "助动词", "代名詞": "代词",
    "補助記号": "标点", "記号": "符号",
}


def hira(text):
    return "".join(chr(ord(c) - 96) if "ァ" <= c <= "ヶ" else c for c in (text or ""))


def plain(markup):
    def original_character(match):
        plane, row, cell = map(int, match.groups())
        prefix = b"\x8f" if plane == 2 else b""
        return (prefix + bytes((0xA0 + row, 0xA0 + cell))).decode("euc_jis_2004")
    markup = GAIJI.sub(original_character, markup)
    return html.unescape(TAG.sub("", RUBY_READING.sub("", markup))).strip()


def upstream(url):
    return subprocess.check_output(["curl", "-fsSL", "--retry", "2", "--max-time", "45", url])


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n", "utf-8")


def dictionary(wanted):
    """Collect only covered forms and reading-matched definitions."""
    directory = APP / "resources" / "upstream"
    chinese = json.loads((directory / "chinese-ja.json").read_text("utf-8"))
    data = (directory / "edict2.gz").read_bytes()
    expected = json.loads((directory / "edict2-source.json").read_text("utf-8"))["sha256"]
    if sha256(data).hexdigest() != expected:
        raise ValueError("EDICT2 checksum mismatch")
    result = defaultdict(dict)
    for line in gzip.decompress(data).decode("euc_jp").splitlines():
        entry = re.match(r"^(.+?) (?:\[(.+?)\] )?/(.+)/$", line)
        if not entry:
            continue
        forms = [re.sub(r"\([^)]*\)", "", item) for item in entry[1].split(";")]
        covered = [form for form in forms if form in wanted]
        if not covered:
            continue
        readings = [hira(re.sub(r"\([^)]*\)", "", item)) for item in (entry[2] or entry[1]).split(";")]
        definition = "; ".join(item for item in entry[3].split("/") if item and not item.startswith(("EntL", "(P)")))
        for form in covered:
            zh = chinese.get(form, "")
            zh_reading = re.search(r"[（(]([ぁ-ゖァ-ヶー]+)[）)]", zh)
            for reading in readings:
                if not reading:
                    continue
                matches_chinese = zh and (hira(zh_reading[1]) == reading if zh_reading else len(readings) == 1)
                definitions = result[form]
                if matches_chinese:
                    definitions[reading] = [zh, "zh"]
                elif definition:
                    definitions.setdefault(reading, [definition, "en"])
    return result


def build(meta, raw, tagger):
    number, card, file, title, author, author_reading, kind, summary, cover = meta
    source = raw.decode("cp932")
    if len(source.encode("utf-16-le")) != len(source) * 2:
        raise ValueError(f"{title}: source offsets require BMP text")
    body = BODY.search(source)
    if not body:
        raise ValueError(f"{title}: no Aozora body")
    pages, chapters, analyses = [], [], []
    analysis_ids, forms = {}, set()
    paragraphs = []
    heading = ""
    length = 0
    body_markup = body[1]

    def page():
        nonlocal paragraphs, heading, length
        if paragraphs:
            pages.append({"heading": heading, "paragraphs": paragraphs})
            heading, paragraphs, length = "", [], 0

    def paragraph(begin, end):
        nonlocal length
        markup = body_markup[begin:end]
        text = plain(markup)
        if not text:
            return
        if paragraphs and length + len(text) > 1100:
            page()
        tokens = []
        cursor = 0
        def record(size, analysis):
            if analysis not in analysis_ids:
                analysis_ids[analysis] = len(analyses)
                analyses.append(analysis)
            tokens.extend((size, analysis_ids[analysis]))
        for word in tagger(text):
            start = text.index(word.surface, cursor)
            if start > cursor:
                record(start - cursor, ("", "", "", "空白", ""))
            feature = word.feature
            lemma = (feature.lemma or word.surface).split("-")[0]
            reading = hira(feature.kana)
            base = hira(feature.kanaBase)
            pos = "专有名词" if feature.pos2 == "固有名詞" else POS.get(feature.pos1, feature.pos1)
            record(len(word.surface), (lemma if lemma != word.surface else "", reading, base, pos,
                                       feature.cForm if feature.cForm not in (None, "*") else ""))
            forms.update((lemma, word.surface))
            cursor = start + len(word.surface)
        if cursor < len(text):
            record(len(text) - cursor, ("", "", "", "空白", ""))
        assert sum(tokens[::2]) == len(text)
        rubies = {plain(base): plain(reading) for base, reading in RUBY.findall(markup)}
        paragraphs.append([body.start(1) + begin, body.start(1) + end, tokens, rubies])
        length += len(text)

    cursor = 0
    for separator in BREAK.finditer(body_markup):
        paragraph(cursor, separator.start())
        if separator[0].startswith("<h"):
            page()
            heading = plain(separator[0])
            chapters.append({"title": heading, "page": len(pages)})
        cursor = separator.end()
    paragraph(cursor, len(body_markup))
    page()
    if not pages:
        raise ValueError(f"{title}: no reading pages")
    if not chapters or chapters[0]["page"] != 0:
        chapters.insert(0, {"title": "正文", "page": 0})
    gaiji = {match[0]: plain(match[0]) for match in GAIJI.finditer(body_markup)}
    return ({
        "id": f"aozora-{number}", "title": title, "author": author, "authorReading": author_reading,
        "kind": kind, "summary": summary, "cover": cover, "pages": len(pages), "source": "青空文庫",
        "sourceUrl": f"{AOZORA}{card}/card{number}.html",
        "bodyUrl": f"{AOZORA}{card}/files/{file}.html", "sha256": sha256(raw).hexdigest(),
    }, {"version": 1, "pages": pages, "chapters": chapters, "analyses": analyses, "gaiji": gaiji}, forms)


def main():
    with ThreadPoolExecutor(max_workers=3) as pool:
        sources = list(pool.map(lambda work: upstream(f"{AOZORA}{work[1]}/files/{work[2]}.html"), WORKS))
    tagger = Tagger(f'-d "{unidic_lite.DICDIR}" -r "{unidic_lite.DICDIR}/mecabrc"')
    books = [build(work, body, tagger) for work, body in zip(WORKS, sources)]
    entries = dictionary(set().union(*(forms for _, _, forms in books)))
    OUTPUT.mkdir(exist_ok=True)
    write_json(OUTPUT / "catalog.json", [meta for meta, _, _ in books])
    for meta, pack, forms in books:
        pack["dictionary"] = {form: entries[form] for form in sorted(forms) if form in entries}
        write_json(OUTPUT / f"{meta['id']}.json", pack)
        print(meta["id"], meta["pages"], len(pack["dictionary"]))


if __name__ == "__main__":
    main()
