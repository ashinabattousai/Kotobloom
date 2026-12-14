package com.kotobloom.app;

import android.net.Uri;
import android.icu.text.Transliterator;
import java.io.IOException;
import java.net.URL;
import java.text.Normalizer;
import java.util.*;
import org.json.*;

/** Online resolver for LX metadata. Stream links expire; resolve them at playback time. */
final class PublicLxAudio {
    private static final String SEARCH = "https://music.163.com/api/search/get";
    private static final String API = "https://music-api.gdstudio.xyz/api.php";
    private static final ThreadLocal<Transliterator> SIMPLIFIED = new ThreadLocal<Transliterator>() {
        @Override protected Transliterator initialValue() { return Transliterator.getInstance("Traditional-Simplified"); }
    };

    // A seek may reopen the stream at a byte offset. Keep the same encoding
    // for the current song only. Never persist signed URLs or song audio.
    private static volatile Resolution recent;
    private static final class Resolution {
        final String id;
        final URL stream;
        final long created = android.os.SystemClock.elapsedRealtime();
        Resolution(String id, URL stream) { this.id = id; this.stream = stream; }
    }

    static void invalidate(String id) {
        Resolution last = recent;
        if (last != null && last.id.equals(id)) recent = null;
    }

    static URL resolve(MusicCatalog.Song song) throws Exception {
        Resolution last = recent;
        if (last != null && last.id.equals(song.id) &&
                android.os.SystemClock.elapsedRealtime() - last.created < 600000L) return last.stream;
        URL stream = resolveFresh(song);
        recent = new Resolution(song.id, stream);
        return stream;
    }

    private static URL resolveFresh(MusicCatalog.Song song) throws Exception {
        JSONObject meta = new JSONObject(song.remote);
        LinkedHashSet<String> ids = new LinkedHashSet<>();
        if ("wy".equals(meta.optString("source"))) ids.add(meta.getString("songmid"));
        else {
            String title = song.title.replaceFirst("\\s*[(（][^()（）]*(?:[\\p{IsHan}])[^()（）]*[)）]$", "").trim();
            if (song.title.toLowerCase(Locale.ROOT).matches(".*(?:remix|mix|live|cover|solo|inst|现场|伴奏|翻唱|版).*")) title = song.title;
            String endpoint = SEARCH+"?s="+Uri.encode(title)+"&type=1&limit=40";
            JSONArray rows = new JSONObject(read(endpoint,1048576)).getJSONObject("result").optJSONArray("songs");
            Set<String> artists = new HashSet<>();
            for (String name : song.artist.split("[、,，;/]")) artists.add(key(name.replaceFirst("\\s*[（(].*$","")));
            for (int i=0; rows!=null && i<rows.length() && ids.size()<3; i++) {
                JSONObject row = rows.getJSONObject(i);
                if (!key(row.optString("name")).equals(key(title)) || song.duration<=0 ||
                        Math.abs(row.optLong("duration")-song.duration)>3000) continue;
                JSONArray credits = row.optJSONArray("artists");
                boolean match=false;
                for(int j=0; credits!=null && j<credits.length(); j++){
                    JSONObject artist=credits.getJSONObject(j);
                    if (artists.contains(key(artist.optString("name"))) || aliasMatches(artists,artist.optJSONArray("alias"))) match=true;
                }
                if (match) ids.add(row.getString("id"));
            }
        }
        if(ids.isEmpty()) throw new IOException("没有匹配到同一录音的在线版本。");
        URL preview = null;
        // The standard bitrate endpoints use the same verified NetEase ID.
        // Never accept a short sample while another full candidate is available.
        long deadline = android.os.SystemClock.elapsedRealtime() + 11000;
        for (String id : ids) {
            if (!id.matches("[0-9]{1,20}")) continue;
            for (Provider provider : Provider.values()) {
                if (Thread.currentThread().isInterrupted()) throw new InterruptedException();
                if (android.os.SystemClock.elapsedRealtime() >= deadline) break;
                try {
                    URL url = candidate(provider, song, id);
                    if (url == null) continue;
                    long size = rangeSize(url);
                    if (size <= 0) continue;
                    if (likelyFull(size, song.duration)) return url;
                    if (preview == null) preview = url;
                } catch (IOException | JSONException unavailable) {
                    if (Thread.currentThread().isInterrupted()) throw new InterruptedException();
                }
            }
        }
        if (preview != null) return preview;
        throw new IOException("当前在线音源没有提供这首歌的可播放版本。");
    }

    private enum Provider { GD, HELLO_WORLD, QING_LIANG, SU_YIN }

    private static URL candidate(Provider provider, MusicCatalog.Song song, String id) throws Exception {
        if (provider == Provider.QING_LIANG) return standardStream(song, id);
        if (provider == Provider.SU_YIN)
            return publicTrack(new JSONObject(read("https://oiapi.net/api/Music_163?id=" + id, 65536)), id);
        String endpoint = provider == Provider.GD
                ? API + "?types=url&source=netease&id=" + id + "&br=128"
                : "https://mcp.nianxinxz.com/share/ceshi/wy.php?id=" + id + "&level=standard";
        JSONObject result = new JSONObject(read(endpoint, 65536));
        if (result.optBoolean("trial") || result.optBoolean("pay") || !result.isNull("freeTrialInfo")
                || (result.has("id") && !id.equals(result.optString("id")))) return null;
        if (provider == Provider.GD ? result.optLong("size") <= 0 : result.optInt("code") != 200)
            return null;
        return streamUrl(result.optString("url"));
    }

