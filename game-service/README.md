# Kotobloom 游戏同步服务

此服务供一人使用。手机和平板配对同一台自己的电脑后，会看到同一套绑定账号。Steam 登录在系统浏览器完成，国服原神使用米游社应用扫码。绑定状态保存在电脑操作系统的凭据库，Android 用 Keystore 加密保存服务地址和配对密钥。

## 启动

准备 Python 3.12、能被平板和浏览器访问的 HTTPS 域名，以及属于自己的 [Steam Web API 密钥](https://steamcommunity.com/dev/apikey)。Steam 的回调和应用请求都要到达同一个域名。Windows 上请用自己的系统账户运行服务。在 Linux 上需要已解锁的系统 keyring。

在本目录运行以下 PowerShell 命令。已有项目环境时从配置环境变量开始。

```powershell
uv venv --python 3.12 .venv
uv pip install --python .venv/Scripts/python.exe -r requirements.txt

$env:KOTO_GAME_ORIGIN = 'https://games.example.com'
$env:KOTO_GAME_TOKEN = Read-Host '自选 32 至 128 位随机配对密钥（字母、数字、_ 或 -）' -MaskInput
$env:STEAM_WEB_API_KEY = Read-Host 'Steam Web API key' -MaskInput
.venv/Scripts/python.exe -m uvicorn server:app --host 127.0.0.1 --port 8765 --workers 1 --no-access-log
```

把示例域名改为自己的域名。将现有 HTTPS 反向代理指向同机的 `127.0.0.1:8765`。也可以直接让 uvicorn 监听局域网地址并提供 `--ssl-certfile`、`--ssl-keyfile`，证书需受设备信任。请关闭代理对登录回调查询串的记录。使用单进程可让登录发起、回调与轮询共享三分钟内有效的临时状态。重新启动服务时继续使用相同的配对密钥和系统账号。

## 在 App 内连接

1. 打开「游戏 → 同步服务设置」，填写自己的 HTTPS 服务地址和配对密钥。
2. 点 Steam「连接账号」，在 Steam 官方页面确认身份，返回 Kotobloom 完成绑定。点开游戏自动读取成就详情。「未全成就」和「成就率」会分批查询当前游戏库，并显示读取进度。
3. 点米游社「连接账号」，用另一台已登录米游社的设备扫码确认。在「游戏 → 原神」查看国服角色、便笺和角色战绩。便笺需在米游社自行开启。此版本的扫码实现面向国服，采用社区客户端 genshin.py。
4. 在对应平台点「解除连接」会删除服务端保存的绑定。Steam Web API 密钥属于服务配置，可在 Valve 管理页单独撤销。

参考 [Valve 用户身份验证](https://partner.steamgames.com/doc/features/auth)、[玩家数据](https://partner.steamgames.com/doc/webapi/IPlayerService)、[成就数据](https://partner.steamgames.com/doc/webapi/ISteamUserStats) 和 [genshin.py](https://github.com/seriaati/genshin.py)。

## 从胡桃接收实时便笺

当同步服务直连米游社需要验证时，可由安装在同一台电脑上的 Snap Hutao Remastered 转发该角色的实时便笺。在同步服务目录生成仅供便笺转发使用的本机地址。重复运行会显示同一个地址。该地址带有专用令牌，请只填入同机的胡桃设置。

```powershell
.venv/Scripts/python.exe -c "import secrets, server; token=server.recall('hutao-notes-token') or secrets.token_urlsafe(32); server.remember('hutao-notes-token', token); print('http://127.0.0.1:8765/integrations/hutao-notes/' + token)"
```

先在 Kotobloom 刷新原神角色。然后在胡桃「实时便笺 → 通知设置」填写生成的 Webhook URL。胡桃里的同一个角色成功刷新后，再打开 Kotobloom 的原神面板刷新。数据旁会标出「胡桃转发」及接收时间。角色战绩仍由米游社独立提供。使用同机地址，并保持服务关闭访问日志。 [胡桃实时便笺说明](https://snaphutaorp.org/zh/features/real-time-notes)

本地测试可运行 `.venv/Scripts/python.exe -m unittest -v test_server`。测试替换平台响应和凭据存储，无需使用个人账号。
