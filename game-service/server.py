"""Single-user game companion. Serve one process behind a trusted HTTPS endpoint."""
import asyncio
import base64
from datetime import datetime, timezone
import io
import json
import os
import re
import secrets
import time
from urllib.parse import urlencode, urlsplit

import genshin
import httpx
import keyring
import qrcode
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import PlainTextResponse

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
steam_login = "https://steamcommunity.com/openid/login"
steam_ns = "http://specs.openid.net/auth/2.0"
steam_select = steam_ns + "/identifier_select"
pending = {}
providers = {"steam", "miyoushe"}
locks = {name: asyncio.Lock() for name in providers}
vault = "Kotobloom personal game accounts"


def origin():
    value = os.environ.get("KOTO_GAME_ORIGIN", "").rstrip("/")
    url = urlsplit(value)
    if url.scheme != "https" or not url.hostname or url.username or url.password or url.path or url.query or url.fragment:
        raise HTTPException(503, "请在服务端配置可访问的 HTTPS 地址。")
    return value


def authorize(request: Request):
    token = os.environ.get("KOTO_GAME_TOKEN", "")
    if len(token) < 32 or not secrets.compare_digest(
        request.headers.get("Authorization", "").encode(), ("Bearer " + token).encode()
    ):
        raise HTTPException(401, "配对密钥无效。")


def recall(name):
    try:
        raw = keyring.get_password(vault, name)
        return json.loads(raw) if raw else None
    except Exception:
        raise HTTPException(503, "无法打开同步服务所在电脑的系统凭据库。") from None


def remember(name, value):
    try:
        if value is None:
            if keyring.get_password(vault, name) is not None:
                keyring.delete_password(vault, name)
        else:
            keyring.set_password(vault, name, json.dumps(value))
    except Exception:
        raise HTTPException(503, "无法更新系统凭据库。") from None


def new_ticket(provider, value=None):
    ticket = secrets.token_urlsafe(32)
    pending[provider] = (ticket, time.monotonic() + 180, value)
    return ticket


def check_ticket(provider, ticket):
    item = pending.get(provider)
    if not item or not secrets.compare_digest(item[0], ticket) or item[1] < time.monotonic():
        raise HTTPException(410, "登录已结束，请重新连接。")
    return item[2]


def steam_key():
    key = os.environ.get("STEAM_WEB_API_KEY")
    if not key:
        raise HTTPException(503, "请先在同步服务配置 Steam Web API 密钥。")
    return key


async def steam_api(method, **params):
    async with httpx.AsyncClient(timeout=15) as client:
        result = await client.get("https://api.steampowered.com/" + method,
                                  params={"key": steam_key(), **params})
        if result.status_code in (401, 403):
            raise HTTPException(403, "Steam 拒绝读取，请检查 API 密钥与游戏隐私设置。")
        result.raise_for_status()
        return result.json()


async def steam_snapshot(user):
    data = (await steam_api("IPlayerService/GetOwnedGames/v1/", steamid=user,
                            include_appinfo=1, include_played_free_games=1)).get("response", {})
    games = [{"id": g["appid"], "name": g.get("name") or str(g["appid"]),
              "minutes": g.get("playtime_forever", 0), "recent": g.get("playtime_2weeks", 0),
              "lastPlayed": int(g.get("rtime_last_played") or 0)}
             for g in data.get("games", [])]
    games.sort(key=lambda g: (-g["recent"], -g["minutes"], g["name"]))
    profile = {}
    try:
        accounts = await asyncio.wait_for(steam_api("ISteamUser/GetPlayerSummaries/v2/", steamids=user), 4)
        player = next((p for p in accounts.get("response", {}).get("players", [])
                       if p.get("steamid") == user), None)
        if player:
            profile["nickname"] = str(player.get("personaname", ""))[:120]
    except (httpx.HTTPError, HTTPException, asyncio.TimeoutError):
        pass
    return {"account": user, "visible": "game_count" in data or "games" in data, "games": games, **profile}


def hoyo_read_status(error):
    if isinstance(error, genshin.errors.GeetestError):
        return "verification_required"
    if isinstance(error, genshin.errors.CookieException):
        return "authorization_required"
    if isinstance(error, genshin.errors.DataNotPublic) or isinstance(error.__cause__, genshin.errors.DataNotPublic):
        return "not_visible"
    return "unavailable"


