# 自定义音乐插件

在 Android 唱片室打开「在线音源 → 自定义音源 → 导入插件」，选择自己信任的 .kotoplug 文件。确认名称、能力、权限和域名后启用。包内 SHA-256 清单用于校验文件完整性，授权绑定到本次确认的整包哈希。

## 格式 1

插件包是 ZIP，允许 64 个文件，压缩包和解压内容均不得超过 8 MB。根目录需要 manifest.json、files.json 和 main.js。files.json 形如 `{"files":{"manifest.json":"…","main.js":"…"}}`，覆盖包内除自身外的每个文件。插件入口使用 CommonJS，可以用 `require('./helper.js')` 加载同目录辅助代码。

```json
{
  "schema": 1,
  "id": "example.music",
  "kind": "music",
  "name": "我的音源",
  "version": "1.0.0",
  "capabilities": ["search", "stream", "lyrics", "login", "account"],
  "permissions": ["network", "storage", "credentials"],
  "network": {
    "domains": ["api.example.com", "*.media.example.com"],
    "methods": ["GET", "POST"]
  }
}
```

| 能力 | 参数与结果 |
| --- | --- |
| home | 可返回 items，或返回包含 items 的 sections |
| search | 接收 query、type、page、pageSize，返回 items 和 hasMore。type 可用 song、playlist、album、artist |
| playlist / album / artist | 接收 id，返回 items 或 tracks |
| stream | 接收 id、quality，返回 url、headers 和可选 expiresAt。playable 为 false 或返回 trial 时会尝试匹配已导入的洛雪曲目 |
| lyrics | 接收 id，返回歌词字符串，或返回含 text、translation、romanization 的对象 |
| lyricsSearch / lyricsFetch | 搜索返回 `{items:[{ref,title,artist}]}`，读取时接收 ref |
| account | 返回 loggedIn、name、badge |
| login | 接收 `{op:"begin"}` 或 `{op:"poll",session}`。返回 pending、done 或 failed 状态。等待时返回 session 和可选 pollMs，二维码通过 qr.content 或 PNG/JPEG 的 qr.imageBase64 提供 |

歌曲需要 id 和 title，可附加 artist、album、durationMs。歌单、专辑和歌手条目通过 type 区分。提供的桩地址只用于说明接口。

## 宿主接口

- `koto.http.request({url,method,headers,body,bodyBase64,timeoutMs,responseType})` 异步返回 status、url、headers、setCookies 和相应的 text、json 或 bytesBase64。responseType 支持 text、json、bytes。所有跳转重新校验授权范围，跨域跳转不会继续带上源站请求头。
- `koto.storage.get/set/remove` 使用插件独立存储。登录 Cookie 和令牌使用 `koto.credentials.get/set/remove`，宿主在 Android KeyStore 下加密保存字符串值，删除插件时移除本地凭据。
- `koto.encoding.base64/hex` 同步编码。异步 `koto.crypto.md5/sha1/sha256` 接收字符串，返回十六进制。hmac 接收 algorithm、keyBase64 与 data 或 dataBase64。aes 接收 mode、keyBase64、data 或 dataBase64，CBC 需添加 ivBase64，decrypt 为 true 时解密。rsaRaw 接收 modulusHex、exponentHex、dataBase64。

播放通过 Android MediaDataSource 向宿主读取字节范围。播放中只有内容完整收齐的文件会进入缓存，也可手动缓存整首歌。歌词词卡可裁切本机或已缓存的歌，未缓存的在线歌曲可保留歌词和时间点。

Navidrome 支持保存、切换服务器账户。「刷新曲库快照」调用支持空查询分页的 OpenSubsonic search3。完整快照在 24 小时内用于本地搜索。
