---
name: 放課後テープ
description: 带动漫主题与玻璃导航的英日学习空间
colors:
  primary: "#007969"
  background: "#f5f5f7"
  paper: "#ffffffd9"
  field: "#f0f0f4"
  accent-soft: "#e0f2ed"
  success: "#267347"
  error: "#ac3042"
  ink: "#1d1d1f"
  muted: "#66666c"
  divider: "#e5e5e9"
  glass: "#ffffff48"
  dark-background: "#08090b"
  dark-paper: "#11181ed9"
  dark-surface: "#14191ddd"
  dark-button-ink: "#062a23"
  dark-tool: "#161a2199"
  light-tool: "#ffffff80"
  lens-bg: "#ffffff38"
  lens-edge: "#ffffffb3"
  lens-shadow: "#1b283626"
  dark-lens-bg: "#ffffff10"
  dark-lens-edge: "#ffffff69"
  dark-lens-shadow: "#00000040"
  dark-field: "#20282d"
  dark-ink: "#e8ecef"
  dark-muted: "#a9b8bf"
  dark-divider: "#ffffff20"
  dark-accent: "#71efcf"
  dark-accent-soft: "#173e38"
  dark-button: "#71efcf"
  dark-success: "#91e6b2"
  dark-error: "#ffa6b4"
  panel: "#ffffff"
  panel-raised: "#ffffff"
  danger-soft: "#fce9ed"
  chunk-a: "#007969"
  chunk-b: "#53747d"
  dark-panel: "#11181e"
  dark-panel-raised: "#1b252c"
  dark-danger-soft: "#462832"
  dark-chunk-a: "#71efcf"
  dark-chunk-b: "#aecbd8"
typography:
  welcome:
    fontSize: "38px"
    fontWeight: 600
    lineHeight: 1.18
    letterSpacing: "-0.03em"
  page-title:
    fontSize: "28px"
    letterSpacing: "-0.03em"
  action-title:
    fontSize: "36px"
    fontWeight: 550
  section:
    fontSize: "19px"
    fontWeight: 650
  caption:
    fontSize: "12px"
    lineHeight: 1.65
  translation-prompt:
    fontSize: "30px"
    fontWeight: 550
    lineHeight: 1.65
    letterSpacing: "-0.02em"
  word-input:
    fontSize: "clamp(23px, 2.7vw, 32px)"
    lineHeight: 1.45
rounded:
  surface: "24px"
  input: "12px"
  choice-trigger: "14px"
  stage: "20px"
  button: "999px"
  choice-sheet: "22px"
  navigation: "32px"
spacing:
  small: "12px"
  medium: "20px"
  large: "28px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "#ffffff"
    rounded: "{rounded.button}"
    padding: "14px 24px"
  button-secondary:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.primary}"
    rounded: "{rounded.button}"
  button-primary-dark:
    backgroundColor: "{colors.dark-button}"
    textColor: "{colors.dark-button-ink}"
    rounded: "{rounded.button}"
    padding: "14px 24px"
  input:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    rounded: "{rounded.input}"
  choice-trigger:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    rounded: "{rounded.choice-trigger}"
  choice-sheet:
    backgroundColor: "{colors.panel-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.choice-sheet}"
  card:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.stage}"
  study-panel:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
  reader-toolbar:
    backgroundColor: "{colors.light-tool}"
    textColor: "{colors.ink}"
    rounded: "{rounded.surface}"
    padding: "12px 16px"
---
## 历史视觉参考 · 0.8.8

以用户提供的 Apple 截图为准：底部玻璃胶囊配独立搜索圆钮、蓝紫透色背景、细边缘高光与轻按钮。首页直接预览并进入真实逐词练习；练习页去掉包围输入区的大面板。保留资料、学习数据和手绘伙伴；以下旧版参考不再约束新外观。当前应用从 `app/assets/cassette.css` 进入样式层，包含 `mineradio.css`、`prism-redesign.css` 和应用令牌。


# Design System: 言芽 Kotobloom

## Overview