async def hoyo_snapshot(cookies):
    client = genshin.Client(cookies, game=genshin.Game.GENSHIN, region=genshin.Region.CHINESE,
                            on_cookie_update=lambda updated: remember("miyoushe", dict(updated)))
    rows = []
    for account in await client.get_game_accounts():
        if account.game != genshin.Game.GENSHIN:
            continue
        row = {"uid": str(account.uid), "name": account.nickname, "server": account.server_name,
               "level": account.level}
        results = await asyncio.gather(client.get_genshin_user(account.uid),
                                       client.get_genshin_notes(account.uid, autoauth=False), return_exceptions=True)
        stats, notes = results
        if isinstance(stats, BaseException):
            row["statsStatus"] = hoyo_read_status(stats)
        else:
            row.update(achievements=stats.stats.achievements, abyss=stats.stats.spiral_abyss,
                       characters=len(stats.characters), statsUpdated=int(time.time()*1000))
        if isinstance(notes, BaseException):
            row["notesStatus"] = hoyo_read_status(notes)
        else:
            row.update(resin=notes.current_resin, capacity=notes.max_resin, expeditions=len(notes.expeditions),
                       finished=sum(getattr(e, "status", None) == "Finished" for e in notes.expeditions),
                       notesUpdated=int(time.time()*1000))
            recovery = getattr(notes, "remaining_resin_recovery_time", None)
            if recovery is not None:
                row["recoverySeconds"] = int(recovery.total_seconds())
            if hasattr(notes, "completed_commissions"):
                row.update(tasksDone=notes.completed_commissions, tasksTotal=notes.max_commissions)
        rows.append(row)
    return {"accounts": rows}


@app.middleware("http")
async def no_store(request, call_next):
    response = await call_next(request)
    response.headers.update({"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"})
    return response


@app.post("/game/{provider}/{action}", dependencies=[Depends(authorize)])
async def operate(provider: str, action: str, request: Request):
    if provider not in providers:
        raise HTTPException(404)
    if provider == "steam" and action == "cover":
        appid = (await request.json()).get("appid")
        if type(appid) is not int or not 0 < appid < 2**32 or not recall("steam"):
            raise HTTPException(400)
        # Fixed host, path and size. Only JPEG thumbnails enter the local WebView.
        url = f"https://cdn.akamai.steamstatic.com/steam/apps/{appid}/header.jpg"
        async with httpx.AsyncClient(timeout=5) as client:
            async with client.stream("GET", url) as response:
                if response.status_code != 200:
                    raise HTTPException(404)
                data = bytearray()
                async for chunk in response.aiter_bytes():
                    data.extend(chunk)
                    if len(data) > 256 * 1024:
                        raise HTTPException(413)
        if data[:3] != bytes.fromhex("ffd8ff"):
            raise HTTPException(404)
        return {"image": base64.b64encode(data).decode("ascii")}
    # One login per provider. Unlink also invalidates any outstanding login.
    async with locks[provider]:
        try:
            if action == "unlink":
                pending.pop(provider, None)
                remember(provider, None)
                return {"linked": False}
            if action == "start" and provider == "steam":
                steam_key()
                base = origin()
                ticket = new_ticket(provider)
                params = {"openid.ns": steam_ns, "openid.mode": "checkid_setup", "openid.realm": base + "/",
                          "openid.return_to": base + "/game/return/" + ticket,
                          "openid.identity": steam_select, "openid.claimed_id": steam_select}
                return {"url": steam_login + "?" + urlencode(params), "ticket": ticket}
            if action == "start" and provider == "miyoushe":
                client = genshin.Client(game=genshin.Game.GENSHIN, region=genshin.Region.CHINESE)
                qr = await asyncio.wait_for(client._create_qrcode(), timeout=18)
                ticket = new_ticket(provider, (client, qr.ticket))
                image = io.BytesIO()
                qrcode.make(str(qr.url)).save(image, format="PNG")
                return {"image": base64.b64encode(image.getvalue()).decode(), "ticket": ticket}
            if action in ("poll", "cancel"):
                ticket = (await request.json()).get("ticket", "")
                if not isinstance(ticket, str) or len(ticket) > 100:
                    raise HTTPException(400)
                value = check_ticket(provider, ticket)
                if action == "cancel":
                    pending.pop(provider, None)
                    return {}
                if provider == "steam":
                    if value is None:
                        return {"linked": False}
                    remember(provider, value)
                else:
                    client, remote_ticket = value
                    status, cookies = await asyncio.wait_for(client._check_qrcode(remote_ticket), timeout=18)
                    if status.name not in ("CONFIRMED", "SCANNED", "INIT", "CREATED"):
                        raise HTTPException(410, "二维码已失效，请重新连接。")
                    if status.name != "CONFIRMED":
                        return {"linked": False}
                    remember(provider, {k: v.value for k, v in cookies.items()})
                pending.pop(provider, None)
                return {"linked": True}
            if action == "sync":
                account = recall(provider)
                if account is None:
                    return {"linked": False}
                read = steam_snapshot(account) if provider == "steam" else hoyo_snapshot(account)
                result = await asyncio.wait_for(read, timeout=38)
                return {"linked": True, "updated": int(time.time()*1000), **result}
            if action == "achievements" and provider == "steam":
                account = recall(provider)
                appid = (await request.json()).get("appid")
                if not account or not isinstance(appid, int) or not 0 < appid < 2**32:
                    raise HTTPException(400)
                data = await steam_api("ISteamUserStats/GetPlayerAchievements/v1/", steamid=account,
                                       appid=appid, l="schinese")
                stats = data.get("playerstats", {})
                if not stats.get("success"):
                    raise HTTPException(404, "本游戏的成就数据不可用。")
                items = stats.get("achievements", [])
                result = {"total": len(items), "done": sum(bool(i.get("achieved")) for i in items)}
                badges = [{
                    "id": i.get("apiname", ""), "name": i.get("name") or i["apiname"],
                    "achieved": bool(i.get("achieved")), "unlocked": i.get("unlocktime", 0),
                    "description": str(i.get("description") or "")[:240],
                } for i in items if i.get("name") or i.get("apiname")]
                if badges:
                    try:
                        rates = await asyncio.wait_for(steam_api(
                            "ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2/", gameid=appid), 4)
                        lookup = {item["name"]: item["percent"] for item in
                                  rates.get("achievementpercentages", {}).get("achievements", [])}
                        for badge in badges:
                            if badge["id"] in lookup:
                                badge["percent"] = lookup[badge["id"]]
                    except (httpx.HTTPError, HTTPException, asyncio.TimeoutError):
                        pass
                    badges.sort(key=lambda row: (row["achieved"], row["unlocked"]), reverse=True)
                    result["badges"] = [row for row in badges if row["achieved"]]
                    result["allBadges"] = badges[:300]
                return result
            raise HTTPException(404)
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(502, "平台暂时无法返回数据，请检查网络、账号登录状态及数据可见性。") from None


