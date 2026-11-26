"""Prepare the pinned browser tokenizer and the offline dictionary for live books."""
import argparse
import base64
from contextlib import closing
import gzip
import hashlib
import json
from pathlib import Path
import re
import shutil
import sqlite3
import subprocess
import tarfile
from tempfile import TemporaryDirectory


APP = Path(__file__).resolve().parents[1]
VERSION = "0.1.2"
INTEGRITY = "V0dUf+C2LpcPEXhoHLMAop/bOht16Dyr+mDiIE39yX3vqau7p80De/koFqpiTcL1zzdZlc3xuHZ8u5gjYRfFaQ=="


def kana(text):
    return "".join(chr(ord(c) - 96) if "ァ" <= c <= "ヶ" else c for c in text)


def copy_tokenizer(archive):
    with archive.open("rb") as file:
        if base64.b64encode(hashlib.file_digest(file, "sha512").digest()).decode() != INTEGRITY:
            raise ValueError("Unexpected Kuromoji tarball checksum")
    output = APP / "assets" / "book-tokenizer"
    (output / "dict").mkdir(parents=True, exist_ok=True)
    with tarfile.open(archive, "r:gz") as package:
        names = {"package/build/kuromoji.js":output / "kuromoji.js",
                 "package/LICENSE-2.0.txt":output / "LICENSE-2.0.txt",
                 "package/NOTICE.md":output / "NOTICE.md"}
        for item in package:
            if re.fullmatch(r"package/dict/[a-z_]+\.dat\.gz", item.name):
                names[item.name] = output / "dict" / Path(item.name).name
            if item.isfile() and item.name in names:
                with names[item.name].open("wb") as file, package.extractfile(item) as contents:
                    shutil.copyfileobj(contents, file)


def make_dictionary(work):
    upstream = APP / "resources" / "upstream"
    chinese = json.loads((upstream / "chinese-ja.json").read_text("utf-8"))
    edict = upstream / "edict2.gz"
    with edict.open("rb") as file:
        expected = json.loads((upstream / "edict2-source.json").read_text("utf-8"))["sha256"]
        if hashlib.file_digest(file, "sha256").hexdigest() != expected:
            raise ValueError("Unexpected EDICT2 checksum")
    database = work / "definitions.sqlite"
    with closing(sqlite3.connect(database)) as db, gzip.open(edict, "rt", encoding="euc_jp") as file:
        db.executescript("""
          PRAGMA journal_mode=OFF;
          CREATE TABLE definitions(id INTEGER PRIMARY KEY, meaning TEXT NOT NULL, language TEXT NOT NULL);
          CREATE TABLE words(form TEXT, reading TEXT, definition INTEGER NOT NULL,
            PRIMARY KEY(form,reading)) WITHOUT ROWID;
        """)
        head = re.compile(r"^(.+?) (?:\[(.+?)\] )?/(.+)/$")
        label = re.compile(r"\([^)]*\)")
        zh_read = re.compile(r"[（(]([ぁ-ゖァ-ヶー]+)[）)]")
        for line in file:
            entry = head.match(line.rstrip("\n"))
            if not entry:
                continue
            forms = [label.sub("", form) for form in entry[1].split(";")]
            readings = {kana(label.sub("", reading)) for reading in (entry[2] or entry[1]).split(";")}
            meaning = "; ".join(value for value in entry[3].split("/")
                                if value and not value.startswith(("EntL", "(P)")))
            if not meaning:
                continue
            key = db.execute("INSERT INTO definitions(meaning,language) VALUES (?,?)", (meaning, "en")).lastrowid
            for form in forms:
                zh = chinese.get(form, "")
                match = zh_read.search(zh)
                for reading in readings - {""}:
                    if zh and (kana(match[1]) == reading if match else len(readings) == 1):
                        translation = db.execute("INSERT INTO definitions(meaning,language) VALUES (?,?)", (zh, "zh")).lastrowid
                        db.execute("INSERT OR REPLACE INTO words VALUES (?,?,?)", (form, reading, translation))
                    else:
                        db.execute("INSERT OR IGNORE INTO words VALUES (?,?,?)", (form, reading, key))
        db.execute("DELETE FROM definitions WHERE id NOT IN (SELECT definition FROM words)")
        db.commit()
        db.execute("VACUUM")
        print("Dictionary keys:", db.execute("SELECT count(*) FROM words").fetchone()[0])
    output = APP / "assets" / "online-books" / "definitions-v1.sqlite.gz"
    with database.open("rb") as source, output.open("wb") as raw:
        with gzip.GzipFile(filename="", fileobj=raw, mode="wb", mtime=0) as zipped:
            shutil.copyfileobj(source,zipped)
    print("Dictionary compressed bytes:", output.stat().st_size)


def make_gaiji():
    characters = {}
    for plane in (1,2):
        prefix = b"\x8f" if plane==2 else b""
        for row in range(1,95):
            for cell in range(1,95):
                try:
                    text = (prefix+bytes((0xA0+row,0xA0+cell))).decode("euc_jis_2004")
                except UnicodeDecodeError:
                    continue
                characters[f"{plane}-{row:02}-{cell:02}"] = text
    (APP / "assets" / "online-books" / "gaiji.json").write_text(
        json.dumps(characters,ensure_ascii=False,separators=(",",":")),"utf-8")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--kuromoji-tar",type=Path)
    options = parser.parse_args()
    with TemporaryDirectory(prefix="kotobloom-live-book-assets-") as temporary:
        work = Path(temporary)
        archive = options.kuromoji_tar
        if archive is None:
            # Fetch the pinned release through the existing npm cache when available.
            command = "npm.cmd" if shutil.which("npm.cmd") else "npm"
            subprocess.run([command,"pack",f"kuromoji@{VERSION}","--ignore-scripts",
                            "--pack-destination",str(work)],check=True)
            archive = work / f"kuromoji-{VERSION}.tgz"
        copy_tokenizer(archive)
        make_dictionary(work)
        make_gaiji()


if __name__ == "__main__":
    main()