    // A conservative 64 kb/s floor for standard streams. The actual player
    // duration still controls the timeline and the visible preview label.
    static boolean likelyFull(long size, long durationMs) {
        return size >= Math.max(1024L, durationMs * 8L);
    }

    // pdone/lx-music-source, qingliang. Only send a numeric catalogue ID.
    // This endpoint returns a title and credits instead of echoing the ID.
    private static URL standardStream(MusicCatalog.Song song, String id) throws Exception {
        String endpoint = "https://api.yutangxiaowu.cn/api/music/Song_V1?level=standard&type=json&url=" + id;
        JSONObject data = new JSONObject(read(endpoint, 262144));
        if (data.optInt("status") != 200 || data.optBoolean("trial") || data.optBoolean("pay") ||
                !data.isNull("freeTrialInfo")) return null;
        String name = key(data.optString("name"));
        if (name.isEmpty() || (!name.equals(key(song.title)) &&
                !name.equals(key(song.title.replaceFirst("\\s*[(（][^()（）]*[)）]$", ""))))) return null;
        Set<String> artists = new HashSet<>();
        for (String credit : song.artist.split("[、,，;/]")) {
            String artist = key(credit.replaceFirst("\\s*[（(].*$",""));
            if (!artist.isEmpty()) artists.add(artist);
        }
        boolean match = false;
        for (String credit : data.optString("ar_name").split("[、,，;/]")) {
            if (artists.contains(key(credit))) match = true;
        }
        if (!match) return null;
        return streamUrl(data.optString("url"));
    }

    private static long rangeSize(URL stream) throws IOException {
        javax.net.ssl.HttpsURLConnection probe = MusicSource.connect(stream);
        try {
            probe.setConnectTimeout(3000);
            probe.setReadTimeout(3500);
            probe.setRequestProperty("Range", "bytes=0-1");
            if (probe.getResponseCode() != 206) return -1;
            String range = probe.getHeaderField("Content-Range");
            if (range == null || !range.matches("bytes 0-1/[0-9]{1,12}")) return -1;
            String type = probe.getContentType();
            if (type == null || !(type.startsWith("audio/") || type.startsWith("application/octet-stream"))) return -1;
            return Long.parseLong(range.substring(range.indexOf('/') + 1));
        } finally { probe.disconnect(); }
    }

    // Only accept the requested recording from the public catalogue. Do not
    // treat a search result, paid track, or error redirect as a playable URL.
    static URL publicTrack(JSONObject response, String id) throws IOException {
        if (response.optInt("code", -1) != 0) return null;
        JSONObject data = response.optJSONObject("data");
        JSONArray items = data == null ? null : data.optJSONArray("items");
        if (items == null) items = response.optJSONArray("data");
        JSONObject item = items == null ? data : items.optJSONObject(0);
        if (item == null || !id.equals(item.optString("id")) ||
                item.optBoolean("pay", true) || item.optBoolean("trial") || !item.isNull("freeTrialInfo")) return null;
        return streamUrl(item.optString("url"));
    }

    private static URL streamUrl(String link) throws IOException {
        if (link.startsWith("http://")) link = "https://" + link.substring(7);
        URL url = MusicSource.https(link,true);
        String host=url.getHost().toLowerCase(Locale.ROOT);
        return (host.endsWith(".music.126.net") || host.endsWith(".music.163.com"))
                && url.getPort() == -1 ? url : null;
    }

    private static String read(String endpoint,int limit) throws Exception {
        for(int attempt=0; ;attempt++){
            javax.net.ssl.HttpsURLConnection connection=MusicSource.connect(new URL(endpoint));
            try {
                connection.setConnectTimeout(2500);
                connection.setReadTimeout(3200);
                int status=connection.getResponseCode();
                if(status==200)return new String(MusicSource.bytes(connection.getInputStream(),limit),java.nio.charset.StandardCharsets.UTF_8);
                if(!endpoint.startsWith(SEARCH) || attempt==1 || (status!=502 && status!=503 && status!=504))
                    throw new IOException("音源返回 HTTP "+status+"。");
            } finally { connection.disconnect(); }
            Thread.sleep(1000);
        }
    }

    private static boolean aliasMatches(Set<String> names,JSONArray aliases){
        for(int j=0;aliases!=null && j<aliases.length();j++) if(names.contains(key(aliases.optString(j))))return true;
        return false;
    }
    private static String key(String value){
        String text=Normalizer.normalize(value,Normalizer.Form.NFKC).toLowerCase(Locale.ROOT);
        // Official platform credits for artists commonly exported under a translated name.
        if("志方晶子".equals(text))text="志方あきこ";
        if("中島みゆき".equals(text))text="中岛美雪";
        if(android.os.Build.VERSION.SDK_INT>=29)text=SIMPLIFIED.get().transliterate(text);
        return text.replaceAll("[\\p{Z}\\p{P}]","");
    }
}
