# 诡秘之主 · 灰雾之上

在「设置 → 全部设置 → 界面外观 → 动漫主题」选择「诡秘之主 · 灰雾之上」。主题标识为 `lotm`，跟随应用的浅色、深色或系统设置。切换到其他主题即可退出。

## 从廷根到源堡

| 入口 | 操作与结果 |
| --- | --- |
| 廷根书桌 | 首页直接展示当前练习或上次任务。点红色按钮继续学习，点日期和月相查看怀表与便笺。再点表盘翻开表盖。月相按朔望月估算。 |
| 散落在各处的塔罗牌 | 学习、阅读、饮食、影音和游戏各有一张牌。切换场景时从 22 张中随机轮换，一轮内不重复，新一轮首张避开上一轮末张。同次运行内，同一场景重绘或旋转屏幕时保留原牌。重新载入应用后重新洗牌。点开后轻触翻面，拖动或移动鼠标看全息反光，松手或移出后回正。 |
| 灰雾之上 | 从首页或游戏分区进入源堡。长桌上的牌与进入前一致。点「深红星辰」可在十席间切换，读短笺或看对应的牌。返回时保留席位。 |
| 塔罗会来信 | 每周一当地时间 15:00 更新。签收后可重读上周练习、时长及打卡纪要。词卡和书籍按当前最后一次复习或阅读时间统计，可能随后续活动变化。 |
| 非凡途径 | 默认从「占卜家」开始。22 条途径都可选，每条从序列 9 到序列 0。各途径共享学识，晋升单独记录。 |
| 抛金镑、随机选书 | 首页可随机选择练习。私人藏书室可从当前书架可读的书中随机选一本。 |
| 饮食、影音 | 对应莫雷蒂家与皇家歌剧院。保留原有记录、播放器和字幕。使用安卓内嵌唱片室时，牌签让开播放区域，关闭后恢复原生面板。 |

每次练习得 1 点学识，每日有效学习每满一分钟得 1 点，打卡得 5 点。累计门槛依次为 0、12、42、100、200、360、600、960、1440 和 2100。翻牌、签收和晋升不会写入练习次数、学习时长或复习计划。

途径、晋升和签收记录以当前账号的 `learningKey + ".mysteries.1"` 隔离并保存在本机。旧版的日牌、周牌与收藏记录可以读回，原有独立牌库、抽牌和工艺设置已下线。切换主题保留记录，清除应用数据会丢失。这些主题记录不随学习备份或云同步迁移。

## 排版、动效与适配

深色使用墨蓝底和暖色字，浅色使用浅米纸底。标题使用本地 Noto Serif SC 的固定字子集，练习、阅读正文与用户封面沿用各自设置。星盘、荆棘分隔线及纸纹来自 `app/assets/media/lotm/` 下的 SVG。五个主分区常显图标和名称，滑动时黄铜指针跟随。宽屏并排显示快捷入口和学习记录，窄屏优先显示学习记录，竖屏底栏的底色覆盖系统安全区。

场景和放大页复用同一张 WebP，仅提前准备共用牌背。若第一次打开时牌背还未就绪，从已显示的正面斜转入场。轻触在松手时翻牌，避免快速拖动后漏掉下一次轻点。移动事件合并到下一帧，只更新当前牌的倾斜和反光。停止交互后不再持续绘制。开启「减少动态效果」时保留翻面，停用倾斜和过渡。全屏窗口铺满视口，无背景模糊或全屏 WebGL 图层。内置书架复用矢量封面，避免每次进入都重新生成大量路径。

## 本地复现

在仓库根目录运行以下命令。预览页通过相对路径加载仓库资源，需与项目保留相对位置。直接打开为深色，地址后加 `?theme=light` 进入浅色。

```powershell
node app/scripts/preview_mysteries.cjs outputs/灰雾之上-本机体验.html
node app/scripts/test.cjs lotm.test.cjs lotm-ui.test.cjs
node app/scripts/test.cjs
```

本地使用 Node.js 20.20.2、Playwright 1.62.1 和 Chrome 159，设置 `CHROME_PATH` 可指定浏览器。主题测试覆盖分区轮换、拖动与翻面、静止反光、返回、途径与签收、横竖屏、底栏、减少动态效果、离线及无 WebGL。浏览器模拟无法验证安卓真机的触感、帧率和原生播放器表现。

对比两个本地预览包时，另需在测试环境提供 JSZip 3.10.1。运行 `node app/scripts/benchmark_lotm.cjs <旧版.apk> <新版.apk>`。脚本直接读取包内网页资源，拦截外部请求，使用模拟的安卓接口。每轮启动独立 Chrome，以 1120 × 800 视口在源堡打开「愚者」，返回长桌后再打开一次。两版交替各测五轮。输出为点击后 490 毫秒内相邻动画帧回调的最长间隔及五轮中位数，首段从点击计起。该指标用于比较绘制停顿，不能直接换算为平板帧率或完整打开耗时。

