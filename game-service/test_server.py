import asyncio
from datetime import datetime, timezone
from http.cookies import SimpleCookie
import os
from types import SimpleNamespace as Data
import unittest
from unittest.mock import AsyncMock, patch
from urllib.parse import parse_qs, urlsplit

import httpx
import server


class PlatformTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.token = "a" * 40
        self.vault = {}
        server.pending.clear()
        self.enterContext(patch.dict(os.environ, KOTO_GAME_ORIGIN="https://games.example.test",
                                     KOTO_GAME_TOKEN=self.token, STEAM_WEB_API_KEY="fixture"))
        self.enterContext(patch.object(server, "remember", side_effect=lambda k,v:self.vault.update({k:v})))
        self.enterContext(patch.object(server, "recall", side_effect=self.vault.get))
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=server.app),
                                        base_url="https://games.example.test")
        self.addAsyncCleanup(self.client.aclose)

    async def call(self, path, **payload):
        return await self.client.post("/game/"+path, json=payload,
                                      headers={"Authorization":"Bearer "+self.token})

    async def test_achievement_summary_keeps_partial_results(self):
        self.vault["steam"] = "76561198000000000"

        async def upstream(method, **params):
            appid = params["appid"]
            if appid == 7:
                raise httpx.ReadTimeout("fixture timeout")
            items = [{"achieved": 1}, {"achieved": 0}] if appid == 42 else []
            return {"playerstats": {"success": True, "achievements": items}}

        with patch.object(server, "steam_api", side_effect=upstream):
            result = await self.call("steam/achievement-summary", appids=[42, 8, 7, 42])
            self.assertEqual(result.json(), {"games": [
                {"id": 42, "total": 2, "done": 1},
                {"id": 8, "total": 0, "done": 0},
                {"id": 7, "unavailable": True},
            ]})
            self.assertEqual((await self.call("steam/achievement-summary", appids=[True])).status_code,400)

    async def test_hutao_webhook_only_stores_notes_for_a_synced_role(self):
        self.vault.update({
            "miyoushe": {"fixture": "authorized"},
            "hutao-notes-token": "local-webhook-test",
            "hutao-note-roles": ["123456789"],
        })
        payload = {"current_resin": 72, "max_resin": 200, "resin_recovery_time": "861",
                   "expeditions": [{"status": "Finished"}], "daily_task": {"finished_num": 3, "total_num": 4}}
        path = "/integrations/hutao-notes/local-webhook-test"
        self.assertEqual((await self.client.post(path, json=payload, headers={"x-uid": "987654321"})).status_code,403)
        self.assertEqual((await self.client.post(path+"-wrong", json=payload)).status_code,404)
        response = await self.client.post(path, json=payload, headers={"x-uid": "123456789"})
        self.assertEqual(response.status_code,204)
        self.assertEqual(response.content, b"")
        note = self.vault["hutao-notes"]["123456789"]
        self.assertEqual((note["resin"],note["finished"],note["tasksDone"],note["recoverySeconds"]), (72,1,3,861))
        self.assertEqual(note["notesSource"], "hutao")
        self.assertTrue(note["notesUpdated"])
        self.assertEqual((await self.call("miyoushe/unlink")).status_code,200)
        self.assertIsNone(self.vault["hutao-notes"])

    async def test_cover_uses_revision_reported_by_steam_catalog(self):
        self.vault["steam"] = "76561198000000000"
        path = "a" * 40 + "/library_capsule_schinese.jpg"
        prefix = "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/42/"
        artwork = AsyncMock(side_effect=[None, None, "valid-image"])
        with patch.object(server, "steam_catalog_assets", AsyncMock(return_value={"library_capsule": path})), \
             patch.object(server, "steam_cover_image", artwork):
            cover = await self.call("steam/cover", appid=42, variant="poster")
        self.assertEqual(cover.json(), {"image": "valid-image", "layout": "poster"})
        self.assertEqual(artwork.call_args.args[1], prefix + path)

    async def test_steam_login(self):
        self.assertEqual((await self.client.post("/game/steam/start")).status_code,401)
        started=(await self.call("steam/start")).json()
        query={k:v[0] for k,v in parse_qs(urlsplit(started["url"]).query).items()}
        callback=query["openid.return_to"]
        self.assertEqual((await self.client.get(callback,params=query)).status_code,400)
        uid="76561198000000001"
        query.update({"openid.mode":"id_res", "openid.op_endpoint":server.steam_login,
                      "openid.claimed_id":"https://steamcommunity.com/openid/id/"+uid,
                      "openid.identity":"https://steamcommunity.com/openid/id/"+uid,
                      "openid.signed":"op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle",
                      "openid.assoc_handle":"fixture", "openid.sig":"fixture",
                      "openid.response_nonce":datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZfixture")})
        verifier=AsyncMock()
        verifier.__aenter__.return_value.post.return_value=httpx.Response(200,text="is_valid:true\n",
                                                                          request=httpx.Request("POST",server.steam_login))
        with patch.object(server.httpx,"AsyncClient",return_value=verifier):
            self.assertEqual((await self.client.get(callback,params=query)).status_code,200)
        self.assertIsNone(self.vault.get("steam"))
        self.assertEqual((await self.client.get(callback,params=query)).status_code,410)
        self.assertTrue((await self.call("steam/poll",ticket=started["ticket"])).json()["linked"])
        self.assertEqual(self.vault["steam"],uid)
        server.pending.clear()
        upstream=AsyncMock(return_value={"response":{"game_count":1,"games":[{"appid":42,"name":"Example","playtime_forever":91,"rtime_last_played":1710000000}]}})
        with patch.object(server,"steam_api",upstream):
            record=(await self.call("steam/sync")).json()
            self.assertEqual(record["games"][0]["minutes"],91)
            self.assertEqual(record["games"][0]["lastPlayed"],1710000000)
            upstream.return_value={"response":{}}
            self.assertFalse((await self.call("steam/sync")).json()["visible"])
            upstream.return_value={"playerstats":{"success":True,"achievements":[{"achieved":1},{"achieved":0}]}}
            self.assertEqual((await self.call("steam/achievements",appid=42)).json(),{"done":1,"total":2})
            upstream.side_effect = [
                {"playerstats":{"success":True,"achievements":[
                    {"apiname":"FIRST","name":"First","achieved":1,"unlocktime":42},
                    {"apiname":"NEXT","name":"Next","achieved":0,"description":"Find the tape"},
                ]}},
                {"achievementpercentages":{"achievements":[{"name":"NEXT","percent":12.5}]}},
            ]
            achievements=(await self.call("steam/achievements",appid=42)).json()
            self.assertEqual([item["id"] for item in achievements["badges"]],["FIRST"])
            self.assertEqual(achievements["allBadges"][1],
                {"achieved":False,"description":"Find the tape","id":"NEXT","name":"Next","percent":12.5,"unlocked":0})
        await self.call("steam/unlink")
        self.assertFalse((await self.call("steam/sync")).json()["linked"])

    async def test_cancel_invalidates_only_that_login(self):
        first = (await self.call("steam/start")).json()["ticket"]
        second = (await self.call("steam/start")).json()["ticket"]
        self.assertEqual((await self.call("steam/cancel", ticket=first)).status_code, 410)
        self.assertEqual((await self.call("steam/cancel", ticket=second)).status_code, 200)
        self.assertEqual((await self.call("steam/poll", ticket=second)).status_code, 410)
        self.assertEqual(self.vault, {})

    async def test_miyoushe_consent_and_partial_data(self):
        provider=AsyncMock()
        provider._create_qrcode.return_value=Data(url="https://example.test/qr",ticket="upstream")
        provider._check_qrcode.side_effect=[(Data(name="SCANNED"),SimpleCookie()),
            (Data(name="CONFIRMED"),SimpleCookie("test_cookie=fixture"))]
        provider.get_game_accounts.return_value=[Data(uid=123,game=server.genshin.Game.GENSHIN,nickname="旅行者",level=59,server_name="天空岛")]
        provider.get_genshin_user.return_value=Data(stats=Data(achievements=80,spiral_abyss="10-3"),characters=[1,2])
        provider.get_genshin_notes.side_effect=ValueError()
        with patch.object(server.genshin,"Client",return_value=provider):
            begin=(await self.call("miyoushe/start")).json()
            self.assertTrue(begin["image"].startswith("iVBOR"))
            self.assertFalse((await self.call("miyoushe/poll",ticket=begin["ticket"])).json()["linked"])
            self.assertFalse(self.vault)
            self.assertTrue((await self.call("miyoushe/poll",ticket=begin["ticket"])).json()["linked"])
            server.pending.clear()
            row=(await self.call("miyoushe/sync")).json()["accounts"][0]
            self.assertEqual(row["characters"],2)
            self.assertIn("statsUpdated",row)
            self.assertNotIn("resin",row)
            self.assertNotIn("notesUpdated",row)
            provider.get_genshin_notes.assert_awaited_once_with(123,autoauth=False)
            await self.call("miyoushe/unlink")
            self.assertFalse((await self.call("miyoushe/sync")).json()["linked"])

    async def test_miyoushe_verification_preserves_binding_and_available_stats(self):
        saved = {"fixture": "old-session"}
        self.vault["miyoushe"] = saved
        provider = AsyncMock()
        provider.get_game_accounts.return_value = [Data(
            uid=123,game=server.genshin.Game.GENSHIN,nickname="旅行者",level=59,server_name="天空岛")]
        provider.get_genshin_user.return_value = Data(
            stats=Data(achievements=80,spiral_abyss="10-3"),characters=[1,2])
        provider.get_genshin_notes.side_effect = server.genshin.errors.GeetestError({"retcode":5003})
        provider._create_qrcode.return_value = Data(url="https://example.test/qr",ticket="upstream")
        with patch.object(server.genshin,"Client",return_value=provider):
            result=(await self.call("miyoushe/sync")).json()
            self.assertTrue(result["linked"])
            role=result["accounts"][0]
            self.assertEqual(role["notesStatus"],"verification_required")
            self.assertEqual(role["characters"],2)
            self.assertNotIn("resin",role)
            self.assertNotIn("notesUpdated",role)
            token=(await self.call("miyoushe/start")).json()["ticket"]
            self.assertEqual(self.vault["miyoushe"],saved)
            self.assertEqual((await self.call("miyoushe/cancel",ticket=token)).status_code,200)
            self.assertEqual(self.vault["miyoushe"],saved)


if __name__=="__main__":
    unittest.main()
