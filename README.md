# 言芽 · Kotobloom

面向英日双语学习的 Android 应用，包含词库与复习、逐词拼写和翻译、查词、听力、工作场景以及点词阅读。当前源码对应 0.8.13。

## 构建

需要 Windows、PowerShell、Node.js 20、JDK 21、Android SDK Platform 36 和 Build Tools 35.0.0。

```powershell
pwsh -File app/build.ps1 -Sdk 'C:/Android/sdk' -Jdk 'C:/Java/jdk-21'
node app/tests/core.test.cjs
```

安装包输出到 `outputs/`。初次构建会在本机生成签名密钥。协作用 APK 使用独立签名，不能覆盖已有个人签名版。第三方材料各自的署名与许可见 `app/assets/licenses/`。

仓库中的阅读和培训使用原创示例，应用其余学习资料随源码提供。小说全文、私人培训资料和链接、原安装包及签名密钥保留在原本地工作区。浏览器回归脚本沿用项目的 Windows 环境，需要可用的 Playwright 和 Chrome。依赖原始私人样本的测试留在原工作区。
