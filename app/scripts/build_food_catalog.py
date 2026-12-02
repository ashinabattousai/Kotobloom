"""Create the offline selection and complete table from the Japanese official food table.

Pass the chapter 2 XLSX linked from MEXT's Supplement 2023 page. The SHA-256
pins the corrected workbook published on 2026-03-27.
"""
import hashlib
import json
from pathlib import Path
import sys
from xml.etree import ElementTree as ET
from zipfile import ZipFile

SOURCE_PAGE = "https://www.mext.go.jp/a_menu/syokuhinseibun/mext_00001.html"
SOURCE_SHA256 = "0d5a77077dd6cd91cbc2e6e317b8b218a38728c409eed452f1c10635a0d3099c"
X = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
FOODS = """
12005|水煮鸡蛋|ゆで卵|Boiled egg|鸡蛋,雞蛋,熟鸡蛋,煮蛋,卵,たまご,ゆでたまご,egg,eggs,hard-boiled egg
01088|白米饭（熟）|精白米のご飯|Cooked white rice|白饭,米饭,白米飯,白飯,米飯,ごはん,ご飯,白ご飯,はくまい,rice
11288|去皮烤鸡胸肉|鶏むね肉・皮なし・焼き|Grilled skinless chicken breast|鸡胸,雞胸,鸡胸肉,雞胸肉,熟鸡胸,とりむね,鶏胸肉,チキン,chicken breast,chicken
01111|原味饭团（成分表参考）|おにぎり|Plain rice ball|饭团,飯糰,飯團,御飯糰,おむすび,onigiri,rice ball
07107|香蕉|バナナ|Raw banana|香蕉肉,ばなな,banana
13003|全脂牛奶|普通牛乳|Whole milk|牛奶,鲜奶,鮮奶,全脂乳,ぎゅうにゅう,ミルク,milk,牛乳
12004|全鸡蛋（生）|鶏卵・全卵・生|Raw whole chicken egg|生鸡蛋,生雞蛋,蛋液,生卵,なまたまご,raw egg
12021|煎鸡蛋|目玉焼き|Fried egg|煎蛋,荷包蛋,目玉焼,めだまやき,fried eggs,sunny side up
01083|白米（生）|精白米・生|Uncooked white rice|生米,生大米,大米,はくまい,白米,uncooked rice,raw rice
01112|烤饭团|焼きおにぎり|Grilled rice ball|烤飯糰,焼きおむすび,やきおにぎり,yaki onigiri
01004|燕麦片（干）|オートミール|Dry rolled oats|燕麦,燕麥片,おーとみーる,oatmeal,oats
01026|方形白吐司|角形食パン|White sandwich bread|吐司,白面包,白麵包,白土司,食パン,しょくぱん,toast,bread
01039|乌冬面（煮熟）|うどん・ゆで|Boiled udon noodles|乌冬,烏冬麵,烏龍麵,うどん,ウドン,udon
01048|中式面条（煮熟）|中華めん・ゆで|Boiled Chinese-style noodles|中式麵條,拉面面条,中華麺,ちゅうかめん,ramen noodles,中華麵
01128|荞麦面（煮熟）|そば・ゆで|Boiled soba noodles|蕎麥麵,荞麦,蕎麦,ソバ,soba,buckwheat noodles
02007|去皮蒸红薯|さつまいも・皮なし・蒸し|Steamed peeled sweet potato|红薯,紅薯,地瓜,番薯,サツマイモ,sweet potato,yam
11220|去皮鸡胸肉（生）|鶏むね肉・皮なし・生|Raw skinless chicken breast|生鸡胸,生雞胸,鸡胸肉,雞胸肉,とりむね,鶏胸肉,chicken breast
11224|去皮鸡腿肉（生）|鶏もも肉・皮なし・生|Raw skinless chicken thigh|鸡腿,雞腿肉,鶏もも,とりもも,chicken thigh
11225|去皮烤鸡腿肉|鶏もも肉・皮なし・焼き|Grilled skinless chicken thigh|烤鸡腿,烤雞腿,鶏もも,とりもも,chicken thigh
11289|炸鸡腿肉（带皮）|鶏もも肉・皮つき・から揚げ|Fried chicken thigh with skin|炸鸡,炸雞,唐揚げ,からあげ,karaage,fried chicken
11077|进口瘦牛后腿肉（生）|輸入牛もも赤肉・生|Raw lean imported beef round|瘦牛肉,牛後腿,牛もも,ぎゅうもも,lean beef
10136|烤白鲑|シロサケ・焼き|Grilled chum salmon|烤鲑鱼,烤鮭魚,烤三文鱼,焼き鮭,さけ,シャケ,salmon,grilled salmon
10156|烤日本鲭鱼|マサバ・焼き|Grilled chub mackerel|烤鲭鱼,烤鯖魚,青花鱼,焼きさば,さば,mackerel
10260|水浸淡色金枪鱼罐头|まぐろ缶・水煮・ライト|Canned light tuna in water|水浸金枪鱼,水煮鮪魚,金枪鱼罐头,ツナ缶,つなかん,tuna,canned tuna,鮪魚罐頭
04032|北豆腐（木棉豆腐）|木綿豆腐|Firm cotton tofu|老豆腐,硬豆腐,北豆腐,木棉豆腐,もめんどうふ,tofu
04033|绢豆腐|絹ごし豆腐|Silken tofu|嫩豆腐,絹豆腐,絹ごし,きぬごしどうふ,tofu
04046|纳豆|糸引き納豆|Natto (fermented soybeans)|納豆,なっとう,ナットウ,natto
04052|无调整豆乳|無調整豆乳|Plain soy milk|豆浆,豆漿,无糖豆浆,とうにゅう,豆乳,soymilk,soy milk
13025|全脂无糖酸奶|ヨーグルト・全脂無糖|Plain whole-milk yogurt|酸奶,优格,優格,無糖酸奶,よーぐると,yogurt,yoghurt,無糖優格,原味酸奶
13054|脱脂无糖酸奶|ヨーグルト・無脂肪無糖|Plain fat-free yogurt|脱脂酸奶,脱脂優格,無脂肪ヨーグルト,nonfat yogurt
05040|无盐烤扁桃仁|煎りアーモンド・無塩|Unsalted roasted almonds|杏仁,巴旦木,あーもんど,almond,almonds
06016|煮毛豆（去荚）|枝豆・ゆで|Boiled shelled edamame|毛豆,えだまめ,エダマメ,edamame
06061|卷心菜（生）|キャベツ・生|Raw green cabbage|圆白菜,包菜,高麗菜,甘蓝,きゃべつ,cabbage,卷心菜
06065|黄瓜（生）|きゅうり・生|Raw cucumber|青瓜,黃瓜,胡瓜,キュウリ,cucumber,小黃瓜
06153|洋葱（生）|玉ねぎ・生|Raw onion|洋蔥,圆葱,玉葱,たまねぎ,タマネギ,onion
06182|番茄（生）|赤色トマト・生|Raw red tomato|西红柿,西紅柿,番茄,とまと,tomato
06212|胡萝卜（生，带皮）|にんじん・皮つき・生|Raw unpeeled carrot|胡蘿蔔,红萝卜,ニンジン,carrot,紅蘿蔔
06264|西兰花（煮熟）|ブロッコリー・ゆで|Boiled broccoli|西蘭花,青花菜,绿花椰菜,ぶろっこりー,broccoli
06268|菠菜（煮熟）|ほうれん草・ゆで|Boiled spinach|菠菜,ほうれんそう,ホウレンソウ,spinach
07006|牛油果（生）|アボカド・生|Raw avocado|鳄梨,酪梨,鱷梨,あぼかど,avocado
07176|苹果（生，带皮）|りんご・皮つき・生|Raw apple with skin|蘋果,苹果,リンゴ,林檎,apple
14001|橄榄油|オリーブ油|Olive oil|橄欖油,オリーブオイル,olive oil
16037|煎茶（茶汤）|煎茶・浸出液|Brewed Japanese sencha|绿茶,綠茶,日式绿茶,せんちゃ,green tea,sencha,せん茶
16045|黑咖啡（冲泡）|コーヒー・浸出液|Brewed black coffee|咖啡,ブラックコーヒー,こーひー,coffee
18002|饺子（成分表参考）|ぎょうざ|Gyoza dumplings|水饺,餃子,ぎょーざ,gyoza,dumpling
18018|炸土豆饼（成分表参考）|ポテトコロッケ|Potato croquette|可乐饼,可樂餅,ころっけ,croquette
""".strip()

