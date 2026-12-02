# Kotobloom 逐项优化记录

开发分支为 `codex/kotobloom-full-optimization`。当前为 0.14.9 QA 抽查版本。阶段状态按实际交付填写，完整验收以需求中各阶段门禁为准。

| 阶段 | 实施和验证 | 仍待交付或验收 |
| --- | --- | --- |
| S0 基线 | Playwright 锁文件、Python 开发依赖、PowerShell 构建路径和后缀适配。商业小说正文、PDF、抽取副本和生成路径从当前工作树移除，阅读器仍支持项目原创读物、TXT/EPUB 和青空文库。 | macOS/Linux 实际构建、PDF 导入、统一迁移框架。旧版阅读进度保留；旧版原句只有已保存文本时才能继续显示。 |
| S1 饮食 | 保留离线库 2,259 项。食物快照区分缺失和 0，支持纤维、糖、钠和盐。Open Food Facts 导入保留相关数值。在线查询区分超时、DNS、TLS、解析、限流等错误。 | FoodV2 完整来源字段、额外离线数据集、配方估算、拼音和 200 条金标。USDA 仍使用公共试用额度。 |
| S2 运动 | 区分异常输入和估算范围。固定档案和无档案各复测四组骑行。已有估算快照沿用旧值。身体档案可选 TDEE 计算口径。动作库新增 12 个引体向上／悬垂变式，总计 132 个。 | 统一注册表的完整元数据、估算快照 v3、训练强度优先级复核。 |
| S3 周期 | 饮食页可建周期，按星期设摄入目标，暂停、继续、手动标记已记完。每段最多 366 天。以计划时区确定日期，日历计算检验闰日与 DST，缺热量和暂停日从累计中排除。 | 图表、体重与体脂趋势、训练和蛋白目标编辑、逐日覆盖界面。 |
| S4 视觉 | [玻璃实验页](glass-lab.html) 在同一受控背景中比较 WebGL2 折射、SVG 位移和实色模式。Chromium 软件 WebGL2 回归检查像素响应与文字边界。实验页在文档目录独立运行。 | 应用界面集成、WebView 自动性能降级、CSS 令牌收口和路由级加载。 |
| S5 查词 | 例句、译文、补充释义和朗读优先使用条目语种，缺标记时使用文字特征和原始词条语种。 | 统一查词引擎、完整语种条目模型及金标集。 |
| S6 书源 | 可一键读取 LNReader 社区 v3.0.0 索引，沿用已有插件审查和启用流程。Chromium 回归使用模拟原生回调。真实索引 HTTP 200，返回 374 项。 | 域名自检、聚合搜索、跨站和账号端到端验收。 |
| S7 影音 | 归并原生命令入口的媒体互斥调用，继续使用现有 MediaPlayer 与 MediaSession。 | 统一音源抽象、单一播放状态机和真机焦点、后台及蓝牙验收。 |
| S8 游戏与发布 | 游戏库及排序使用已读成就信息，支持显式分批同步和停止。Windows 构建本地签名 QA APK，进行签名和资源字节校验。 | 可见区增量策略、游戏关联、真实 Steam 状态、原签名覆盖安装、性能对照、全量许可证清单与发布。 |

## 估算依据

骑行插值使用项目选取的速度锚点和 2024 Adult Compendium 条目 01010、01020、01030、01040、01050、01060。01060 原表为 16.8 MET。代码内有来源说明；数值是估算。参见 [Compendium 骑行条目](https://pacompendium.com/bicycling/)。

## 验证环境

见 [优化基线](optimization-baseline.md)。QA APK 使用当前工作树内独立生成的签名，Android 安装和设备体验未验收。
## 最终验证记录

- `npm ci` 在空目录从锁文件成功安装 Playwright 1.62.1。`npm test` 在 Windows / Chrome 运行 86 项，全部通过。浏览器测试的截图默认写入会话临时目录。
- `npm run test:py` 通过两项资源审查与 5 项服务测试。资源检查完整解码了 12 个 Ogg 文件。
- `app/build.ps1` 在 Windows 完成构建。APK 包名为 `com.kotobloom.app`，版本为 0.14.9／77，目标 SDK 36。签名方案 v2、v3 通过，`verify_apk.py` 校验了 116 项资源。
- QA APK 位于 `outputs/Kotobloom-optimization-QA.apk`，37,403,535 字节。SHA-256 为 `50bcd185ef7136c2cf599b9d834cfe3c3d6e57b37d275e0d0cef264a5e5647a7`。签名证书已实测与原个人版不同。
- Chromium 启动和交互采样位于 `outputs/benchmarks/`。桌面 4× CPU 节流下，三次 DOM 就绪为 1.20、1.38、1.82 秒，路由调用 p95 约 142 ms。此组采样反映浏览器和该测试载荷下的结果。
- 玻璃实验在 Chromium 软件 WebGL2 环境中通过三档切换，并验证了网格偏移导致的像素变化及文字区域尺寸稳定。

## 保留与清理

原工作树、旧 APK、本地 QA 签名和复现依赖均保留。早期浏览器演练生成的 6 张截图已移入本会话临时目录。执行环境以 `blocked by policy` 拒绝递归删除，以下已确认由本任务生成的临时目录仍留在本会话 `temp/` 中。

- `kotobloom-optimization-build`
- `kotobloom-optimization-final`
- `kotobloom-optimization-delivery`
- `kotobloom-optimization-release-check`
- `kotobloom-clean-npm-check`
