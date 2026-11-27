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


async def steam_api(method, client=None, **params):
    if client is None:
        async with httpx.AsyncClient(timeout=15) as connection:
            return await steam_api(method, connection, **params)
    result = await client.get("https://api.steampowered.com/" + method,
                              params={"key": steam_key(), **params})
    if result.status_code == 400 and method.startswith("ISteamUserStats/GetPlayerAchievements/"):
        try:
            stats = result.json().get("playerstats", {})
        except (ValueError, AttributeError):
            pass
        else:
            if stats.get("error") in ("Requested app has no stats", "Requested app has no achievements"):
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
    except (HTTPException, httpx.HTTPError, TimeoutError):
        return {"id": appid, "unavailable": True}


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
    accounts = await client.get_game_accounts()
    role_ids = sorted(str(account.uid) for account in accounts if account.game == genshin.Game.GENSHIN)
    forwarded = {}
    if recall("hutao-notes-token"):
        if recall("hutao-note-roles") != role_ids:
            remember("hutao-note-roles", role_ids)
            remember("hutao-notes", None)
        forwarded = recall("hutao-notes") or {}
    for account in accounts:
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
        pushed = forwarded.get(row["uid"], {})
        if pushed.get("notesUpdated", 0) > row.get("notesUpdated", 0):
            row.update(pushed)
        rows.append(row)
    return {"accounts": rows}


def forwarded_note(body):
    resin, capacity = body.get("current_resin"), body.get("max_resin")
    if type(resin) is not int or type(capacity) is not int or not 0 <= resin <= capacity <= 1000 or not capacity:
        raise HTTPException(400, "无效的树脂数据。")
    note = {"resin": resin, "capacity": capacity, "notesUpdated": int(time.time()*1000), "notesSource": "hutao"}
    expeditions = body.get("expeditions")
    if isinstance(expeditions, list) and all(isinstance(item, dict) for item in expeditions):
        note.update(expeditions=len(expeditions), finished=sum(item.get("status") == "Finished" for item in expeditions))
    timer = str(body.get("resin_recovery_time", ""))
    if re.fullmatch(r"[0-9]{1,6}", timer):
        note["recoverySeconds"] = int(timer)
    daily = body.get("daily_task")
    done, total = ((daily.get("finished_num"), daily.get("total_num")) if isinstance(daily, dict)
                   else (body.get("finished_task_num"), body.get("total_task_num")))
    if type(done) is int and type(total) is int and 0 <= done <= total <= 1000:
        note.update(tasksDone=done, tasksTotal=total)
    return note


@app.post("/integrations/hutao-notes/{token}", status_code=204)
async def receive_hutao_note(token: str, request: Request):
    expected = recall("hutao-notes-token")
    if not expected or not secrets.compare_digest(token.encode(), expected.encode()):
        raise HTTPException(404)
    uid = request.headers.get("x-uid", "")
    payload = bytearray()
    async for chunk in request.stream():
        if len(payload) + len(chunk) > 32 * 1024:
            raise HTTPException(413)
        payload.extend(chunk)
    try:
        body = json.loads(payload)
    except (ValueError, UnicodeError):
        raise HTTPException(400) from None
    if not isinstance(body, dict):
        raise HTTPException(400)
    note = forwarded_note(body)
    async with locks["miyoushe"]:
        if not recall("miyoushe") or uid not in (recall("hutao-note-roles") or []):
            raise HTTPException(403, "只接收 Kotobloom 已同步的角色。")
        notes = recall("hutao-notes") or {}
        notes[uid] = note
        remember("hutao-notes", notes)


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
        payload = await request.json()
        appid = payload.get("appid")
        if not steam_appid(appid) or not recall("steam"):
            raise HTTPException(400)
        try:
            return await asyncio.wait_for(steam_cover(appid, payload.get("variant")), 22)
        except TimeoutError:
            raise HTTPException(504, "Steam 封面读取超时。") from None
    if provider == "steam" and action == "achievement-summary":
        account = recall("steam")
        appids = (await request.json()).get("appids")
        if not account or not isinstance(appids, list) or not 1 <= len(appids) <= 6 or not all(map(steam_appid, appids)):
            raise HTTPException(400, "请选择最多六款 Steam 游戏。")
        async with httpx.AsyncClient(timeout=httpx.Timeout(8.0, connect=5.0)) as client:
            games = await asyncio.gather(*(steam_achievement_summary(account, appid, client) for appid in dict.fromkeys(appids)))
        return {"games": games}
    # One login per provider. Unlink also invalidates any outstanding login.
    async with locks[provider]:
        try:
            if action == "unlink":
                pending.pop(provider, None)
                remember(provider, None)
                if provider == "miyoushe" and recall("hutao-notes-token"):
                    remember("hutao-note-roles", None)
                    remember("hutao-notes", None)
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
                    if recall("hutao-notes-token"):
                        remember("hutao-note-roles", None)
                        remember("hutao-notes", None)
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