def sheet_rows(path):
    with ZipFile(path) as archive:
        strings = ["".join(node.text or "" for node in value.iter(X + "t"))
                   for value in ET.fromstring(archive.read("xl/sharedStrings.xml"))]
        sheet = ET.fromstring(archive.read("xl/worksheets/sheet1.xml"))
    for row in sheet.iter(X + "row"):
        cells = {}
        for cell in row.iter(X + "c"):
            value = cell.findtext(X + "v")
            if value is not None:
                column = cell.attrib["r"].rstrip("0123456789")
                cells[column] = strings[int(value)] if cell.get("t") == "s" else value
        yield cells

def numeric(cell):
    cleaned = cell.strip("() †")
    if cleaned.lower() == "tr":
        return 0
    return None if cleaned in ("", "-", "*", "－") else round(float(cleaned), 6)


def nutrition(row, fields):
    result = {name: numeric(row.get(col, "")) for col, name in fields.items()}
    result["traceNutrients"] = [name for col, name in fields.items() if row.get(col, "").strip("() †").lower() == "tr"]
    result["estimatedNutrients"] = [name for col, name in fields.items() if row.get(col, "").startswith("(") and result[name] is not None]
    return result


def write_catalog(path, declaration, catalog):
    with path.open("w", encoding="utf-8", newline="\n") as file:
        file.write("// Generated by build_food_catalog.py from "+SOURCE_PAGE+". See licenses/NOTICE.md.\n")
        file.write(declaration+" = [\n")
        file.write(",\n".join("  "+json.dumps(food, ensure_ascii=False, separators=(",", ":")) for food in catalog))
        file.write("\n];\n")

