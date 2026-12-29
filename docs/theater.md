# 放映室

## 看番剧

从「影音 → 放映室 → 番剧」搜索番名，或点新番时间表上的封面。点击搜索结果后选择线路和分集。片源按响应顺序显示。返回选集页可以切换线路，点「换源」重新聚合搜索。首页「继续观看」会按进度记忆设置恢复播放。普通模式下，最近一次获取的分集列表可在 3 分钟内复用，同一集的网页解析结果可在 90 秒内复用一次。两者只保存在内存里，隐身模式下不复用。管理按钮可移除最近观看入口。

播放页会跟随应用主题切换声波、练习本、黄昏街景或海岸插画。加载时会显示正在获取分集、连接片源、读取视频、恢复进度或缓冲画面。获取分集或进入播放器后等待超过 6 秒，可直接点「换源」。播放失败时点「重试」会重新解析片源。

点海报右上角的心形或播放器下方的「追番」即可收藏。平板上「新番」和「继续观看」分栏显示。播放页右侧可切换「选集」「设置」「字幕」，窄屏放在画面下方。全屏时点画面呼出或隐藏控制栏，点「小窗」进入系统画中画。

拖动进度条时可预览时间，松手后提交目标。连续跳转以最后一次为准，实际出画受网络缓冲和片源关键帧影响。右下角从左到右依次为倍速下拉、画面比例与全屏，窄屏可从设置切换比例。点当前倍速后从单列菜单选档，菜单在空间不足时向上展开，支持滚动。

## 放映室设置

可以从番剧页或播放中进入。设置保存在当前设备。

- 播放支持 0.5 到 3 倍速、原比例、拉伸、16:9、4:3 和 21:9。片头片尾秒数设为 0 时不跳过。可分别调整自动连播、进度记忆、开播全屏、自动画中画、后台音频和优先刷新率。刷新率和小窗受设备支持情况影响，后台音频依赖应用进程存活。
- 手势支持横滑定位、左侧上下调亮度、右侧上下调播放器音量、双击中间暂停或播放、双击两侧前后跳和长按临时加速。可调整步长、一键跳过时长、全屏控件隐藏时间与键盘快捷键开关。
- 界面可选启动页、海报大小、排期顺序、评分与追番数量显示、动效、字幕大小和底部留白。
- 弹幕支持在播放中导入本集 XML 或 JSON，切集后清空。可设字号、不透明度、区域、持续时间、行高、偏移、显示类型、跟随倍速和屏蔽词。未接入在线弹幕服务。
- 更多包含隐身模式、详细错误、仅 Wi-Fi 下载、播放信息、临时事件日志、清空最近观看和恢复默认设置。隐身时不读取或保存单集进度与字幕记录，已有历史和追番保留。

有可用的 MP4 直链时，「选集」中提供「下载当前集 MP4」，交给 Android 系统下载管理器处理。可在放映室的「我的下载」查看任务。Android 10 及以上保存到公共 Download 目录，Android 9 使用应用专属的 Downloads 目录。尚不支持分段 HLS 离线缓存。在线播放受站点、地区、网络、验证要求和系统解码能力影响。请仅观看有权访问的内容。

## 片源管理

从右上角「设置 → 全部设置 → 源设置 → 放映室」进入。

