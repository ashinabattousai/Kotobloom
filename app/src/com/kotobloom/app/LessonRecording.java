
package com.kotobloom.app;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import java.io.File;

final class LessonRecording {
    static final int PERMISSION_REQUEST = 8;

    interface Listener {
        void changed(String token, String status, String error);
    }

    private final Activity activity;
    private final Listener listener;
    private final File candidate;
    private final File take;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private String pending;
    private final Runnable timeout = () -> finish(pending);
    private String savedToken;
    private MediaRecorder recorder;

    LessonRecording(Activity activity, Listener listener) {
        this.activity = activity;
        this.listener = listener;
        candidate = new File(activity.getCacheDir(), "lesson-take.pending.m4a");
        take = new File(activity.getCacheDir(), "lesson-take.m4a");
        candidate.delete();
        take.delete();
    }

    void start(String token) {
        if (pending != null || token == null || !token.matches("take-[0-9]{1,12}")) return;
        pending = token;
        if (activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            open();
        } else {
            activity.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, PERMISSION_REQUEST);
        }
    }

    void permissionResult(boolean granted) {
        if (pending == null) return;
        if (granted) open();
        else fail("未获得麦克风权限，仍可听示范或做文字练习。");
    }

    @SuppressWarnings("deprecation")
    private void open() {
        try {
            recorder = Build.VERSION.SDK_INT >= 31 ? new MediaRecorder(activity) : new MediaRecorder();
            recorder.setAudioSource(MediaRecorder.AudioSource.MIC);
            recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
            recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
            recorder.setOutputFile(candidate.getAbsolutePath());
            recorder.setOnErrorListener((source, what, extra) -> {
                if (recorder == source) fail("录音中断，请重新录一遍。");
            });
            recorder.prepare();
            recorder.start();
            handler.postDelayed(timeout, 30000);
            listener.changed(pending, "started", "");
        } catch (Exception e) {
            fail("麦克风无法开始录音，请检查权限并重试。");
        }
    }

    void finish(String token) {
        if (recorder == null || pending == null || !pending.equals(token)) return;
        try {
            recorder.stop();
            if (!candidate.renameTo(take)) {
                fail("录音未能保存，请重新录一遍。");
                return;
            }
            savedToken = token;
            cancel();
            listener.changed(token, "ready", "");
        } catch (RuntimeException e) {
            fail("这次录音太短或已中断，请重新录一遍。");
        }
    }

    private void fail(String message) {
        String token = pending;
        cancel();
        if (token != null) listener.changed(token, "error", message);
    }

    void interrupt() {
        if (recorder != null) fail("录音已中断，请重新录一遍。");
    }

    void cancel() {
        handler.removeCallbacks(timeout);
        pending = null;
        if (recorder != null) {
            recorder.release();
            recorder = null;
        }
        candidate.delete();
    }

    File getTake(String token) {
        return savedToken != null && savedToken.equals(token) && take.isFile() ? take : null;
    }

    void clear() {
        cancel();
        savedToken = null;
        take.delete();
    }
}
