# Kotobloom 的 Rhine Android 预览

当前预览包为 `com.kotobloom.app.rhinepreview`。在 Android 9 及以上的 arm64 设备上使用 OpenGL ES 3.0，沿用 Kotobloom 现有的学习、饮食、影音和游戏导航。唱片室采用竖屏布局。放映室和其他板块的入口不变。

## 799871 恢复唱片室检索页

成品 `outputs/Kotobloom-Rhine-Native-799871.apk` 的 SHA-256 为 `84009970C11A45601CA07905861EA709517B529C95D2A1FFDBC0551185DE6AE0`。沿用 799870 的构建环境和签名。

- 唱片室和我的音乐回到 Rhine 竖屏原版音乐检索页。搜索框只在点击后打开键盘。歌曲原序列表接入聚合结果，点击「其他版本」展开，歌手、专辑、歌单和分组继续使用原有曲库索引。
- 四栏去掉容器和滑块的常驻描边与内阴影，保留背景折射、主题渐变和键盘焦点提示。
- 37 项 Flutter 测试和 4 项导航及外观测试通过，其中覆盖搜索框再次点按、长列表缩短后的可见性、四套主题的明暗模式与滑块样式。vivo 实测从第 8 首开始检索 Episode，收起键盘后结果可见，能展开同名歌曲的其他版本。

## 799870 聚合搜索与外观

成品为 `outputs/Kotobloom-Rhine-Native-799870.apk`，SHA-256 为 `6A247FEF2151D920250FC2E7967A732148CF1259DFAE015F3509DC1E0E8C0230`。沿用预览签名、包名和下文的构建流程。打包前用 `py -3 sources/build-packages.py --presets` 重建内置来源。

- 唱片室和我的音乐使用同一搜索面板，按曲名和歌手合并版本。检索范围含已导入的在线曲目、已配置的 Navidrome 库和支持搜索的插件。仅提供播放解析的洛雪脚本需要已有歌曲信息。点输入框才调起键盘。
- 在外观设置中调整歌词字号、间距和译文，保留原生唱片及现有播放解码。扩展悬浮窗和常用工具的玻璃材质，调整四栏渐变、游戏列表与中日英文案。
- 小说书架提供立体、网格和列表视图。发现页和跨源搜索会查询已安装的 LNReader 插件，按来源呈现结果。安卓端最多并行 3 项，另有 6 个排队位置。OPDS 仍按目录浏览。
- 饮食速记先匹配食材与做法，再请求可用的营养数据源。选择或确认保存后保留有效的在线条目。放映室折叠可选频道和导入选项，保留已有来源。
- 回归测试覆盖 35 项 Flutter 测试及 28 项网页与接口测试。vivo 覆盖安装后核对了 base.apk 哈希。实际查询 magic，Kakuyomu、菠萝包返回作品，The Wandering Inn 无匹配，城邦讀書花園与小説を読もう！未返回有效内容。各来源会分别报告状态。

## 799869 唱片室、液态玻璃和书架

本次输出为 `outputs/Kotobloom-Rhine-Native-799869.apk`，SHA-256 为 `F491A3AB2A38C32F8D37B9D02DE420E72BE2E895F07711BFFCC204BB079BF39E`。复用下文的预览签名和固定版本的 Rhine 源码，打包脚本自动应用 `lyric-layout.dart.inc`。仅对同签名的预览包使用覆盖安装。

