package com.kotobloom.app;

import java.io.IOException;
import java.net.URL;
import org.json.JSONArray;
import org.json.JSONObject;

/** Read-only public Monster Siren catalog. Only songs the listener opens enter the local library. */
final class SirenMusic {
    private static final String BASE = "https://monster-siren.hypergryph.com/api/";

    private static JSONObject get(String path) throws Exception {
        JSONObject result = new JSONObject(MusicSource.readText(new URL(BASE + path), 2 * 1024 * 1024));
        return result.getJSONObject("data");
    }

    private static String id(String value) throws IOException {
        if (!value.matches("[0-9]{1,12}")) throw new IOException("曲目标识无效。");
        return value;
    }

    private static String artist(JSONObject track) throws Exception {
        JSONArray names = track.optJSONArray("artists");
        StringBuilder artists = new StringBuilder();
        if (names != null) for (int i = 0; i < names.length(); i++) {
            String name = names.optString(i).trim();
            if (name.isEmpty()) continue;
            if (artists.length() > 0) artists.append(" / ");
            artists.append(name);
        }
        return artists.toString();
    }

    static JSONArray list() throws Exception {
        JSONArray tracks = get("songs").getJSONArray("list");
        JSONArray rows = new JSONArray();
        for (int i = 0; i < tracks.length(); i++) {
            JSONObject track = tracks.getJSONObject(i);
            rows.put(new JSONObject().put("cid", id(track.getString("cid")))
                .put("title", track.getString("name")).put("artist", artist(track)));
        }
        return rows;
    }

    static MusicCatalog.Song resolve(String cid) throws Exception {
        JSONObject song = get("song/" + id(cid));
        String cover = "", album = "";
        try {
            JSONObject info = get("album/" + id(song.getString("albumCid")) + "/data");
            album = info.optString("name");
            if (!info.isNull("coverUrl")) cover = MusicSource.https(info.getString("coverUrl"), true).toString();
        } catch (Exception missingArtwork) { /* Audio can play without the album jacket. */ }
        return MusicCatalog.Song.remote(MusicSource.stable("siren", cid), "https", "siren:" + cid,
            MusicSource.https(song.getString("sourceUrl"), true).toString(), cover,
            song.getString("name"), artist(song), album, 0);
    }

    static boolean owns(MusicCatalog.Song song) {
        return "https".equals(song.kind) && song.account.startsWith("siren:");
    }

    static String lyrics(MusicCatalog.Song song) throws Exception {
        JSONObject info = get("song/" + id(song.account.substring(6)));
        if (info.isNull("lyricUrl") || info.getString("lyricUrl").isEmpty()) return "";
        return MusicSource.readText(MusicSource.https(info.getString("lyricUrl"), true), 512 * 1024);
    }
}
