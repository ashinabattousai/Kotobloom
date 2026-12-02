# Kotobloom 优化基线

开发从 0.14.9（versionCode 77）的 `1ec09e3` 开始。远端默认分支 `main` 当时是 `0505c61`（0.14.7）。新版开发分支已有台湾食药署资料、kJ 录入和生产数据源补充。优化分支位于独立 Git 工作树。

## 环境与检查

| 项目 | 工作环境 |
| --- | --- |
| JavaScript | Windows、Node 20.20.2、npm 10.8.2、Playwright 1.62.1，经 `CHROME_PATH` 使用现有 Chrome |
| Python | 独立虚拟环境，Python 3.12.14。依赖入口为 `requirements-dev.txt` |
| Android | JDK 21、Platform 36、Build Tools 35.0.0、minSdk 26 |
| 设备 | 本次 ADB 无在线设备。Android WebView 和覆盖安装需另行验收 |

原来的测试脚本依赖个人机器上的 Playwright 路径。修复后按 README 运行 `npm ci`、`npx playwright install chromium`、`npm test` 和 `npm run test:py`。APK 可用 `app/scripts/verify_apk.py` 比对 ZIP 和源文件。

## 数据与启动

- 主学习记录在 `localStorage` 的 `kotobloom.learning`。饮食内嵌食物快照、运动记录、身体档案和按生效日设置的目标。备份与多端同步先调用 `Core.validateImport`；同步按 ID 合并数组，按 `updatedAt` 决定同 ID 周期计划版本。
- 原生存储还包括应用私有目录中的本地读物、字典、音频和媒体，以及由 Android Keystore 保护的在线服务配置。原生桥在 `MainActivity.java` 有 72 个接口标记，以该源码及调用它的脚本为准。
- 基线 HTML 同步入口有 81 个脚本，Git 中合计 1,154,477 字节。样式入口和直接导入有 33 个文件，合计 355,826 字节。读取档案按需加载青空文库分词器，台湾食药署目录在食物搜索时加载。
- 基线离线食物 2,259 条，包括文部科学省 46 条及台湾食药署 2,213 条。运动类型为 42 项，现有训练计划包含 120 个动作。README 较旧的存量数字已核对更新。
- 原工作树与旧输出 APK 保留。旧内置小说资产仅从本次工作树和本次构建移除，现存历史提交与旧 APK 仍需另行处置。

## 本轮上传基线

- 输入为用户提供的 Kotobloom-main.zip，版本 v0.14.9／77。导入了本地 Git 基线 `2b54f69`。远端公开访问返回 404，上传包是本轮可验证的源码基线。
- macOS 15.3 x86_64，Node 22.23.5，Playwright 1.62.1，Chrome 158.0.8127.91，Python 3.9.6，PowerShell 7.5.4，JDK 21，Android SDK Platform 36 和 Build Tools 35.0.0。
- 上传版在 macOS 的浏览器基线为 85／86 通过。资料库新增词卡测试曾从视口外元素的渲染文字读取空串。改为断言 DOM 文字后通过。两项 Python 数据审查和五项 Steam 服务测试通过。
- ADB 设备列表为空，主机未提供虚拟化加速。Android 系统 PDF 选档、WebView 帧率、权限、后台播放和原签名覆盖安装保留为设备验收项。
