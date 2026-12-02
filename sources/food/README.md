# 台湾食品营养资料库

- 来源：[政府资料开放平台：食品营养成分资料集](https://data.gov.tw/dataset/8543)，由台湾卫生福利部食品药物管理署提供。
- 原始下载：`https://data.fda.gov.tw/data/opendata/export/20/json`，2026-11-30 获取，保留在 `tw-fda-nutrition.zip`。
- 原始 ZIP SHA-256：`755d2f0e4a7c1fe80ac0636863117e376773c9342cfd68e7b05e67d81e3c6064`。
- 资料集页面标示政府资料开放授权条款第 1 版。营养值以原始资料的每 100 克可食部为准，不能代替特定包装的营养标签。
- `app/scripts/build_taiwan_foods.py` 从 ZIP 提取有数值热量的食品，保留蛋白质、脂肪、总碳水化合物和原始名称／俗名，生成 `app/assets/food-tw-fda-data.js`。生成结果有 2,213 项，约 512 KiB，进入食物搜索时才加载。
- 生成环境：Python 3.12.14、`opencc-python-reimplemented==0.1.7`。简体名用 OpenCC `t2s` 转换，繁体原名保留为检索别名。
- 热量换算：1 kcal = 4.184 kJ，见 [NIST SI conversion factors](https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors/nist-guide-si-appendix-b8)。应用内部以 kcal 保存，输入 kJ 时换算；现有饮食数据无需迁移。

重新生成：

```powershell
& <python-with-opencc> app/scripts/build_taiwan_foods.py sources/food/tw-fda-nutrition.zip
```

## 日本文部科学省

使用[文部科学省公布的 2026-03-27 更正本表](https://www.mext.go.jp/a_menu/syokuhinseibun/mext_00001.html)。下载本表 XLSX 后运行 `python app/scripts/build_food_catalog.py <本表.xlsx>`。脚本检查原始档案 SHA-256，生成 46 条预览记录与 2,492 条日文补充记录。

## USDA FoodData Central

使用[官方数据下载页](https://fdc.nal.usda.gov/download-datasets/)的 SR Legacy 2018-04 CSV ZIP 和 Foundation Foods 2026-10-29 JSON ZIP。运行 `python app/scripts/build_usda_foods.py <SR-CSV.zip> <Foundation-JSON.zip>` 可生成 1,416 条基础食材记录。脚本中保存原始下载 SHA-256。资料按 CC0 提供。

台湾食药署的当前生成脚本还使用 `pypinyin==0.55.0` 生成拼音全拼和首字母，并保留原始繁体名称。Open Food Facts 在线结果独立查询。数据文件的版本和校验值由 APK 构建生成。