**Creative North Star: "安静的学习空间"**

以炭黑背景、薄雾阅读舞台和薄荷色行动建立个人学习空间。长时间学习时题干与正文保持稳定；浮动工具与轻微透视的内容书架形成层次，手绘伙伴继续陪伴学习。浅色主题以灰白底与深青绿行动色保留同一层级。

0.8.4按用户指定的 Mineradio 公开界面参考更新视觉系统，独立编写学习界面，不移植播放器代码、标志或素材。既有学习布局、逐词练习、数据与手绘角色保留；历史 Apple 参考层继续提供部分基础交互，不再决定当前配色与按钮外形。方向与验收边界见 .impeccable/mineradio-brief.md。

0.8.5把同一语义配色延伸到资料库各类别、筛选、详情、复习反馈、精读拆句/讲解/跟读以及工作和培训页面，补齐固定阅读工具条的布局与正文预留；这些是既有方向内的共享组件更新。

0.8.6依据用户2026-11-14提供的苹果截图调整工具材质：背景透色、细高光边和可拖动的玻璃滑块。保留 Mineradio 的布局、青绿行动色与真实学习内容；导航选中态改为透明镜片，不再是实色薄荷色块。截图是这次材质参考，不代表原生Apple光学效果或性能保证。

0.8.7（versionCode 26）在现有玻璃界面内调整句子练习：默认120句日常短句，原48句长句精读可选；独立词格、外置标点、实时参考匹配与核对后讲解形成同一学习过程。功能参考句乐部官方设置说明；模糊截图不足以确认软件身份。

本轮验收由主实现代理报告：句子练习32组宽度/主题/内容/核对状态通过，核心与交互回归通过，包含输入值的合成对比度检查32组通过；6张浏览器预览经查看，独立完成评审未发现阻断。APK构建及v2/v3签名验证通过，aapt2确认0.8.7/code26。详细覆盖见.impeccable/mineradio-brief.md。此为浏览器与构建证据，不是完整无障碍认证；ADB无设备，未安装平板，实际IME、语音/API与帧率/能耗仍未验收。

**Key Characteristics:**

- 稳定阅读舞台与透明工具层分开。
- 主行动明确，场景入口轻量。
- 首页背景点群缓慢旋转，操作与输入时暂停。
- 保留手绘角色与持续可达的查词。
- 明暗主题共用组件层次；逐词下划线直接承载翻译输入。
- 120句日常短句默认启用，48句长句精读可选；一词一线、外置标点与实时参考匹配。

## Colors

### Primary

薄荷色用于深色主题的行动、选中与焦点，实色主按钮配深色文字；浅色主题采用深青绿行动色与白色主按钮文字。语义成功与错误色保留，核对结果同时提供文字说明与参考词。

### Neutral

炭黑背景承载略亮的半透明舞台、工具面与字段面；主文字和辅助文字使用不同明度。浅色主题沿用灰白背景，不把深色配色机械反相。

共享学习内容使用实色 panel 承载长文、目录、拆句讲解、跟读和培训说明，panel-raised 承载对话气泡、弹窗、消息提示与全局播放器；精读播放器在普通透明模式改为工具玻璃，降低透明度时回到抬升实色面。与半透明主舞台区分，长内容保持稳定可读。危险操作和错误选项使用 danger-soft 搭配错误文字；复习的“未记住”反馈沿用同一组合。拆句下划线交替使用 chunk-a/chunk-b，并保留分句编号与讲解，不只依赖颜色传达结构。

**The Shared Study Palette Rule.** 类别筛选、选中标签与已收藏状态共用行动色；正文、辅助说明、边界和错误反馈分别使用同一套语义色，不随进入资料库、精读、工作或培训而回到旧主题配色。

显示主题提供浅色、深色和跟随系统三种选择，与玻璃/清晰实色偏好独立保存。首次迁移到 Mineradio 视觉版本时切换到深色并记录 visualStyle 标记；后续启动保留用户选择，不重复覆盖主题。读取记录失败时不执行迁移写入。

