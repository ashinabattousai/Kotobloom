# 轻小说与 OPDS 书源

在 Android 应用打开「资料库 → 小说书库 → 书源」。可从本机选择社区发布的编译版 LNReader `.js`，或填写社区的 HTTPS `plugins.min.json` 地址后选择插件。可点击「读取 LNReader 社区索引」读取固定的 v3.0.0 目录，也可填其他社区索引地址。读取目录后仍需选中插件、核对指纹及主机、确认启用。启用前可查看文件指纹和插件声明的站点，只有需要跨主机的插件才填写额外的 HTTPS 主机名。

小说书库首页提供一个搜索框，合并本地藏书、青空文库、已启用的 LNReader 书源和已连接的 OPDS 目录。同名同作者的结果会合并。OPDS 按目录分批加载，可点「更多作品」继续。清空搜索后回到原先选中的书。书源页用于管理和浏览推荐。点作品进入章节目录，支持在线读、只加书架和勾选章节批量缓存。阅读会保留章节和段落位置，并尝试预取下一章。已缓存的章节断网仍能打开、点词和制卡，移除插件后已缓存的正文仍可从书架访问。

书源的请求通过应用的 HTTPS 接口运行。站点 Cookie 和插件状态加密保存。可打开站点登录页，登录后点「保存登录」。插件声明二维码登录时也可从书源列表直接扫码。当前适配常用的 CommonJS 插件及 Cheerio、htmlparser2、Day.js、`@libs/fetch`、`@libs/storage` 和常见辅助模块。依赖站点脚本渲染、专用协议或其他未适配模块的插件可能需要额外兼容。接口参考 [LNReader 插件文档](https://github.com/LNReader/lnreader-plugins/blob/master/docs/docs.md)。

添加 OPDS 1.2 书库时，填入 Calibre-Web 或 Komga 的 HTTPS 目录地址，需验证时填写 Basic Auth 凭据。进入目录后可翻页，点 EPUB 条目可导入本地书架。应用只在原服务器接收目录和 EPUB，以免将认证信息转发给其他主机。接口参考 [OPDS 1.2 规范](https://specs.opds.io/opds-1.2.html)。

## 维护插件依赖

`app/assets/lnreader-libs.js` 已随项目提供，常规 APK 构建无需下载 Node 依赖。更新依赖时将 `app/scripts/lnreader-vendor-package.json` 和对应锁文件复制到当前会话临时目录，分别命名为 `package.json` 和 `package-lock.json`。复制 `lnreader-vendor-entry.mjs` 并使用锁定依赖安装后，以 esbuild 的 browser 平台、ES2020 目标执行 bundle 和 minify，输出至 `app/assets/lnreader-libs.js`，并随依赖更新许可证清单。

## 书源检测与本地导入

插件预览列出从脚本字面量识别的 HTTPS 主机，需要手动勾选授权。可对已启用源运行热门与搜索检测，也可同时搜索已启用的小说源。每个源独立报告结果或失败原因。书架可导入 TXT、EPUB，以及 Android 15 及以上系统的本地文字 PDF。PDF 在设备上提取正文，扫描图像需先做文字识别。
