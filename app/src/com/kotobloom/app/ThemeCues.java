package com.kotobloom.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.SoundPool;
import android.net.Uri;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.SystemClock;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.HashMap;
import java.util.Map;
import java.util.function.Consumer;

/** UI sonification only. Does not acquire audio focus or touch player state. */
final class ThemeCues implements AutoCloseable {
    static final int PICK = 20570;
    private static final String[] TYPES = {"tap", "switch", "back"};
    private static final float[] LEVELS = {0f, .30f, .55f, .87f};
    private final Context app;
    private final Consumer<String> notifyPage;
    private final SharedPreferences prefs;
    private HandlerThread thread;
    private Handler worker;
    private volatile boolean closed;
    private volatile String theme = "";
    private volatile int level;
    private String picking;

    // The following fields are confined to the audio worker.
    private SoundPool pool;
    private final Map<String,Integer> ready = new HashMap<>();
    private final Map<Integer,String> loading = new HashMap<>();
    private long lastPlayed;
    private int importing;
    private File staged;

    ThemeCues(Context context, Consumer<String> notifyPage, String pending) {
        app = context.getApplicationContext();
        prefs = app.getSharedPreferences("theme-cues", Context.MODE_PRIVATE);
        this.notifyPage = notifyPage;
        picking = pending;
    }

    private static boolean supported(String tape) {
        return "p5r".equals(tape) || "p3r".equals(tape);
    }
    private static boolean valid(String type) {
        return "tap".equals(type) || "switch".equals(type) || "back".equals(type);
    }

    // UI thread. Non-Persona sessions allocate neither a pool nor a thread.
    void select(String tape) {
        if (closed || theme.equals(tape)) return;
        theme = tape;
        level = supported(tape) ? prefs.getInt(tape, 2) : 0;
        if (worker != null || level > 0) post(this::prepare);
    }

    private void post(Runnable task) {
        if (closed) return;
        if (worker == null) {
            thread = new HandlerThread("theme-cues");
            thread.start();
            worker = new Handler(thread.getLooper());
        }
        worker.post(task);
    }

    int settings(String tape) {
        if (!supported(tape)) return 0;
        int mask = prefs.getInt(tape, 2);
        for (int i = 0; i < TYPES.length; i++) {
            if (prefs.getBoolean(tape + "-" + TYPES[i], false)) mask |= 4 << i;
        }
        return mask;
    }

    void volume(int value) {
        if (!supported(theme) || value < 0 || value >= LEVELS.length) return;
        boolean wasOff = level == 0;
        level = value;
        prefs.edit().putInt(theme, value).apply();
        if (wasOff != (level == 0)) post(this::prepare);
        else if (value != 0) play("tap");
    }

    void play(String type) {
        if (closed || !valid(type) || level == 0 || worker == null) return;
        String tape = theme;
        long tapped = SystemClock.uptimeMillis();
        worker.post(() -> {
            long now = SystemClock.uptimeMillis();
            if (closed || level == 0 || pool == null || !theme.equals(tape)
                    || now - tapped > 90 || now - lastPlayed < 55) return;
            Integer id = ready.get(type);
            if (id == null) return;
            float gain = LEVELS[level];
            if (pool.play(id, gain, gain, 1, 0, 1f) != 0) lastPlayed = now;
        });
    }

    private File clip(String key) {
        return new File(app.getNoBackupFilesDir(), "cue-" + key);
    }

    private void prepare() {
        release();
        String tape = theme;
        if (closed || level == 0 || !supported(tape)) return;
        try {
            pool = new SoundPool.Builder().setMaxStreams(2).setAudioAttributes(
                    new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()).build();
            pool.setOnLoadCompleteListener((source, id, status) -> {
                if (source != pool || closed) return;
                String type = loading.remove(id);
                if (type == null) return;
                if (id == importing) {
                    finishImport(tape, type, id, status);
                } else if (status == 0) {
                    ready.put(type, id);
                } else if (prefs.getBoolean(tape + "-" + type, false)) {
                    prefs.edit().remove(tape + "-" + type).apply();
                    loadDefault(tape, type);
                }
            });
            for (String type : TYPES) {
                String key = tape + "-" + type;
                if (prefs.getBoolean(key, false) && clip(key).isFile()) {
                    int id = pool.load(clip(key).getPath(), 1);
                    if (id > 0) { loading.put(id, type); continue; }
                }
                loadDefault(tape, type);
            }
        } catch (RuntimeException unavailable) {
            release();
        }
    }

