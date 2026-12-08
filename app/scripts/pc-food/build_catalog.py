
"""Build the personal PC food catalog from four supplied snapshots in bounded memory."""

import argparse
from array import array
import csv
import gzip
import io
import json
import math
import os
from pathlib import Path
import re
import sqlite3
import sys
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from build_food_catalog import sheet_rows, nutrition

BATCH = 12000
NUTRIENTS = ("kcal", "protein", "fat", "carbs", "fiber", "sugars", "sodiumMg")
INSERT = """INSERT OR IGNORE INTO food (
    id,source,code,name,alternate,brand,barcode,basis,serving,market,dataset,
    kcal,protein,fat,carbs,fiber,sugars,sodium
) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"""
SCHEMA = """
PRAGMA journal_mode=DELETE;
PRAGMA synchronous=NORMAL;
CREATE TABLE IF NOT EXISTS food (
    id INTEGER PRIMARY KEY,
    source TEXT NOT NULL, code TEXT NOT NULL, name TEXT NOT NULL, alternate TEXT,
    brand TEXT, barcode TEXT, basis TEXT NOT NULL, serving TEXT, market TEXT, dataset TEXT,
    kcal REAL, protein REAL, fat REAL, carbs REAL, fiber REAL, sugars REAL, sodium REAL,
    UNIQUE(source,code)
);
CREATE TABLE IF NOT EXISTS import_status (source TEXT PRIMARY KEY, records INTEGER NOT NULL);
"""
ENERGY_IDS = (1008, 2047, 2048, 1062)
USDA_FIELDS = (1003, 1004, 1005, 1079, 2000, 1063, 1093)


def number(value, factor=1):
    if value is None or value == "" or value == "-":
        return None
    try:
        result = float(str(value).strip().strip("()（）")) * factor
    except ValueError:
        return None
    return result if math.isfinite(result) and result >= 0 else None


def label(value, maxlen=140):
    return str(value or "").strip()[:maxlen]


def values(fields, names=NUTRIENTS):
    return tuple(number(fields.get(key)) for key in names)


def csv_member(archive, name):
    entry = next(item for item in archive.namelist() if Path(item).name == name)
    return io.TextIOWrapper(archive.open(entry), encoding="utf-8-sig", newline="")


def batches(rows):
    batch = []
    for row in rows:
        batch.append(row)
        if len(batch) == BATCH:
            yield batch
            batch = []
    if batch:
        yield batch


def assets_json(asset_dir, filename):
    content = (asset_dir / filename).read_text(encoding="utf-8")
    return json.loads(content[content.index("["):content.rfind("]")+1])


def japan_rows(path, asset_dir):
    curated = {food["id"][5:]: food for food in assets_json(asset_dir, "food-catalog.js")}
    mext_fields = {"G": "kcal", "J": "protein", "M": "fat", "U": "carbs", "S": "fiber", "X": "sodiumMg"}
    for row in sheet_rows(path):
        code = row.get("B", "")
        name = " ".join(row.get("D", "").split())
        if not re.fullmatch(r"\d{5}", code) or not name:
            continue
        item = curated.get(code, {})
        alternate = " ".join(filter(None, [name, item.get("en"), *item.get("aliases", ())]))
        yield (None, "mext", code, item.get("zh") or name, alternate, "", None,
               "100g", "", "Japan", "", *values(nutrition(row, mext_fields)))


def china_rows(path):
    with ZipFile(path) as archive:
        member = next(name for name in archive.namelist()
                      if "_fixed_en/" in name and name.endswith("/food_composition_full.csv"))
        with io.TextIOWrapper(archive.open(member), encoding="utf-8-sig", newline="") as stream:
            for row in csv.DictReader(stream):
                names = ("energyKCal", "protein", "fat", "CHO", "dietaryFiber", "sugars", "Na")
                yield (None, "pc-china", row["foodCode"], row["foodName"], row.get("englishName", ""),
                       "", None, "100g", "", "China", "", *values(row, names))


def off_rows(path):
    with gzip.open(path, "rt", encoding="utf-8-sig", newline="") as stream:
        reader = csv.reader(stream, delimiter="\t")
        fields = {field: index for index, field in enumerate(next(reader))}
        included = ["code","product_name","brands","quantity","serving_size","countries_tags",
                    "energy-kcal_100g","energy-kj_100g","proteins_100g","fat_100g",
                    "carbohydrates_100g","fiber_100g","sugars_100g","sodium_100g"]
        indices = [fields.get(field) for field in included]
        for row in reader:
            if len(row) != len(fields):
                continue
            code,name,brand,quantity,serving,market,kcal,kj,protein,fat,carbs,fiber,sugar,sodium = (
                row[i] if i is not None else "" for i in indices
            )
            if not re.fullmatch(r"\d{1,24}", code):
                continue
            basis = "100ml" if re.search(r"\d\s*(?:mL|cL|dL|L|fl\s*oz)\b", quantity or serving, re.I) else "100g"
            energy = number(kcal)
            if energy is None:
                energy = number(kj, 1 / 4.184)
            yield (None,"off",code,label(name) or code,"",label(brand),code,basis,
                   label(serving,80),label(market,220),"",energy,
                   *(number(value) for value in (protein,fat,carbs,fiber,sugar)),number(sodium,1000))


