"""Build an offline Android food pack from the four-source SQLite snapshot."""

import argparse
from collections import Counter
from contextlib import closing
import gzip
import hashlib
import json
import re
import shutil
import sqlite3
import unicodedata
from pathlib import Path

VERSION = 1
APPLICATION_ID = 0x4B464F4F
SOURCES = ("off", "usda", "mext", "pc-china")
NUTRIENTS = ("kcal", "protein", "fat", "carbs", "fiber", "sugars", "sodium")
TRANSLATIONS = {
    "爆米花": "popcorn", "燕麦片": "oatmeal", "马苏里拉": "mozzarella",
    "牛油果": "avocado", "鹰嘴豆": "chickpeas", "藜麦": "quinoa", "奇亚籽": "chia seeds",
}

SCHEMA = """
PRAGMA journal_mode=OFF;
PRAGMA synchronous=OFF;
PRAGMA temp_store=FILE;
CREATE TABLE foods(
    id INTEGER PRIMARY KEY, source TEXT NOT NULL, code TEXT NOT NULL,
    name TEXT NOT NULL, alternate TEXT, brand TEXT, barcode TEXT, basis TEXT NOT NULL,
    serving TEXT, dataset TEXT, kcal REAL, protein REAL, fat REAL, carbs REAL,
    fiber REAL, sugars REAL, sodium REAL
);
CREATE TABLE names(key TEXT NOT NULL, food_id INTEGER NOT NULL, PRIMARY KEY(key,food_id)) WITHOUT ROWID;
CREATE TABLE origins(food_id INTEGER, source TEXT, code TEXT, PRIMARY KEY(food_id,source,code)) WITHOUT ROWID;
CREATE TABLE metadata(key TEXT PRIMARY KEY, value TEXT NOT NULL);
"""


def normalize(text):
    return " ".join(unicodedata.normalize("NFKC", text or "").lower().split())


def gtin(value):
    if not value or len(value) not in (8, 12, 13, 14) or re.fullmatch(r"[0-9]+", value) is None:
        return None
    if sum(int(digit) * (3 if index % 2 else 1) for index, digit in enumerate(reversed(value))) % 10:
        return None
    return value.zfill(14)


def identity(source, name, alternate, barcode, basis, dataset, nutrition):
    # Require usable comparable nutrition. A reused barcode can contain a reformulation.
    if any(value is None for value in nutrition[:4]):
        return None
    if barcode:
        label = ("gtin", barcode)
    elif source in ("mext", "pc-china") or source == "usda" and dataset != "Branded":
        label = ("food", normalize(alternate if source == "pc-china" and alternate else name))
    else:
        return None
    values = [round(value, 2 if i < 6 else 1) if value is not None else None
              for i, value in enumerate(nutrition)]
    return hashlib.blake2b(
        json.dumps([label, basis, values], ensure_ascii=False, separators=(",", ":")).encode(), digest_size=16
    ).digest()


def provenance(source, gtin_value):
    if gtin_value:
        return ("off", "usda", "pc-china", "mext").index(source)
    return ("pc-china", "mext", "usda", "off").index(source)


def chunks(cursor, size=16000):
    while rows := cursor.fetchmany(size):
        yield rows


def search_names(name, alternate, brand, dataset):
    labels = [name, alternate, f"{brand} {name}" if brand and normalize(brand) not in normalize(name) else ""]
    if dataset and dataset != "Branded" and ", " in name:
        labels.append(name.split(", ", 1)[1])
    return {key for label in labels if (key := normalize(label))}