工具底色分别使用 light-tool/dark-tool，滑块使用 lens-bg/dark-lens-bg，细边和软投影分别来自 lens-edge、lens-shadow 及暗色对应值。一般主舞台透明度约85%，长正文和讲解仍使用实色 panel，以免透色影响阅读。玻璃上默认和选中导航文字都使用主文字色，选中通过镜片的位置与细高光表达。

**The Theme Pairing Rule.** 切换主题时成对替换文字与承载面，不能只把文字变浅。跟随系统响应系统配色变化，原生系统栏文字与WebView背景同步。

**The Clear Action Rule.** 首页当前建议学习步骤独占强实色，其他入口降低视觉权重。

## Typography

沿用设备字体栈 system-ui、-apple-system、Segoe UI、Noto Sans、sans-serif。这是现有Android WebView多语适配方案，不是定制展示字体。

欢迎标题宽屏38px、手机30px；主学习任务沿用既有层级。标题600字重，辅文13–15px。字体随系统缩放，不固定锁死。

句子翻译题干使用550字重、1.65行高的30px正文标题，599px及以下改为24px；英文词格与外置标点使用clamp(23px, 2.7vw, 32px)、1.45行高，提示与匹配说明13px。词格宽度按参考词长度加0.8ch、限制在3–18ch内。核对后的参考原句22px、手机20px，拆句20px，已有说明15px；回忆模式在提示或核对前隐藏原句。

## Layout

页面最大宽度1184px；宽屏首页学习与工作以既有双栏组织，间距24px；600–899px学习区占整行、工作区再分两列；手机按学习、工作、探索顺序。

1000px起导航转为左侧76px工具轨道，其下使用底部胶囊导航。顶部查词持续可达，安全区由原生系统栏与WebView协调。交互目标至少48 CSS px。

打字练习主区最大1000px，设置表单最大720px；宽屏题面内边距40px、手机24px。句子舞台居中，最小高度420px；词格自然换行并顶部对齐，行列间距22px/10px，手机20px/8px。输入格最小高度52px，标点独立显示在对应词格外；核对后讲解左对齐、最大72ch宽，以细分隔线与题面区分。选择面板最大480px宽、75dvh高；手机距底部16px，长选项列表可滚动。

精读播放器主行采用“可伸缩主动作 / 48px停止列 / 84px速度列”的网格，间隔8px，状态说明独占下一行且为空时隐藏；速度选择器不占满正文宽度。下一行是上一条、学习完成、下一条导航。工具条高度由 ResizeObserver 读取并向上取整写入 --reader-player-height，正文底部预留实际高度加48px和安全区；未测得高度时使用180px回退值，工具条移除时清理该值。阅读页停用首页的顶部渐隐遮罩，避免遮挡返回入口。原生键盘展开时收起浮动播放器，让跟读输入区可见；关闭键盘后恢复播放器，并重新测量底部预留。

## Elevation & Depth

主舞台使用约85%透明度的稳定底色与内侧柔和亮边；大阅读正文和讲解保持实色，不使用位移滤镜。顶部工具底层采用SVG位移强度12，再叠加3px模糊与1.35饱和度；不走SVG的WebKit回退为10px模糊。导航底层为12px模糊与1.4饱和度，选中镜片为SVG位移强度12与1.25饱和度，回退模糊2px。阴影有偏移，边缘高光在0.6–0.8px量级，不用厚白框模拟玻璃。选择面板沿用柔和投影与4px背景模糊；内容入口轻微书架透视在手机保持平面。

精读播放器改为24px圆角工具玻璃，使用12px模糊、1.4饱和度及细高光，不叠加旧的玻璃伪元素。消息提示、全局播放器和弹窗继续采用抬升实色面。降低透明度时精读播放器、导航和滑块回到实色语义面，关闭背景模糊（导航、顶部工具底层与滑块底层均不保留backdrop-filter）；不支持backdrop-filter时导航和精读播放器也使用抬升实色面。

