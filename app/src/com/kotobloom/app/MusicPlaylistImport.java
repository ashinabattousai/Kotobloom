package com.kotobloom.app;

import android.content.Context;
import android.database.Cursor;
import android.provider.OpenableColumns;
import java.io.IOException;
import java.net.URL;
import java.util.*;
import org.json.*;

final class MusicPlaylistImport {
    private static final int MAX_TRACKS = 2000;

    static Result parse(Context context, String contents, String name, URL base,
                        MusicSource.Profile profile, List<MusicCatalog.Song> library) throws Exception {
        String document = contents.replaceFirst("^\uFEFF", "").trim();
        if (document.isEmpty()) throw new IOException("歌单是空的。");
        if (document.startsWith("{")) return folia(context, document, profile, library);
        return m3u(context, document, name, base, library);
    }

    static String decodeFile(byte[] bytes, int max) throws IOException {
        if (bytes.length > 2 && bytes[0] == 31 && bytes[1] == (byte)139) {
            bytes = MusicSource.bytes(new java.util.zip.GZIPInputStream(new java.io.ByteArrayInputStream(bytes)), max);
        }
        return new String(bytes, java.nio.charset.StandardCharsets.UTF_8).replaceFirst("^\uFEFF", "").trim();
    }

    static List<Result> lxPlaylists(JSONObject root) throws Exception {
        String type = root.optString("type");
        JSONArray lists;
        if (type.equals("playListPart_v2") || type.equals("playListPart")) {
            lists = new JSONArray().put(root.getJSONObject("data"));
        } else if (type.equals("playList_v2") || type.equals("playList")) {
            lists = root.getJSONArray("data");
        } else return Collections.emptyList();
        if (lists.length() > 80) throw new IOException("一次最多读取 80 张洛雪歌单。");
        List<Result> results = new ArrayList<>();
        for (int i = 0; i < lists.length(); i++) {
            JSONObject row = lists.optJSONObject(i);
            JSONArray tracks = row == null ? null : row.optJSONArray("list");
            if (tracks == null || tracks.length() == 0) continue;
            if (tracks.length() > MAX_TRACKS) throw new IOException("单张歌单最多支持 2,000 首。");
            Result parsed = new Result(row.optString("name"));
            for (int j = 0; j < tracks.length(); j++) parsed.add(LxMusic.fromTrack(tracks.optJSONObject(j)));
            results.add(parsed);
        }
        if (results.isEmpty()) throw new IOException("此洛雪备份里没有可读取的歌单。");
        return results;
    }

    private static Result folia(Context context, String document, MusicSource.Profile profile,
                                List<MusicCatalog.Song> library) throws Exception {
        JSONObject root = new JSONObject(document);
        if (!"folia-playlist".equals(root.optString("format")) || root.optInt("version") != 1)
            throw new IOException("此文件不是受支持的 Folia v1 歌单。");
        JSONObject playlist = root.getJSONObject("playlist");
        JSONArray entries = playlist.getJSONArray("entries");
        if (entries.length() > MAX_TRACKS) throw new IOException("歌单最多支持 2,000 首。");
        Result result = new Result(playlist.optString("name"));
        Map<String, List<MusicCatalog.Song>> candidates = new HashMap<>();
        for (int i = 0; i < entries.length(); i++) {
            JSONObject entry = entries.optJSONObject(i);
            if (entry == null) { result.skipped++; continue; }
            String kind = entry.optString("source");
            MusicCatalog.Song song = null;
            if (kind.equals("navidrome") && profile != null) {
                JSONObject source = entry.optJSONObject("navidrome");
                JSONObject metadata = entry.optJSONObject("song");
                if (source != null && metadata != null) {
                    String id = source.optString("id");
                    if (!id.isEmpty() && id.length() <= 256) {
                        long duration = metadata.optLong("durationMs", metadata.optLong("duration"));
                        song = MusicCatalog.Song.remote(MusicSource.stable(profile.account, id),
                                "navidrome", profile.account, id, MusicSource.label(source.optString("coverArtId")),
                                MusicSource.label(metadata.optString("name", metadata.optString("title"))),
                                artist(metadata), album(metadata),
                                (int)Math.max(0, Math.min(Integer.MAX_VALUE, duration)));
                    }
                }
            } else if (kind.equals("local")) {
                JSONObject local = entry.optJSONObject("local");
                if (local != null) {
                    if (candidates.isEmpty()) candidates = localIndex(context, library);
                    song = unique(candidates, local.optString("fileName", basename(local.optString("path"))),
                            local.optLong("durationMs"), local.optLong("fileSize"), context);
                }
            }
            result.add(song);
        }
        return result;
    }

    private static String album(JSONObject metadata) {
        JSONObject album = metadata.optJSONObject("album");
        return MusicSource.label(album == null ? metadata.optString("album") : album.optString("name"));
    }

