# Kotobloom 公开内容源核查

2026-12-03 20:48–21:01（JST）。对照 v0.14.9 的入口、解析逻辑与现有源索引，以发布方文档、目录和 HTTPS 响应为依据。媒体验证以小范围字节请求为主，完整解码样本单独说明。未在 Android 上播放整段或验收字幕。

仓库现有《可接入源索引》《唱片室音源索引》《正式源设备验收》和《正式源补充核验》保留了 2026-11-29 的入口和证据。设备验收记录显示，Kevin MacLeod 样曲和 Blender《Big Buck Bunny》已在 OPPO Pad 2 开播并定位，分别出现后续网络读取错误和明显缓冲。Kakuyomu 与 The Wandering Inn 已各缓存一章，textos.info 和 The Anarchist Library 已各导入一本 EPUB。本轮新增的入口情况见下文，既有样本沿用当时的验收范围。此前在电脑完整解码的 Nine Inch Nails《1 Ghosts I》和 LibriVox《Pride and Prejudice》首章也见《正式源补充核验》。

## 唱片室

| 来源 | 可用入口和核查结果 |
| --- | --- |
| Navidrome 官方演示 | 在「唱片室 → 在线音源」输入 `https://demo.navidrome.org`，公共演示账号从官方页面获取。实测 OpenSubsonic `ping.view` 成功，空查询 `search3.view` 返回样本，样本 `stream.view` 响应 `206 audio/mpeg` 并支持字节范围。官方将其用于体验 Subsonic 客户端，部分功能有限制。稳定曲库可使用自有 Navidrome，或以同一协议接入持有访问权的兼容服务器。[官方演示](https://www.navidrome.org/demo/) · [OpenSubsonic 搜索](https://opensubsonic.github.io/docs/endpoints/search3/) · [OpenSubsonic 流接口](https://opensubsonic.github.io/docs/endpoints/stream/) |
| Open Music Archive | Eileen Simpson and Ben White 的 [Song Division Mix](https://www.openmusicarchive.org/audio/Song%20Division%20Mix%20by%20Eileen%20Simpson%20and%20Ben%20White.mp3) 和 Karen Gwyer 的 [Butchers Boy](https://www.openmusicarchive.org/audio/Butchers%20Boy%20By%20Karen%20Gwyer.mp3) 均返回 `206 audio/mpeg`，总大小分别为 39,645,434 和 7,736,341 字节。两首采用 CC BY-SA 4.0。可把直链写进本地 M3U 导入，或从官方页面下载后选本地音频。[Song Division Mix 许可](https://www.openmusicarchive.org/browse_tag.php?tag=Song+Division) · [Butchers Boy 许可](https://www.openmusicarchive.org/browse_tag.php?tag=remix) |
| Open Music Archive 短曲 | Beatrice Dillon 的 [55](https://www.openmusicarchive.org/audio/55%20By%20Beatrice%20Dillon.mp3)，以及 Karen Gwyer 的 [Casey Jones](https://www.openmusicarchive.org/audio/Casey%20Jones%20By%20Karen%20Gwyer.mp3) 和 [Frankie and Johnny](https://www.openmusicarchive.org/audio/Frankie%20And%20Johnny%20By%20Karen%20Gwyer.mp3)，时长分别为 1:28、1:07 和 0:53。三首均返回 `206 audio/mpeg`，总大小分别为 1,424,028、2,706,202 和 2,141,958 字节。《55》和《Casey Jones》分别完整解码到 1:28.86 和 1:07.55，FFmpeg 均正常退出。《55》报告部分帧读取警告。《Casey Jones》在本轮直连用时 2:18.08，低于实时播放所需的平均传输速度。发布方逐曲标注 CC BY-SA 4.0。[Parallel Anthology 曲目与许可](https://www.openmusicarchive.org/browse_tag.php?tag=parallel+anthology) |
| LibriVox 日语有声书 | 夏目漱石《こころ》的官方 [API](https://librivox.org/api/feed/audiobooks?id=8412&format=json) 确认日语、110 段，[RSS](https://librivox.org/rss/8412) 给出各章的 MP3 `enclosure`，正文可在[青空文库](https://www.aozora.gr.jp/cards/000148/files/773_14560.html)阅读。首章 [64 kbps MP3](https://archive.org/download/kokoro_natsume_um_librivox/kokoro_001_natsume_64kb.mp3) 的直接网络连接超时，复用本机既有 HTTP 代理后经 `302` 跳到 Archive.org 存储节点，返回 `206 audio/mpeg`，总大小 2,551,808 字节。经同一代理，FFmpeg 完整解码首章至 5:15.09，正常退出。可把各章具体的 MP3 地址写进 M3U，也可用 `kind: music` 的 `.kotoplug` 适配目录。流域名需覆盖实际跳转，保存入口时使用稳定的 Archive.org 地址。LibriVox 将录音标为美国公版。[官方录音目录](https://librivox.org/kokoro-by-soseki-natsume/) · [Internet Archive 作品记录](https://archive.org/details/kokoro_natsume_um_librivox) · [LibriVox API](https://librivox.org/api/info) |

「导入歌单」支持本机 M3U、网络 HTTPS M3U，以及部分 Folia 和洛雪歌单格式。普通 M3U 每行放一个完整可播放音频地址，可用 `#EXTINF` 附带时长和标题。RSS、目录 JSON 和下载网页需要先取出具体音频或使用适配插件。宿主会拒绝含 `#EXT-X-` 的分段流。音乐插件需声明流地址域名和重定向后的域名，具体能力与授权见[音乐插件说明](music-plugins.md)和 [M3U 解析实现](../app/src/com/kotobloom/app/MusicPlaylistImport.java)。

## 小说书库

| 来源 | 可用入口和核查结果 |
| --- | --- |
| 青空文库 | 可使用应用内置的青空文库。官方[目录压缩包](https://www.aozora.gr.jp/index_pages/list_person_all_extended_utf8.zip)返回 `206 application/zip`，正文为 XHTML 等格式，应用有专门的[适配](../app/src/com/kotobloom/app/OnlineBooks.java)。站点同时收录公版和仍受保护的授权作品，具体用途按作品与站方规则确定。[官方入门](https://www.aozora.gr.jp/guide/nyuumon.html) · [文件使用规则](https://www.aozora.gr.jp/guide/kijyunn.html) |
| 英语 Wikisource | 「资料库 → 小说书库 → 书源 → 添加 OPDS 书库」，填 [英语 Wikisource OPDS](https://ws-export.wmcloud.org/opds/en/Ready_for_export.xml)，账号留空。一轮完整 GET 返回 Atom `200`，共 1,132,217 字节、711 条，目录无 `next` 链接，当前应用最多显示前 300 条可识别条目。另一次电脑请求在 30 秒内未传完。样本 [’Tis Sixty Years Since](https://ws-export.wmcloud.org/?lang=en&format=epub&page=%27Tis_Sixty_Years_Since) 为同主机 EPUB，返回 `206 application/epub+zip`。完整 GET 样本的 EPUB 媒体类型与容器文件正确，ZIP CRC 无错误。法语目录实测 18,193,516 字节，超过当前应用的单次目录限制。[英语目录帮助](https://en.wikisource.org/wiki/Help:OPDS) · [法语目录帮助](https://fr.wikisource.org/wiki/Aide:OPDS) |
| Project Gutenberg | [官方 OPDS](https://www.gutenberg.org/ebooks/search.opds/) 在本轮 GET 返回 `503` 和站方维护页。恢复后可再验证可见的目录节点、可导入的同主机 EPUB 以及需要从网页下载的条目。[官方目录说明](https://www.gutenberg.org/ebooks/offline_catalogs.html) |
| Unglue.it | [EPUB 目录](https://unglue.it/api/opds/epub/) 当前返回 Atom `200`，带同域 `next` 分页及 `application/epub+zip` 开放获取链接。抽查四条 EPUB 均返回 `302`，跳转至 `files.unglue.it` 或 GitHub。当前应用的同主机限制会拦截这些下载，可通过浏览器下载后本地导入。[官方 API 说明](https://unglue.it/api/help) |
| Standard Ebooks | [官方 OPDS](https://standardebooks.org/feeds/opds) 无账号请求返回 `401`。站方提供符合资格的支持者、制书贡献者与赞助方账号接入，其他读者可从官网作品页下载 EPUB 再本地导入。[目录与访问条件](https://standardebooks.org/feeds) · [添加指南](https://standardebooks.org/help/how-to-add-an-opds-feed-to-your-ereader) |

Kotobloom 接收 OPDS 1.2/Atom、HTTPS、可选 Basic Auth，目录、下载及重定向必须留在初始主机和端口。可直下的 EPUB 使用 `acquisition` 或 `acquisition/open-access`。目录上限 2 MiB，单页最多保留 300 条。自有 Calibre-Web 或 Komga 应填写服务实际提供的目录端点。[书源说明](novel-sources.md) · [OPDS 实现](../app/src/com/kotobloom/app/OpdsCatalog.java) · [OPDS 1.2 规范](https://specs.opds.io/opds-1.2.html)

## 放映室

| 来源 | 可用入口和核查结果 |
| --- | --- |
| NASA SVS《Earthrise: The 45th Anniversary》 | 带解说的[完整版 MP4，320×240](https://svs.gsfc.nasa.gov/vis/a000000/a004100/a004129/G2013-102_Earthrise_MASTER_ipod_sm.mp4) 和带飞船录音的[实时重建短片，320×240](https://svs.gsfc.nasa.gov/vis/a000000/a004100/a004129/Earthrise_Realtime_ipod_sm.mp4) 均返回 `206 video/mp4`，大小分别为 37,097,001 和 13,547,755 字节。官网还提供解说文字稿。[官方发布页](https://svs.gsfc.nasa.gov/4129/) |
| NASA SVS《Our Oceans from Space》 | [4K MP4](https://svs.gsfc.nasa.gov/vis/a010000/a014500/a014567/Earth_Day_FINAL_CUT_041124.mp4) 返回 `206 video/mp4`，总大小 763,158,147 字节，[英语 SRT](https://svs.gsfc.nasa.gov/vis/a010000/a014500/a014567/Earth_Day_FINAL_CUT.en_US.srt) 返回 `206 text/plain`，总大小 2,499 字节。官方允许分享及下载完整影片，并限制单独抽出或改编部分第三方影像。[官方发布及使用说明](https://svs.gsfc.nasa.gov/14567/) |
| Blender Studio《Sprite Fright》 | 发布方的[视频 API](https://video.blender.org/api/v1/videos/a69d68a5-a0e0-4a80-9d66-49f093c97aaf) 公布 [MP4 直链](https://video.blender.org/object-storage/web_videos/a69d68a5-a0e0-4a80-9d66-49f093c97aaf-804.mp4)，实测返回 `206 video/mp4`，总大小 110,581,245 字节。[字幕 API](https://video.blender.org/api/v1/videos/a69d68a5-a0e0-4a80-9d66-49f093c97aaf/captions) 列出的英语 VTT 请求返回 `404`。发布方项目页采用 CC BY 1.0，要求署名 `(CC) Blender Foundation \| studio.blender.org`。[影片首映](https://studio.blender.org/blog/sprite-fright-premiere/) · [项目许可](https://studio.blender.org/projects/sprite-fright/pages/about/) |
| Apple HLS 样本 | 官方 [HLS 样本](https://devstreaming-cdn.apple.com/videos/streaming/examples/bipbop_4x3/bipbop_4x3_variant.m3u8) 返回 `200 application/x-mpegURL`，正文含 `#EXT-X-STREAM-INF`。当前放映室视频插件接收 MP4，唱片室的 M3U 导入也会拒绝这种清单。[Apple 样本说明](https://developer.apple.com/streaming/examples/) |

基线版本可使用上述 MP4 构建 `kind: video` 的 `.kotoplug`，或从发布页下载后通过本地选档导入。放映室还可用账号连接自有或获授权的 Jellyfin / Emby。插件返回可进行字节范围请求的 HTTPS MP4 及可选文本字幕 URL，设备必须支持相应编解码。影视站首页不能当作媒体服务器地址或 MP4 流。[放映室说明](theater.md) · [视频源实现](../app/src/com/kotobloom/app/VideoSources.java)

## OPPO Pad 2 本轮实测

使用 0.14.9（94–95）完成来源配置和复测。两个音乐插件、两个视频插件、两个 LNReader 源和三个 OPDS 目录都已保存。

| 来源 | 平板上的验证结果 |
| --- | --- |
| Kakuyomu | App 的热门和搜索检查通过。 |
| The Wandering Inn | 热门和搜索检查通过，目录显示 844 章，已打开第 1.00 章正文。 |
| The Anarchist Library | 已打开 OPDS 首层目录。 |
| 英语维基文库、textos.info | 电脑可读取 Atom，平板初次读取超时。已从原站下载 textos.info《El Umbral》EPUB，平板本地导入后翻至第 5 页，正文正常显示。 |
| Open Music Archive | 目录显示三首歌曲，《55》曾进入播放状态，但复测直连长时间缓冲。原站 MP3 导入本地后已开播，进度超过 0:02，总时长 1:28。 |
| Kevin MacLeod | 可读取曲目目录与时长，当前平板直连重试未能完成开播。 |
| NASA 科学影像 | 可浏览影片，短版地出直连读取超时。完整 MP4 本地导入后，95 版实测有画面、播放进度推进，总时长 2:55。 |
| Blender 开放电影 | 可列出《Big Buck Bunny》，平板本轮直连播放未通过。 |

放映室验证还发现 WebView 的不透明背景遮住了原生画面。95 版让 WebView 只在放映时露出视频画面，离开放映恢复主题背景。95 版在仓库分支和保留平板既有性能调整的设备源码上均完成构建及签名检查。