旧摄影停用，历史资产和许可保留用于回溯；径向环境层以24%透明度静态呈现，为工具玻璃提供少量背景透色，不恢复环境漂移动画。降低透明度时隐藏该环境层。背景由120个确定性分布的点组成轻量canvas体积，正文与触控区域不随点群运动。点群只在首页、页面可见且没有输入、交互或降低透明度偏好时持续绘制；减少动态效果时隐藏。设备像素比最多1.5，绘制间隔大于45ms才推进相位，不作实际帧率或能耗承诺。

SVG位移图按表面尺寸生成并复用，缓存至多16组；滑块弹簧只在拖动或目标位置变化时计算，归位后停止请求动画帧。减少动态效果或降低透明度时直接归位并停用弹簧伸缩；这些实现边界不等于设备帧率或能耗验收。

**The Stable Reading Rule.** 正文不随环境移动；操作、输入、阅读、页面隐藏时暂停装饰；减少动态效果时停用动画。

## Shapes

主次按钮与链接采用胶囊轮廓；选择触发器和图标按钮14px圆角，普通字段沿用12px圆角，选择面板22px圆角。通用阅读舞台20px圆角，首页主舞台与翻译舞台24px，导航32px。英文词格是无填充、无圆角的2px下划线。日常场景用轻分隔线组织，避免为所有内容加一圈白描边。

## Components

主按钮在深色主题为薄荷底深色字、浅色主题为青绿底白字，650字重、14px/24px内边距，最低52px高度；次按钮使用主题行动色承载面，轻按钮使用透明底。其他交互控件最低50px高度。保留按压反馈，主题焦点环使用2px行动色轮廓。翻译核对按钮最大360px宽并居中，不在平板上铺满整个舞台。

选择控件共用有标题的选择面板，以勾选与选中底色显示当前值。关闭、点击面板外部、Escape或系统返回可收起；关闭后焦点回到原触发器，设置重绘时定位替换后的触发器。禁用选项保持不可选。

资料库的词汇、长句、语法与情景类别入口，查词筛选和标签采用统一的默认辅助色与选中行动色。空内容区使用稳定面与说明文字；工作对话、培训列表和练习的边界使用同一分隔线。复习评分按钮保留至少56px高度，“未记住”显示危险承载面与错误色；其他评分保持可读的行动色承载面。

精读正文、拆句与讲解采用共享主文字/辅助文字，跟读和翻译块用稳定学习面。播放器与内容区独立：主动作可换行，停止和速度保留紧凑列，较长播放状态可独占整行。此处记录布局与状态规则，不代表真实语音、API或完整原生播放链路已验收。

句子练习默认从中文题干回忆目标表达，默认内容为120句日常短句，可切换原48句长句精读。英文按参考表达的空白分词，一词一条下划线；常见首尾引号、括号及句读标点在输入格外显示，不占词格。词内撇号与连字符保留。日语继续使用整段输入。

**The Reference Matching Rule.** 输入中完整匹配的词使用成功色，空词格或正确前缀保持中性，非前缀使用错误色；同步提供文字匹配数量、无障碍标签与aria-invalid。提交前仅更新输入和参考匹配状态，核对后才记录成绩；未完成前缀在核对后算作不匹配。匹配忽略大小写、规范化引号与常见外部标点；这是参考表达核对，不是语义翻译评分，其他合理译法不被承诺自动接受。

空格从有内容的词格跳到下一格，空词格退格返回上一格；左右箭头到达文本边界时跨格。输入法组合期间不处理换格和提交键，组合结束再同步。整句粘贴按词分配，超过剩余词格数量时提示并拒绝该次分配，不静默截断。提示使用与错题记录保留，查看提示后的正确答案仍按辅助练习处理。

核对后显示完整参考原句、未匹配词的参考词，以及内容本身已有的enParts拆句和enNote或日常note说明。音标仅展示现有英语词库中完全匹配词形的reading，缺项不生成；不自动推断词性、语法或变形音标。说明区域独立于实时参考匹配，不把已有日常语境说明改称自动英语语法解析。

