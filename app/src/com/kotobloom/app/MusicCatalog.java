package com.kotobloom.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.AtomicFile;
import java.io.*;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

final class MusicCatalog {
    static final int MAX_SONGS = 2000;
    private final Context context;
    private final SharedPreferences prefs;
    private final File assets;

    MusicCatalog(Context context) {
        this.context = context;
        prefs = context.getSharedPreferences("music-catalog", Context.MODE_PRIVATE);
        assets = new File(context.getFilesDir(), "music-assets");
    }

    List<Song> list() {
        return decodeTracks(encodedTracks());
    }

    String encodedTracks() {
        return prefs.getString("tracks", "[]");
    }

    static List<Song> decodeTracks(String tracks) {
        List<Song> songs = new ArrayList<>();
        try {
            JSONArray entries = new JSONArray(tracks);
            for (int i = 0; i < entries.length(); i++) {
                JSONObject row = entries.getJSONObject(i);
                Song song = new Song(row.getString("id"), Uri.parse(row.getString("uri")),
                        row.getString("title"), row.optString("artist"), row.optString("album"),
                        row.optInt("duration"), row.optBoolean("favorite"));
                String kind = row.optString("kind", "local");
                song.kind = kind;
                song.requiresFallback=row.optBoolean("requiresFallback");
                song.account = row.optString("account");
                song.remote = row.optString("remote");
                song.art = row.optString("art");
                song.fileName = row.optString("fileName");
                if (validId(song.id) && ("content".equals(song.uri.getScheme()) && kind.equals("local")
                        || !song.remote.isEmpty() && (kind.equals("navidrome") || kind.equals("https") || kind.equals("lx") || kind.equals("plugin")))) songs.add(song);
            }
        } catch (JSONException ignored) { }
        return songs;
    }

    void save(List<Song> songs) {
        JSONArray entries = new JSONArray();
        for (Song song : songs) {
            JSONObject row = song.json();
            put(row, "uri", song.uri.toString());
            if (!song.kind.equals("local")) {
                put(row, "account", song.account);
                put(row, "remote", song.remote);
                put(row, "art", song.art);
            }
            put(row, "fileName", song.fileName);
            entries.put(row);
        }
        prefs.edit().putString("tracks", entries.toString()).apply();
    }

