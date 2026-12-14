package com.kotobloom.app;

import android.content.Context;
import android.util.AtomicFile;
import java.io.*;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.charset.*;
import java.util.*;
import java.util.regex.*;
import org.json.*;

/** Stores user-selected scripts and resolves imported LX tracks with the active source. */
final class LxMusic {
    static final int SCRIPT_LIMIT = 512 * 1024;
    private static final int MAX_SOURCES = 12;
    private static final Object STORAGE = new Object();
    private final Context context;
    private final AtomicFile file;

    LxMusic(Context context) {
        this.context = context.getApplicationContext();
        file = new AtomicFile(new File(this.context.getFilesDir(), "lx-music-source.json"));
    }

    JSONObject install(byte[] data, String name, String hosts) throws Exception {
        String script;
        try {
            script = StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(data)).toString().replaceFirst("^\uFEFF", "");
        } catch (CharacterCodingException error) { throw new IOException("洛雪脚本须为 UTF-8 JavaScript 文件。"); }
        if (script.trim().isEmpty() || script.indexOf('\0') >= 0 || data.length > SCRIPT_LIMIT) {
            throw new IOException("请选择 512 KB 以内的洛雪 JavaScript 音源。");
        }
        Matcher meta = Pattern.compile("(?m)^\\s*(?:\\*|//)?\\s*@name\\s+([^\\r\\n]+)").matcher(script);
        String label = MusicSource.label(meta.find() ? meta.group(1) : name);
        if (label.isEmpty()) label = "洛雪自定义源";
        Set<String> domains = normalizeHosts(hosts);
        Object declared = LxScriptRuntime.execute(context, new JSONObject().put("type","start").put("action","inspect")
                .put("name", label).put("code", script), domains);
        if (!(declared instanceof JSONObject) || ((JSONObject)declared).length() == 0)
            throw new IOException("脚本没有声明可播放的洛雪平台。");
        JSONObject output = new JSONObject().put("name", label).put("hosts", new JSONArray(domains))
                .put("platforms", declared).put("code", script);
        String id = sourceId(script);
        synchronized (STORAGE) {
            JSONObject config = read();
            JSONObject sources = config.getJSONObject("sources");
            if (!sources.has(id) && sources.length() >= MAX_SOURCES) throw new IOException("洛雪音源最多保存 12 个。");
            sources.put(id, output);
            config.put("active", id);
            write(config);
            return publicSettings(config);
        }
    }

    JSONObject changeHosts(String domains) throws Exception {
        Set<String> names = normalizeHosts(domains);
        synchronized (STORAGE) {
            JSONObject config = read();
            require(config).put("hosts", new JSONArray(names));
            write(config);
            return publicSettings(config);
        }
    }

    JSONObject select(String id) throws Exception {
        synchronized (STORAGE) {
            JSONObject config = read();
            if (!config.getJSONObject("sources").has(id)) throw new IOException("找不到此洛雪音源。");
            config.put("active", id);
            write(config);
            return publicSettings(config);
        }
    }

    private void write(JSONObject output) throws IOException {
        synchronized (STORAGE) {
            FileOutputStream stream = file.startWrite();
            try {
                stream.write(output.toString().getBytes(StandardCharsets.UTF_8));
                file.finishWrite(stream);
            } catch (IOException error) { file.failWrite(stream); throw error; }
        }
    }

    JSONObject status() throws Exception { return publicSettings(read()); }
    boolean installed() { synchronized (STORAGE) { return file.getBaseFile().isFile(); } }
    JSONObject remove() throws Exception {
        synchronized (STORAGE) {
            JSONObject config = read();
            JSONObject sources = config.getJSONObject("sources");
            sources.remove(config.optString("active"));
            Iterator<String> remaining = sources.keys();
            config.put("active", remaining.hasNext() ? remaining.next() : "");
            if (sources.length() == 0) file.delete();
            else write(config);
            return publicSettings(config);
        }
    }

    URL audio(MusicCatalog.Song song) throws Exception {
        JSONObject config = require(read());
        Object value = resolve(config, song, "musicUrl");
        if (!(value instanceof String) || ((String)value).isEmpty()) throw new IOException("洛雪音源没有返回可用播放地址。");
        String address = (String)value;
        // Some scripts return an HTTP link for a CDN that also serves it over TLS.
        if (address.regionMatches(true, 0, "http://", 0, 7)) address = "https" + address.substring(4);
        return LxScriptRuntime.allowedUrl(address, hosts(config.optJSONArray("hosts")));
    }

    URL artwork(MusicCatalog.Song song) throws Exception {
        JSONObject config = require(read());
        JSONObject capability = config.getJSONObject("platforms").optJSONObject(new JSONObject(song.remote).optString("source"));
        if (capability == null || !capability.optBoolean("pic")) return null;
        Object value = resolve(config, song, "pic");
        if (!(value instanceof String) || ((String)value).isEmpty()) return null;
        return LxScriptRuntime.allowedUrl((String)value, hosts(config.optJSONArray("hosts")));
    }

    String lyrics(MusicCatalog.Song song) throws Exception {
        return lyrics(require(read()), song);
    }

    String alternateLyrics(MusicCatalog.Song song) throws Exception {
        JSONObject config = read();
        JSONObject sources = config.getJSONObject("sources");
        Iterator<String> ids = sources.keys();
        while (ids.hasNext() && !Thread.currentThread().isInterrupted()) {
            String id = ids.next();
            if (id.equals(config.optString("active"))) continue;
            try {
                String text = lyrics(sources.getJSONObject(id), song);
                if (MusicSource.hasSyncedLyrics(text)) return text;
            } catch (Exception ignored) { }
        }
        return "";
    }

    private String lyrics(JSONObject config, MusicCatalog.Song song) throws Exception {
        JSONObject metadata = new JSONObject(song.remote);
        JSONObject capability = config.getJSONObject("platforms").optJSONObject(metadata.optString("source"));
        if (capability == null || !capability.optBoolean("lyric")) return "";
        Object value = resolve(config, song, "lyric");
        if (value instanceof String) return (String)value;
        if (!(value instanceof JSONObject)) return "";
        JSONObject rows = (JSONObject)value;
        String lyric = rows.optString("lyric");
        String translation = rows.optString("tlyric");
        return translation.isEmpty() ? lyric : lyric + "\n" + translation;
    }

    private Object resolve(JSONObject settings, MusicCatalog.Song song, String action) throws Exception {
        JSONObject info = new JSONObject(song.remote);
        JSONArray qualities = info.optJSONArray("qualities");
        info.remove("qualities");
        return LxScriptRuntime.execute(context, new JSONObject().put("type","start").put("action",action)
                .put("name",settings.getString("name")).put("code",settings.getString("code"))
                .put("source",info.getString("source")).put("qualities",qualities).put("musicInfo",info),
                hosts(settings.optJSONArray("hosts")));
    }

    private JSONObject require(JSONObject config) throws Exception {
        JSONObject row = config.getJSONObject("sources").optJSONObject(config.optString("active"));
        if (row == null) throw new IOException("请先导入洛雪自定义音源。");
        return row;
    }

    private static String sourceId(String script) { return MusicSource.stable("lx-source", script); }

    private JSONObject read() throws Exception {
        synchronized (STORAGE) {
            try (InputStream in = file.openRead()) {
                int limit = MAX_SOURCES * (SCRIPT_LIMIT * 6 + 10_000);
                JSONObject row = new JSONObject(new String(MusicSource.bytes(in, limit), StandardCharsets.UTF_8));
                if (row.has("sources")) return row;
                String id = sourceId(row.getString("code"));
                return new JSONObject().put("active", id).put("sources", new JSONObject().put(id, row));
            } catch (FileNotFoundException missing) { return new JSONObject().put("sources", new JSONObject()); }
        }
    }

    private JSONObject publicSettings(JSONObject config) throws JSONException {
        JSONObject result = new JSONObject();
        JSONObject sources = config.getJSONObject("sources");
        JSONArray list = new JSONArray();
        Iterator<String> keys = sources.keys();
        while (keys.hasNext()) {
            String id = keys.next();
            list.put(new JSONObject().put("id", id).put("name", sources.getJSONObject(id).getString("name")));
        }
        String active = config.optString("active");
        JSONObject row = sources.optJSONObject(active);
        if (row != null) {
            result.put("name", row.optString("name")).put("hosts", row.optJSONArray("hosts"))
                    .put("platforms", row.optJSONObject("platforms"));
        }
        return result.put("active", active).put("sources", list);
    }

    private static Set<String> hosts(JSONArray hosts) {
        Set<String> set = new LinkedHashSet<>();
        if (hosts != null) for (int i = 0; i < hosts.length(); i++) set.add(hosts.optString(i));
        return set;
    }

    private static Set<String> normalizeHosts(String text) throws IOException {
        Set<String> names = new LinkedHashSet<>();
        for (String item : text.trim().split("[\\s,，;；]+")) {
            if (item.isEmpty()) continue;
            String name = item.toLowerCase(Locale.ROOT);
            if (!name.matches("(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z][a-z0-9-]{1,62}")
                    || name.endsWith(".local") || name.endsWith(".localhost") || names.size() >= 24)
                throw new IOException("请填写完整域名，每行一个，最多 24 个。");
            names.add(name);
        }
        return names;
    }

    /** Accept only metadata recognized by the LX compatibility interface. */
    static MusicCatalog.Song fromTrack(JSONObject row) throws JSONException {
        if (row == null) return null;
        String platform = row.optString("source");
        if (!Arrays.asList("kw","kg","tx","wy","mg").contains(platform)) return null;
        JSONObject meta = row.optJSONObject("meta");
        if (meta == null) meta = row;
        String id = meta.optString("songId", row.optString("songmid", row.optString("id")));
        String hash = meta.optString("hash", row.optString("hash"));
        if (platform.equals("kg") && !hash.isEmpty()) id = hash;
        if (!id.matches("[A-Za-z0-9_-]{1,128}")) return null;
        String name = MusicSource.label(row.optString("name"));
        String artist = MusicSource.label(row.optString("singer"));
        String album = MusicSource.label(meta.optString("albumName", row.optString("albumName")));
        String interval = row.optString("interval");
        int duration = 0;
        if (interval.matches("\\d{1,3}:\\d\\d")) {
            String[] parts = interval.split(":");
            duration = (Integer.parseInt(parts[0]) * 60 + Integer.parseInt(parts[1])) * 1000;
        }
        JSONObject info = new JSONObject().put("source",platform).put("platform",platform)
                .put("name",name).put("title",name).put("singer",artist).put("artist",artist)
                .put("albumName",album).put("album",album).put("interval",interval).put("duration",duration / 1000);
        for (String alias : Arrays.asList("id","songmid","songId","songid","musicId","musicid","mid","rid","copyrightId"))
            info.put(alias, id);
        for (String key : Arrays.asList("albumId","hash","audioId","strMediaMid","albumMid","copyrightId")) {
            String value = meta.optString(key, row.optString(key));
            if (value.matches("[A-Za-z0-9_-]{1,128}")) info.put(key, value);
        }
        if (platform.equals("tx") && meta.optString("id").matches("\\d{1,24}")) info.put("songId",meta.optString("id"));
        JSONArray qualitys = meta.optJSONArray("qualitys");
        if (qualitys == null) qualitys = row.optJSONArray("types");
        JSONArray qualities = new JSONArray(), types = new JSONArray();
        JSONObject keyed = new JSONObject();
        if (qualitys != null) for (int i = 0; i < qualitys.length() && qualities.length() < 4; i++) {
            JSONObject entry = qualitys.optJSONObject(i);
            if (entry == null) continue;
            String quality = entry.optString("type");
            if (!Arrays.asList("128k","320k","flac","flac24bit").contains(quality)) continue;
            JSONObject type = new JSONObject().put("type", quality);
            String qualityHash = entry.optString("hash");
            if (qualityHash.matches("[a-fA-F0-9]{16,64}")) type.put("hash",qualityHash);
            String size = entry.optString("size");
            if (size.matches("[0-9.]{1,12}[ ]?(?:KB|MB|GB)")) type.put("size",size);
            types.put(type);keyed.put(quality,type);qualities.put(quality);
        }
        info.put("types",types).put("_types",keyed).put("qualities",qualities);
        return MusicCatalog.Song.remote(MusicSource.stable("lx-" + platform, id), "lx", platform, info.toString(),
                albumArt(meta, platform), name, artist, album, duration);
    }

    // Playlist metadata is untrusted. Never use arbitrary addresses as artwork.
    private static String albumArt(JSONObject meta, String platform) {
        String url = meta.optString("picUrl");
        if (url.length() > 1024) return "";
        if (url.startsWith("http://")) url = "https://" + url.substring(7);
        try {
            java.net.URL parsed = MusicSource.https(url, true);
            if (parsed.getPort() != -1 || parsed.getUserInfo() != null) return "";
            String host = parsed.getHost().toLowerCase(Locale.ROOT);
            if (("tx".equals(platform) && host.equals("y.gtimg.cn"))
                    || ("wy".equals(platform) && host.matches("p[0-9]+[.]music[.]126[.]net"))
                    || ("kw".equals(platform) && host.equals("img1.kwcdn.kuwo.cn"))
                    || ("kg".equals(platform) && host.equals("imge.kugou.com"))) return url;
        } catch (IOException ignored) { }
        return "";
    }
}
