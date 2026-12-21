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

有可用的 MP4 直链时，「选集」中提供「下载当前集 MP4」，交给 Android 系统下载管理器处理。尚不支持分段 HLS 离线缓存。在线播放受站点、地区、网络、验证要求和系统解码能力影响。请仅观看有权访问的内容。

## 片源管理

「刷新目录」从 [KazumiRules](https://github.com/Predidit/KazumiRules) 读取 [index.json](https://raw.githubusercontent.com/Predidit/KazumiRules/main/index.json)，GitHub 不可用时尝试 GitCode 镜像。「规则链接」可查看并复制每个 JSON 地址。下载只保存规则，不缓存视频。随包快照来自 941fec2769c2d8a035cf8a347f2d0ce9fd17ea30，包含 15 条规则，默认开启 giriGiriLove、blbl、DM84 和 7sefun。授权见 [MIT 许可](../app/assets/licenses/KazumiRules.txt)。[仓库中的规则](../sources/anime/)按片源分文件保存。放映室只提供番剧与本地文件，升级保留设备已有数据。

搜索词发给已选片源。新番排期通过 api.bgmapi.com 和 api.bgm.tv 读取。公开封面经 wsrv.nl 加载，失败时尝试 lain.bgm.tv。应用不向封面服务发送观看记录。网页解析使用单独的 WebView，未接入主界面的 Android 桥。只支持 HTTPS，不处理交互验证或受保护的媒体。

## 本地学习

在「影音」切换到「放映室」，可从系统文件选择器导入 Android 支持解码的视频。在「字幕轨」分别导入主、副字幕，支持 UTF-8、带 BOM 的 UTF-16，以及 SRT、WebVTT、ASS、SSA。可分别微调两条轨的时间偏移。播放器支持单句循环和自选 A–B 区间。ASS/SSA 解析显示文本，同一时间的日语或英语和中文台词可自动分到两层。副字幕可显示、遮罩或隐藏。遮罩状态下，按住副字幕可暂时显示。

点主字幕词语会暂停视频并查本机词典。收进磁带词卡时，可扩展前后句，最长 20 秒。本机视频保存 WebP 画面和原声，AAC 使用 M4A 直接封装，其余可解码音轨使用 WAV。在线影片保存画面和视频出处。媒体版学习备份包含已保存的画面和原声，视频源配置和原片保留在设备本地。

## 主分支合并版构建

合并版为 0.799.882，包名 com.kotobloom.app.theaterpreview，面向 Android 9 及以上的 arm64 设备。覆盖安装请沿用上一版放映室预览签名。与旧版 com.kotobloom.app 和 Rhine 预览版分别存储数据。

在 Windows 上使用 PowerShell 7、JDK 21、Node 20、Python 3.11+、Android SDK 36、Build Tools 35.0.0、NDK 28.2.13676358 和 Apktool 3.0.3。先准备 [Rhine 构建说明](rhine-native-preview.md) 中固定的上游归档及本地保存的 799871 原始安装包。脚本校验输入摘要，复用已验证的 Flutter 代码与唱片模型，重新编译 Android 主程序和 GLES 渲染器。示例从仓库根目录运行。

~~~powershell
python sources/build-packages.py --check-presets
./app/build-theater.ps1 -Sdk $env:ANDROID_HOME -Ndk "$env:ANDROID_HOME/ndk/28.2.13676358" -Artifact ./inputs/rhine-android/rhine-45cd22a-android.zip -Apktool ./inputs/apktool_3.0.3.jar -Base ./outputs/Kotobloom-Rhine-Native-799871.apk -SigningDirectory <本地预览签名目录>
~~~

默认输出为 outputs/Kotobloom-Theater.apk。单独调用 app/build.ps1 -TheaterPreview 只生成使用基础唱片室的轻量包。运行以下命令检查规则、播放和字幕交互。

~~~powershell
node app/scripts/test.cjs theater-options.test.cjs theater-anime.test.cjs theater-layout.test.cjs ass-subtitles.test.cjs
~~~
