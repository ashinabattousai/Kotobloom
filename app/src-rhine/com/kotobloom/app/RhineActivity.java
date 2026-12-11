package com.kotobloom.app;

import android.app.Activity;
import android.app.LocalActivityManager;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.os.Build;
import android.util.Log;
import android.view.Gravity;
import android.view.PixelCopy;
import android.view.SurfaceView;
import android.view.TextureView;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import android.widget.ProgressBar;

/** Hosts the pinned player's window in Kotobloom's scroll-free record-room panel. */
@SuppressWarnings("deprecation")
public final class RhineActivity extends MainActivity {
    private static final String PLAYER = "rhine";
    private static final long STARTUP_TIMEOUT_MS = 12000;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private FrameLayout panel;
    private FrameLayout loading;
    private View topFade;
    private View player;
    private RhineMusicBridge musicBridge;
    private int panelTop = -1;
    private boolean dark;
    private boolean resumed;
    private boolean failed;
    private boolean ready;
    private long deadline;
    private final Runnable open = this::showPlayer;
    private final Runnable checkFrame = this::waitForFrame;

    @Override protected boolean hasEmbeddedRhine() { return !failed; }

    @Override protected void setRhinePanel(int top, boolean dark) {
        boolean entering = panelTop < 0 && top >= 0;
        boolean themeChanged = this.dark != dark;
        panelTop = top;
        if (top < 0) {
            ui.removeCallbacks(open);
            ui.removeCallbacks(checkFrame);
            if (panel != null) {
                ready = false;
                panel.setVisibility(View.INVISIBLE);
                loading.animate().cancel();
                loading.setAlpha(1);
                loading.setVisibility(View.VISIBLE);
            }
            if (player != null) getLocalActivityManager().dispatchPause(false);
            restorePageTheme();
            return;
        }
        if (failed) {
            event("rhineUnavailable", "");
            return;
        }
        this.dark = dark;
        if (entering) prepareRhineAudio();
        if (entering || themeChanged) {
            getSharedPreferences("rhine_basic_settings", MODE_PRIVATE).edit()
                .putString("panel/kotobloomTheme", dark ? "dark" : "light").apply();
        }
        if (panel != null) placePanel();
        if (player == null) {
            ui.removeCallbacks(open);
            // Give the WebView a chance to present the selected section before booting the player.
            pageRoot().postOnAnimation(() -> ui.post(open));
        } else if (resumed && (entering || themeChanged)) {
            if (!entering) getLocalActivityManager().dispatchPause(false);
            resumePlayer();
        }
    }

    @Override protected void playRhineSong(String id) {
        if (musicBridge != null) musicBridge.select(id);
    }

    private void showPlayer() {
        if (panelTop < 0 || !resumed || player != null || failed) return;
        try {
            if (musicBridge == null) {
                try {
                    musicBridge = new RhineMusicBridge(this, musicLibrary());
                    getSharedPreferences("rhine_basic_settings", MODE_PRIVATE).edit()
                            .putString("panel/kotobloomLibrary", musicBridge.endpoint()).apply();
                } catch (java.io.IOException unavailable) {
                    Log.w("KotobloomRhine", "Could not start the music library", unavailable);
                }
            }
            // Qt renders trusted cached textures; Flutter owns all catalog and stream requests.
            try { android.system.Os.setenv("RHINE_OFFLINE", "1", true); }
            catch (android.system.ErrnoException error) { throw new IllegalStateException(error); }
            LocalActivityManager activities = getLocalActivityManager();
            Intent intent = new Intent().setClassName(this, "rhine.music.database.MainActivity");
            Window window = activities.startActivity(PLAYER, intent);
            if (window == null) throw new IllegalStateException("Player returned no embedded window");
            player = window.getDecorView();
            panel = new FrameLayout(this);
            panel.addView(player, new FrameLayout.LayoutParams(-1, -1));
            topFade = new View(this);
            topFade.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            int fadeHeight = Math.round(16 * getResources().getDisplayMetrics().density);
            panel.addView(topFade, new FrameLayout.LayoutParams(-1, fadeHeight, Gravity.TOP));
            loading = new FrameLayout(this);
            loading.setContentDescription("正在打开唱片库");
            loading.setClickable(true);
            int size = Math.round(28 * getResources().getDisplayMetrics().density);
            loading.addView(new ProgressBar(this), new FrameLayout.LayoutParams(size, size, Gravity.CENTER));
            panel.addView(loading, new FrameLayout.LayoutParams(-1, -1));
            pageRoot().addView(panel, new FrameLayout.LayoutParams(-1, -1));
            placePanel();
            resumePlayer();
        } catch (RuntimeException | LinkageError error) {
            fail(error);
        }
    }

