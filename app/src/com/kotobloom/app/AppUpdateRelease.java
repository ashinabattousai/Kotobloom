package com.kotobloom.app;

import java.io.IOException;
import java.net.URL;
import org.json.JSONObject;

final class AppUpdateRelease {
    static final String PACKAGE_NAME = "com.kotobloom.app";
    static final String ROOT = "https://github.com/ashinabattousai/Kotobloom-downloads/releases/";
    static final long MAX_APK_BYTES = 150L * 1024 * 1024;
    final long versionCode, size;
    final String versionName, sha256, notes;

    AppUpdateRelease(JSONObject source) throws IOException {
        versionCode = source.optLong("versionCode");
        size = source.optLong("size");
        versionName = source.optString("versionName");
        sha256 = source.optString("sha256");
        notes = source.optString("notes").trim();
        if (source.optInt("schema") != 1 || !PACKAGE_NAME.equals(source.optString("packageName"))
            || versionCode < 1 || versionCode > 2100000000L || size < 1 || size > MAX_APK_BYTES
            || !versionName.matches("[0-9]{1,6}(?:\\.[0-9]{1,6}){1,3}")
            || !sha256.matches("[a-f0-9]{64}") || notes.length() > 4000)
            throw new IOException("版本资料格式有误。");
    }

    String fileName() {
        return "Kotobloom-v" + versionName + "-" + versionCode + ".apk";
    }

    String cacheName() {
        return "update-" + versionCode + "-" + sha256.substring(0, 16) + ".apk";
    }

    String downloadUrl() {
        return ROOT + "download/v" + versionName + "/" + fileName();
    }

    JSONObject json() throws org.json.JSONException {
        return new JSONObject().put("schema", 1).put("packageName", PACKAGE_NAME)
            .put("versionCode", versionCode).put("versionName", versionName)
            .put("size", size).put("sha256", sha256).put("notes", notes);
    }

    static boolean acceptsDownloadHost(URL url) {
        String host = url.getHost();
        return "https".equals(url.getProtocol()) && url.getUserInfo() == null && url.getPort() == -1
            && ("github.com".equals(host) || "release-assets.githubusercontent.com".equals(host)
                || "objects.githubusercontent.com".equals(host));
    }
}
