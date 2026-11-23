# 放課後テープ v0.10.0 新会话交接

## 从哪里继续

- GitHub 私有仓库为 [ashinabattousai/Kotobloom](https://github.com/ashinabattousai/Kotobloom)。使用 [codex/study-log](https://github.com/ashinabattousai/Kotobloom/tree/codex/study-log) 继续开发，以 [v0.10.0 预发行](https://github.com/ashinabattousai/Kotobloom/releases/tag/v0.10.0) 作为本轮源码和 APK 对照点。
- Windows 上的源码检出为 `H:/CodexData/workspaces/Codex/2026-10-27/xiang/github-kotobloom`。签名 APK 保存在同项目的 `outputs/放課後テープ-0.10.0.apk`。同级 `app` 是既有个人检出，提供已发布版本使用的签名。
- 新检出可以运行 `git fetch origin --tags` 和 `git switch -c codex/study-log --track origin/codex/study-log`。本地同名分支已存在时，先查看 `git status -sb`，再切换现有分支。

## 已交付

| 板块 | 当前能力 |
| --- | --- |
| 学习 | 默认首页，保留英日切换、资料库、练习、对话、查词、逐句阅读与跟读。首页展示实际学习时间、近七日图表、每日目标和连续打卡。 |
| 饮食 | 按日期记录三餐与加餐，对照已摄入和自定目标。支持英、日、中查找、本机食物库、在线按需查成分和条码，以及保存常用餐。 |
| 音乐 | 直接打开已有的个人音频与字幕管理，可导入本机材料、逐句跟读、收藏和续播。 |
| 游戏 | 自用同步服务支持 Steam 官方登录回调、库与成就，以及国服米游社扫码和原神摘要。游戏数据须配对自己的 HTTPS 服务。[配置说明](../game-service/README.md) |

本轮修复手机安全区、设置返回、小说查词弹层、来源链接和取消游戏登录。保存失败时保留原始本机记录，复习、删词和对话在写入成功后更新状态。设置与对话独立成模块，食物、游戏和 AI 统一处理请求超时与重复回调。Android 独立调度三类网络请求，备份读写在后台执行。

## 已验证与待验收

- 重新执行 45 套浏览器与 Node 测试全部通过。游戏服务 3 项模拟集成测试通过。已核对资料库和 12 段打包听力。
- v0.10.0 APK 为 `com.kotobloom.app`、`versionCode 41`，使用与 v0.9.1 相同的证书。APK 通过签名、ZIP 对齐与压缩包完整性检查，149 个打包资源与源码逐字节一致。安装包大小为 14,058,268 字节。
- 安装包 SHA-256 为 `2827629d9409953dbe1bf12767119c2a9be97d998153dbd10c6d71b8fc16bc48`。
- v0.10.0 验收时 ADB 未发现平板。覆盖升级、系统选档、实际麦克风与本人 Steam / 米游社登录后同步，都待真机确认。v0.9.1 继续作为已发布的稳定版和排查基线。更高版本安装后若需恢复，优先保留设备数据和学习备份，避免通过卸载处理版本问题。

## 下一轮优先事项

1. **OPPO Pad 2 覆盖升级。** 连接后先确认现装包名、版本和签名，导出学习备份，再按用户授权执行 `adb install -r`。重点核对旧饮食和学习记录、备份导出及恢复、系统选档导入音频和字幕、横竖屏、输入法及返回路径。
2. **游戏实测。** 先测试本人 Steam 登录、库、成就与解绑，再用另一台设备扫描国服米游社二维码，检查角色摘要、断线重连和取消。记录时使用模拟数据或去标识后的结果。
3. **运动手环。** 先确认具体型号、平时配对的手机、地区版与品牌 App 版本。优先在「饮食」内新增同日期的运动摘要卡，显示步数、训练时长和估算活动消耗，点击查看近七日。饮食目标继续由用户设置。首选手环经品牌 App 写入 Android Health Connect，由本机读取并按日聚合，分别显示授权状态、空数据、来源与上次读取时间。若数据只在手机上，先验证手机，再做手机导出日汇总到平板的流程。第一项验收为在用户实际设备上读到一天的步数和一条训练记录。 [Android Health Connect](https://developer.android.com/health-and-fitness/health-connect/get-started) · [聚合与去重](https://developer.android.com/health-and-fitness/health-connect/aggregate-data)

## 复现与维护

- Android SDK 36、Build Tools 35.0.0、JDK 21、Node.js。打升级包时复用原来的证书。当前本机可从源码根目录运行 `./app/build.ps1 -SigningDirectory '../app/signing'`，并用 `apksigner verify --print-certs` 与上个已安装版本比对证书。
- 浏览器回归在 `app/tests/*.test.cjs`，按文件执行 `node app/tests/<名称>.test.cjs`。已有套件依赖本机 Chrome 和 Playwright，部分视觉套件输出截图。游戏服务隔离环境及启动说明见 `game-service/README.md`。
- 发布后 GitHub 中的交接 Markdown、源码标签和签名 APK 可独立取回。新会话可以直接说明「继续放課後テープ v0.10.0，先读 docs/handoff-v0.10.0.md」。