学习区提供一个建议动作、复习与长句入口。工作入口保留Hiyori原资产contain构图，图片不拦截触摸。查词返回恢复进入前位置。弹窗外部点击可关闭。

导航使用透明镜片选中态，横向/纵向都可拖动并在松手后选择最近入口；拖动可中断，静止后停止动画计算。点群只是首页背景，不承担学习信息或交互，不阻挡触摸。

## Do's and Don'ts

- Do 保持正文清晰、查询入口稳定。
- Do 用材质差异与间距组织层次。
- Do 保留减少动态效果与清晰实色偏好。
- Don't 重新铺满花照或巨型曲线。
- Don't 用厚白边替代玻璃材质。
- Don't 使用AI生成图片；保留既有手绘角色资产。
- Don't 把浏览器像素测试称为Android帧率、能耗、Apple原生光学效果或原播放器一致性验收。


当前参考来源：[Mineradio-paused](https://github.com/XxHuberrr/Mineradio-paused)，公开的 public/css/index.css 与 public/index.html，2026-11-08查看。借鉴炭黑/薄荷配色、透明工具层、浮动控件与空间层次；言芽实现独立编写，未复制上游源码、标志或素材，也不宣称与原播放器完全一致。

2026-11-14材质参考为用户提供的苹果截图，细高光与透色由言芽现有CSS/SVG实现，不复制苹果资源或字体。

0.8.7功能参考：[句乐部偏好设置](https://julebu.co/docs/guide-settings)说明了随单词长度变化的输入框、答案显示位置与切分粒度，与用户截图的逐词练习方向吻合；不能凭模糊标志确认截图来自该软件。言芽按现有数据与交互独立实现，不声称复制其全部功能。

历史参考保留追溯：[VoltAgent/awesome-design-md Apple分析](https://github.com/VoltAgent/awesome-design-md/tree/fcc70284932276d085f01ef9f83edde90b1258cb/design-md/apple)，commit fcc70284932276d085f01ef9f83edde90b1258cb。这是第三方网站分析，不是Apple官方规范。当前最终视觉覆盖层为 app/assets/mineradio.css，点群逻辑为 mineradio.js；controls.css、apple.css与glass.css继续承担既有结构、安全区及交互基础。


0.8.2交互规则（2026-11-08）：主导航内容180ms淡入与6px轻移；详情240ms横移14px，系统返回反向；切换直接更新功能状态，动画可中断，结束移除。按钮按下90ms缩至97.5%，松手220ms回弹；移动超过10px/指针取消清除按压，不接管原生滚动。导航胶囊与搜索形变继续使用原实现。减少动态效果关闭这些动画。

链接按钮保留浅色底与无下划线的独立轮廓，按主题匹配文字和底色；summary有明确浅色按钮区域。按钮受信任点击请求一次系统CONTEXT_CLICK触感，80ms节流，遵循系统触觉偏好；未承诺与iPhone的Taptic Engine相同。

按钮基础最低高度50px，确保97.5%按压缩放期间可见高度仍超过48px；继续阅读使用独立浅色按钮面。

## 主题与首页

- 初音未来参考本机 Codex 的 Future Beats 青紫配色与粉色标记，封面使用电子录音电平图。
- 轻音少女以茶杯、茶碟和吉他拨片为封面，入口落到放学后日语材料。幸运星以蓝白漫画格和星贴为封面，入口落到日常对话。
- 首页先呈现今日进度、当前练习与主题入口，个人阅读和培训在下方。横屏将练习工具和听力资料并列，窄屏依序排列。玻璃集中在常驻操作面，封面内部可自选本机图片。

## v0.14.9 界面优化

共享色彩、间距和主题值置于 `app/assets/tokens.css`，由 `cassette.css` 按 CSS 层导入。设置页玻璃预览仅在打开时加载。在可控网格上采样并折射背景，文字由独立的 HTML 层绘制。WebGL2 或位移滤镜不可用时回退到平台支持的层级。减少透明度的系统偏好下使用实色。