「刷新目录」从 [KazumiRules](https://github.com/Predidit/KazumiRules) 读取 [index.json](https://raw.githubusercontent.com/Predidit/KazumiRules/main/index.json)，GitHub 不可用时尝试 GitCode 镜像。「规则链接」可查看并复制每个 JSON 地址。下载只保存规则，不缓存视频。随包快照来自 941fec2769c2d8a035cf8a347f2d0ce9fd17ea30，包含 15 条规则，首次使用默认开启随包规则，保留用户已保存的开关。授权见 [MIT 许可](../app/assets/licenses/KazumiRules.txt)。[仓库中的规则](../sources/anime/)按片源分文件保存。放映室只提供番剧与本地文件，升级保留设备已有数据。

搜索词发给已选片源。新番排期通过 api.bgmapi.com 和 api.bgm.tv 读取。公开封面经 wsrv.nl 加载，失败时尝试 lain.bgm.tv。应用不向封面服务发送观看记录。网页解析使用单独的 WebView，未接入主界面的 Android 桥。只支持 HTTPS，不处理交互验证或受保护的媒体。

## 本地学习

在「影音」切换到「放映室」，可从系统文件选择器导入 Android 支持解码的视频。在「字幕轨」分别导入主、副字幕，支持 UTF-8、带 BOM 的 UTF-16，以及 SRT、WebVTT、ASS、SSA。可分别微调两条轨的时间偏移。播放器支持单句循环和自选 A–B 区间。ASS/SSA 解析显示文本，同一时间的日语或英语和中文台词可自动分到两层。副字幕可显示、遮罩或隐藏。遮罩状态下，按住副字幕可暂时显示。

点主字幕词语会暂停视频并查本机词典。收进磁带词卡时，可扩展前后句，最长 20 秒。本机视频保存 WebP 画面和原声，AAC 使用 M4A 直接封装，其余可解码音轨使用 WAV。在线影片保存画面和视频出处。媒体版学习备份包含已保存的画面和原声，视频源配置和原片保留在设备本地。

## 安卓切栏复测

用 `python -B app/scripts/summarize_section_frames.py --median 逐帧记录.csv` 离线复算真机验收页导出的逐帧 CSV。省略 `--median` 会列出每轮结果。运行 `python -B app/tests/section-frames.test.py` 可检查时间戳缺失、未完成帧、重复轮次和多窗口等情况。这两个脚本仅用 Python 标准库。

自行采集时，每次切换前对目标应用运行 `adb shell dumpsys gfxinfo com.kotobloom.app.theaterpreview reset`。点击后等待约 1.28 秒，再把 `adb shell dumpsys gfxinfo com.kotobloom.app.theaterpreview framestats` 输出保存为 UTF-8 文本。文件名按 `批次-books-序号.txt` 或 `批次-music-序号.txt` 组织。批次用英文字母、数字、连字符或下划线，books 表示进入阅读，music 表示进入影音。用不同批次区分版本、主题、书目和影音子页，连接多台设备时用 `adb -s` 指定测试机。

序号 0 单独列示，记录时标明是进程首次进入还是预热。连续切换依次编号 1 至 5。脚本对已完成且 Flags 为 0 的帧计算每轮最慢帧和相邻有效显示的最大间隔。首帧及第三帧均以第一条有效记录的 IntendedVsync 为起点。缺失的显示时刻留空。汇总模式合计帧数并取各轮时间的中位数，首轮 0 不参与合计。不同窗口的记录不会合并。

~~~powershell
$frames = Get-ChildItem -LiteralPath $env:TEMP -File -Filter 'p3light-*.txt'
python -B app/scripts/summarize_section_frames.py --median @($frames.FullName)
~~~

## 主分支合并版构建

当前源码构建本地合并预览版 0.799.904，包名 com.kotobloom.app.theaterpreview，面向 Android 9 及以上的 arm64 设备。覆盖安装请沿用上一版放映室预览签名。与旧版 com.kotobloom.app 和 Rhine 预览版分别存储数据。

离开唱片室时，网页先创建目标界面和切栏动效。原生层停止绘制唱片架并交还触摸，等 WebView 报告下一帧可画时再隐藏旧画面。回调超过 200 毫秒时直接隐藏，快速返回唱片室会取消旧回调。Android 深色「灰雾之上」在空闲时依次解码歌剧院和藏书室背景，低内存设备跳过这一步，牌面仍按需加载。

复测时把升级后首次进入单列，再分别从唱片室和放映室往返立体书架五次，记录各次最慢帧及最大显示间隔的中位数。另测转场中途反向点击、展开快捷设置和打开对话框，确认新页面能立即操作。浏览器命令 `node app/scripts/benchmark_sections.cjs source p3r p5r lotm` 只测网页，不包含原生绘制。

有播放记录时，竖屏阅读页把悬浮播放控件和书架导航排成一行。部分短屏把导航放在搜索框旁边，并为播放控件留出底部空间。「灰雾之上」的私人藏书室和随机选书在竖屏手机和横屏平板的立体书架下方。唱片室沿用暖色唱片盒材质，控件和歌单使用铜金色与墨绿色。

安卓端空闲时准备内置书架及书名排版。九本内置读物共用一张三倍分辨率的封面图。手机竖屏仅在两侧用这张图，中间三本和所有书脊文字实时排版。书号、点按区域、阅读进度和顺序仍由界面实时更新。低内存设备、导入的书籍和单本展示保留原有绘制方式。更新内置读物、字体或书脊样式后，运行 `node app/scripts/build_shelf_paper.cjs` 重新生成纸质封面。脚本使用项目测试依赖 Playwright、pngjs 和本机 Chrome，可用环境变量 CHROME_PATH 指定浏览器。

唱片室的公开洛雪音源索引只保留 [All in One](唱片室音源索引.md)，更新时保留原有的本地配置和歌单。

移动端书架将书脊高光限制在封面左侧 10% 的区域，保留原来的渐变位置。P5 和 P3 的书架标题独立叠放，切换栏目时避免搜索栏和长列表跟着标题一起重绘。

顶部五栏、学习导航、阅读频道与书架排列、影音切换和源设置共用水滴选择器。原有四套主题共用一张无色透明纹理，按浅色和深色模式分别调整高光强度，源文件为 `app/scripts/water-lens.cjs`。使用 Node 20.15 及以上运行 `node app/scripts/water-lens.cjs` 可重新生成。生成时会检查每个形变阶段的边缘是否留有透明空间。修改后运行 `node app/scripts/test.cjs section-drag.test.cjs navigation-glass.test.cjs glass-touch.test.cjs reader-position.test.cjs`，再用真机检查连续拖动和来回切换。

如果上次打开的是唱片室，首页加载 360 毫秒后会在浏览器空闲时尝试初始化本地播放控件。内存紧张、页面不可见或用户已开始操作时跳过。唱片架在进入页面时启动，离开栏目后停止绘制。中央唱片和同排最近的六个盒子保留完整模型。其余唱片盒按镜头范围筛选，以低面数外壳显示。曲库和歌单未变且没有控制命令时，本地目录请求返回 HTTP 204。重新选歌和播放控制仍按序号确认。

P5 和 P3 保留全屏切换动画，动画不拦截输入。开启系统的减少动态效果选项后会跳过过场。在「设置 → 界面外观 → 界面音效」中可以按主题关闭、调节音量或试听点按、切换、返回音效。可以用自己的本地短音效替换内置合成音，单个文件限 2 秒和 1 MiB。用 `python app/scripts/make_theme_cues.py --check` 检查六个内置音频。

阅读栏在首屏空闲时仅准备内置书名所需的字体子集，其他文字继续使用完整字库。若修改内置书名，运行 `python app/scripts/build_shelf_font.py` 更新子集。切回书架时复用书脊，按最新阅读进度更新书名与操作。页头菜单的可见性判断限定在页头内，各组按钮统一测量后再定位选中标记。P3 和 P5 的不透明选中标记保留拖动与回弹，省去玻璃折射图。

用 `node app/scripts/benchmark_sections.cjs source p3r p5r` 测试浏览器里的页面创建与书架复用。将 `source` 换成 APK 路径可以核对包内资源。原生首帧须在 Android 上另测，区分进程首次进入、已预热和反复切换。比较时保持同一台设备、主题、上次影音栏目与曲库内容一致。

在 Windows 上使用 PowerShell 7、JDK 21、Node 20、Python 3.11+、Android SDK 36、Build Tools 35.0.0、NDK 28.2.13676358 和 Apktool 3.0.3。先准备 [Rhine 构建说明](rhine-native-preview.md) 中固定的上游归档及本地保存的 799871 原始安装包。脚本校验输入摘要，复用已验证的唱片模型和新构建的 Flutter 控件，重新编译 Android 主程序和 GLES 渲染器。示例从仓库根目录运行。

先准备 Rhine 源码在 `45cd22a14000e791533b07f04ee3ddcf6a9f6ce2` 的独立 Git 工作副本。脚本会修改这个副本。将环境变量 `RHINE_CHECKOUT` 指向该目录，使用 Flutter 3.47.8 和上游锁定的依赖。已缓存依赖的环境可在 pub get 时增加 --offline。

~~~powershell
$rhine = (Resolve-Path $env:RHINE_CHECKOUT).Path
$bundle = Join-Path $env:TEMP 'record-blue'
python app/scripts/localize_rhine.py $rhine
Push-Location $rhine
try {
    flutter pub get --enforce-lockfile
    flutter assemble "--output=$bundle" "-dTargetFile=lib/main.dart" -dTargetPlatform=android-arm64 -dBuildMode=release -dAndroidArchs=android-arm64 android_aot_bundle_release_android-arm64
} finally { Pop-Location }
python sources/build-packages.py --check-presets
./app/build-theater.ps1 -Sdk $env:ANDROID_HOME -Ndk "$env:ANDROID_HOME/ndk/28.2.13676358" -Artifact ./inputs/rhine-android/rhine-45cd22a-android.zip -Apktool ./inputs/apktool_3.0.3.jar -Base ./outputs/Kotobloom-Rhine-Native-799871.apk -SigningDirectory <本地预览签名目录> -FlutterLibrary "$bundle/arm64-v8a/app.so"
~~~

P5R 和 P3R 使用各自的界面动效和同一套拖动、松手与取消逻辑。请用本版脚本重新构建 Flutter 组件，以便原生唱片室识别新增的两个主题编号。可在「全部设置 → 界面外观 → 动漫主题」选择主题。系统开启减少动态效果时，切页和触点特效会关闭。

个人设备上的本地壁纸是可选项。普通构建不包含这些文件。将个人使用的 JPEG 静态壁纸放在 `inputs/personal-wallpapers/` 下，文件名为 `p5-time.jpg`、`p5-joker.jpg`、`p5-futaba.jpg`、`p5-makoto.jpg`、`p3-hero.jpg`、`p3-aigis.jpg`、`p3-party.jpg`、`p3-school.jpg`。在上述构建命令末尾增加 `-PersonalWallpapers ./inputs/personal-wallpapers`。壁纸来源见 [NOTICE](../app/assets/licenses/NOTICE.md)，请勿发布带有个人壁纸的安装包。每套主题独立保存选择，用户自选封面优先显示。

### 本地影音示例

预览页使用项目自带的六段英日语朗读和两段配有双语字幕的短片，不连接在线片源。运行以下命令生成短片和网页，再执行回归测试。生成器使用 Playwright 和 FFmpeg，已验证 Node 20.20.2、Playwright 1.62.1 与 FFmpeg 9.0.2。可通过 `CHROME_PATH` 指定 Chrome 路径。

~~~powershell
node app/scripts/persona-preview/render.cjs
node app/scripts/preview_persona.cjs outputs/Kotobloom-891.html --media-examples
node --test app/tests/persona-theme.test.cjs app/tests/persona-media.test.cjs app/tests/rhine-examples.test.cjs
python app/tests/persona-packaging.test.py
~~~

打开预览页，点顶部「影音示例」或「影音」进入唱片室，点「放映室」选片。媒体文件位于 `inputs/preview-media/`，预览页依赖项目相对路径。省略 `--media-examples` 可预览普通构建。如果已准备上述个人壁纸，可另加 `--personal-wallpapers`。

制作带有示例的安装包时，在上述构建命令末尾增加 `-MediaExamples ./inputs/preview-media` 即可，壁纸参数独立可选。切换至 P5R 或 P3R 后，在「全部设置 → 界面外观 → 动漫主题」点「体验影音示例」。打开独立的本地 WebView 时会请求暂停原播放器。原生唱片室通过约两秒一次的本地轮询接收指令，停播可能略有延迟。点击「退出示例」或按系统返回键关闭。示例不向正式曲库、片库和播放历史写入内容。它使用网页播放控件，原生唱片室及实际性能需另行在 Android 设备上验证。

默认输出为 outputs/Kotobloom-Theater.apk。单独调用 app/build.ps1 -TheaterPreview 只生成使用基础唱片室的轻量包。运行以下命令检查规则、播放和字幕交互。

~~~powershell
node app/scripts/test.cjs theater-options.test.cjs theater-anime.test.cjs theater-layout.test.cjs ass-subtitles.test.cjs
~~~
