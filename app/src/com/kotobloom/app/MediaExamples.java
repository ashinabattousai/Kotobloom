package com.kotobloom.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Dialog;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.net.Uri;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;

/** A separate local origin, without the Android bridge or the user's library. */
final class MediaExamples {
    private static final String HOST = "media-demo.kotobloom.invalid";
    private static final String ROOT = "https://" + HOST + "/";
    private Dialog dialog;

    void close() {
        if (dialog != null) dialog.dismiss();
    }

    @SuppressLint("SetJavaScriptEnabled")
    void show(Activity activity, String theme, boolean dark) {
        if (dialog != null || activity.isFinishing() || activity.isDestroyed()) return;
        if (!"p5r".equals(theme) && !"p3r".equals(theme)) return;
        AssetManager assets = activity.getAssets();
        try (java.io.InputStream input = assets.open("examples.html")) {
            if (input.read() < 0) return;
        } catch (IOException missing) { return; }
        Dialog panel = new Dialog(activity, android.R.style.Theme_DeviceDefault_Dialog_NoActionBar);
        WebView view = new WebView(activity);
        view.setBackgroundColor(Color.rgb(7, 11, 31));
        WebSettings settings = view.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setDomStorageEnabled(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(true);
        view.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView web, WebResourceRequest request) {
                if (request.isForMainFrame() && (ROOT + "close").equals(request.getUrl().toString())) close();
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView web, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String path = uri.getPath();
                if ("https".equals(uri.getScheme()) && HOST.equals(uri.getAuthority())
                        && path != null && path.matches("/[a-zA-Z0-9_./-]+") && !path.contains("..")) {
                    String mime = mimeType(path);
                    if (mime != null) {
                        try {
                            return new WebResourceResponse(mime, null, assets.open(path.substring(1)));
                        } catch (IOException missing) { /* Return a local 404. */ }
                    }
                }
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                        Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
        });
        panel.setContentView(view, new ViewGroup.LayoutParams(-1, -1));
        panel.setOnDismissListener(ignored -> {
            if (dialog == panel) dialog = null;
            view.stopLoading();
            if (view.getParent() instanceof ViewGroup) ((ViewGroup) view.getParent()).removeView(view);
            view.destroy();
        });
        dialog = panel;
        panel.show();
        Window window = panel.getWindow();
        if (window != null) window.setLayout(-1, -1);
        view.loadUrl(ROOT + "examples.html?theme=" + theme + "&mode=" + (dark ? "dark" : "light"));
    }

    private static String mimeType(String path) {
        if (path.equals("/examples.html")) return "text/html";
        if (path.endsWith(".js")) return "application/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".ttf")) return "font/ttf";
        if (path.endsWith(".woff2")) return "font/woff2";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".webp")) return "image/webp";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".jpg")) return "image/jpeg";
        if (path.endsWith(".ogg")) return "audio/ogg";
        if (path.endsWith(".mp4")) return "video/mp4";
        if (path.endsWith(".json")) return "application/json";
        return null;
    }
}
