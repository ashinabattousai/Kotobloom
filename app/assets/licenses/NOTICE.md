# Kotobloom 素材与数据来源

## 0.4.0 扩展资料与轻量语音
英语：WordTyper / ECDICT 的 CET-4、CET-6、考研、IELTS、TOEFL、GRE 六个集合，按大小写无关的词形合并为 14,079 个不同词条；同词可归属多本词库，保留原有 CET-4 ID。MIT 许可及原作者署名见下文与随附许可文件。

日语：OpenJLPT N5—N1 共 7,811 个词条、526 个语法点；来源包括 EDRDG / JMdict、Jonathan Waller 与 Tatoeba。保留 N2 原有 ID；其他级别使用来源 ID 加级别前缀。新级别保留原始英文释义，没有把未经核对的自动中文翻译当成原始词义。

英日例句：按完整英日文本去重，保留来源级别、假名、Tatoeba 原句及贡献者链接，或 OpenJLPT 原创语法例句来源。加上 32 组言芽原创结构拆解后，共 14,173 组。较长句标记是长度筛选（英语至少 20 词或日语至少 45 字），不是官方难度等级；中文结构拆解为应用原创学习材料，非考试原题。

扩展派生数据 assets/library-data.js 与 resources/library-derived-cc-by-sa.json 按 CC BY-SA 4.0 提供（https://creativecommons.org/licenses/by-sa/4.0/）；Tatoeba 原例句保持 CC BY 2.0 FR 署名，原句贡献者可从 sourceUrl 查询。完整上游署名见 openjlpt-notice.md。数据许可不延伸至角色图片。下载地址与哈希记录在 resources/expansion-sources.json。

0.4.0 轻量 APK 不包含下文旧版制作的预合成音频。朗读使用用户配置的在线 API，或安卓系统语音服务；应用不保存永久语音库。在线 API 返回的临时音频在播放结束、停止时删除，异常退出遗留可在设置中清理。

## 主题封面

内置封面为应用本地绘制。电子试听室参考初音未来的电子音乐视觉；放学后的乐队参考《轻音少女》里部室的茶点与乐器；校园四格参考《幸运星》的校园日常与四格漫画。三套封面使用自绘图形。
https://piapro.net/pages/character/
https://www.tbs.co.jp/anime/k-on/k-on_tv/story/story.html
https://www.kyotoanimation.co.jp/works/luckystar/

## CET-4
3,815 个词条：WordTyper vocabularies，基于 ECDICT，MIT。
https://github.com/grhliu/wordtyper-vocabularies
https://github.com/skywind3000/ECDICT
原始版权及 MIT 正文见 wordtyper-notice.md、wordtyper-license.txt、ecdict-license.txt。
修改：映射为本应用词卡字段，合并中文释义数组，添加稳定 ID、音频路径；未更改词库难度标记。