    private static String artist(JSONObject metadata) {
        String artist = metadata.optString("artist");
        if (!artist.isEmpty()) return MusicSource.label(artist);
        JSONArray artists = metadata.optJSONArray("artists");
        if (artists == null || artists.length() == 0) return "";
        JSONObject first = artists.optJSONObject(0);
        return first == null ? MusicSource.label(artists.optString(0)) : MusicSource.label(first.optString("name"));
    }

    private static Result m3u(Context context, String document, String name, URL base,
                              List<MusicCatalog.Song> library) throws Exception {
        Result result = new Result(name);
        Map<String, List<MusicCatalog.Song>> candidates = null;
        String title = "";
        int duration = 0, count = 0;
        for (String raw : document.split("\\r?\\n")) {
            String line = raw.trim();
            if (line.isEmpty()) continue;
            if (line.startsWith("#EXT-X-")) throw new IOException("此入口导入歌曲清单，HLS 分段流不作为歌单导入。");
            if (line.startsWith("#EXTINF:")) {
                int comma = line.indexOf(',');
                if (comma > 8) {
                    try { duration = (int)Math.max(0, Math.min(Integer.MAX_VALUE, Double.parseDouble(line.substring(8, comma)) * 1000)); }
                    catch (NumberFormatException ignored) { duration = 0; }
                    title = line.substring(comma + 1);
                }
                continue;
            }
            if (line.startsWith("#")) continue;
            if (++count > MAX_TRACKS) throw new IOException("歌单最多支持 2,000 首。");
            MusicCatalog.Song song = null;
            if (base != null || line.regionMatches(true, 0, "https://", 0, 8)) {
                try {
                    URL url = MusicSource.https(base == null ? line : new URL(base, line).toString(), false);
                    String file = basename(android.net.Uri.decode(url.getPath()));
                    if (!file.toLowerCase(Locale.ROOT).matches(".*\\.(m3u8?|json)$")) {
                        song = MusicCatalog.Song.remote(MusicSource.stable("https", url.toString()), "https", "",
                                url.toString(), "", MusicSource.label(title.isEmpty() ? file : title), "", "", duration);
                    }
                } catch (Exception ignored) { }
            } else if (!line.contains("://")) {
                if (candidates == null) candidates = localIndex(context, library);
                song = unique(candidates, basename(line), duration, 0, context);
            }
            result.add(song);
            title = "";
            duration = 0;
        }
        return result;
    }

    private static Map<String, List<MusicCatalog.Song>> localIndex(Context context, List<MusicCatalog.Song> library) {
        Map<String, List<MusicCatalog.Song>> map = new HashMap<>();
        for (MusicCatalog.Song song : library) {
            if (!song.kind.equals("local")) continue;
            String name = song.fileName;
            if (name.isEmpty()) {
                try (Cursor row = context.getContentResolver().query(song.uri,
                        new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                    if (row != null && row.moveToFirst() && !row.isNull(0)) name = row.getString(0);
                } catch (RuntimeException ignored) { }
            }
            if (!name.isEmpty()) map.computeIfAbsent(name.toLowerCase(Locale.ROOT), unused -> new ArrayList<>()).add(song);
        }
        return map;
    }

    private static MusicCatalog.Song unique(Map<String, List<MusicCatalog.Song>> index, String name, long duration,
                                           long size, Context context) {
        List<MusicCatalog.Song> matches = index.get(name.toLowerCase(Locale.ROOT));
        if (matches == null) return null;
        MusicCatalog.Song chosen = null;
        for (MusicCatalog.Song song : matches) {
            boolean supported = duration <= 0 && size <= 0
                    || duration > 0 && song.duration > 0 && Math.abs(song.duration - duration) <= 1500;
            if (!supported && size > 0) {
                try (Cursor row = context.getContentResolver().query(song.uri,
                        new String[]{OpenableColumns.SIZE}, null, null, null)) {
                    supported = row != null && row.moveToFirst() && !row.isNull(0) && row.getLong(0) == size;
                } catch (RuntimeException ignored) { }
            }
            if (!supported) continue;
            if (chosen != null) return null;
            chosen = song;
        }
        return chosen;
    }

    static String basename(String input) {
        String path = input.replace('\\', '/');
        return path.substring(path.lastIndexOf('/') + 1);
    }

    static final class Result {
        final String name;
        final LinkedHashMap<String, MusicCatalog.Song> songs = new LinkedHashMap<>();
        int skipped;

        Result(String name) {
            String label = MusicSource.label(name);
            this.name = label.isEmpty() ? "导入的歌单" : label;
        }

        void add(MusicCatalog.Song song) {
            if (song == null) skipped++;
            else songs.putIfAbsent(song.id, song);
        }
    }
}
