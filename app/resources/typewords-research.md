# TypeWords 调研与 Kotobloom 集成边界

核验日期：2026-11-06。官方仓库为 [zyronon/TypeWords](https://github.com/zyronon/TypeWords)，本次固定到 [1bcc2a2c0a169b37bea26b73f5a46a91d803558f](https://github.com/zyronon/TypeWords/commit/1bcc2a2c0a169b37bea26b73f5a46a91d803558f)（提交日期 2026-10-16）。通过 GitHub 官方 API 查看目录、说明、许可证和具体实现；未下载整个仓库。

## 可立即使用的词表

固定版本的 [public/list/word.json](https://github.com/zyronon/TypeWords/blob/1bcc2a2c0a169b37bea26b73f5a46a91d803558f/public/list/word.json) 实际只有 CET-4：`id=1`、`url=CET4_T.json`、`length=2607`、`language=en`、`translateLanguage=zh_CN`。没有在该版本找到独立的商务、编程或日语词表。README 提到的更多考试词库标注为“仅官方网站”，不能据此声称这些内容已随源码公开。

本次仅提取 [public/dicts/en/word/CET4_T.json](https://github.com/zyronon/TypeWords/blob/1bcc2a2c0a169b37bea26b73f5a46a91d803558f/public/dicts/en/word/CET4_T.json) 中的 `word` 字段，原顺序保留，生成 `typewords-cet4-headwords.json`：2607 个词头，2607 个唯一值。数据对象含 `headwords` 数组、固定 commit、来源 URL、原始文件哈希和归属信息。释义、音标、例句、词源、图片及录音均未提取。

原始 JSON 大小 4,487,640 字节；Git blob SHA-1 为 `0a52e6d71ef386cc355276c128ee516a250d7206`，SHA-256 为 `6cff081aeabb1b76b9ad7ddd61c730f048c425d8fe355a8bec24b21dd0d781e9`。原文件从固定 commit 的 jsDelivr 镜像取得，并以 GitHub 官方 tree API 的 Git blob SHA-1 验证内容一致。

集成方式：以英文词头标准化后与 Kotobloom 现有许可词典求交，创建 CET-4 学习书；释义、例句和发音继续来自现有资源。交集之外的词保持未收录，不能用 TypeWords 原始释义自动补齐。可将现有英日例句用于独立实现的句子跟打与遮盖练习。

## 许可与归属

仓库 [LICENSE](https://github.com/zyronon/TypeWords/blob/1bcc2a2c0a169b37bea26b73f5a46a91d803558f/LICENSE) 为 GPL-3.0；原文已保存到 `app/assets/licenses/TYPEWORDS-GPL-3.0.txt`，提取词表明确保留仓库归属并标注 GPL-3.0。该标注记录所用仓库的许可和词表选集的来源，不构成对第三方释义、课文或录音权属的独立保证。本次审阅范围内未找到 CET4 JSON 自带的独立数据许可证或逐字段来源说明，因此不将根目录 GPL 解释为第三方内容授权证明。文章 [NCE_1.json](https://github.com/zyronon/TypeWords/blob/1bcc2a2c0a169b37bea26b73f5a46a91d803558f/public/dicts/en/article/NCE_1.json)、教材封面和文章录音未纳入交付。

功能设计由本项目独立实现；如后续直接复制或翻译 TypeWords 源码，应按该源码 GPL 条款处理对应代码与发布义务，不能仅靠附上一份许可文件代替。

## 适合 Android 的学习流程

1. **跟写 → 听写 → 默写 → 到期复习**。官方 [README](https://github.com/zyronon/TypeWords/blob/1bcc2a2c0a169b37bea26b73f5a46a91d803558f/docs/README.zh-CN.md) 列明跟写、听写、自测、默写；[env.ts](https://github.com/zyronon/TypeWords/blob/1bcc2a2c0a169b37bea26b73f5a46a91d803558f/app/core/config/env.ts) 定义新词和复习的阶段顺序。Android 可提供完整单词输入框和提交按钮，适配软键盘。
2. **逐字符反馈、重打与错词复习**。[usePracticeWordTyping.ts](https://github.com/zyronon/TypeWords/blob/1bcc2a2c0a169b37bea26b73f5a46a91d803558f/app/core/composables/practice-words/usePracticeWordTyping.ts) 实际包含字符正确性、整词提交、大小写选项、重复次数、错字回调和自动下一词。Kotobloom 可独立实现相同学习目的，避免沿用桌面快捷键作为唯一操作方式。
3. **错词、收藏、已掌握与学习量**。[dict.ts](https://github.com/zyronon/TypeWords/blob/1bcc2a2c0a169b37bea26b73f5a46a91d803558f/app/core/hooks/dict.ts) 实际维护这些集合，按每天新词数抽取并跳过已掌握词；到期卡片参与复习。适合直接连接 Kotobloom 已有的学习记录。
4. **错误次数用于复习评级**。[fsrs.ts](https://github.com/zyronon/TypeWords/blob/1bcc2a2c0a169b37bea26b73f5a46a91d803558f/app/core/hooks/fsrs.ts) 将错误次数与设置阈值比较，映射到 Easy/Good/Hard/Again，再调用 ts-fsrs 生成下一张卡片。本项目若未实际采用 FSRS，不应把简单复习安排命名为 FSRS。

本次为源码和数据静态核验，没有运行 TypeWords，也没有对 Android 真机输入、音频或学习效果作验收结论。

## 本版实装结果

CET4 原选集 2,607 个词头全部建立可练习词卡：2,555 项复用已有许可词条；52 项来自言芽独立编写的中文释义（typewords-supplement.tsv）。没有自动复制上游缺失释义。选集派生保留 GPL-3.0、固定 commit 与可编辑源。独立实现跟打、回忆、听写、错词重练；没有实现上游 FSRS、逐字符判分或桌面热键全套功能。
