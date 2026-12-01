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
