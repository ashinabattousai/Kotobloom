# 在平板上配置游戏同步

游戏页通过你自己部署的服务读取 Steam 和国服米游社资料。App 里的 HTTPS 地址要填你的服务地址。`https://games.example.com` 是表单示例。

## 准备主机和地址

1. 用一台在你需要同步时能开机的电脑或服务器运行仓库里的 `game-service`。
2. 准备平板和系统浏览器都能打开的 HTTPS 地址。常见做法是用一个域名，把 HTTPS 反向代理转到运行服务的电脑上的 `127.0.0.1:8765`。用维持有效的受信任证书。Steam 登录后，浏览器会把回调送回这个域名。
3. Steam 账号登录后在官方页面获取 Web API Key。它只配置在服务主机上。([Steam Web API Key](https://steamcommunity.com/dev/apikey) · [Steam 登录机制](https://partner.steamgames.com/doc/features/auth))

## 在 Windows 上启动

已配置项目环境时可以跳过前两条命令。其余命令在同一个 PowerShell 窗口中执行。

```powershell
Set-Location game-service
uv venv --python 3.12 .venv
uv pip install --python .venv/Scripts/python.exe -r requirements.txt

$env:KOTO_GAME_ORIGIN = 'https://你的实际域名'
$env:KOTO_GAME_TOKEN = Read-Host '自己生成的配对密钥' -MaskInput
$env:STEAM_WEB_API_KEY = Read-Host 'Steam Web API Key' -MaskInput

.venv/Scripts/python.exe -m uvicorn server:app --host 127.0.0.1 --port 8765 --workers 1 --no-access-log
```

配对密钥用密码管理器生成，长度 32 至 128，字符限于字母、数字、下划线与连字符。把同一串填在平板上。Steam Web API Key 由 Steam 发放，留在服务端。

在反向代理中把 HTTPS 域名的所有路径转发到 `http://127.0.0.1:8765`，包括登录回调路径。不记录回调查询串。用平板浏览器打开域名，若看到项目服务器的 `404 Not Found` JSON，表示浏览器已经进到服务。下一步再用 App 验证密钥。

### 同一台 Windows 主机用 Caddy 做反向代理

如果域名的 DNS 已指向这台主机，而且 TCP 80 和 443 能从外部到达，可以在服务主机上创建以下 `Caddyfile`。把首行替换为实际域名。

```caddyfile
games.example.com {
    reverse_proxy 127.0.0.1:8765
}
```

在另一个 PowerShell 窗口运行 `caddy run --config .\Caddyfile`，保留原来运行 Uvicorn 的窗口。Caddy 托管 HTTPS 证书。若域名已由现有代理接管，在现有代理中增加转发即可。([Caddy 反向代理](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy) · [自动 HTTPS](https://caddyserver.com/docs/automatic-https))

## 在 App 配对和登录

1. 打开「游戏 → 配对同步服务」。填写实际 HTTPS 地址和配对密钥，点「保存并连接」。
2. 在 Steam 行点「连接账号」。在官方登录页确认身份，看到服务页面说 Steam 已验证后，返回 App 等待库刷新。选一款有成就的游戏核对计数。账号游戏详情设为私密时，库可能不可读。
3. 在米游社行点「连接账号」。用另一台已登录国服米游社的手机扫码并确认，返回 App 查角色、战绩和实时便笺。便笺需要在米游社开启。([服务支持范围](../game-service/README.md))
4. 需要断开时点该平台的「解除连接」。这会清除服务主机上保存的该平台绑定。

| 现象 | 先检查 |
| --- | --- |
| 一直显示配对入口 | 是否有实际运行的服务、域名和配对密钥 |
| 无法连接或提示证书错误 | 用平板浏览器确认域名可达和证书有效，检查反向代理是否转到 8765 |
| 配对密钥无效 | App 中和 `KOTO_GAME_TOKEN` 中的值要完全一致 |
| 提示配置 Steam Web API 密钥 | 在运行服务的同一终端配置 `STEAM_WEB_API_KEY` 后重启 |
| 登录票据过期 | 回到 App 重新发起，保持服务运行且只使用一个 worker |
| 米游社能看到角色、看不到便笺 | 在米游社确认便笺已开启，再返回 App 刷新 |

完整部署参数见[游戏服务说明](../game-service/README.md)。
