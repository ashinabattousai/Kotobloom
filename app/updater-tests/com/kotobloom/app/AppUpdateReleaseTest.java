package com.kotobloom.app;

import java.io.IOException;
import java.net.URL;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;

public class AppUpdateReleaseTest {
    private static JSONObject manifest() throws Exception {
        return new JSONObject().put("schema", 1).put("packageName", "com.kotobloom.app")
            .put("versionName", "0.14.12").put("versionCode", 112).put("size", 12345)
            .put("sha256", "abcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcd");
    }

    @Test public void derivesTheHostedAssetFromTheVersion() throws Exception {
        AppUpdateRelease release = new AppUpdateRelease(manifest());
        assertEquals("Kotobloom-v0.14.12-112.apk", release.fileName());
        assertEquals("update-112-abcdefabcdefabcd.apk", release.cacheName());
        assertEquals(AppUpdateRelease.ROOT + "download/v0.14.12/" + release.fileName(), release.downloadUrl());
        assertEquals(release.sha256, new AppUpdateRelease(release.json()).sha256);
    }

    @Test public void refusesMalformedOrForeignReleaseMetadata() throws Exception {
        for (JSONObject input : new JSONObject[]{
            manifest().put("versionName", "../android"),
            manifest().put("versionCode", 0),
            manifest().put("size", AppUpdateRelease.MAX_APK_BYTES + 1),
            manifest().put("sha256", "xyz"),
            manifest().put("packageName", "another.app")
        }) assertThrows(IOException.class, () -> new AppUpdateRelease(input));
    }

    @Test public void restrictsRedirectsToOfficialGitHubAssetHosts() throws Exception {
        assertTrue(AppUpdateRelease.acceptsDownloadHost(new URL("https://release-assets.githubusercontent.com/asset")));
        assertFalse(AppUpdateRelease.acceptsDownloadHost(new URL("https://github.com.example.net/download")));
        assertFalse(AppUpdateRelease.acceptsDownloadHost(new URL("http://github.com/download")));
        assertFalse(AppUpdateRelease.acceptsDownloadHost(new URL("https://name@github.com/download")));
    }
}
