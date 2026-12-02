"""Single-user game companion. Serve one process behind a trusted HTTPS endpoint."""
import asyncio
import base64
from datetime import datetime, timezone
import json
import os
import re
import secrets
import time
from urllib.parse import urlencode, urlsplit

import httpx
import keyring
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import PlainTextResponse

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
steam_login = "https://steamcommunity.com/openid/login"
steam_ns = "http://specs.openid.net/auth/2.0"
steam_select = steam_ns + "/identifier_select"
pending = {}
steam_lock = asyncio.Lock()
steam_summary_slots = asyncio.Semaphore(3)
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


def new_ticket():
    ticket = secrets.token_urlsafe(32)
    pending["steam"] = (ticket, time.monotonic() + 180, None)
    return ticket


def check_ticket(ticket):
    item = pending.get("steam")
    if not item or not secrets.compare_digest(item[0], ticket) or item[1] < time.monotonic():
        raise HTTPException(410, "登录已结束，请重新连接。")
    return item[2]


def steam_key():
    key = os.environ.get("STEAM_WEB_API_KEY")
    if not key:
        raise HTTPException(503, "请先在同步服务配置 Steam Web API 密钥。")
    return key


async def steam_api(method, client=None, **params):
    if client is None:
        async with httpx.AsyncClient(timeout=15) as connection:
            return await steam_api(method, connection, **params)
    result = await client.get("https://api.steampowered.com/" + method,
                              params={"key": steam_key(), **params})
    if result.status_code in (400, 403) and method.startswith("ISteamUserStats/GetPlayerAchievements/"):
        try:
            stats = result.json().get("playerstats", {})
        except (ValueError, AttributeError):
            pass
        else:
            if isinstance(stats, dict) and str(stats.get("error", "")).casefold() == "profile is not public":
                raise HTTPException(403, "Steam 游戏资料设为私密。")
            if result.status_code == 400 and isinstance(stats, dict) and stats.get("error") in ("Requested app has no stats", "Requested app has no achievements"):
                return {"playerstats": {"success": True}}
    if result.status_code in (401, 403):
        raise HTTPException(403, "Steam 拒绝读取，请检查 API 密钥与游戏隐私设置。")
    result.raise_for_status()
    return result.json()


def steam_appid(value):
    return type(value) is int and 0 < value < 2**32


async def steam_achievement_items(account, appid, **params):
    data = await steam_api("ISteamUserStats/GetPlayerAchievements/v1/", steamid=account, appid=appid, **params)
    stats = data.get("playerstats", {})
    if not stats.get("success"):
        raise HTTPException(404, "Steam 没有返回此游戏的成就，请检查游戏详情隐私设置。")
    return stats.get("achievements", [])


def achievement_counts(items):
    return {"total": len(items), "done": sum(bool(item.get("achieved")) for item in items)}


async def steam_achievement_summary(account, appid, client):
    try:
        async with steam_summary_slots:
            items = await asyncio.wait_for(steam_achievement_items(account, appid, client=client), 8)
        return {"id": appid, **achievement_counts(items)}
    except HTTPException as error:
        reason = "private" if error.detail == "Steam 游戏资料设为私密。" else "denied" if error.status_code == 403 else "unavailable"
    except (httpx.TimeoutException, TimeoutError):
        reason = "timeout"
    except httpx.HTTPError:
        reason = "unavailable"
    return {"id": appid, "unavailable": True, "reason": reason}


async def steam_catalog_assets(client, appid):
    query = {"ids": [{"appid": appid}], "context": {"language": "schinese", "country_code": "CN"},
             "data_request": {"include_assets": True}}
    result = await client.get("https://api.steampowered.com/IStoreBrowseService/GetItems/v1/",
                              params={"input_json": json.dumps(query, separators=(",", ":"))})
    result.raise_for_status()
    items = result.json().get("response", {}).get("store_items", [])
    return next((item.get("assets", {}) for item in items if item.get("appid") == appid), {})


async def steam_cover_image(client, url):
    async with client.stream("GET", url) as response:
        if response.status_code in (403, 404):
            return None
        response.raise_for_status()
        data = bytearray()
        async for chunk in response.aiter_bytes():
            if len(data) + len(chunk) > 256 * 1024:
                return None
            data.extend(chunk)
    return base64.b64encode(data).decode("ascii") if data[:3] == bytes.fromhex("ffd8ff") else None