@app.get("/game/return/{ticket}", response_class=PlainTextResponse)
async def steam_return(ticket: str, request: Request):
    async with locks["steam"]:
        if check_ticket("steam", ticket) is not None:
            raise HTTPException(410)
        fields = dict(request.query_params)
        signed = set(fields.get("openid.signed", "").split(","))
        identity = fields.get("openid.claimed_id", "")
        match = re.fullmatch(r"https://steamcommunity\.com/openid/id/([0-9]{17})", identity)
        required = {"op_endpoint", "claimed_id", "identity", "return_to", "response_nonce", "assoc_handle"}
        if not (required <= signed and fields.get("openid.ns") == steam_ns and
                fields.get("openid.mode") == "id_res" and fields.get("openid.op_endpoint") == steam_login and
                fields.get("openid.return_to") == origin()+"/game/return/"+ticket and
                match and fields.get("openid.identity") == identity):
            raise HTTPException(400, "Steam 登录未完成，请返回应用重试。")
        try:
            stamp = datetime.strptime(fields["openid.response_nonce"][:20], "%Y-%m-%dT%H:%M:%SZ")
            if abs(time.time()-stamp.replace(tzinfo=timezone.utc).timestamp()) > 300:
                raise ValueError()
            async with httpx.AsyncClient(timeout=12) as client:
                check = await client.post(steam_login, data={**fields, "openid.mode": "check_authentication"})
                check.raise_for_status()
                if "is_valid:true" not in check.text.splitlines():
                    raise ValueError()
        except (KeyError, ValueError, httpx.HTTPError):
            raise HTTPException(403, "Steam 登录验证失败，请返回应用重试。") from None
        pending["steam"] = (ticket, time.monotonic()+180, match[1])
        return "Steam 已验证身份。请返回 Kotobloom 完成绑定并同步游戏库。"