def build(source, working, output, report):
    with closing(sqlite3.connect(working,uri=True)) as pack:
        pack.executescript(SCHEMA)
        pack.execute("ATTACH DATABASE ? AS src", (source.resolve().as_uri()+"?mode=ro",))
        originals = dict(pack.execute("SELECT source,records FROM src.import_status"))
        if originals.keys() != set(SOURCES):
            raise ValueError("Expected a completed four-source catalog")

        pack.execute("""CREATE TEMP TABLE identity(
            food_id INTEGER PRIMARY KEY, match BLOB, gtin TEXT, source TEXT, priority INTEGER
        )""")
        query = """SELECT id,source,name,alternate,barcode,basis,dataset,
                          kcal,protein,fat,carbs,fiber,sugars,sodium FROM src.food"""
        done = 0
        for batch in chunks(pack.execute(query)):
            identities = []
            for food_id, provider, name, alternate, barcode, basis, dataset, *nutrition in batch:
                code = gtin(barcode)
                key = identity(provider,name,alternate,code,basis,dataset,nutrition)
                if key or code:
                    identities.append((food_id,key,code,provider,provenance(provider,code)))
            pack.executemany("INSERT INTO identity VALUES(?,?,?,?,?)",identities)
            done += len(batch)
            if done % 800000 == 0:
                print(f"Compared {done:,} records",flush=True)
        pack.commit()

        print("Counting shared barcodes and confirmed duplicate records",flush=True)
        scope = pack.execute("""SELECT count(*), coalesce(sum(entries),0) FROM (
            SELECT gtin,count(*) AS entries FROM identity WHERE gtin IS NOT NULL
            GROUP BY gtin HAVING count(DISTINCT source)>1
        )""").fetchone()
        pack.execute("CREATE INDEX identity_match ON identity(match,priority,food_id) WHERE match IS NOT NULL")
        pack.executescript("""CREATE TEMP TABLE merged(food_id INTEGER PRIMARY KEY, winner INTEGER NOT NULL);
            INSERT INTO merged
            SELECT food_id,winner FROM (
                SELECT food_id, first_value(food_id) OVER
                    (PARTITION BY match ORDER BY priority,food_id) AS winner
                FROM identity WHERE match IS NOT NULL
            ) WHERE food_id<>winner;
        """)
        pairs = [dict(removed_from=row[0], kept_from=row[1], records=row[2])
                 for row in pack.execute("""SELECT old.source,kept.source,count(*) FROM merged m
                     JOIN identity old ON old.food_id=m.food_id JOIN identity kept ON kept.food_id=m.winner
                     GROUP BY old.source,kept.source ORDER BY old.source,kept.source""")]
        distinct = sum(pair["records"] for pair in pairs)
        counts = {**originals}
        for pair in pairs:
            counts[pair["removed_from"]] -= pair["records"]
        stats = {"version":VERSION,"input":originals,"shared_gtins":scope[0],
                 "shared_gtin_records":scope[1],"merged":distinct,"merged_by_source":pairs,
                 "retained":counts,"total":sum(counts.values()),"unpacked_bytes":0}
        print(json.dumps(stats,ensure_ascii=False),flush=True)

        print("Writing portable SQLite catalog",flush=True)
        pack.execute("""INSERT INTO foods
            SELECT f.id,f.source,f.code,f.name,f.alternate,f.brand,
                coalesce(i.gtin,f.barcode),f.basis,f.serving,f.dataset,
                f.kcal,f.protein,f.fat,f.carbs,f.fiber,f.sugars,f.sodium
            FROM src.food f LEFT JOIN identity i ON i.food_id=f.id
            LEFT JOIN merged m ON m.food_id=f.id WHERE m.food_id IS NULL
        """)
        pack.execute("""INSERT INTO origins
            SELECT m.winner,f.source,f.code FROM merged m JOIN src.food f ON f.id=m.food_id
        """)
        offset = 0
        cursor = pack.execute("""SELECT coalesce(m.winner,f.id),f.name,f.alternate,f.brand,f.dataset
            FROM src.food f LEFT JOIN merged m ON m.food_id=f.id""")
        reverse_aliases = {name:zh for zh,name in TRANSLATIONS.items()}
        for batch in chunks(cursor):
            indexed = []
            for food_id,name,alternate,brand,dataset in batch:
                keys = search_names(name,alternate,brand,dataset)
                keys.update(reverse_aliases[key] for key in tuple(keys) if key in reverse_aliases)
                indexed.extend((key,food_id) for key in sorted(keys))
            pack.executemany("INSERT OR IGNORE INTO names VALUES(?,?)",indexed)
            offset += len(batch)
            if offset % 800000 == 0:
                print(f"Indexed {offset:,} input records",flush=True)
        pack.execute("CREATE INDEX foods_barcode ON foods(barcode) WHERE barcode IS NOT NULL")
        pack.execute("INSERT INTO metadata VALUES ('total',?)",(str(stats["total"]),))
        pack.execute(f"PRAGMA application_id={APPLICATION_ID}")
        pack.execute(f"PRAGMA user_version={VERSION}")
        pack.commit()
        assert pack.execute("SELECT count(*) FROM foods").fetchone()[0] == stats["total"]
        assert pack.execute("SELECT count(*) FROM origins").fetchone()[0] == distinct
        assert pack.execute("PRAGMA main.quick_check").fetchall() == [("ok",)]
    stats["unpacked_bytes"] = working.stat().st_size

    print("Compressing the verified catalog",flush=True)
    temp = output.with_suffix(".part")
    with working.open("rb") as src, temp.open("wb") as dest:
        with gzip.GzipFile(fileobj=dest,filename="",mode="wb",compresslevel=4,mtime=0) as compressed:
            shutil.copyfileobj(src,compressed,1024*1024)
    with temp.open("rb") as stream:
        stats["sha256"] = hashlib.file_digest(stream,"sha256").hexdigest()
    stats["download_bytes"] = temp.stat().st_size
    temp.replace(output)
    report.write_text(json.dumps(stats,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(stats,ensure_ascii=False),flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("source","working","output","report"):
        parser.add_argument("--"+flag,type=Path,required=True)
    args = parser.parse_args()
    if args.working.exists() or args.output.exists():
        parser.error("Use a fresh working path and output path")
    build(args.source,args.working,args.output,args.report)


if __name__ == "__main__":
    main()