async def steam_cover(appid, variant):
    library = f"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{appid}"
    legacy = f"https://cdn.akamai.steamstatic.com/steam/apps/{appid}"
    retryable = False
    async with httpx.AsyncClient(timeout=4) as client:
        async def find_cover(paths, layout):
            nonlocal retryable
            for path in dict.fromkeys(paths):
                try:
                    image = await steam_cover_image(client, path)
                    if image:
                        return {"image": image, "layout": layout}
                except httpx.HTTPError:
                    retryable = True
            return None

        file = "library_600x900.jpg" if variant == "poster" else "header.jpg"
        layout = "poster" if variant == "poster" else "wide"
        cover = await find_cover([library + "/" + file, legacy + "/" + file], layout)
        if cover:
            return cover

        # Some newer releases only publish revisioned CDN paths in the store catalog.
        try:
            assets = await steam_catalog_assets(client, appid)
        except (httpx.HTTPError, ValueError):
            assets = {}
            retryable = True
        candidates = [("library_capsule", "poster"), ("header", "wide")] if variant == "poster" else [("header", "wide")]
        for name, kind in candidates:
            path = assets.get(name, "")
            if isinstance(path, str) and re.fullmatch(
                r"(?:[a-f0-9]{40}/)?(?:library_capsule|library_600x900|header)(?:_[a-z0-9-]{1,24})?\.jpg", path
            ):
                cover = await find_cover([library + "/" + path], kind)
                if cover:
                    return cover

        if variant == "poster":
            cover = await find_cover([library + "/header.jpg", legacy + "/header.jpg"], "wide")
            if cover:
                return cover
    if retryable:
        raise HTTPException(502, "Steam 封面服务暂时无法连接。")
    raise HTTPException(404, "Steam 没有提供可显示的封面。")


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


@app.middleware("http")
async def no_store(request, call_next):
    response = await call_next(request)
    response.headers.update({"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"})
    return response


@app.post("/game/steam/{action}", dependencies=[Depends(authorize)])
async def operate(action: str, request: Request):
    if action == "cover":
        payload = await request.json()
        appid = payload.get("appid")
        if not steam_appid(appid) or not recall("steam"):
            raise HTTPException(400)
        try:
            return await asyncio.wait_for(steam_cover(appid, payload.get("variant")), 22)
        except TimeoutError:
            raise HTTPException(504, "Steam 封面读取超时。") from None
    if action == "achievement-summary":
        account = recall("steam")
        appids = (await request.json()).get("appids")
        if not account or not isinstance(appids, list) or not 1 <= len(appids) <= 6 or not all(map(steam_appid, appids)):
            raise HTTPException(400, "请选择最多六款 Steam 游戏。")
        async with httpx.AsyncClient(timeout=httpx.Timeout(8.0, connect=5.0)) as client:
            games = await asyncio.gather(*(steam_achievement_summary(account, appid, client) for appid in dict.fromkeys(appids)))
        return {"games": games}
    # Unlink also invalidates any outstanding Steam login.
    async with steam_lock:
        try:
            if action == "unlink":
                pending.pop("steam", None)
                remember("steam", None)
                return {"linked": False}
            if action == "start":
                steam_key()
                base = origin()
                ticket = new_ticket()
                params = {"openid.ns": steam_ns, "openid.mode": "checkid_setup", "openid.realm": base + "/",
                          "openid.return_to": base + "/game/return/" + ticket,
                          "openid.identity": steam_select, "openid.claimed_id": steam_select}
                return {"url": steam_login + "?" + urlencode(params), "ticket": ticket}
            if action in ("poll", "cancel"):
                ticket = (await request.json()).get("ticket", "")
                if not isinstance(ticket, str) or len(ticket) > 100:
                    raise HTTPException(400)
                value = check_ticket(ticket)
                if action == "cancel":
                    pending.pop("steam", None)
                    return {}
                if value is None:
                    return {"linked": False}
                remember("steam", value)
                pending.pop("steam", None)
                return {"linked": True}
            if action == "sync":
                account = recall("steam")
                if account is None:
                    return {"linked": False}
                result = await asyncio.wait_for(steam_snapshot(account), timeout=38)
                return {"linked": True, "updated": int(time.time()*1000), **result}
            if action == "achievements":
                account = recall("steam")
                appid = (await request.json()).get("appid")
                if not account or not steam_appid(appid):
                    raise HTTPException(400)
                items = await steam_achievement_items(account, appid, l="schinese")
                result = achievement_counts(items)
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
                    result["allBadges"] = badges
                return result
            raise HTTPException(404)
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(502, "平台暂时无法返回数据，请检查网络、账号登录状态及数据可见性。") from None


@app.get("/game/return/{ticket}", response_class=PlainTextResponse)
async def steam_return(ticket: str, request: Request):
    async with steam_lock:
        if check_ticket(ticket) is not None:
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