    Song inspect(Uri uri) {
        String name = "未知歌曲", fileName = "";
        try (Cursor row = context.getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (row != null && row.moveToFirst() && !row.isNull(0)) {
                String file = row.getString(0);
                fileName = file;
                int dot = file.lastIndexOf('.');
                name = dot > 0 ? file.substring(0, dot) : file;
            }
        } catch (RuntimeException ignored) { }
        String id = UUID.randomUUID().toString();
        String title = label(name, "未知歌曲"), artist = "", album = "";
        int duration = 0;
        MediaMetadataRetriever reader = new MediaMetadataRetriever();
        try {
            reader.setDataSource(context, uri);
            title = label(reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE), title);
            artist = label(reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST), "");
            album = label(reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ALBUM), "");
            String length = reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
            if (length != null) duration = (int)Math.min(Integer.MAX_VALUE, Math.max(0L, Long.parseLong(length)));
            saveCover(id, reader.getEmbeddedPicture());
        } catch (RuntimeException ignored) { }
        finally { try { reader.release(); } catch (IOException | RuntimeException ignored) { } }
        Song song = new Song(id, uri, title, artist, album, duration, false);
        song.fileName = fileName;
        return song;
    }

    private static String label(String value, String fallback) {
        if (value == null) return fallback;
        String label = value.trim();
        return label.isEmpty() ? fallback : label.substring(0, Math.min(160, label.length()));
    }

    private void saveCover(String id, byte[] image) {
        if (image == null || image.length > 8 * 1024 * 1024 || !ensureAssets()) return;
        BitmapFactory.Options size = new BitmapFactory.Options();
        size.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(image, 0, image.length, size);
        int max = Math.max(size.outWidth, size.outHeight);
        if (max <= 0 || max > 16000) return;
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inSampleSize = Integer.highestOneBit(Math.max(1, max / 640));
        Bitmap bitmap = BitmapFactory.decodeByteArray(image, 0, image.length, options);
        if (bitmap == null) return;
        try (FileOutputStream out = new FileOutputStream(file(id, ".jpg"))) {
            bitmap.compress(Bitmap.CompressFormat.JPEG, 84, out);
        } catch (IOException ignored) { }
        finally { bitmap.recycle(); }
    }

    void discardAssets(String id) {
        if (validId(id)) {
            new AtomicFile(file(id, ".lrc")).delete();
            file(id, ".jpg").delete();
        }
    }

    InputStream openCover(String id) throws IOException {
        if (!validId(id)) throw new FileNotFoundException();
        return new FileInputStream(file(id, ".jpg"));
    }

    String lyrics(String id) throws IOException {
        File source = file(id, ".lrc");
        return source.isFile() ? decode(read(new FileInputStream(source))) : "";
    }

    void removeLegacyBatchLyrics() {
        String migrated = "removed-lyrics-batch-v66";
        if (prefs.getBoolean(migrated, false)) return;
        File[] abandoned = assets.listFiles((directory, name) ->
                name.matches("[0-9a-f-]{36}\\.online\\.lrc(?:\\.(?:new|bak))?"));
        if (abandoned == null && assets.exists()) return;
        int removed = 0;
        boolean complete = true;
        if (abandoned != null) for (File entry : abandoned) {
            if (!entry.isFile()) continue;
            if (entry.delete()) removed++;
            else complete = false;
        }
        if (removed > 0) android.util.Log.i("KotobloomMusic", "Removed temporary batch lyric files: " + removed);
        if (complete) prefs.edit().putBoolean(migrated, true).apply();
    }

    void saveLyrics(String id, String text) throws IOException {
        if (!ensureAssets()) throw new IOException();
        AtomicFile target = new AtomicFile(file(id, ".lrc"));
        FileOutputStream output = target.startWrite();
        try {
            output.write(text.getBytes(StandardCharsets.UTF_8));
            target.finishWrite(output);
        } catch (IOException error) {
            target.failWrite(output);
            throw error;
        }
    }

    static String readLyrics(InputStream in) throws IOException { return decode(read(in)); }

    private static byte[] read(InputStream input) throws IOException {
        if (input == null) throw new IOException();
        try (InputStream in = input; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int count;
            while ((count = in.read(buffer)) != -1) {
                if (out.size() + count > 384 * 1024) throw new IOException("歌词文件超过 384 KB。");
                out.write(buffer, 0, count);
            }
            return out.toByteArray();
        }
    }

    private static String decode(byte[] bytes) throws IOException {
        if (bytes.length > 1 && ((bytes[0] == (byte)0xff && bytes[1] == (byte)0xfe)
                || (bytes[0] == (byte)0xfe && bytes[1] == (byte)0xff))) {
            return new String(bytes, StandardCharsets.UTF_16);
        }
        try {
            return StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(bytes)).toString().replaceFirst("^\uFEFF", "");
        } catch (CharacterCodingException error) {
            throw new IOException("请用 UTF-8 或带 BOM 的 UTF-16 保存歌词。");
        }
    }

    private boolean ensureAssets() { return assets.isDirectory() || assets.mkdirs(); }
    private File file(String id, String suffix) { return new File(assets, id + suffix); }
    static boolean validId(String id) { return id != null && id.matches("[0-9a-f-]{36}"); }

    static void put(JSONObject object, String key, Object value) {
        try { object.put(key, value); }
        catch (JSONException error) { throw new IllegalArgumentException(error); }
    }

    static final class Song {
        final String id, title, artist, album;
        final Uri uri;
        final int duration;
        boolean favorite, requiresFallback;
        String kind = "local", account = "", remote = "", art = "", fileName = "";

        Song(String id, Uri uri, String title, String artist, String album, int duration, boolean favorite) {
            this.id = id;
            this.uri = uri;
            this.title = title;
            this.artist = artist;
            this.album = album;
            this.duration = duration;
            this.favorite = favorite;
        }

        static Song remote(String id, String kind, String account, String remote, String art,
                           String title, String artist, String album, int duration) {
            Song song = new Song(id, Uri.EMPTY, title.isEmpty() ? "未知歌曲" : title, artist, album, duration, false);
            song.kind = kind;
            song.account = account;
            song.remote = remote;
            song.art = art;
            return song;
        }

        JSONObject json() {
            JSONObject row = new JSONObject();
            put(row, "id", id);
            put(row, "title", title);
            put(row, "artist", artist);
            put(row, "album", album);
            put(row, "duration", duration);
            put(row, "favorite", favorite);
            put(row, "kind", kind);
            if ("local".equals(kind) && !fileName.isEmpty()) put(row, "fileName", fileName);
            if(requiresFallback)put(row,"requiresFallback",true);
            return row;
        }
    }
}