    private void placePanel() {
        FrameLayout.LayoutParams params = (FrameLayout.LayoutParams) panel.getLayoutParams();
        WindowInsets insets = pageRoot().getRootWindowInsets();
        int bottom = 0;
        if (insets != null) {
            if (Build.VERSION.SDK_INT >= 30) {
                if (!insets.isVisible(WindowInsets.Type.ime())) {
                    bottom = insets.getInsets(WindowInsets.Type.navigationBars()).bottom;
                }
            } else {
                bottom = Math.min(insets.getStableInsetBottom(), insets.getSystemWindowInsetBottom());
            }
        }
        if (params.topMargin != panelTop || params.bottomMargin != bottom) {
            params = new FrameLayout.LayoutParams(-1, -1);
            params.topMargin = panelTop;
            params.bottomMargin = bottom;
            panel.setLayoutParams(params);
        }
        int galleryColor = dark ? 0xff0f1f1e : 0xffeaf5f3;
        loading.setBackgroundColor(galleryColor);
        topFade.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
            new int[]{galleryColor, galleryColor & 0x00ffffff}));
        panel.setVisibility(View.VISIBLE);
    }

    private void resumePlayer() {
        getLocalActivityManager().dispatchResume();
        player.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        restorePageTheme();
        if (!ready) {
            deadline = SystemClock.uptimeMillis() + STARTUP_TIMEOUT_MS;
            ui.removeCallbacks(checkFrame);
            ui.post(checkFrame);
        }
    }

    private void waitForFrame() {
        if (panelTop < 0 || !resumed || ready || player == null) return;
        View output = findQtOutput(player);
        if (output instanceof TextureView) {
            TextureView texture = (TextureView) output;
            Bitmap sample = texture.isAvailable() ? texture.getBitmap(2, 2) : null;
            boolean drawn = sample != null && sample.getPixel(0, 0) != 0;
            if (sample != null) sample.recycle();
            if (drawn) showFrame();
            else retryFrame();
            return;
        }
        if (!(output instanceof SurfaceView)) {
            retryFrame();
            return;
        }
        SurfaceView surface = (SurfaceView) output;
        if (!surface.getHolder().getSurface().isValid()) {
            retryFrame();
            return;
        }
        Bitmap sample = Bitmap.createBitmap(2, 2, Bitmap.Config.ARGB_8888);
        try {
            PixelCopy.request(surface, sample, result -> {
                sample.recycle();
                if (player == null || panelTop < 0 || !resumed || ready) return;
                if (result == PixelCopy.SUCCESS) showFrame();
                else retryFrame();
            }, ui);
        } catch (IllegalArgumentException error) {
            sample.recycle();
            retryFrame();
        }
    }

    private void showFrame() {
        ready = true;
        loading.animate().alpha(0).setDuration(140).withEndAction(() -> {
            if (ready) loading.setVisibility(View.GONE);
        }).start();
        restorePageTheme();
    }

    private void retryFrame() {
        if (SystemClock.uptimeMillis() < deadline) {
            ui.postDelayed(checkFrame, 120);
        } else {
            fail(new IllegalStateException("3D record room produced no surface frame"));
        }
    }

    private static View findQtOutput(View view) {
        if ((view instanceof SurfaceView || view instanceof TextureView)
                && view.getClass().getName().startsWith("org.qtproject.qt.android.")) {
            return view;
        }
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) {
                View surface = findQtOutput(group.getChildAt(i));
                if (surface != null) return surface;
            }
        }
        return null;
    }

    private void fail(Throwable error) {
        Log.e("KotobloomRhine", "Unable to display the record room", error);
        failed = true;
        ui.removeCallbacks(checkFrame);
        if (panel != null) panel.setVisibility(View.INVISIBLE);
        if (player != null) getLocalActivityManager().dispatchPause(false);
        event("rhineUnavailable", "");
    }

    @Override protected void onResume() {
        super.onResume();
        resumed = true;
        if (panelTop >= 0) {
            if (player == null) ui.post(open);
            else resumePlayer();
        } else if (player != null) {
            getLocalActivityManager().dispatchPause(false);
        }
    }

    @Override protected void onPause() {
        resumed = false;
        ui.removeCallbacks(checkFrame);
        super.onPause();
    }

    @Override public void onBackPressed() {
        Activity child = getLocalActivityManager().getActivity(PLAYER);
        if (panelTop >= 0 && ready && child != null) child.onBackPressed();
        else super.onBackPressed();
    }

    @Override public void finishFromChild(Activity child) {
        if (child == getLocalActivityManager().getActivity(PLAYER)) {
            if (panelTop >= 0) super.onBackPressed();
        } else {
            super.finishFromChild(child);
        }
    }

    @Override protected void onDestroy() {
        if (musicBridge != null) musicBridge.close();
        ui.removeCallbacksAndMessages(null);
        if (panel != null) pageRoot().removeView(panel);
        panel = null;
        player = null;
        super.onDestroy();
    }
}
