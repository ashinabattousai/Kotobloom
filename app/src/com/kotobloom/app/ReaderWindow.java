package com.kotobloom.app;

import android.app.Activity;
import android.content.pm.ActivityInfo;
import android.os.Build;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager.LayoutParams;
import android.webkit.WebView;
import org.json.JSONObject;

/** Reader-only overrides. All window and view mutations run on the activity thread. */
final class ReaderWindow {
    private final Activity activity;
    private final Window window;
    private final WebView web;
    private final Runnable releaseKeep;
    private JSONObject options;
    private int originalOrientation, originalCutout, originalBehavior, themeFlags;
    private float originalBrightness;
    private boolean foreground, originalKeep;

    ReaderWindow(Activity activity, WebView web) {
        this.activity = activity;
        this.window = activity.getWindow();
        this.web = web;
        releaseKeep = () -> web.setKeepScreenOn(originalKeep);
    }

    void configure(JSONObject next) {
        if (!next.optBoolean("active")) {
            leave();
            return;
        }
        LayoutParams lp = window.getAttributes();
        if (options == null) {
            originalBrightness = lp.screenBrightness;
            originalOrientation = activity.getRequestedOrientation();
            originalKeep = web.getKeepScreenOn();
            if (Build.VERSION.SDK_INT >= 28) originalCutout = lp.layoutInDisplayCutoutMode;
            if (Build.VERSION.SDK_INT >= 30 && window.getInsetsController() != null)
                originalBehavior = window.getInsetsController().getSystemBarsBehavior();
        }
        options = next;
        int brightness = next.optInt("brightness", -1);
        lp.screenBrightness = brightness < 0 ? originalBrightness : Math.min(100,brightness) / 100f;
        if (Build.VERSION.SDK_INT >= 28)
            lp.layoutInDisplayCutoutMode = next.optBoolean("cutout")
                ? LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES : originalCutout;
        window.setAttributes(lp);
        int orientation = originalOrientation;
        switch (next.optString("orientation")) {
            case "portrait": orientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT; break;
            case "landscape": orientation = ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE; break;
            case "sensor": orientation = ActivityInfo.SCREEN_ORIENTATION_FULL_SENSOR; break;
            case "reversePortrait": orientation = ActivityInfo.SCREEN_ORIENTATION_REVERSE_PORTRAIT; break;
        }
        setOrientation(orientation);
        applyBars();
        interacted();
    }

    private void setOrientation(int orientation) {
        if (activity.getRequestedOrientation() == orientation) return;
        try {
            activity.setRequestedOrientation(orientation);
        } catch (IllegalStateException ignored) {
            // Some Android windows do not support an orientation lock.
        }
    }

    void leave() {
        if (options == null) return;
        options = null;
        web.removeCallbacks(releaseKeep);
        web.setKeepScreenOn(originalKeep);
        LayoutParams lp = window.getAttributes();
        lp.screenBrightness = originalBrightness;
        if (Build.VERSION.SDK_INT >= 28) lp.layoutInDisplayCutoutMode = originalCutout;
        window.setAttributes(lp);
        setOrientation(originalOrientation);
        applyBars();
    }

    void themeChanged(int flags) {
        themeFlags = flags;
        if (options != null) applyBars();
    }

    private void applyBars() {
        boolean status = options != null && options.optBoolean("statusHidden");
        boolean nav = options != null && options.optBoolean("navHidden");
        int icons = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        boolean darkIcons = options != null ? options.optBoolean("darkIcons", (themeFlags & icons) != 0)
                                            : (themeFlags & icons) != 0;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = window.getInsetsController();
            if (controller == null) return;
            int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS |
                        WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            controller.setSystemBarsAppearance(darkIcons ? light : 0, light);
            controller.setSystemBarsBehavior(status || nav
                ? WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE : originalBehavior);
            int hidden = (status ? WindowInsets.Type.statusBars() : 0) |
                         (nav ? WindowInsets.Type.navigationBars() : 0);
            int shown = (WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars()) & ~hidden;
            if (shown != 0) controller.show(shown);
            if (hidden != 0) controller.hide(hidden);
        } else {
            int flags = darkIcons ? themeFlags | icons : themeFlags & ~icons;
            if (status) flags |= View.SYSTEM_UI_FLAG_FULLSCREEN;
            if (nav) flags |= View.SYSTEM_UI_FLAG_HIDE_NAVIGATION;
            if (status || nav) flags |= View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY;
            window.getDecorView().setSystemUiVisibility(flags);
        }
    }

    void foreground(boolean value) {
        foreground = value;
        if (options == null) return;
        if (value) applyBars();
        interacted();
    }

    void interacted() {
        if (options == null) return;
        int keep = foreground ? options.optInt("keep") : 0;
        boolean timed = keep == 1 || keep == 5 || keep == 10;
        web.removeCallbacks(releaseKeep);
        web.setKeepScreenOn(originalKeep || timed || keep == -1);
        if (timed && !originalKeep) web.postDelayed(releaseKeep, keep * 60000L);
    }

    private int stepFor(int key) {
        switch (key) {
            case KeyEvent.KEYCODE_VOLUME_UP:
            case KeyEvent.KEYCODE_VOLUME_DOWN:
                if (!options.optBoolean("volume")) return 0;
                int direction = key == KeyEvent.KEYCODE_VOLUME_DOWN ? 1 : -1;
                return options.optBoolean("reverseVolume") ? -direction : direction;
            case KeyEvent.KEYCODE_PAGE_UP:
            case KeyEvent.KEYCODE_PAGE_DOWN:
            case KeyEvent.KEYCODE_DPAD_UP:
            case KeyEvent.KEYCODE_DPAD_DOWN:
            case KeyEvent.KEYCODE_DPAD_LEFT:
            case KeyEvent.KEYCODE_DPAD_RIGHT:
            case KeyEvent.KEYCODE_MEDIA_PREVIOUS:
            case KeyEvent.KEYCODE_MEDIA_NEXT:
            case KeyEvent.KEYCODE_MEDIA_REWIND:
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD:
            case KeyEvent.KEYCODE_BUTTON_L1:
            case KeyEvent.KEYCODE_BUTTON_R1:
            case KeyEvent.KEYCODE_SPACE:
                if (key == options.optInt("prevKey")) return -1;
                if (key == options.optInt("nextKey")) return 1;
        }
        return 0;
    }

    boolean key(KeyEvent event) {
        if (!foreground || options == null || !event.hasNoModifiers()) return false;
        int step = stepFor(event.getKeyCode());
        if (step == 0) return false;
        if (event.getAction() == KeyEvent.ACTION_DOWN && !event.isCanceled()
                && (event.getRepeatCount() == 0 || options.optBoolean("repeat"))) {
            interacted();
            web.evaluateJavascript("window.readerTurn?.(" + step + ")", null);
        }
        return true;
    }
}