def main(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != SOURCE_SHA256:
        raise ValueError("Workbook hash mismatch: select the corrected MEXT chapter 2 source")
    rows = list(sheet_rows(path))
    fields = {"G":"kcal", "J":"protein", "M":"fat", "U":"carbs", "S":"fiber", "X":"sodiumMg", "BI":"saltG"}
    assert any(all(row.get(col) == expected for col, expected in zip(fields,["ENERC_KCAL","PROT-","FAT-","CHOCDF-","FIB-","NA","NACL_EQ"])) for row in rows)
    by_code = {row["B"]: row for row in rows if row.get("B", "").isdigit()}
    catalog = []
    for line in FOODS.splitlines():
        code, zh, ja, en, aliases = line.split("|")
        row = by_code[code]
        food = dict(id="mext-"+code, zh=zh, ja=ja, en=en, aliases=aliases.split(","),
                    basis="100g", unit="g", source="mext")
        food.update(nutrition(row, fields))
        assert food["kcal"] is not None
        catalog.append(food)
    assert len({food["id"] for food in catalog}) == len(catalog)
    selected = {food["id"] for food in catalog}
    extra = []
    for code, row in by_code.items():
        id = "mext-"+code
        name = " ".join(row.get("D", "").split())
        if id in selected or not name:
            continue
        extra.append(dict(id=id, ja=name, nameReviewed=False, basis="100g", unit="g", source="mext",
                          **nutrition(row, fields)))
    assets = Path(__file__).resolve().parents[1] / "assets"
    write_catalog(assets / "food-catalog.js", "const FOOD_CATALOG", catalog)
    write_catalog(assets / "food-catalog-extra.js", "window.FOOD_CATALOG_EXTRA", extra)
    print(f"{len(catalog)} curated + {len(extra)} supplementary foods generated")

if __name__ == "__main__":
    main(Path(sys.argv[1]))