## JLPT N2 与中文补充
1,778 个词条：OpenJLPT (https://github.com/evanclan/OpenJLPT)。包含 EDRDG 的 JMdict、Jonathan Waller 的 JLPT 列表和 Tatoeba 例句。
OpenJLPT 与本项目派生 N2 数据按 CC BY-SA 4.0 提供：
https://creativecommons.org/licenses/by-sa/4.0/
https://www.edrdg.org/jmdict/j_jmdict.html
https://www.tanos.co.uk/jlpt/
Tatoeba 例句：CC BY 2.0 FR，https://creativecommons.org/licenses/by/2.0/fr/ 。每条保留 tatoebaId，原句及贡献者见 https://tatoeba.org/sentences/show/ID 。
中文词义：lxl66566/Japanese-Chinese-thesaurus，Unlicense。
https://github.com/lxl66566/Japanese-Chinese-thesaurus
修改：选择 N2 集合、每词第一条例句、同形词及可得读音匹配中文释义，保留原始英文释义、JMdict/Tatoeba 标识。1,388 条有中文释义，390 条保留英文释义；例句翻译保留原始英文。匹配属于自动整理，可能存在多义词误配；请结合原始释义核对。等级为非官方学习参考。
派生数据在 assets/lexicon.js 与 resources/lexicon-derived.json；单独的 N2 数据见 resources/n2-derived-cc-by-sa.json。此数据许可不延伸至角色图片。

前 50 条的人工抽查记录在 `resources/n2-audit.md`。18 条修订以 `assets/n2-reviewed.js` 叠加在原词卡和自动补充数据上，保留词条 ID 与来源。新增自编例句以「本项目编写」标记，替换的句子使用按需朗读。

## 学习字体

- 外观设置可为日语和英语分别选用离线 Noto 字体。文件来自本机 Windows Fonts 中的 `NotoSansJP-VF.ttf`（2.04，© 2014–2021 Adobe）与 `NotoSerifJP-VF.ttf`（2.02，© 2017–2023 Adobe）。
- `scripts/build_study_fonts.py` 从上述字体生成 400–700 可变字重 WOFF2，分别保留常用日语 JIS 字符或拉丁字母和音标选区。生成使用 Python 3.12、fontTools 4.68.0、Brotli 1.2.1。
- 书架的首屏标题使用 `assets/font/shelf-serif.woff2`。`scripts/build_shelf_font.py` 从随包的 Noto Serif JP 可变字体提取内置书名所需字符，使用 SIL Open Font License 1.1。完整字库和许可保留在 `assets/font` 中。
- 「灰雾之上」的固定标题和按钮使用 `assets/font/lotm-title.woff2`。`scripts/build_lotm_font.py` 以本机 NotoSerifSC-VF.ttf（2.02，© 2017–2023 Adobe）为源，沿用上述工具生成 400–700 字重的主题子集，许可见 `assets/font/noto-serif-OFL.txt`。
- 字体及派生文件以 SIL Open Font License 1.1 提供，版权和许可见 `assets/font/noto-sans-OFL.txt` 与 `assets/font/noto-serif-OFL.txt`。[Noto Sans JP 许可](https://github.com/google/fonts/blob/main/ofl/notosansjp/OFL.txt) · [Noto Serif CJK 许可](https://github.com/notofonts/noto-cjk/blob/main/Serif/LICENSE)

## 预合成离线语音
Kokoro-82M v1.0 by hexgrad，Apache 2.0：
https://huggingface.co/hexgrad/Kokoro-82M
ONNX 导出： https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX
kokoro-onnx by thewh1teagle，MIT：https://github.com/thewh1teagle/kokoro-onnx
af_heart 英语音色、jf_alpha 日语音色。音频为本地预合成语音，并非真人录音或考试官方录音。模型与推理库仅用于制作，不打包进 APK。英语发音前端 espeak-ng，日语前端 Misaki（MIT）及 UniDic-lite；制作环境版本见 requirements-audio.lock.txt。
制作脚本仅做格式、时长和非静音检查，不保证所有词汇、数字与多音字朗读正确。这些离线音频属于 0.2 / 0.3 版本，原始文件留在项目供恢复使用；0.4.0 APK 与轻量源码交付均排除 assets/audio。语音识别依赖设备服务。

0.8.18 复用其中与 12 篇原有短篇文本匹配的整段 OGG 合成音频，随应用保存于 assets/lesson-audio。原音频制作使用上述 Kokoro 音色。新增对话资料包沿用设备或在线朗读，逐轮可单独播放。

## 日常内容
120 组双语日常表达及使用说明、48 个精选词卡、12 篇原创练习为本应用整理内容。日常表达针对生活使用，保留语用提示，英日句子按场景对应，并非逐字翻译。


## 0.5.0 Type Words selection

Type Words by zyronon and contributors: https://github.com/zyronon/TypeWords . The CET4 headword selection is derived from commit 1bcc2a2c0a169b37bea26b73f5a46a91d803558f, public/dicts/en/word/CET4_T.json. Selection and derived selection data are provided under GPL-3.0; full license: TYPEWORDS-GPL-3.0.txt. Corresponding editable headword data, build_typewords.py and generated typewords-data.js are included in the source release. This release maps 2,555 entries onto existing separately licensed Kotobloom definitions and supplies original Chinese glosses for 52 additional headwords. Existing data/artwork retain their respective licenses. No Type Words application code, audio, third-party definitions, examples or New Concept English articles were copied. Typing UI was implemented independently for Kotobloom.

## 词典运行时数据

assets/word-card-defaults.js 与 assets/word-knowledge-parts 中的运行时数据由原 word-knowledge-data.js 生成，沿用各条目原素材来源与许可。

## 日语单词声调

离线索引 pitch-accent-data.js 使用国立国语研究所 UniDic 2.1.2 的 aType、假名和发音字段。
数据由 unidic-lite 1.0.8 分发，本项目选择 New BSD 条款，完整原文见 UniDic-BSD.txt。
https://clrd.ninjal.ac.jp/unidic/en/back_number_en.html
https://github.com/polm/unidic-lite

索引由 app/scripts/build_pitch_accents.py 生成。候选词形来自内置日语词库和中日补充词表；
仅保留能够匹配独立词形的声调数据，图示为单词及后接助词时的简化示意。
OJAD 由东京大学开发，应用仅提供在线入口。
https://www.gavo.t.u-tokyo.ac.jp/ojad/

## 饮食记录的离线食物成分

中国食材摘录国家卫生健康委 WS/T 557—2017 表 E.1 的每 100 g 能量、蛋白质和钠。猪瘦肉脂肪取《中国食物成分表标准版》第六版相关卫健委公开资料。未提供的指标保留未知。家常菜为本应用录入的参考配方，按原料克数和成品重量折算。
https://www.nhc.gov.cn/ewebeditor/uploadfile/2018/03/20180312095210298.pdf#page=12
https://wjw.shanxi.gov.cn/sxsawb/jkkp/202607/t20260717_10178807.shtml

新增快速记录运动的参考代谢当量来自 2024 Adult Compendium of Physical Activities，应用按活动代码标注。
https://pacompendium.com/wp-content/uploads/2024/02/1_2024-adult-compendium_1_2024.pdf


出典：日本食品標準成分表（八訂）増補2023年（文部科学省，使用 2026 年 3 月更正的本表）。
https://www.mext.go.jp/a_menu/syokuhinseibun/mext_00001.html

收录 2,538 个食品编号，摘录可食部每 100 g 的热量、三大营养素、纤维、钠和盐。46 个常见条目附项目整理的中英名称和别名。痕量以 0 参与合计并保留痕量标记，缺测项留空，原表估计值带标记。食品编号可在应用的份量页面查到。生成脚本和输入文件校验值见 app/scripts/build_food_catalog.py。

离线补充数据来自台湾卫生福利部食品药物管理署「食品营养成分资料集」，按政府资料开放授权条款第 1 版提供。项目保留繁体原名作别名，并使用 OpenCC 转换简体显示名、pypinyin 生成检索别名。来源、下载和校验值见 sources/food/README.md。
https://data.gov.tw/dataset/8543

离线 USDA 数据摘自 FoodData Central 的 SR Legacy 与 Foundation Foods，按 CC0 提供。下载地址与输入校验值见 app/scripts/build_usda_foods.py。
https://fdc.nal.usda.gov/download-datasets/

## 饮食记录的在线数据源

包装食品查询使用 Open Food Facts 的公开检索和商品详情接口。包装资料来自 Open Food Facts，数据库采用 Open Database License（ODbL）。商品页提供原始资料链接。
https://world.openfoodfacts.org/terms-of-use
https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/

基础食材查询使用 USDA FoodData Central 的搜索接口，结果可来自多个数据集。在线条目保留 FDC 编号并链接到原始营养页。默认使用有限配额的公开试用值。Android 可加密保存用户自己申请的 USDA 密钥。
https://fdc.nal.usda.gov/api-guide/

在线结果按请求读取。饮食日记保存用户选定条目的份量和数值，食物库中显示的其余条目不写入本机。

## 学习量卡片与日夜切换

From Uiverse.io by NK2552003 - https://uiverse.io/NK2552003/silly-moth-73

MIT License, Copyright (c) NK2552003 (Nitish)

From Uiverse.io by Galahhad - https://uiverse.io/Galahhad/strong-squid-82

MIT License, Copyright (c) https://youtu.be/S6T6hrc8cQo, Galahhad (Galahad)

Qyin Liquid Glass 3.0.1 — https://github.com/Qyin24/qyin-liquid-glass

The spring and continuous gesture handling in glass-motion.js are adapted from Qyin Liquid Glass. Copyright (c) 2026 Qyin24. MIT license included in qyin-liquid-glass.txt.

From Uiverse.io by chase2k25 - https://uiverse.io/chase2k25/slimy-chipmunk-97

MIT License, Copyright (c) chase2k25 (chandu.exe)

From Uiverse.io by ElSombrero2 - https://uiverse.io/ElSombrero2/tricky-robin-67

MIT License, Copyright (c) ElSombrero2 (Rakotondrasoa Nirilala)

From Uiverse.io by juyi_2230 - https://uiverse.io/juyi_2230/hot-moth-33

MIT License, Copyright (c) Camille Ferros

From Uiverse.io by Galahhad - https://uiverse.io/Galahhad/silent-robin-40

MIT License, Copyright (c) Galahhad (Galahad)

From Uiverse.io by MuhammadHasann - https://uiverse.io/MuhammadHasann/mean-bird-62

MIT License, Copyright (c) Jhey - https://twitter.com/jh3yy/status/1639001228985225228, MuhammadHasann (Muhammad Hasan)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

音乐插件二维码由 QR Code Generator 1.4.4 在本机生成。[MIT 许可](qrcode-generator-MIT.txt)

食材原料的增补数据取自中国疾控中心营养与健康所发布的《中国食物成分表》公开查询平台。每条保留原始编号，可从份量页核对来源。营养值按每 100 克可食部，能量按 1 kcal = 4.184 kJ 换算。未提供数值的项目留空。
https://nlc.chinanutri.cn/fq/

## Reader dictionaries
Reader lookup tables are extracted, reordered, filtered and compressed from the following databases. Each adapted dataset remains available under its indicated license.
- CC-CEDICT, MDBG and CC-CEDICT contributors, https://www.mdbg.net/chinese/dictionary?page=cedict via cedict-json 1.3.20251213. CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/
- EDICT2, Electronic Dictionary Research and Development Group, https://www.edrdg.org/ (JMdict.txt, CC BY-SA 4.0). Chinese-Japanese reverse index from chinese-ja.json (chinese-ja-license.txt).
- English synonyms and sense labels from Wordset by Wordset, Inc. and Princeton WordNet 3.0, https://github.com/wordset/wordset-dictionary (Wordset.txt, CC BY-SA 4.0).
- General American IPA and OpenCC character conversion notices in reader-phonetics.txt.

## Optional Persona 5 Royal and Persona 3 Reload interface themes

The six interface effects in `assets/ui-cues/` are original synthesized sounds. Rebuild or verify them with `scripts/make_theme_cues.py`. No recordings from the games are included. Custom clips selected on a device remain local to that installation.
These are unofficial interface themes. The game names identify the design references. The standard distribution includes only the interface resources listed below. An optional personal build can display local static wallpapers. Wallpaper art © ATLUS © SEGA. Keep personal files and builds private. For the wallpaper collections see [Persona 5](https://atlus.com/persona5/sacWAHRDkr7rZwWQ/), [Persona 5 Strikers](https://atlus.com/persona-5-strikers-digital-wallpaper-collection/) and [Persona 3 Reload](https://p-ch.jp/news/15777/). The interface licenses below do not cover these images.

- Adapted palette, clipped edges and motion ideas from Osama Alyousef's Persona5 Design System (MIT), https://github.com/osalyousef/Persona5-Design-System/blob/d1d9821fc7bae850cba5702faf8728591c32c4ba/tokens.css and Varad Dorle's Persona Portfolio (MIT), https://github.com/varaddorle007/persona-portfolio/blob/58eaa35981a6a23738e793c9deadbd8abe3240b4/css/style.css. See persona-design-MIT.txt.
- Carnival mask, Headphones and Jack plug by Delapouite (https://delapouite.com/) for Game-icons.net, licensed under CC BY 3.0, https://creativecommons.org/licenses/by/3.0/. The SVGs in media/scene-p5r.svg and media/scene-p3r.svg recolor, transform, outline and combine the icons with new backgrounds. Source files at https://github.com/game-icons/icons/tree/82d948812bfe3f269ef8f731dcdb07b08160edc4/delapouite.
- Anton, Bangers and Barlow Condensed Black Italic distributed unmodified through Google Fonts under the SIL Open Font License 1.1. See fonts/anton-OFL.txt, fonts/bangers-OFL.txt and fonts/barlowcondensed-OFL.txt. Download URLs and hashes are in manifest.json.
