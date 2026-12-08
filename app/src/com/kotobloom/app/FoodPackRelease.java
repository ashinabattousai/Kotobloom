package com.kotobloom.app;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.nio.charset.StandardCharsets;

final class FoodPackRelease {
    private static final String ROOT = AppUpdateRelease.ROOT + "download/food-library/";
    private static final int MAX_MANIFEST_BYTES = 16 * 1024;
    private final String asset;
    final String sha256;
    final long bytes, installedBytes, records;

    FoodPackRelease(JSONObject manifest) throws IOException {
        asset = manifest.optString("asset");
        sha256 = manifest.optString("sha256");
        bytes = manifest.optLong("downloadBytes");
        installedBytes = manifest.optLong("installedBytes");
        records = manifest.optLong("records");
        if (manifest.optInt("schema") != 1 || manifest.optInt("catalogVersion") != 1
                || !asset.matches("Kotobloom-Food-Library-v[1-9][0-9]{0,5}\\.kfood")
                || !sha256.matches("[a-f0-9]{64}")
                || bytes < 1 || bytes >= 2L*1024*1024*1024
                || installedBytes < 1 || installedBytes > 3L*1024*1024*1024
                || records < 1 || records > 30_000_000)
            throw new IOException("离线库发布信息格式有误。");
    }

    static FoodPackRelease check() throws Exception {
        HttpURLConnection connection = AppUpdater.openReleaseAsset(ROOT + "food-pack.json");
        try {
            int status=connection.getResponseCode();
            if (status==404) return null;
            if (status!=200) throw new IOException("无法读取离线库发布信息。");
            try (InputStream in = connection.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] buffer=new byte[4096];
                for (int count; (count=in.read(buffer))!=-1;) {
                    if (count>MAX_MANIFEST_BYTES-out.size()) throw new IOException("离线库发布信息过大。");
                    out.write(buffer,0,count);
                }
                return new FoodPackRelease(new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8)));
            }
        } finally {
            connection.disconnect();
        }
    }

    String downloadUrl() {
        return ROOT + asset;
    }
}
