"""Build a compact searchable food catalog from Taiwan FDA open data.

Usage: python app/scripts/build_taiwan_foods.py sources/food/tw-fda-nutrition.zip
Requires opencc-python-reimplemented==0.1.7 for Traditional to Simplified names.
"""
import json
import math
import sys
import zipfile
from pathlib import Path

from opencc import OpenCC
from pypinyin import Style, lazy_pinyin


ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "app/assets/food-tw-fda-data.js"
NUTRIENTS = {"熱量": "kcal", "粗蛋白": "protein", "粗脂肪": "fat", "總碳水化合物": "carbs",
    "膳食纖維": "fiber", "糖質總量": "sugars", "鈉": "sodiumMg"}
converter = OpenCC("t2s")


def number(raw, limit):
    try:
        value = float(str(raw).strip())
    except (ValueError, TypeError):
        return None
    return value if math.isfinite(value) and 0 <= value <= limit else None


def main(source):
    with zipfile.ZipFile(source) as archive:
        names = [name for name in archive.namelist() if name.endswith(".json")]
        if len(names) != 1:
            raise ValueError("Expected exactly one JSON file in official archive")
        with archive.open(names[0]) as stream:
            raw_rows = json.load(stream)
    groups = {}
    for row in raw_rows:
        identifier = row.get("整合編號", "").strip().lower()
        if not identifier.isalnum():
            continue
        group = groups.setdefault(identifier, {"name": (row.get("樣品名稱") or "").strip(),
            "english": (row.get("樣品英文名稱") or "").strip(), "aliases": row.get("俗名") or "", "values": {}})
        key = NUTRIENTS.get(row.get("分析項"))
        units = {"kcal":"kcal","sodiumMg":"mg"}
        if key and row.get("含量單位", "").strip().lower() == units.get(key,"g"):
            group["values"][key] = number(row.get("每100克含量"), {"kcal":9000,"sodiumMg":1000000}.get(key,1000))
    result = []
    for identifier, group in groups.items():
        values = group["values"]
        if not group["name"] or values.get("kcal") is None:
            continue
        original = group["name"]
        simplified = converter.convert(original)
        aliases = []
        for term in [original, *group["aliases"].split(",")]:
            term = term.strip()
            converted=converter.convert(term)
            pinyin="".join(lazy_pinyin(converted))
            initials="".join(lazy_pinyin(converted,style=Style.FIRST_LETTER))
            for candidate in (term, converted, pinyin, initials):
                if candidate and candidate != simplified and candidate not in aliases:
                    aliases.append(candidate[:100])
        result.append({"id": "tfda-" + identifier, "zh": simplified[:100], "en": group["english"][:100],
            "zhHant":original[:100], "aliases": aliases[:30], "basis": "100g", "unit": "g", "source": "tfda",
            **{key: values.get(key) for key in NUTRIENTS.values()}})
    result.sort(key=lambda food: food["id"])
    OUT.write_text("// Generated from Taiwan FDA open data; see sources/food/README.md.\n" +
        "window.TW_FDA_FOODS=" + json.dumps(result, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(f"Built {len(result)} foods, {OUT.stat().st_size} bytes; buns: " +
        ", ".join(f"{food['zh']} {food['kcal']} kcal" for food in result if "馒头" in food["zh"]))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
