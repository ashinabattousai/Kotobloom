package com.kotobloom.app;

import android.graphics.Insets;
import android.os.Build;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.WebView;

/** Applies native IME clearance and publishes the safe area once per change. */
final class WebViewInsets {
    private final WebView web;
    private volatile String snapshot = "[0,0,0,0,false]";
    private String postedSnapshot;
    private boolean publishScheduled;

    WebViewInsets(View container, WebView web) {
        this.web = web;
        container.setOnApplyWindowInsetsListener(this::apply);
    }

    String snapshot() {
        return snapshot;
    }

    private WindowInsets apply(View container, WindowInsets insets) {
        int left, top, right, bottom, ime;
        boolean keyboard;
        if (Build.VERSION.SDK_INT >= 30) {
            Insets safe = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            left = safe.left;
            top = safe.top;
            right = safe.right;
            bottom = safe.bottom;
            keyboard = insets.isVisible(WindowInsets.Type.ime());
            ime = keyboard ? insets.getInsets(WindowInsets.Type.ime()).bottom : 0;
        } else {
            left = insets.getSystemWindowInsetLeft();
            top = insets.getSystemWindowInsetTop();
            right = insets.getSystemWindowInsetRight();
            bottom = insets.getStableInsetBottom();
            int keyboardInset = insets.getSystemWindowInsetBottom();
            keyboard = keyboardInset - bottom > 48 * container.getResources().getDisplayMetrics().density;
            // On API 26–29 adjustResize already shortens the content viewport.
            ime = 0;
        }
        if (container.getPaddingBottom() != ime) container.setPadding(0, 0, 0, ime);
        String next = "[" + left + "," + top + "," + right + "," + (keyboard ? 0 : bottom) + "," + keyboard + "]";
        if (!next.equals(snapshot)) {
            snapshot = next;
            if (!publishScheduled) {
                publishScheduled = true;
                web.postOnAnimation(() -> {
                    publishScheduled = false;
                    if (!snapshot.equals(postedSnapshot)) publish();
                });
            }
        }
        return Build.VERSION.SDK_INT >= 30 ? WindowInsets.CONSUMED : insets.consumeSystemWindowInsets();
    }

    void publish() {
        if (!web.isAttachedToWindow()) return;
        postedSnapshot = snapshot;
        web.evaluateJavascript("window.applyAppInsets?.(..." + postedSnapshot + ")", null);
    }
}
