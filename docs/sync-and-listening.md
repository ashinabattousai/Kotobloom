# 多端同步、局域网一起听和 Anki

## 应用更新

从支持应用内更新的 APK 开始，可在「设置 → 应用更新」检查新版。App 在启动和回到前台时按间隔检查。开启自动下载时，只在 Android 判定为非计费的网络下载。下载完成后点击安装，在 Android 安装器确认覆盖更新。

安装包从独立的 `ashinabattousai/Kotobloom-downloads` GitHub Releases 分发。提高 Gradle 的 `versionCode`，用原签名打包，文件命名为 `Kotobloom-v<versionName>-<versionCode>.apk`。每个版本放在单独目录。签名后运行：

```powershell
pwsh -File app/scripts/Publish-Update.ps1 -Apk <签名APK路径> -NotesFile <发行说明路径> -Sdk <Android SDK路径> -Publish
```

省略 `-Publish` 时只生成并校验同目录下的 `update.json`。正式发布需要已认证的 GitHub CLI 和下载仓库写权限。脚本先上传到草稿，核对两份资产的大小和 SHA-256，再将版本公开为最新正式版。App 读取该清单，校验包名、版本、哈希和签名。

## Google 账号

在「设置 → 账号」使用自己的 Google 账号登录。第一次在旧设备登录时，可勾选「合并此设备的访客记录」。访客记录保留在原设备。另一台设备使用同一账号即可恢复，App 在联网时同步词卡文字、复习进度、书签和饮食运动记录。词卡原声、剧照和个人媒体仍可用本地备份转移。退出后可继续使用本机的访客记录。

Android 云同步版使用 JDK 21、Gradle 8.14.3 和 Android SDK Platform 36。把 Firebase 控制台下载的客户端配置放到 `app/google-services.json`，运行 `gradle :app:assembleRelease`，并用注册在 Firebase 中的正式证书签名。Firestore 规则位于项目根目录，用 `firebase deploy --only firestore:rules --project <项目 ID>` 部署。Firebase 项目里的 Google 登录必须已启用。

## 多端同步

在「设置 → 学习数据 → 多端同步」保存同步位置，然后点「立即同步」。两台设备配置同一处远端。同步按 ID 合并词卡和收藏，FSRS 优先保留复习次数较高的那份记录，同次数用复习时间区分。阅读位置采用较新的记录，书签取并集。同步也处理训练进度、学习时长和饮食运动记录。同一天的学习时长取较大值，避免重复累计。词卡删除会同步到另一台设备。

- **WebDAV** 使用已存在且可写入的 HTTPS 目录。填写用户名和应用密码。服务器需提供强 ETag 并支持条件写入。
- **GitHub** 使用专用私有仓库和具有 Contents 读写权限的令牌。可填已有仓库，或点「新建私有仓库」，创建操作需要相应的仓库管理权限。远端内容通过 GitHub 的文件 SHA 条件更新。[GitHub Contents API](https://docs.github.com/en/rest/repos/contents)

元数据以 `kotobloom-state.json.gz` 保存。媒体按内容哈希增量传输。GitHub 的媒体保存在 `card-media` 按哈希分目录，WebDAV 使用同目录下的 `kotobloom-clip-*` 和 `kotobloom-snap-*`。本机凭据加密存储。原始歌曲、原片、小说正文、模型服务密钥和对话留在各自的设备，轻量元数据和词卡媒体参与同步。

### 本地账号测试

用 `app/build.ps1 -AccountTest` 打包，Android 测试包名为 `com.kotobloom.app.accounttest`，可以与正式版并存。打开「设置 → 账号」，在两个测试账号之间切换。登录时可选择合并测试版访客的学习、饮食和运动记录。可在「学习数据」导入一份测试备份，作为访客迁移样本。

测试版用 App 私有文件模拟按账号保存和恢复记录。两个测试账号无需 Google 授权，卸载测试版会移除它的测试数据。Google 认证和异地恢复需要后续接入实际服务。

## 局域网一起听

两台 Android 设备连到同一个有私有 IPv4 地址的 Wi-Fi。在「影音 → 唱片室 → 一起听」建房。把加入码交给另一台设备，后者搜索房间后输入加入码。播放、暂停、切歌和进度由房主控制。连接使用加密的局域网通道，接收端根据最小往返时延估算两台设备的时间差。房主可共享本机可读取的原始音频、支持范围读取的在线音源、已有封面和歌词。听完从「一起听」离开或结束房间。[Android 局域网权限说明](https://developer.android.com/privacy-and-security/local-network-permission)

## Anki

在单张磁带词卡详情点「导出到 Anki」，或在词卡库「更多」菜单批量发送。原声和剧照随卡导出。AnkiDroid 首次使用需要授予写入权限。AnkiConnect 使用 HTTPS 服务地址或本机 IPv4 回环地址，默认牌组为 Kotobloom，笔记类型为 Basic，可按自己的 Anki 设置修改。导出保留原来的磁带词卡和本机复习进度。[AnkiDroid API](https://github.com/ankidroid/Anki-Android/wiki/AnkiDroid-API)
