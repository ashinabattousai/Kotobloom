package com.kotobloom.app;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.ConnectivityManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Consumer;
import org.json.JSONObject;

final class AppUpdater {
    private static final long CHECK_INTERVAL = 6 * 60 * 60 * 1000L;
    static final String CACHE_DIRECTORY = "app-updates";
    private final Activity activity;
    private final Consumer<JSONObject> event;
    private final File directory;
    private final SharedPreferences preferences;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final AtomicBoolean busy = new AtomicBoolean();
    private final long installedCode;
    private final String installedName;
    private volatile JSONObject state;
    private AppUpdateRelease release;

    AppUpdater(Activity activity, Consumer<JSONObject> event) throws PackageManager.NameNotFoundException {
        this.activity = activity;
        this.event = event;
        directory = new File(activity.getFilesDir(), CACHE_DIRECTORY);
        preferences = activity.getSharedPreferences("app-update", Activity.MODE_PRIVATE);
        PackageInfo installed = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0);
        installedCode = version(installed);
        installedName = installed.versionName;
        try {
            AppUpdateRelease saved = new AppUpdateRelease(new JSONObject(preferences.getString("ready", "{}")));
            if (saved.versionCode > installedCode && new File(directory, saved.cacheName()).length() == saved.size)
                release = saved;
        } catch (Exception ignored) {}
        state = status(release == null ? "idle" : "ready", "", 0);
    }

    JSONObject state() { return state; }

    void request(String action) {
        if ("autoOn".equals(action) || "autoOff".equals(action)) {
            preferences.edit().putBoolean("auto", "autoOn".equals(action)).apply();
            if (!busy.get()) emit(state.optString("status"), state.optString("message"), state.optInt("progress"));
            return;
        }
        if (!Arrays.asList("auto", "check", "download", "install").contains(action)) return;
        if ("auto".equals(action)) {
            long elapsed = System.currentTimeMillis() - preferences.getLong("lastCheck", 0);
            if (elapsed >= 0 && elapsed < CHECK_INTERVAL) return;
        }
        if (!busy.compareAndSet(false, true)) return;
        try {
            worker.execute(() -> {
                try {
                    switch (action) {
                        case "download": if (release != null) download(); break;
                        case "install": if (release != null) install(); break;
                        default: check("auto".equals(action)); break;
                    }
                } catch (IOException error) {
                    emit("error", error.getMessage(), 0);
                } catch (Exception error) {
                    emit("error", "更新操作失败，请稍后重试。", 0);
                } finally {
                    busy.set(false);
                }
            });
        } catch (RejectedExecutionException closed) {
            busy.set(false);
        }
    }

    private void check(boolean automatic) throws Exception {
        emit("checking", "", 0);
        preferences.edit().putLong("lastCheck", System.currentTimeMillis()).apply();
        HttpURLConnection connection = openReleaseAsset(AppUpdateRelease.ROOT + "latest/download/update.json");
        try {
            if (connection.getResponseCode() == 404) {
                emit(release == null ? "unpublished" : readyStatus(), "", 0);
                return;
            }
            requireSuccess(connection);
            try (InputStream input = connection.getInputStream()) {
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                byte[] buffer = new byte[2048];
                for (int count; (count = input.read(buffer)) != -1;) {
                    if (count > 32768 - bytes.size()) throw new IOException("版本资料太大。");
                    bytes.write(buffer, 0, count);
                }
                AppUpdateRelease remote = new AppUpdateRelease(new JSONObject(bytes.toString("UTF-8")));
                if (remote.versionCode <= installedCode) {
                    release = null;
                    preferences.edit().remove("ready").apply();
                    cleanCache(null);
                    emit("current", "", 0);
                    return;
                }
                release = remote;
            }
        } finally {
            connection.disconnect();
        }
        if ("ready".equals(readyStatus())) {
            emit("ready", "", 100);
        } else if (automatic && preferences.getBoolean("auto", true) && onUnmeteredNetwork()) {
            download();
        } else {
            emit("available", "", 0);
        }
    }

    private boolean onUnmeteredNetwork() {
        ConnectivityManager connectivity = activity.getSystemService(ConnectivityManager.class);
        return connectivity != null && connectivity.getActiveNetwork() != null && !connectivity.isActiveNetworkMetered();
    }

    private void download() throws Exception {
        if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException("无法创建更新目录。");
        if (directory.getUsableSpace() < release.size + 8L * 1024 * 1024) throw new IOException("设备剩余空间不足。");
        File staged = new File(directory, release.cacheName());
        File partial = new File(directory, "download-part.apk");
        emit("downloading", "", 0);
        MessageDigest hash = MessageDigest.getInstance("SHA-256");
        HttpURLConnection connection = openReleaseAsset(release.downloadUrl());
        try {
            requireSuccess(connection);
            try (InputStream input = connection.getInputStream(); FileOutputStream output = new FileOutputStream(partial)) {
                byte[] buffer = new byte[65536];
                long total = 0;
                int previous = 0;
                for (int count; (count = input.read(buffer)) != -1;) {
                    if (Thread.currentThread().isInterrupted()) throw new IOException("下载已中断。");
                    total += count;
                    if (total > release.size) throw new IOException("更新包大小与发布记录不符。");
                    output.write(buffer, 0, count);
                    hash.update(buffer, 0, count);
                    int progress = (int)(total * 100L / release.size);
                    if (progress != previous) {
                        emit("downloading", "", progress);
                        previous = progress;
                    }
                }
                if (total != release.size || !release.sha256.equals(hex(hash.digest())))
                    throw new IOException("更新包下载不完整或校验失败。");
            }
            verifyPackage(partial);
            if (!partial.renameTo(staged)) throw new IOException("无法保存更新包。");
            preferences.edit().putString("ready", release.json().toString()).apply();
            cleanCache(staged.getName());
            emit("ready", "", 100);
        } finally {
            connection.disconnect();
            if (partial.isFile()) partial.delete();
        }
    }

    private void install() throws Exception {
        File staged = new File(directory, release.cacheName());
        if (!staged.isFile() || staged.length() != release.size) throw new IOException("更新包需要重新下载。");
        MessageDigest hash = MessageDigest.getInstance("SHA-256");
        try (InputStream input = new FileInputStream(staged)) {
            byte[] buffer = new byte[65536];
            for (int count; (count = input.read(buffer)) != -1;) hash.update(buffer, 0, count);
        }
        if (!release.sha256.equals(hex(hash.digest()))) throw new IOException("更新包校验失败，请重新下载。");
        verifyPackage(staged);
        activity.runOnUiThread(() -> {
            if (activity.isFinishing() || activity.isDestroyed()) return;
            try {
                if (!activity.getPackageManager().canRequestPackageInstalls()) {
                    Intent permission = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + activity.getPackageName()));
                    activity.startActivity(permission);
                    emit("ready", "允许此来源安装后，返回并再次点击安装。", 100);
                    return;
                }
                Uri uri = Uri.parse("content://" + activity.getPackageName() + ".updates/" + staged.getName());
                Intent open = new Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                activity.startActivity(open);
            } catch (RuntimeException unavailable) {
                emit("ready", "无法打开系统安装器。", 100);
            }
        });
    }

    private void verifyPackage(File file) throws Exception {
        PackageManager manager = activity.getPackageManager();
        int flag = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
        PackageInfo candidate = manager.getPackageArchiveInfo(file.getAbsolutePath(), flag);
        if (candidate == null || !activity.getPackageName().equals(candidate.packageName)
            || version(candidate) != release.versionCode || version(candidate) <= installedCode)
            throw new IOException("更新包的应用名称或版本不符。");
        PackageInfo installed = manager.getPackageInfo(activity.getPackageName(), flag);
        Signature[] expected = signers(installed);
        Signature[] received = signers(candidate);
        if (expected == null || received == null || expected.length == 0 || !Arrays.equals(expected, received))
            throw new IOException("更新包的签名与已安装应用不一致。");
    }

    private static Signature[] signers(PackageInfo info) {
        if (Build.VERSION.SDK_INT >= 28) return info.signingInfo == null ? null : info.signingInfo.getApkContentsSigners();
        return info.signatures;
    }

    private static long version(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }

    private static String hex(byte[] data) {
        StringBuilder value = new StringBuilder(data.length * 2);
        for (byte next : data) {
            value.append(Character.forDigit((next & 255) >>> 4, 16));
            value.append(Character.forDigit(next & 15, 16));
        }
        return value.toString();
    }

    static HttpURLConnection openReleaseAsset(String address) throws IOException {
        URL url = new URL(address);
        for (int hop = 0; hop < 4; hop++) {
            if (!AppUpdateRelease.acceptsDownloadHost(url)) throw new IOException("更新地址无效。");
            HttpURLConnection connection = (HttpURLConnection)url.openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(6500);
            connection.setReadTimeout(12000);
            connection.setRequestProperty("User-Agent", "Kotobloom Android releases");
            connection.setRequestProperty("Accept-Encoding","identity");
            int code;
            try { code = connection.getResponseCode(); }
            catch (IOException network) { connection.disconnect(); throw new IOException("连接更新服务失败，请稍后重试。"); }
            if (code != 301 && code != 302 && code != 303 && code != 307 && code != 308) return connection;
            String location = connection.getHeaderField("Location");
            connection.disconnect();
            if (location == null) break;
            url = new URL(url, location);
        }
        throw new IOException("更新地址重定向失败。");
    }

    private static void requireSuccess(HttpURLConnection connection) throws IOException {
        if (connection.getResponseCode() != 200) throw new IOException("更新服务暂不可用，请稍后重试。");
    }

    private void cleanCache(String keep) {
        File[] files = directory.listFiles();
        if (files == null) return;
        for (File file : files) {
            String name = file.getName();
            if (file.isFile() && !name.equals(keep) && name.matches("update-[0-9]{1,10}-[a-f0-9]{16}\\.apk"))
                file.delete();
        }
    }

    private String readyStatus() {
        return release != null && new File(directory, release.cacheName()).length() == release.size ? "ready" : "available";
    }

    private JSONObject status(String status, String message, int progress) {
        JSONObject value = new JSONObject();
        MusicCatalog.put(value, "status", status);
        MusicCatalog.put(value, "current", installedName);
        MusicCatalog.put(value, "auto", preferences.getBoolean("auto", true));
        MusicCatalog.put(value, "progress", progress);
        MusicCatalog.put(value, "message", message);
        if (release != null) {
            MusicCatalog.put(value, "latest", release.versionName);
            MusicCatalog.put(value, "size", release.size);
            MusicCatalog.put(value, "notes", release.notes);
        }
        return value;
    }

    private void emit(String status, String message, int progress) {
        JSONObject updated = status(status, message, progress);
        state = updated;
        event.accept(updated);
    }

    void close() { worker.shutdownNow(); }
}