def read_usda_nutrients(archive, max_id):
    keys = (*ENERGY_IDS,*USDA_FIELDS)
    missing = float("nan")
    data = {str(key).encode(): array("f",[missing])*(max_id+1) for key in keys}
    pattern = re.compile(rb'(?m)^"?\d+"?,"?(\d+)"?,"?('
                         + b"|".join(data) + rb')"?,("?[-+0-9.eE]+"?),')
    filename = next(name for name in archive.namelist() if name.endswith("/food_nutrient.csv"))
    with archive.open(filename) as stream:
        tail = b""
        while chunk := stream.read(12*1024*1024):
            block = tail + chunk
            end = block.rfind(b"\n")
            if end < 0:
                tail = block
                continue
            tail = block[end+1:]
            for match in pattern.finditer(block,0,end+1):
                food, key, raw = match.groups()
                index = int(food)
                if index <= max_id:
                    value = float(raw.strip(b'"'))
                    if math.isfinite(value) and value >= 0 and math.isnan(data[key][index]):
                        data[key][index] = value
    return data


def insert_rows(db, source, rows):
    total = 0
    for batch in batches(rows):
        db.executemany(INSERT, batch)
        total += len(batch)
        if total % 240000 == 0:
            print(f"{source}: processed {total:,} foods", flush=True)
    return db.execute("SELECT count(*) FROM food WHERE source=?", (source,)).fetchone()[0]


def usda_import(db, path):
    datasets = {"foundation_food": "Foundation", "sr_legacy_food": "SR Legacy",
                "survey_fndds_food": "Survey (FNDDS)", "branded_food": "Branded"}
    with ZipFile(path) as archive:
        with csv_member(archive,"food.csv") as stream:
            maximum = max(int(row["fdc_id"]) for row in csv.DictReader(stream))
        print(f"USDA: collecting nutrient values for FDC IDs 1–{maximum:,}", flush=True)
        nutrients = read_usda_nutrients(archive,maximum)

        def amount(index,*keys):
            for key in keys:
                value = nutrients[str(key).encode()][index]
                if not math.isnan(value):
                    return round(value/(4.184 if key==1062 else 1),6)
            return None

        def rows():
            with csv_member(archive,"food.csv") as stream:
                for r in csv.DictReader(stream):
                    code=r["fdc_id"]
                    index=int(code)
                    kind=datasets.get(r["data_type"],r["data_type"])
                    yield (index,"usda",code,label(r["description"]) or code,"","",None,"100g","","",kind,
                           amount(index,*ENERGY_IDS),amount(index,1003),amount(index,1004),amount(index,1005),
                           amount(index,1079),amount(index,2000,1063),amount(index,1093))

        total=insert_rows(db,"usda",rows())
        del nutrients

        def brands():
            with csv_member(archive,"branded_food.csv") as stream:
                reader=csv.reader(stream)
                fields={name:i for i,name in enumerate(next(reader))}
                names=("brand_name","brand_owner","gtin_upc","household_serving_fulltext","serving_size",
                       "serving_size_unit","market_country","fdc_id")
                columns=[fields[name] for name in names]
                for row in reader:
                    name, owner, upc, household, size, unit, market, code=(row[i] for i in columns)
                    serving=household or " ".join(filter(None,(size,unit)))
                    yield (label(name or owner),label(upc,24) or None,label(serving,80),label(market,60),int(code))

        for batch in batches(brands()):
            db.executemany("UPDATE food SET brand=?,barcode=?,serving=?,market=? WHERE id=?",batch)
        return total


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inputs",type=Path,required=True)
    parser.add_argument("--output",type=Path,required=True)
    args=parser.parse_args()
    assets=Path(__file__).resolve().parents[2]/"assets"
    files={
        "usda":args.inputs/"FoodData_Central_csv_2026-10-29.zip",
        "off":args.inputs/"en.openfoodfacts.org.products.csv.gz",
        "mext":args.inputs/"20260327-mxt_kagsei-mext-000029402_02.xlsx",
        "pc-china":args.inputs/"china-food-composition-data-main.zip",
    }
    for source,path in files.items():
        if not path.is_file():
            parser.error(f"Missing source file for {source}: {path.name}")
    if args.output.exists():
        parser.error("Destination exists. Build an update at a new path and verify it before replacement.")
    args.output.parent.mkdir(parents=True,exist_ok=True)
    building=args.output.with_suffix(".building.sqlite")
    db=sqlite3.connect(building)
    db.executescript(SCHEMA)
    db.execute("PRAGMA cache_size=-98304")
    readers={"off":off_rows,"mext":lambda path:japan_rows(path,assets),"pc-china":china_rows}
    for source,path in files.items():
        if db.execute("SELECT 1 FROM import_status WHERE source=?",(source,)).fetchone():
            continue
        print(f"Importing {source}: {path.name}",flush=True)
        with db:
            count=usda_import(db,path) if source=="usda" else insert_rows(db,source,readers[source](path))
            db.execute("INSERT INTO import_status VALUES (?,?)",(source,count))
        print(f"Imported {source}: {count:,}",flush=True)
    print("Building barcode, name and full-text indexes",flush=True)
    with db:
        db.execute("CREATE INDEX IF NOT EXISTS food_barcode ON food(barcode) WHERE barcode IS NOT NULL")
        db.execute("CREATE INDEX IF NOT EXISTS food_name ON food(name COLLATE NOCASE)")
        db.execute("""CREATE VIRTUAL TABLE IF NOT EXISTS food_search USING fts5(
            name, alternate, brand, content='food', content_rowid='id', tokenize='trigram')""")
        db.execute("INSERT INTO food_search(food_search) VALUES('rebuild')")
        db.execute("INSERT INTO food_search(food_search) VALUES('optimize')")
        db.execute("PRAGMA user_version=1")
    status=dict(db.execute("SELECT source,records FROM import_status"))
    assert db.execute("PRAGMA quick_check").fetchone()==("ok",)
    db.close()
    os.replace(building,args.output)
    print(json.dumps({"records":status,"bytes":args.output.stat().st_size},ensure_ascii=False),flush=True)


if __name__=="__main__":
    main()
