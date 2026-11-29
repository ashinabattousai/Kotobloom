# 放課後シアター

在「影音」切换到「放映室」，可从系统文件选择器导入 Android 支持解码的视频。在「字幕轨」分别导入主、副字幕，支持 UTF-8、带 BOM 的 UTF-16，以及 SRT、WebVTT、ASS、SSA。可分别微调两条轨的时间偏移。播放器支持单句循环和自选 A–B 区间。ASS/SSA 解析显示文本，同一时间的日语或英语和中文台词可自动分到两层。副字幕可显示、遮罩或隐藏。遮罩状态下，按住副字幕可暂时显示。

点主字幕词语会暂停视频并查本机词典。收进磁带词卡时，可扩展前后句，最长 20 秒。本机视频保存 WebP 画面和原声，AAC 使用 M4A 直接封装，其余可解码音轨使用 WAV。在线影片保存画面和视频出处。媒体版学习备份包含已保存的画面和原声，视频源配置和原片保留在设备本地。

## 连接媒体服务器

「来源」支持多台 Jellyfin / Emby。填入 HTTPS 基地址（含反向代理的路径前缀时一并填写）及账号。登录令牌加密保存在本机。目录以 30 条为一页，按媒体库、目录、季和集浏览。打开某集时，应用尝试直连原始流并读取可用的文本字幕。服务器应提供视频 Range 请求，视频容器和编解码器须为 Android 系统所支持。接口参考见 [Jellyfin 用户视图](https://github.com/jellyfin/jellyfin/blob/master/Jellyfin.Api/Controllers/UserViewsController.cs)、[Emby 目录浏览](https://dev.emby.media/doc/restapi/Browsing-the-Library.html)和 [Emby 视频直连](https://dev.emby.media/doc/restapi/Video-Streaming.html)。

## 视频插件

导入 `.kotoplug` 文件后，先看能力、权限、网络域名和请求方法，再启用。包格式复用音乐源的 SHA-256 校验和沙箱，清单的 `kind` 填 `video`。视频源可以声明 `home`、`categories`、`search`、`detail`、`streams` 及可选的 `login`、`account`。浏览返回条目数组或 `{items,hasMore}`，条目使用 `id`、`title`，可直接播放的条目用 `type: "episode"`。详情支持 `episodes` 和 `routes[].episodes`。流请求收到 `{episodeId}`，返回 `{url,headers,format:"mp4",subtitles:[{lang,url}]}`。扫码登录使用与唱片室相同的 begin / poll 协议。

插件播放器当前支持 HTTPS MP4 直链。HLS 和视频平台预装插件未包含在本版。
