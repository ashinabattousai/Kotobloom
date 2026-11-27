package com.kotobloom.app;

import android.net.Uri;
import android.util.Base64;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.zip.InflaterInputStream;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Reads timed lyrics by the original platform ID of an imported LX song. */
final class LxPlatformLyrics {
    private static final int LIMIT = 256 * 1024;
    private static final byte[] KUWO_LYRIC_MASK = "yeelion".getBytes(StandardCharsets.US_ASCII);

    static String lookup(MusicCatalog.Song song) throws IOException, JSONException {
        JSONObject info = new JSONObject(song.remote);
        String id = info.optString("songmid");
        switch (info.optString("source")) {
            case "tx": return id.matches("[A-Za-z0-9]{8,32}") ? qq(id) : "";
            case "wy": return id.matches("[0-9]{1,20}") ? netease(id) : "";
            case "kw": return id.matches("[0-9]{1,20}") ? kuwo(id) : "";
            case "kg":
                String hash = info.optString("hash", id);
                return hash.matches("[A-Fa-f0-9]{32}") ? kugou(song, hash) : "";
            default: return "";
        }
    }

    private static String qq(String id) throws IOException, JSONException {
        Uri url = Uri.parse("https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg").buildUpon()
                .appendQueryParameter("songmid", id).appendQueryParameter("format", "json")
                .appendQueryParameter("inCharset", "utf8").appendQueryParameter("outCharset", "utf-8")
                .appendQueryParameter("platform", "yqq").appendQueryParameter("loginUin", "0")
                .appendQueryParameter("hostUin", "0").build();
        JSONObject result = json(url, "https://y.qq.com/portal/player.html");
        if (result.optInt("code", -1) != 0) return "";
        return withTranslation(base64(result.optString("lyric")), base64(result.optString("trans")));
    }

    private static String netease(String id) throws IOException, JSONException {
        Uri url = Uri.parse("https://music.163.com/api/song/lyric").buildUpon()
                .appendQueryParameter("id", id).appendQueryParameter("lv", "1")
                .appendQueryParameter("kv", "1").appendQueryParameter("tv", "-1").build();
        JSONObject result = json(url, "https://music.163.com/");
        if (result.optInt("code", -1) != 200) return "";
        JSONObject original = result.optJSONObject("lrc"), translation = result.optJSONObject("tlyric");
        return original == null ? "" : withTranslation(original.optString("lyric"),
                translation == null ? "" : translation.optString("lyric"));
    }

    private static String kuwo(String id) throws IOException {
        Uri url = Uri.parse("https://mlyric.kuwo.cn/mobi.s").buildUpon()
                .appendQueryParameter("f", "web").appendQueryParameter("type", "lyric")
                .appendQueryParameter("lrcx", "1").appendQueryParameter("rid", id)
                .appendQueryParameter("encode", "utf8").build();
        byte[] raw = request(url, "");
        String header = new String(raw, 0, Math.min(raw.length, 512), StandardCharsets.US_ASCII);
        int start = header.indexOf("\r\n\r\n") + 4;
        if (start < 4 || !header.regionMatches(true, 0, "tp=content", 0, 10)) return "";
        ByteArrayInputStream compressed = new ByteArrayInputStream(raw, start, raw.length - start);
        byte[] payload = Base64.decode(MusicSource.bytes(new InflaterInputStream(compressed), LIMIT), Base64.DEFAULT);
        for (int i = 0; i < payload.length; i++) payload[i] ^= KUWO_LYRIC_MASK[i % KUWO_LYRIC_MASK.length];
        return new String(payload, StandardCharsets.UTF_8).replaceAll("<-?\\d+,-?\\d+(?:,-?\\d+)?>", "");
    }

    private static String kugou(MusicCatalog.Song song, String hash) throws IOException, JSONException {
        Uri search = Uri.parse("https://lyrics.kugou.com/search").buildUpon()
                .appendQueryParameter("ver", "1").appendQueryParameter("man", "yes")
                .appendQueryParameter("client", "pc").appendQueryParameter("keyword", song.title)
                .appendQueryParameter("hash", hash).appendQueryParameter("time", Integer.toString(song.duration))
                .appendQueryParameter("lrctxt", "1").build();
        JSONArray rows = json(search, "").optJSONArray("candidates");
        JSONObject match = rows == null ? null : rows.optJSONObject(0);
        if (match == null) return "";
        String id = match.optString("id"), key = match.optString("accesskey");
        if (!id.matches("[0-9]{1,20}") || key.isEmpty() || key.length() > 256) return "";
        Uri download = Uri.parse("https://lyrics.kugou.com/download").buildUpon()
                .appendQueryParameter("ver", "1").appendQueryParameter("client", "pc")
                .appendQueryParameter("id", id).appendQueryParameter("accesskey", key)
                .appendQueryParameter("fmt", "lrc").appendQueryParameter("charset", "utf8").build();
        return base64(json(download, "").optString("content"));
    }

    private static String withTranslation(String original, String translation) {
        if (!MusicSource.hasSyncedLyrics(original)) return "";
        return MusicSource.hasSyncedLyrics(translation) ? original + "\n" + translation : original;
    }

    private static String base64(String value) {
        try { return new String(Base64.decode(value, Base64.DEFAULT), StandardCharsets.UTF_8); }
        catch (IllegalArgumentException invalid) { return ""; }
    }

    private static JSONObject json(Uri address, String referer) throws IOException, JSONException {
        return new JSONObject(new String(request(address, referer), StandardCharsets.UTF_8));
    }

    private static byte[] request(Uri address, String referer) throws IOException {
        HttpsURLConnection link = MusicSource.connect(new URL(address.toString()));
        try {
            link.setConnectTimeout(3000);
            link.setReadTimeout(3500);
            link.setUseCaches(false);
            link.setRequestProperty("User-Agent", "Kotobloom");
            if (!referer.isEmpty()) link.setRequestProperty("Referer", referer);
            if (link.getResponseCode() != 200) return new byte[0];
            return MusicSource.bytes(link.getInputStream(), LIMIT);
        } finally { link.disconnect(); }
    }
}
