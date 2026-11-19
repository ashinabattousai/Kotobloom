# 言芽 · Kotobloom 0.8.15

面向英日双语学习的 Android 应用。此私有仓库包含完整词库、例句和语法、逐词翻译、逐句跟读、工作日语、可点词查释义的日语小说全文，以及 68 项私人培训课程和作业资料。首页和资料库都可直接进入小说和培训。

在 [v0.8.15 Release](https://github.com/ashinabattousai/Kotobloom/releases/tag/v0.8.15) 下载与个人版签名一致的完整 APK。可覆盖此前个人签名的言芽。旧的协作版 APK 使用另一套签名，Android 不支持直接覆盖。

## 构建

需要 Windows、PowerShell、Node.js 20、JDK 21、Android SDK Platform 36 和 Build Tools 35.0.0。已整理好的应用资料在 `app/assets/`，可直接参与构建。

```powershell
pwsh -File app/build.ps1 -Sdk 'C:/Android/sdk' -Jdk 'C:/Java/jdk-21'
node app/tests/core.test.cjs
```

首次本地构建会生成本机签名。小说源文件和整理数据在 `app/resources/books/`，培训数据在 `app/resources/training-*`。部分培训课件由应用链接，打开时需对应平台的访问权限。第三方材料的署名及许可见 `app/assets/licenses/`。签名私钥、设备数据和开发备份保存在本机。
