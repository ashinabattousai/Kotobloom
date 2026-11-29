package com.kotobloom.app;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.provider.OpenableColumns;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;

final class PersonalListening {
    static final int REQUEST = 13;
    private static final int SUBTITLE_LIMIT = 1024 * 1024;

    interface Events { void send(String event, JSONObject payload); }

    private final Activity activity;
    private final Events events;
    private final SharedPreferences audioFiles;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final ExecutorService files = Executors.newSingleThreadExecutor();
    private String pickerToken, pickerKind, playerToken;
    private MediaPlayer player;
    private Segment seeking, queued;
    private boolean ready, playing;
    private int end = -1;
    private final Runnable updatePosition = this::tick;

    PersonalListening(Activity activity, Events events) {
        this.activity = activity;
        this.events = events;
        audioFiles = activity.getSharedPreferences("personal-listening-files", Activity.MODE_PRIVATE);
    }

    void pick(String token, String kind) {
        if (!kind.equals("audio") && !kind.equals("subtitle")) return;
        if (pickerToken != null) {
            pickerResult(token, kind, "", "", "", "请先完成当前文件选择。");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        intent.setType(kind.equals("audio") ? "audio/*" : "*/*");
        try {
            activity.startActivityForResult(intent, REQUEST);
            pickerToken = token;
            pickerKind = kind;
        } catch (RuntimeException e) {
            pickerResult(token, kind, "", "", "", "无法打开系统文件选择器。");
        }
    }

    void picked(int result, Intent data) {
        String token = pickerToken, kind = pickerKind;
        pickerToken = pickerKind = null;
        if (token == null) return;
        if (result != Activity.RESULT_OK) {
            pickerResult(token, kind, "", "", "", "");
            return;
        }
        Uri uri = data == null ? null : data.getData();
        if (uri == null || !"content".equals(uri.getScheme())) {
            pickerResult(token, kind, "", "", "", "无法读取选中的文件。");
            return;
        }
        files.execute(() -> {
            try {
                String name = fileName(uri);
                if ("subtitle".equals(kind)) {
                    String extension = name.toLowerCase(Locale.ROOT);
                    if (!extension.endsWith(".srt") && !extension.endsWith(".vtt")) {
                        throw new IOException("请选 SRT 或 WebVTT 字幕文件。");
                    }
                    pickerResult(token, kind, "", name, readSubtitle(uri), "");
                } else {
                    String id = UUID.randomUUID().toString();
                    activity.getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    if (!audioFiles.edit().putString(id, uri.toString()).commit()) {
                        releaseUriIfUnused(uri.toString());
                        throw new IOException("无法保存音频引用，请检查设备存储。");
                    }
                    events.send("personalFile", json("token", token, "kind", kind, "id", id, "name", name,
                            "wave", AudioEnvelope.read(activity, uri)));
                }
            } catch (IOException e) {
                pickerResult(token, kind, "", "", "", e.getMessage());
            } catch (RuntimeException e) {
                pickerResult(token, kind, "", "", "", "无法保留对文件的访问，请从本地文件选择。");
            }
        });
    }

    private String fileName(Uri uri) {
        try (Cursor row = activity.getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (row != null && row.moveToFirst() && !row.isNull(0)) return row.getString(0);
        }
        return "个人音频";
    }

    private String readSubtitle(Uri uri) throws IOException {
        try (InputStream in = activity.getContentResolver().openInputStream(uri);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            if (in == null) throw new IOException("无法读取字幕文件。");
            byte[] buffer = new byte[8192];
            for (int n; (n = in.read(buffer)) != -1;) {
                if (out.size() + n > SUBTITLE_LIMIT) throw new IOException("字幕超过 1 MB，请拆分后导入。");
                out.write(buffer, 0, n);
            }
            byte[] bytes = out.toByteArray();
            Charset charset = StandardCharsets.UTF_8;
            if (bytes.length >= 2 && (((bytes[0] & 255) == 255 && (bytes[1] & 255) == 254) ||
                    ((bytes[0] & 255) == 254 && (bytes[1] & 255) == 255))) charset = StandardCharsets.UTF_16;
            return new String(bytes, charset);
        }
    }

    void forget(String id) {
        files.execute(() -> {
            String uri = audioFiles.getString(id, "");
            if (uri.isEmpty()) return;
            if (audioFiles.edit().remove(id).commit()) releaseUriIfUnused(uri);
        });
    }

    private void releaseUriIfUnused(String uri) {
        if (audioFiles.getAll().containsValue(uri)) return;
        for (MusicCatalog.Song song : new MusicCatalog(activity).list()) {
            if (song.uri.toString().equals(uri)) return;
        }
        try {
            activity.getContentResolver().releasePersistableUriPermission(Uri.parse(uri), Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (RuntimeException ignored) {}
    }

    Uri sourceUri(String id) throws IOException {
        String path = audioFiles.getString(id,"");
        if (path.isEmpty()) throw new IOException("请先重新关联原音频。");
        return Uri.parse(path);
    }

    void open(String id, String token) {
        release();
        playerToken = token;
        String uri = audioFiles.getString(id, "");
        if (uri.isEmpty()) {
            error("找不到音频文件。请重新导入这份材料。");
            return;
        }
        try {
            MediaPlayer next = new MediaPlayer();
            player = next;
            next.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            next.setOnPreparedListener(prepared -> {
                if (player != prepared) return;
                if (prepared.getDuration() <= 0) { error("音频没有可用的时长。"); return; }
                ready = true;
                sendState("ready");
            });
            next.setOnSeekCompleteListener(this::seekFinished);
            next.setOnCompletionListener(finished -> {
                if (player != finished) return;
                playing = false;
                handler.removeCallbacks(updatePosition);
                sendState("ended");
            });
            next.setOnErrorListener((failed, what, extra) -> {
                if (player == failed) error("无法播放这份音频。请检查格式和文件位置。");
                return true;
            });
            next.setDataSource(activity, Uri.parse(uri));
            next.prepareAsync();
        } catch (IOException | RuntimeException e) {
            error("无法打开音频。请确认原文件仍在原位置。");
        }
    }

    void seek(String token, int position, int stop, boolean play) {
        if (!ready || !token.equals(playerToken)) return;
        if (!stopProgress()) return;
        Segment request = new Segment(Math.max(0, Math.min(position, player.getDuration())), stop, play);
        if (seeking != null) queued = request;
        else performSeek(request);
    }

    private void performSeek(Segment request) {
        seeking = request;
        try {
            player.seekTo(request.position, MediaPlayer.SEEK_CLOSEST);
        } catch (IllegalStateException e) {
            error("无法定位到这一句。");
        }
    }

    private void seekFinished(MediaPlayer current) {
        if (player != current || seeking == null) return;
        Segment next = queued != null ? queued : seeking;
        boolean repeat = queued != null;
        queued = seeking = null;
        if (repeat) {
            performSeek(next);
            return;
        }
        end = next.end;
        if (!next.play) {
            sendState("paused");
            return;
        }
        try {
            current.start();
            playing = true;
            sendState("playing");
            handler.postDelayed(updatePosition, 80);
        } catch (IllegalStateException e) {
            error("无法开始播放。");
        }
    }

    private void tick() {
        if (!playing) return;
        if (end >= 0 && player.getCurrentPosition() >= end) {
            end = -1;
            if (stopProgress()) sendState("segmentEnd");
        } else {
            sendState("playing");
            handler.postDelayed(updatePosition, end < 0 ? 200 : 80);
        }
    }

    private boolean stopProgress() {
        handler.removeCallbacks(updatePosition);
        try {
            if (playing) player.pause();
            playing = false;
            return true;
        } catch (IllegalStateException e) {
            error("音频播放已中断，请重新打开。");
            return false;
        }
    }

    void speed(String token, float speed) {
        if (!ready || !token.equals(playerToken) || !(speed >= 0.6f && speed <= 1.2f)) return;
        try {
            player.setPlaybackParams(player.getPlaybackParams().setSpeed(speed));
            if (!playing && player.isPlaying()) player.pause();
        } catch (RuntimeException e) {
            events.send("notice", json("error", "当前解码器不支持这个倍速。"));
        }
    }

    void pause() {
        if (!ready) return;
        if (!stopProgress()) return;
        if (queued != null) queued.play = false;
        if (seeking != null) seeking.play = false;
        sendState("paused");
    }

    void release() {
        handler.removeCallbacks(updatePosition);
        if (player != null) player.release();
        player = null;
        playing = ready = false;
        seeking = queued = null;
        playerToken = null;
        end = -1;
    }

    void analyzeTake(String token, java.io.File file) {
        if (file == null) return;
        files.execute(() -> {
            android.media.MediaMetadataRetriever metadata = new android.media.MediaMetadataRetriever();
            try {
                metadata.setDataSource(file.getAbsolutePath());
                int duration = Integer.parseInt(metadata.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_DURATION));
                events.send("musicTakeInfo", json("token", token, "duration", duration,
                        "wave", AudioEnvelope.read(activity, Uri.fromFile(file))));
            } catch (Exception ignored) {
                // The elapsed recording time remains available for interrupted files.
            } finally {
                try { metadata.release(); } catch (IOException ignored) {}
            }
        });
    }

    void close() {
        release();
        files.shutdown();
    }

    private void error(String message) {
        events.send("personalPlayback", json("token", playerToken, "status", "error", "error", message));
        release();
    }

    private void sendState(String status) {
        events.send("personalPlayback", json("token", playerToken, "status", status,
                "duration", player.getDuration(), "position", player.getCurrentPosition()));
    }

    private void pickerResult(String token, String kind, String id, String name, String text, String error) {
        events.send("personalFile", json("token", token, "kind", kind, "id", id, "name", name, "text", text, "error", error));
    }

    private static JSONObject json(Object... pairs) {
        JSONObject data = new JSONObject();
        for (int index = 0; index < pairs.length; index += 2) {
            try { data.put((String) pairs[index], pairs[index + 1]); }
            catch (JSONException ignored) {}
        }
        return data;
    }

    private static final class Segment {
        final int position, end;
        boolean play;

        Segment(int position, int end, boolean play) {
            this.position = position;
            this.end = end;
            this.play = play;
        }
    }
}