修改固定标题时，可用 Python 3.12、fonttools 4.68.0 和 brotli 1.2.1 运行 `python app/scripts/build_lotm_font.py --font-dir <字体目录>`。字体目录应含 OFL 授权的 `NotoSerifSC-VF.ttf`。授权说明见 [NOTICE](../app/assets/licenses/NOTICE.md)。提交生成的 `lotm-title.woff2` 即可离线使用，打包无需系统字体。

Android 个人预览包为 `com.kotobloom.app.theaterpreview` 0.799.895，arm64-v8a，最低 API 28。使用 JDK 21、Python 3.13、Android SDK 36、Build Tools 35.0.0 和 Apktool 3.0.3。按 [Rhine 构建说明](rhine-native-preview.md) 运行 `app/build.ps1 -MusicPreview -EmbeddedRhine` 和 `app/scripts/package_rhine_preview.py`。沿用 799871 的模型以及上版的 `libapp.so`、`librecord.so`、个人壁纸与示例媒体。个人壁纸只用于个人预览包。构建公共版本时省略 `--personal-wallpapers`，另行确认牌面及素材授权。

## 牌面与场景来源

牌面、编号和牌背来自项目作者提供的 `tarot_holo_3d_deck.html`。使用合辑中的 450 × 800 原图，保留作者的顺序，包括 XI 正义。单张 HTML 的独立多层资源留在原处。导入脚本只解析图像数据，不执行原文件的脚本。可用 `node app/scripts/import_lotm.cjs "路径/tarot_holo_3d_deck.html"` 更新同格式图像。途径名称参照[萌娘百科的《诡秘之主》条目](https://zh.moegirl.org.cn/诡秘之主)。便笺、学习提示和晋升机制为主题设计。

五幅场景使用内置 ImageGen 生成，经 FFmpeg 用 Lanczos 缩放到 1600 像素宽，编码为 WebP（质量 84，压缩级别 6）。每幅画使用下列通用提示和对应场景提示。

### 通用提示

Create a cinematic ultrawide 2.35:1 landscape painted background for an original occult Victorian interactive book. Beautiful handmade, dark and moody academic oil painting with densely detailed Gustave Doré engraving, muted graphite indigo black, silver fog and antique ochre brass palette, selective amber light. No lettering, no design, no UI, no borders, no people, no card or frame. Keep central horizontal band important for a wide banner crop.

### [黑荆棘安保公司](../app/assets/media/scene-lotm.webp)

Twilight in a Victorian private investigator’s small study. Panoramic intimate view from desk level. On the right, bright lit brass gas lamp on a worn walnut desk in clear focus, brass pocketwatch and chain on top of a closed black leather dossier bound in string with a red wax seal, steel fountain pen and ink, black top hat, a tiny occult pendulum, sealed envelopes. A tall rain-streaked window behind reveals a Victorian steampunk town with misty gothic roofs and clock tower in dawn light in center. Left third mostly dark towering bookshelves and cabinet of curiosities in shadow, left blank. Painterly chiaroscuro rich contrast like an old Master painting.

### [源堡](../app/assets/media/lotm/palace.webp)

An enormous secret palace floats over a sea of gray mist. Symmetrical single-point perspective from the near end of a long tarnished bronze council table carved with fine gold occult concentric rings. The dark ornate table extends from the bottom foreground to a single distant imposing empty high-backed throne. Repeated tall empty chairs on either side receding in perspective. A few monumental gothic pillars in luminous gray fog, beyond the throne a dark cosmic heavens with scattered tiny crimson stars. Ethereal backlighting behind throne, mysterious, majestic, dreamlike and somber.

### [私人藏书室](../app/assets/media/lotm/library.webp)

The private library in a Victorian gothic city at midnight. A vast arched mullioned window on the right of center with an extraordinary CRIMSON full moon, between the spires and chimney smoke of a foggy Victorian industrial metropolis. Moonlight on an open old book and little brass telescope on a desk. Rich dark shelves filled with leather-bound tomes and rolling ladder on the left. An ember fire. Atmosphere of deep peace and mystery.

### [莫雷蒂家](../app/assets/media/lotm/food.webp)

Melancholic and welcoming lower middle class 1880s breakfast room, sunlight through a leaded window with rooftops. Close-up on right side of half a crusty loaf of bread on a wooden board, a humble small earthenware pot of steaming beef stew, glass of iced tea, a copper penny and tiny pile of clockwork gears. Faded blue checkered dishcloth on a rustic table, shadows of a wooden dining chair on the left. Homely detail in warm golden sunlight.

### [皇家歌剧院](../app/assets/media/lotm/opera.webp)

A rare Victorian brass gramophone on the right, its gigantic curling morning glory horn engraved with fine occult carvings in rich amber light, a black shellac disc on the turntable. Viewed from a private balcony over a lavish opulent dark Victorian opera house with velvet crimson curtains, gold balustrades, chandelier illuminated and rows of empty boxes fading into dark shadow on the left. Old world noir atmosphere.