    private void loadDefault(String tape, String type) {
        try (AssetFileDescriptor fd = app.getAssets().openFd("ui-cues/" + tape + "-" + type + ".wav")) {
            int id = pool.load(fd, 1);
            if (id > 0) loading.put(id, type);
        } catch (IOException | RuntimeException ignored) { }
    }

    String pending() { return picking; }

    void pick(Activity host, String type) {
        if (closed || level == 0 || picking != null || !supported(theme) || !valid(type)) return;
        picking = theme + "-" + type;
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE).setType("audio/*");
        try { host.startActivityForResult(intent, PICK); }
        catch (RuntimeException unavailable) { picking = null; notifyPage.accept("picker"); }
    }

    void imported(Uri uri) {
        String key = picking;
        picking = null;
        if (uri == null || key == null || !key.matches("p[35]r-(tap|switch|back)")
                || !key.startsWith(theme + "-") || !"content".equals(uri.getScheme())) return;
        post(() -> {
            if (closed || importing != 0 || !key.startsWith(theme + "-")) return;
            try {
                // Validate and decode before replacing a previously working clip.
                staged = File.createTempFile("cue-", ".tmp", app.getNoBackupFilesDir());
                try (InputStream input = app.getContentResolver().openInputStream(uri);
                     FileOutputStream out = new FileOutputStream(staged)) {
                    if (input == null) throw new IOException();
                    byte[] block = new byte[8192];
                    int size = 0, n;
                    while ((n = input.read(block)) != -1) {
                        if ((size += n) > 1024 * 1024) throw new IOException();
                        out.write(block, 0, n);
                    }
                }
                verify(staged);
                if (closed || pool == null || !key.startsWith(theme + "-")) throw new IOException();
                importing = pool.load(staged.getPath(), 1);
                if (importing <= 0) throw new IOException();
                loading.put(importing, key.substring(4));
            } catch (IOException | RuntimeException badClip) {
                discardStaged();
                if (!closed) notifyPage.accept("invalid");
            }
        });
    }

    private static void verify(File file) throws IOException {
        MediaExtractor extractor = new MediaExtractor();
        try {
            extractor.setDataSource(file.getPath());
            if (extractor.getTrackCount() != 1) throw new IOException();
            MediaFormat sound = extractor.getTrackFormat(0);
            String mime = sound.getString(MediaFormat.KEY_MIME);
            long duration = sound.getLong(MediaFormat.KEY_DURATION);
            if (mime == null || !mime.startsWith("audio/") || duration <= 0 || duration > 2_000_000
                    || sound.getInteger(MediaFormat.KEY_CHANNEL_COUNT) > 2
                    || sound.getInteger(MediaFormat.KEY_SAMPLE_RATE) > 96000) throw new IOException();
        } finally { extractor.release(); }
    }

    private void finishImport(String tape, String type, int id, int status) {
        String key = tape + "-" + type;
        try {
            if (status != 0 || !tape.equals(theme) || staged == null) throw new IOException();
            Files.move(staged.toPath(), clip(key).toPath(), StandardCopyOption.ATOMIC_MOVE,
                    StandardCopyOption.REPLACE_EXISTING);
            prefs.edit().putBoolean(key, true).apply();
            Integer previous = ready.put(type, id);
            if (previous != null) pool.unload(previous);
            notifyPage.accept("saved");
        } catch (IOException | RuntimeException badClip) {
            pool.unload(id);
            notifyPage.accept("invalid");
        } finally { discardStaged(); }
    }

    void reset(String type) {
        if (!supported(theme) || !valid(type)) return;
        prefs.edit().remove(theme + "-" + type).apply();
        post(() -> { prepare(); notifyPage.accept("default"); });
    }

    private void discardStaged() {
        if (staged != null) staged.delete();
        staged = null;
        importing = 0;
    }

    private void release() {
        if (pool != null) pool.release();
        pool = null;
        ready.clear();
        loading.clear();
        discardStaged();
    }

    @Override public void close() {
        closed = true;
        if (worker != null) {
            worker.post(this::release);
            thread.quitSafely();
        }
    }
}