- 唱片室快捷设置占用四栏导航的位置。返回键先关闭设置，再交给内嵌播放器。歌词保留一首的换行结果，按可见范围绘制。
- 跨栏播放器由 WebView 在页面内合成。按住可切换尺寸。滚动时保留实时模糊与透色，停下恢复三色折射。Android 桥仅在悬浮栏可用时接受播放切换与下一首。
- 在「设置 → 界面外观 → 调节液态玻璃」试调七项参数，应用后保存在本机 WebView 的 `kotobloom.glass.v1`。实色模式优先。恢复默认后需要点「应用并保存」。
- 学习页常用入口打开小说书架。单本默认立体视图，多本默认封面网格。手动选择后记住视图。书架选项仍可在列表中使用。布局参考 [Fushi](https://github.com/hajisensai/Fushi) 的封面排列和分区导航。
- 放映室的片源、放映、片库和导入共用房间导航。返回优先退出全屏和片源文件夹。首页的返回键让应用退到后台，保留音频会话。

## 799868 本地曲库管理

`outputs/Kotobloom-Rhine-Native-799868.apk` 的 SHA-256 为 `7173F0BEB056EE300B188E20061B561645C5C2D0DA818AE1EB2CB027923991D9`。构建、签名及兼容性同下。使用 `node app/scripts/test.cjs rhine-navigation.test.cjs` 检查入口显示、文件名转义、在线歌曲排除及确认后的单曲移除。

如有本地歌曲，可在「影音 → 唱片室 → 音源 → 管理本地音乐」查看文件名，逐首确认移出。移出会清理曲库条目及其关联歌词，原文件由设备所有者管理。没有本地歌曲时不显示此入口。导入的在线歌单在本机保存曲目引用与排列，播放时按需联网。

## 799867 唱片播放与歌词

安装包为 `outputs/Kotobloom-Rhine-Native-799867.apk`，SHA-256 为 `934822014EAF6189FC11C4FE1F50ECF944BBA03F4736E588CA3FDB2235A358D3`。源码补丁以 `8fb7637` 为基线，构建方法见下文。真机截图在 `outputs/799867-device/`。

- 在唱片架点另一张唱片选中，再点已浮起的唱片播放。详情页横划仅转动唱片，上一首、下一首和队列自动切歌会同步详情曲目。点盘面进入歌词，点歌词页上方的短条返回。详情与歌词页的进度条支持点按和拖动，松手时提交一次跳转。
- 详情底部依次为播放模式、上一首、播放或暂停、下一首、队列。去掉原来的文字操作行和顶部栏目条中的纹理。
- 用户已启用的洛雪脚本依然优先。公开音源回退参考 [pdone/lx-music-source](https://github.com/pdone/lx-music-source)，按 GD、HelloWorld、清凉、素音的顺序尝试。跨平台时先用歌名、歌手与时长匹配网易云曲目。服务只收到查询所需的歌曲信息，没有打包个人歌单和第三方脚本。音频链接仅接受指定音乐域名的 HTTPS 地址。检查 HTTP 206 与文件长度，用 64 kb/s 作为标准音质候选的粗略下限，较短的响应留作试听备选。内存中短暂复用当前曲目的播放链接，避免每次拖动重复查源。播放页以解码器时长为准。外部服务可能中断，候选长度不保证曲目完整。
- vivo V2366GA 上验证了《Episode 33》从头播放越过 30 秒、拖动后系统播放位置达到 199340 毫秒、歌词切换、上一首和下一首、模式和队列。还试播了《Sacred Play Secret Place》。没有逐首验证全部曲库，也没有从头听完两首歌。35 项 Flutter 测试与 6 项导航、主题及歌词相关测试通过。

## 799864 个人唱片室

本次预览安装包为 `outputs/Kotobloom-Rhine-Native-799864.apk`，SHA-256 为 `8E52E87029FF9608B90BD42D2E0B586FFC3414BCA7B041977172A38E59B33840`。本地截图在 `outputs/799864-device/`。构建时使用下文的工具链和参数，并用 `-SigningDirectory` 指定已有预览签名目录，用 `-Output` 指定版本文件名。不要将个人歌单和签名文件加入源码。

- 从「影音 → 唱片室 → 音源 → 洛雪音源 → 导入歌单」选择 .lxmc。歌单记录歌曲身份和封面，按需解析音频。已启用的洛雪脚本优先，仍支持自定义插件、Navidrome 和本地歌曲。重复导入同名且曲序相同的歌单时补充缺失的封面地址。Android 端不再读取旧的塞壬在线曲库及索引缓存，不清除用户文件。
- 使用公开音源时，跨平台匹配会向网易云查询歌名，按曲名、歌手和时长匹配，再向 oiapi.net 查询候选编号。原有的 GD 音源用作备用。播放地址限用 HTTPS 和既有音乐域名范围。可用性依赖外部服务和曲目权限。播放时长为 61 秒以内且比原曲短至少 15 秒时，详情标为试听。该判断依据实际时长，不代表许可证状态。
- 选中的唱片使用完整网格，唱片标签随封面切换，滑动中延后解码，其他盒体以实例绘制。四个栏目共享导航尺寸和明暗设置，安卓场景、控件、背景使用同一主题。下文的预热和耗时记录仅适用于对应的历史版本。
- vivo V2366GA 实测 100 首的歌单导入与重导、按曲目切换盘面、进出歌单后恢复选中项、深浅切换和播放暂停。799863 验证第一首在线播放及歌词，799864 验证第三首只提供 30 秒试听。未逐首验证播放。新版系统日志未给出可复核的冷启动计时，不能沿用旧版数字。
- 35 项 Flutter 测试和 6 项 Node 测试通过。浏览器核对四套主题的昼夜状态和 320、360、390、430 像素下各栏目导航布局。真机截图来自部室主题。

## 799861 直接绘制唱片场景

- 点击影音时，`RhineActivity` 把 `RecordSurface` 加入原生面板。首页不启动播放器或 GL 场景。离开面板就暂停渲染。返回时复用播放器，GL 上下文失效时重建 GPU 资源。
- `native/record/record.cpp` 和 `shaders.h` 负责绘制。构建阶段从固定上游的 Android GLB 导出外壳网格与完整组装件，沿用烘焙图集和 24 层光场，按上游 DiscGeometry 的半径构造 192 段银边、印刷环和轮毂。远处的唱片盒仅实例化四组可见网格。首次打开详情再上传完整模型。
- `record-gl.dart.inc` 将手势、连续行位置、播放状态和封面通过 FFI 交给 `librecord.so`。点击用同一相机投射到当前列的盒体，点选与拖动都按列表的可信行提交。播放时盘面独立转动，标签固定。曲库、歌词、浮岛、检索和播放控制继续使用原播放器及 Android 桥接。Qt 的原生库和场景已从预览包移除，部分上游 Dart 类型和 Java 注册代码仍沿用旧命名。
- 宿主在创建播放控件前同步写入主题。GL 首帧直接选择昼夜材质，Flutter 首次构建前读取同一主题。选择其他主题时仍使用原来的偏好同步。无需等待曲库网络请求才开始渲染。
- 移植保留了原有模型与构图。实体表面、印刷、雾效和惯性采用新的简化算法，视觉和动作仍有差异。录入实际体验时请分别记录阵列首帧、控件可交互和曲库载入时间。

- Rhine 源码和构建包固定到 `45cd22a14000e791533b07f04ee3ddcf6a9f6ce2`。来源见[源码](https://github.com/Rhine-Music-Database/Rhine-Music-Database-Flutter/tree/45cd22a14000e791533b07f04ee3ddcf6a9f6ce2)和[构建记录](https://github.com/Rhine-Music-Database/Rhine-Music-Database-Flutter/actions/runs/46665100902)。
- 预览签名保存在 `app/signing/rhine-preview`，用于更新同一个预览安装。上游许可和来源说明位于 `app/licenses/rhine`。

构建需要 Flutter 3.47.8、Apktool 3.0.3、Python 3.11+、NumPy 2.5.3、PowerShell、Node、JDK 21、Android NDK 28.2.13676358、Android SDK 36 和 Build Tools 35.0.0。将官方 CI 归档放在 `inputs/rhine-android/rhine-45cd22a-android.zip`，Rhine 源码使用上面固定提交的构建副本。在仓库根目录运行以下命令。

```powershell
./app/build-rhine.ps1 -RhineSource <上游源码副本> -Flutter <flutter.bat> `
  -Artifact ./inputs/rhine-android/rhine-45cd22a-android.zip -Apktool <apktool_3.0.3.jar> `
  -Sdk <Android SDK> -Work <当前会话构建目录>
```

输出为 `outputs/Kotobloom-Rhine-Native-preview.apk`。

## 799861 真机验证

vivo V2366GA，深色部室主题，保留 944 首曲库缓存。覆盖安装后已核对系统版本号。发布前试用包保存在 `outputs/Kotobloom-Rhine-Native-799861.apk`，SHA-256 为 `0DF46BB28E714B5E37D9B3830F053B525C761914406490FBFA9C9D9AF14DE24E`。截图在 `outputs/799861-device/`。

- 每轮停止进程，等 `am start -S -W` 返回约 0.75 秒后点影音。取 `RecordGL Enter` 到 SurfaceFlinger 记录的唱片 Surface 首帧实际显示时间。三轮分别为 107.3、107.1、108.1 ms，三次首次绘制均为深色。此测量不含点击分发，也不代表全部封面、曲库和控件就绪。旧版 Qt 的首帧回调记录见下文，测量终点不同。
- 另一次冷启动在影音点击命令完成后等待 0.30 秒，再点音乐检索，成功显示搜索页和键盘。首页进程 PSS 抽样为 159787 KiB，旧版 799857 预热后为 514403 KiB。
- 直接点唱片从第 1 首切到第 7 首，未触发播放。另一次从第 1 首拖到第 12 首，打开详情，退出再切走并返回影音，仍选中第 12 首，重新上屏用时 52.6 ms。一次拖动及回弹采样共 64 个帧间隔，59 个为 16.6 ms，5 个为 33.3 ms。未验证所有主题、无缓存联网及其他设备。
- 799861 的 Flutter 测试通过 66 项。重构期间 Node 的影音导航、歌词和主题三组测试通过。实际播放时转盘、暂停、歌词和切歌联动在 799859 上验证。799861 修改了 Flutter 触控区域，包中其余 9 个原生库与 799859 相同。已校验 APK 的 ZIP 完整性、场景资源与渲染库，并确认没有打入 Qt 原生库。

## 799847 液态玻璃

修复了默认导航折射强度被覆盖为零、底栏重复覆盖背景、选区在 WebGL 启动后被隐藏的问题。浏览器合成器负责页面背景的折射和柔焦，WebGL 负责边缘反光与触点追光。「玻璃与透明度」中的「轻」和「适中」采用不同的折射强度和底色，保留系统减少透明度和不透明模式。Rhine 的播放器和原生浮岛沿用上一版。

用 `node app/scripts/test.cjs navigation-glass.test.cjs clear-glass-optics.test.cjs glass-touch.test.cjs` 验证。导航测试对比默认设置与强度为零的截图，还检查了上下导航、查词按钮、滑块和首页练习卡接入的滤镜。浏览器对比图 `outputs/Kotobloom-799847-glass.png` 的最后一行展示拖动状态。

## 799846 学习页面

本版延续 799845 的首页和播放器，调整资料库、词库、练习与精读、查词、拼写、对话和小说阅读。手机上「继续上次」有多条时可以横滑。阅读时章节标题只显示一次，有标题时在页码旁显示进度。日文短词末尾的标点与短词保持在同一行，查词仍使用原有分词索引。

本次打包复用了 799845 的 Flutter 编译结果，37 个原生库逐个比对一致。可通过上面的脚本从固定版本重建。自动回归包含 `node app/scripts/test.cjs mobile-study-layout.test.cjs library-navigation.test.cjs practice-packs.test.cjs book-reader.test.cjs lookup-ui.test.cjs`。对比图在 `outputs/799846-preview/`，使用浏览器 360 × 765 视口、放学闲聊深色主题和示例数据。

## 799845 手机布局

这一版复用 799844 的 Flutter 和 Qt 库。学习首页将书架入口放在日期标题旁，将打卡和周图并排，并保留可自定义的磁带封面。单本书架放大书封，至多两本书时显示已有的作者推荐。饮食页将摄入和记录操作提前。游戏空库与外观设置沿用既有入口。饮食与游戏页隐藏学习语言切换，需切回学习页选择语言。

用 `node app/scripts/test.cjs mobile-study-layout.test.cjs tape-theme.test.cjs study-log.test.cjs game-sections.test.cjs fitness-locale.test.cjs ux-bridge.test.cjs` 复核布局。浏览器测试使用示例数据。真机另需确认长标题、系统字体缩放和手势导航边距。

## 历史构建记录（799857 及更早版本）

以下 Qt 构建步骤仅适用于旧版本。799861 的构建脚本已移除 `-QtLibrary`，请使用本文开头的构建命令。

应用始终只启动一个 Rhine 播放器。默认预览包使用固定归档中的 Qt 库。Flutter 在新安装上默认启用播放详情的 20 秒旋转，保留已关闭的偏好。可在「塞壬曲库」中切换唱片旋转。799855 已移除独立的装配查看器，详情页的唱片仍使用所选曲目的封面。切到其他板块后，浮岛长按切换紧凑、胶囊和展开，点歌名或徽章返回。控制命令随原有的两秒轮询发送。

如需变更唱片盒几何、铰链或原生旋转，需要用固定提交 45cd22a 重编 Qt。现有原生库仍包含上游装配代码，嵌入版不再提供进入该功能的路径。

### 重编 Qt 库

使用与上游 .github/workflows/flutter.yaml 一致的 Linux 构建环境，包含宿主 Qt 6.12.0、Android SDK 36、NDK 30.0.16248370 和 28.2.13676358、JDK 21、javac 27、Node 26、Flutter 3.47.8、CMake 与 Ninja。以 KOTOBLOOM 指向本项目的绝对目录，在专用构建目录执行以下命令。按上游脚本配置 RHINE_HOST_QT、ANDROID_NDK_ROOT 和 RHINE_JAVAC_HOME。

~~~bash
git clone https://github.com/Rhine-Music-Database/Rhine-Music-Database-Flutter.git rhine
cd rhine
git checkout --detach 45cd22a14000e791533b07f04ee3ddcf6a9f6ce2
git submodule update --init --depth 1 third_party/qt/{qtbase,qtdeclarative,qtmultimedia,qtsvg,qtshadertools} third_party/media-kit
git apply --check "$KOTOBLOOM/app/resources/rhine/qt-scene.patch"
git apply "$KOTOBLOOM/app/resources/rhine/qt-scene.patch"
npm ci --ignore-scripts --no-audit --no-fund
npm run build:qt:android
npm run build:flutter:android
unzip -p build/app/outputs/flutter-apk/app-arm64-v8a-release.apk lib/arm64-v8a/libRhineMusicDatabase_arm64-v8a.so > libRhineMusicDatabase_arm64-v8a.so
~~~

将所得 .so 放在 Kotobloom 的 inputs/rhine-android/ 下，为本文开头的 PowerShell 命令追加以下参数。

~~~powershell
-QtLibrary ./inputs/rhine-android/libRhineMusicDatabase_arm64-v8a.so
~~~

原始 ZIP 和签名均保持不变。打包脚本校验原始归档、原库哈希及新库的 arm64 ELF 头与主题色，在生成 APK 时替换唯一的 Qt 场景库。新库必须来自可信的同版本构建，头部检查无法证明 ABI 兼容。签名已存在于另一份本地检出时可通过 -SigningDirectory 指向其 app/signing/rhine-preview，切勿提交密钥。Android SDK 优先使用 platforms/android-36，缺失时使用 android-36.1。预览最低版本仍为 API 28，API 33 起启用 AGSL，其余受支持版本使用半透明胶囊。

### 验收范围

本次 Windows 构建使用固定归档。Qt 源码补丁完成应用检查和上游工程结构检查，未在 Linux 交叉编译。自动测试涵盖旋转偏好、档案滚动、英文标题、浮岛显隐和返回路由。浏览器中的 Android 接口为模拟对象，799848 在 CanvasKit 上用测试色带验证了着色器编译和两种形变状态的绘制。真机需复核播放中切页、浮岛控播、暗色可读性和手势导航栏间距。重编 Qt 后另验六层铰链、组装和停转。

### 799848 液态玻璃

以岛仔 cayww.liquid-glass 1.0.2 的本地配置为视觉参考。折射 55、色散 8、内部模糊 1.5、折射带宽 87、白边宽度 1.5 均为逻辑像素，白边不透明度 0.90，形变增益 1.00。应用只采样自身页面，无需桌面插件或录屏权限。

- 默认「轻」模式的导航与首页主卡用缓存位移图分通道采样，色散用固定角权重近似。小控件降低强度，滑块用单次位移，跟随拖动伸缩。减少透明度和中等效果仍按原设置处理。
- Android 13 起的原生播放浮条按密度换算采样距离，短边限制最大位移，背景过亮时加深底色。沿用滚动结束后更新底图的策略。
- 设置中的玻璃预览提供独立的 WebGL2 测试网格，滑杆只作用于该页。验收时在首页滑动，让彩色内容经过底栏，核对文字稳定、边缘折射和按压回弹。播放浮条还需要实际播放后在真机切页检查。

### 799850 场景主题与玻璃

设置 → 界面外观 → 动漫主题。四个原有主题 ID 和自定义封面存储保持兼容。耳机试听室、部室练习本、放学闲聊、原有配色分别对应录音棚、吉他教室、黄昏站台和海边列车。场景图为本次新生成的插画，使用 FFmpeg 9 的 libwebp 以质量 86 编码，位于 app/assets/media/scene-*.webp，可直接离线打包。参考了 Future Beats 的分层构图和配色，未打包 CodeDrobe 的图片和代码。

页面背景取图左侧，学习卡右侧保留清晰主体。顶部与底部导航、搜索和原生播放浮条使用当前主题的高光色。阅读页、Rhine 唱片场景维持自己的背景。玻璃关闭时保留插画和实色控件。

回归检查包括 tape-theme.test.cjs、cover-art.test.cjs 和 navigation-glass.test.cjs。clear-glass-optics.test.cjs 用软件光栅化执行精确像素比较，WebGL2 测试独立运行。


### 799853 竖屏唱片室

唱片室顶部沿用所选场景的插画和导航折射。档案页从画面上下边缘渐变至主题底色，保留 Qt 原生阵列和手势。竖屏手机按屏幕方向保持档案布局，输入法收起导航栏时把可用高度交还搜索列表。沿用 799850 的 arm64 场景库，重建时用 `-QtLibrary` 指定该版本 APK 的 `lib/arm64-v8a/libRhineMusicDatabase_arm64-v8a.so`，SHA-256 为 `06c082e0b137472db75d9b8620f9a03dea1be291d1ec9d7c6f3c3fda919a6067`。仅使用默认上游库会缺少之前的唱片开合与旋转调整。

嵌入模式直接启动 BasicApp，字形和字体并行准备。首次请求允许复用应用缓存目录内 6 小时以内、最多 4 MiB 的公开曲目和专辑索引。主动重试仍走网络，播放详情和歌词不加入该缓存。目录首次加载仍依赖网络。

曲库控件完成一帧绘制后，通过现有的本机音乐桥通知宿主。宿主提前撤掉遮挡层，Qt 首帧到达后再淡入阵列。桥接等待限时 4 秒，宿主保留原有的首帧失败回退。日志标签 KotobloomRhine 分别记录控件和 Qt 首帧耗时，起点为宿主收到面板位置。

回归测试在已应用覆盖的 Rhine 构建副本运行 `flutter test --no-pub --concurrency=1 test/basic/kotobloom_cache_test.dart test/basic/kotobloom_archive_sync_test.dart test/basic/siren_repository_test.dart`。仓库内运行 `node app/scripts/test.cjs navigation-glass.test.cjs rhine-navigation.test.cjs tape-theme.test.cjs glass-touch.test.cjs record-lyrics.test.cjs glass-ui.test.cjs`。

### 799855 唱片手势与首次进入

沿用 799853 的 Qt 场景库和 3D 模型。上游 `Assets/android-3d/archive-cassette.glb` 有 17 个网格，`archive-assembly.glb` 有 22 个网格。生成的顶点、索引与材质数据由 `Qt/src/RhiScene.cpp` 读取。详情页不再注册查看器按钮、唱片点击区、打开命令或查看器计时器。源文件中的独立查看器仍归上游所有，覆盖脚本只修改嵌入版的调用路径。

Qt 手势仍保留小数位置和惯性。手机竖屏根列表只在显示行改变时通知 Flutter，提交仍走原有吸附逻辑。目录、横屏及其他列表保留原有连续位置。竖屏 3D 像素预算从 1,440,000 调为 1,090,000，V2366GA 上实际下发的缩放值由 103 变为 90。可能略微软化模型轮廓，不降低文字分辨率。安卓直接读取未压缩的嵌入字体，首次进入等待 Qt 时通过已有的本机音乐桥使用应用内主题图，首帧后淡出，减少动画模式跳过插画。

在固定版本的 Rhine 构建副本执行 `flutter test --no-pub --concurrency=1 test/basic/kotobloom_detail_test.dart test/basic/kotobloom_scroll_test.dart test/basic/kotobloom_archive_sync_test.dart test/basic/kotobloom_cache_test.dart test/basic/siren_repository_test.dart test/basic/library_scroll_sync_141_test.dart test/basic/portrait_detail_control_test.dart`。

设备测试使用相同深色部室主题和 620 毫秒斜向滑动，每轮从 SurfaceFlinger 的应用主窗口取本轮新增呈现时间，统计相邻间隔。每版共 9 次，前 6 次在唱片阵列，后 3 次在退出详情后。799854 有 29/734 个间隔超过 25 毫秒，799855 有 12/773 个。两版最慢间隔都为 49.9 毫秒。测试包含系统合成，滑动落点和后台负载会变化，不能从中推断独立 Qt 帧率。更早的 799853 仅测了 3 次，4/241 个间隔超过 25 毫秒，不能确认相对这个版本有明显提升。

### 799857 首次点影音

首页 WebView 完成首次可见绘制后，RhineActivity 在首页后方创建一个无法获取输入焦点的播放器窗口。低内存设备、系统提示内存不足或可用内存距离系统阈值不足 512 MiB 时，仍按点击启动。收到真实 Qt 输出帧后暂停隐藏窗口。深色模式先留出 1.25 秒完成 ThemeWave 过渡，用户点击会立即取消暂停计划。首次点击复用已创建的播放器，即使预热尚未完成也不创建第二个实例。

Flutter 通过原有回环音乐桥的 room-open 请求等待用户首次进入，再启动曲库控制器。room-controls 和 Qt 首帧独立通知宿主，后者仍有 12 秒超时回退。Qt 场景库沿用 799855，构建时通过 `-QtLibrary` 传入上文所列 SHA-256 对应的库。新版 APK 的 37 个原生库中，只有 Flutter 的 libapp.so 与 799855 不同。

V2366GA 深色部室主题，保留本地数据和 944 首曲库缓存。每轮停止进程后冷启动，等待 Android 启动命令返回，再按下列时间点点击影音。日志用 KotobloomRhine 标签，计时起点为 Android 宿主收到面板位置，控件就绪指 Flutter 首次绘制回调到达宿主，均不含触摸分发或后续淡入动画。

| 版本和操作 | 控件就绪 | Qt 输出首帧 |
| --- | --- | --- |
| 799855 首页约 4 秒 | 461 ms | 点击后 1995 ms |
| 799857 首页约 4 秒 | 55 ms | 点击前已就绪，预热耗时 2029 ms |
| 799857 首页约 0.75 秒，两轮 | 40、49 ms | 点击后 1618、1550 ms |
| 799857 刚覆盖安装，预热完再点 | 266 ms | 点击前已就绪 |

快速点入后约 0.3 秒再点音乐检索，能打开检索页与键盘。另测阵列从第 1 首滑至第 8 首、打开唱片详情、返回、切换板块后保留位置。未测试无缓存首次联网和实际音频播放。首页进程 PSS 从 151560 KiB 增至 514403 KiB，约多 354 MiB。预热把渲染成本提前，未消除 Qt 冷启动耗时。自动化验证覆盖 68 项 Flutter 用例和影音导航、歌词、主题三组 Node 测试。
