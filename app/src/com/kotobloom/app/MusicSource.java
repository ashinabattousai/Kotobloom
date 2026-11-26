package com.kotobloom.app;

import android.content.Context;
import android.net.Uri;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

/** A Navidrome/OpenSubsonic account and the HTTPS requests it authorizes. */
final class MusicSource {
    private static final String KEY = "kotobloom.music-source";
    private final Context context;

    MusicSource(Context context) { this.context = context; }

    Profile profile() throws Exception {
        String encrypted = context.getSharedPreferences(KEY, Context.MODE_PRIVATE).getString("account", "");
        if (encrypted.isEmpty()) return null;
        String[] parts = encrypted.split(":", 2);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, secret(), new GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP)));
        return new Profile(new JSONObject(new String(cipher.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)), StandardCharsets.UTF_8)));
    }

    void save(Profile profile) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, secret());
        JSONObject row = new JSONObject();
        row.put("server", profile.base).put("user", profile.user).put("secret", profile.password);
        String encrypted = Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP) + ":"
                + Base64.encodeToString(cipher.doFinal(row.toString().getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
        if (!context.getSharedPreferences(KEY, Context.MODE_PRIVATE).edit().putString("account", encrypted).commit())
            throw new IOException("无法保存音源设置。");
    }

    void forget() { context.getSharedPreferences(KEY, Context.MODE_PRIVATE).edit().remove("account").apply(); }

    private static synchronized SecretKey secret() throws Exception {
        KeyStore keys = KeyStore.getInstance("AndroidKeyStore");
        keys.load(null);
        Key key = keys.getKey(KEY, null);
        if (key != null) return (SecretKey)key;
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return generator.generateKey();
    }

    static final class Profile {
        final String base, user, password, account;

        Profile(JSONObject input) throws IOException {
            base = https(input.optString("server").trim().replaceFirst("/+$", ""), false).toString();
            user = input.optString("user").trim();
            password = input.optString("secret");
            if (user.isEmpty() || user.length() > 160 || password.isEmpty() || password.length() > 512)
                throw new IOException("请输入有效的 Navidrome 用户名和密码。");
            account = stable("navidrome", base + "\n" + user);
        }

        JSONObject publicInfo() throws JSONException { return new JSONObject().put("server", base).put("user", user); }

        URL endpoint(String method, String... pairs) throws Exception {
            String salt = UUID.randomUUID().toString().replace("-", "");
            byte[] digest = MessageDigest.getInstance("MD5").digest((password + salt).getBytes(StandardCharsets.UTF_8));
            StringBuilder token = new StringBuilder(32);
            for (byte value : digest) token.append(Character.forDigit((value >> 4) & 15, 16)).append(Character.forDigit(value & 15, 16));
            Uri.Builder url = Uri.parse(base + "/rest/" + method + ".view").buildUpon()
                    .appendQueryParameter("u", user).appendQueryParameter("s", salt).appendQueryParameter("t", token.toString())
                    .appendQueryParameter("v", "1.16.1").appendQueryParameter("c", "Kotobloom").appendQueryParameter("f", "json");
            for (int i = 0; i < pairs.length; i += 2) url.appendQueryParameter(pairs[i], pairs[i + 1]);
            return new URL(url.build().toString());
        }

        JSONObject request(String method, String... pairs) throws Exception {
            String data = readText(endpoint(method, pairs), 4 * 1024 * 1024);
            JSONObject response = new JSONObject(data).optJSONObject("subsonic-response");
            if (response == null) throw new IOException("服务器未返回 OpenSubsonic 数据。");
            if (!"ok".equals(response.optString("status"))) {
                int code = response.optJSONObject("error") == null ? 0 : response.optJSONObject("error").optInt("code");
                throw new IOException("音源请求失败（OpenSubsonic " + code + "）。请检查账号或曲目权限。");
            }
            return response;
        }

        MusicCatalog.Song track(JSONObject row) {
            String id = row.optString("id");
            if (id.isEmpty() || id.length() > 256) return null;
            return MusicCatalog.Song.remote(stable(account, id), "navidrome", account, id,
                    label(row.optString("coverArt")), label(row.optString("title")),
                    label(row.optString("artist")), label(row.optString("album")),
                    (int)Math.min(Integer.MAX_VALUE, Math.max(0, row.optLong("duration")) * 1000d));
        }
    }

    Profile require() throws Exception {
        Profile profile = profile();
        if (profile == null) throw new IOException("请先配置 Navidrome 音源。");
        return profile;
    }

    Profile forSong(MusicCatalog.Song song) throws Exception {
        Profile account = require();
        if (!account.account.equals(song.account)) throw new IOException("请连接这首歌原来所属的 Navidrome 音源。");
        return account;
    }

    URL audio(MusicCatalog.Song song) throws Exception {
        if (song.kind.equals("https")) return https(song.remote, true);
        if (song.kind.equals("lx")) return new LxMusic(context).audio(song);
        return forSong(song).endpoint("stream", "id", song.remote);
    }

    URL artwork(MusicCatalog.Song song) throws Exception {
        return forSong(song).endpoint("getCoverArt", "id", song.art, "size", "480");
    }

    String lyrics(MusicCatalog.Song song) throws Exception {
        if (!song.kind.equals("navidrome")) return "";
        Profile profile = forSong(song);
        JSONObject list = null;
        try { list = profile.request("getLyricsBySongId", "id", song.remote).optJSONObject("lyricsList"); }
        catch (IOException ignored) { }
        JSONArray variants = list == null ? null : list.optJSONArray("structuredLyrics");
        if (variants == null) return legacyLyrics(profile, song);
        StringBuilder lrc = new StringBuilder();
        java.util.Set<String> languages = new java.util.HashSet<>();
        for (int i = 0; i < variants.length() && languages.size() < 2; i++) {
            JSONObject variant = variants.optJSONObject(i);
            if (variant == null || !variant.optBoolean("synced")) continue;
            JSONArray lines = variant.optJSONArray("line");
            if (lines == null || lines.length() == 0 || !languages.add(variant.optString("lang"))) continue;
            long offset = variant.optLong("offset");
            for (int j = 0; j < lines.length() && lrc.length() < 220_000; j++) {
                JSONObject line = lines.optJSONObject(j);
                if (line == null || !line.has("start")) continue;
                long time = Math.max(0, Math.min(30_000_000, line.optLong("start") + offset));
                lrc.append(String.format(Locale.ROOT, "[%02d:%02d.%03d]", time / 60000, time / 1000 % 60, time % 1000))
                   .append(line.optString("value").replace('\r', ' ').replace('\n', ' ')).append('\n');
            }
        }
        return lrc.length() == 0 ? legacyLyrics(profile, song) : lrc.toString();
    }

    private String legacyLyrics(Profile profile, MusicCatalog.Song song) throws Exception {
        JSONObject result = profile.request("getLyrics", "artist", song.artist, "title", song.title).optJSONObject("lyrics");
        if (result == null) return "";
        String text = result.optString("value");
        return java.util.regex.Pattern.compile("(?m)^\\s*\\[\\d{1,3}:\\d{2}").matcher(text).find()
                ? text.substring(0, Math.min(text.length(), 220_000)) : "";
    }

    static URL https(String raw, boolean allowQuery) throws IOException {
        if (raw == null || raw.length() > 2048) throw new IOException("请输入有效的 HTTPS 地址。");
        try {
            URI value = new URI(raw);
            if (!"https".equalsIgnoreCase(value.getScheme()) || value.getHost() == null || value.getUserInfo() != null
                    || value.getFragment() != null || (!allowQuery && value.getRawQuery() != null)) throw new URISyntaxException(raw, "https");
            return value.toURL();
        } catch (Exception error) { throw new IOException("请输入有效的 HTTPS 地址。"); }
    }

    static HttpsURLConnection connect(URL url) throws IOException {
        HttpsURLConnection connection = (HttpsURLConnection)url.openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setConnectTimeout(9000);
        connection.setReadTimeout(12000);
        return connection;
    }

    static String readText(URL url, int limit) throws IOException {
        HttpsURLConnection connection = connect(url);
        try {
            int status = connection.getResponseCode();
            if (status != 200) throw new IOException("音源返回 HTTP " + status + "。");
            return new String(bytes(connection.getInputStream(), limit), StandardCharsets.UTF_8);
        } finally { connection.disconnect(); }
    }

    static byte[] bytes(InputStream input, int limit) throws IOException {
        if (input == null) throw new IOException("读取失败。");
        try (InputStream in = input; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[16384];
            int count;
            while ((count = in.read(buffer)) != -1) {
                if (out.size() + count > limit) throw new IOException("文件超过大小上限。");
                out.write(buffer, 0, count);
            }
            return out.toByteArray();
        }
    }

    static String stable(String namespace, String value) {
        return UUID.nameUUIDFromBytes((namespace + "\n" + value).getBytes(StandardCharsets.UTF_8)).toString();
    }
    static String label(String value) {
        String text = value == null ? "" : value.replaceAll("[\\p{Cc}\\u202a-\\u202e\\u2066-\\u2069]", "").trim();
        return text.substring(0, Math.min(160, text.length()));
    }
}
