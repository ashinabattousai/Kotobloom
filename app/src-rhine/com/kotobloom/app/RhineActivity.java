package com.kotobloom.app;

import android.app.Activity;
import android.app.LocalActivityManager;
import android.content.Intent;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.os.Build;
import android.util.Log;
import android.view.View;
import org.json.JSONObject;
import org.json.JSONException;
import android.view.Window;
import android.view.WindowInsets;
import android.webkit.WebView;
import android.widget.FrameLayout;

/** Hosts the pinned player's window in Kotobloom's scroll-free record-room panel. */
@SuppressWarnings("deprecation")
public final class RhineActivity extends MainActivity {
    private static final String PLAYER = "rhine";
    private static final long STARTUP_TIMEOUT_MS = 12000;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private RecordPanel panel;
    private RecordSurface surface;
    private View transportTint;
    private long enteredAt;
    private String panelTape = "";
    private View player;
    private RhineMusicBridge musicBridge;
    private int panelTop = -1;
    private boolean dark;
    private boolean resumed;
    private boolean failed;
    private boolean ready;
    private int lastTint;
    private boolean islandAllowed;
    private long handoffSerial;
    private boolean waitingForPage;
    private final Runnable handoffDeadline = () -> {
        if (!waitingForPage) return;
        Log.i("RecordGL", "Page handoff fallback");
        hideRecordRoom();
    };
    // Only pre-initialize an existing user's last selected music room.
    // The window stays detached. No GL rack, audio focus or playback starts.
    @Override protected void prepareRecordControls(boolean night) {
        if (!resumed || !hasWindowFocus() || isFinishing() || isDestroyed() ||
                failed || panel != null || player != null || panelTop >= 0) return;
        android.app.ActivityManager manager = getSystemService(android.app.ActivityManager.class);
        if (manager == null || manager.isLowRamDevice()) return;
        android.app.ActivityManager.MemoryInfo memory = new android.app.ActivityManager.MemoryInfo();
        manager.getMemoryInfo(memory);
        if (memory.lowMemory || memory.availMem < 1024L * 1024 * 1024) return;
        dark = night;
        panelTape = startupTapeTheme();
        publishTheme();
        try {
            createControls();
            getLocalActivityManager().dispatchPause(false);
            restorePageTheme();
            Log.i("RecordGL", "Controls prepared while idle");
        } catch (java.io.IOException | RuntimeException | LinkageError unavailable) {
            if (musicBridge != null) musicBridge.close();
            musicBridge = null;
            player = null;
            Log.i("RecordGL", "Deferring controls until requested");
        }
    }

    private final Runnable pauseHiddenPlayer = () -> {
        if (player != null && panelTop < 0 && resumed && !isDestroyed()) {
            getLocalActivityManager().dispatchPause(false);
        }
    };
    private final Runnable open = this::showPlayer;
    private final Runnable timeout = () -> {
        if (!ready && resumed && panelTop >= 0) fail(new IllegalStateException("GL startup timed out"));
    };

    @Override protected boolean hasEmbeddedRhine() { return !failed; }

    private void publishTheme() {
        getSharedPreferences("rhine_basic_settings", MODE_PRIVATE).edit()
                .putString("panel/kotobloomTape", panelTape)
                .putString("panel/kotobloomTheme", dark ? "dark" : "light")
                .apply();
    }

    @Override protected void setRhinePanel(int top, boolean dark) {
        boolean entering = panelTop < 0 && top >= 0;
        String tape = startupTapeTheme();
        boolean themeChanged = this.dark != dark || !tape.equals(panelTape);
        if (top < 0 && panelTop < 0) return;
        if (entering) {
            cancelHandoff();
            ui.removeCallbacks(pauseHiddenPlayer);
            enteredAt = SystemClock.uptimeMillis();
            Log.i("RecordGL", "Enter ns=" + System.nanoTime());
        }
        panelTop = top;
        if (top < 0) {
            ui.removeCallbacks(open);
            ui.removeCallbacks(timeout);
            handOffToPage();
            // Let the outgoing frame finish before pausing the Flutter isolate.
            if (player != null) ui.postDelayed(pauseHiddenPlayer, 480);
            restorePageTheme();
            return;
        }
        if (failed) {
            event("rhineUnavailable", "");
            return;
        }
        this.dark = dark;
        panelTape = tape;
        if (entering) prepareRhineAudio();
        if (themeChanged) publishTheme();
        if (resumed && (entering || themeChanged || panel == null)) {
            if (themeChanged && player != null) getLocalActivityManager().dispatchPause(false);
            activatePanel();
        } else if (panel != null) placePanel();
    }

    @Override protected void playRhineSong(String id) {
        if (musicBridge != null) musicBridge.select(id);
    }

    @Override protected void onTapeThemeChanged(String tape) {
        if (panelTop >= 0 && !tape.equals(panelTape)) setRhinePanel(panelTop, dark);
    }

    @Override protected void setRhineIslandAllowed(boolean allowed) {
        islandAllowed = allowed;
    }

    @Override protected void playerAppearanceChanged() {
        if (player != null && panelTop >= 0 && resumed && !failed) {
            getLocalActivityManager().dispatchPause(false);
            resumePlayer();
        }
    }

    @Override protected void rhineControl(String command) {
        if (islandAllowed && resumed && panelTop < 0 && musicBridge != null && !failed
                && ("toggle".equals(command) || "next".equals(command))) {
            musicBridge.enqueueCommand(command);
        }
    }

    @Override protected void pauseRhineForExamples() {
        // The island can be hidden on the settings page while playback continues.
        if (musicBridge != null) musicBridge.requestPause();
    }

    private void onNowPlaying(String title, String artist, boolean playing) {
        ui.post(() -> {
            if (isFinishing() || isDestroyed() || failed) return;
            try {
                event("rhineNow", new JSONObject().put("title", title)
                        .put("artist", artist).put("playing", playing));
            } catch (JSONException invalid) {
                Log.w("RecordGL", "Skipping invalid track metadata", invalid);
            }
        });
    }

    // Keep the last rack frame visible until WebView can draw its replacement.
    // No GL loop or input ownership while waiting. The first acknowledgement
    // can arrive after a second leave, so checking panelTop alone is unsafe.
    private void handOffToPage() {
        if (!ready || failed || !resumed || panel == null || !panel.isShown()
                || !pageView().isAttachedToWindow()) {
            hideRecordRoom();
            return;
        }
        surface.activate(false);
        panel.setLeaving(true);
        waitingForPage = true;
        long id = ++handoffSerial;
        long start = SystemClock.uptimeMillis();
        ui.postDelayed(handoffDeadline, 200);
        pageView().postVisualStateCallback(id, new WebView.VisualStateCallback() {
            @Override public void onComplete(long request) {
                if (request != handoffSerial || !waitingForPage || isDestroyed()) return;
                Log.i("RecordGL", "Page ready in " + (SystemClock.uptimeMillis() - start) + " ms");
                hideRecordRoom();
            }
        });
    }

    private void cancelHandoff() {
        ui.removeCallbacks(handoffDeadline);
        waitingForPage = false;
        if (panel != null) panel.setLeaving(false);
    }

    private void hideRecordRoom() {
        cancelHandoff();
        if (panel != null) panel.setVisibility(View.INVISIBLE);
        if (surface != null) {
            surface.setVisibility(View.INVISIBLE);
            surface.activate(false);
        }
        setRecordUnderlay(false);
    }

    private int transportColor() {
        switch (panelTape) {
            case "p5r": return dark ? 0x48a60018 : 0x44ff5364;
            case "lotm": return dark ? 0x30121e20 : 0x30debe81;
            case "p3r": return dark ? 0x4b003ca9 : 0x4866eeff;
            case "clubroom": return dark ? 0x23542e16 : 0x32ffd5a0;
            case "after-school": return dark ? 0x25382b68 : 0x37e3bbff;
            case "original": return dark ? 0x20294363 : 0x36badcff;
            default: return dark ? 0x2028426b : 0x32b6c6ff;
        }
    }

    private void showPlayer() {
        if (panelTop < 0 || !resumed || panel != null || failed || isDestroyed()) return;
        try {
            panel = new RecordPanel(this, () -> playThemeCue("tap"));
            surface = new RecordSurface(this, dark, this::showFrame,
                    () -> fail(new IllegalStateException("Record GL surface failed")));
            // Only the scene goes behind the WebView. Flutter must receive
            // gestures above it at exactly the same coordinates as the GL view.
            pageRoot().addView(surface, pageRoot().indexOfChild(pageView()), new FrameLayout.LayoutParams(-1, -1));
            transportTint = new View(this);
            transportTint.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            panel.addView(transportTint, new FrameLayout.LayoutParams(-1,
                    Math.round(76 * getResources().getDisplayMetrics().density), android.view.Gravity.BOTTOM));
            pageRoot().addView(panel, new FrameLayout.LayoutParams(-1, -1));
            placePanel();
            surface.activate(true);
            ui.postDelayed(timeout, STARTUP_TIMEOUT_MS);
            // showFrame schedules the Flutter window after the native scene has painted.
        } catch (RuntimeException | LinkageError error) {
            fail(error);
        }
    }

    private void createControls() throws java.io.IOException {
        musicBridge = new RhineMusicBridge(this, musicLibrary(), this::onNowPlaying,
                name -> event(name, ""));
        getSharedPreferences("rhine_basic_settings", MODE_PRIVATE).edit()
                .putString("panel/kotobloomLibrary", musicBridge.endpoint()).apply();
        LocalActivityManager activities = getLocalActivityManager();
        Intent intent = new Intent().setClassName(this, "rhine.music.database.MainActivity")
                .putExtra("background_mode", "transparent");
        Window window = activities.startActivity(PLAYER, intent);
        if (window == null) throw new IllegalStateException("No playback controls");
        player = window.getDecorView();
    }

    private void attachControls() {
        if (isDestroyed() || failed || !resumed || panelTop < 0 || panel == null) return;
        if (player != null && player.getParent() != null) return;
        try {
            if (player == null) createControls();
            player.getViewTreeObserver().addOnPreDrawListener(new android.view.ViewTreeObserver.OnPreDrawListener() {
                @Override public boolean onPreDraw() {
                    if (player != null) player.getViewTreeObserver().removeOnPreDrawListener(this);
                    Log.i("RecordGL", "Controls layout ns=" + System.nanoTime());
                    return true;
                }
            });
            player.setBackgroundColor(0);
            panel.addView(player, 0, new FrameLayout.LayoutParams(-1, -1));
            resumePlayer();
        } catch (java.io.IOException | RuntimeException | LinkageError error) {
            fail(error);
        }
    }

    private void placePanel() {
        panel.theme(panelTape);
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
        int top = panelTop;
        if (params.topMargin != top || params.bottomMargin != bottom) {
            params = new FrameLayout.LayoutParams(-1, -1);
            params.topMargin = top;
            params.bottomMargin = bottom;
            panel.setLayoutParams(params);
            surface.setLayoutParams(new FrameLayout.LayoutParams(params));
        }
        if (lastTint != transportColor()) surface.theme(dark, panelTape);
        int tint = transportColor();
        if (tint != lastTint) {
            lastTint = tint;
            transportTint.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{tint & 0x00ffffff, tint, tint}));
        }
        setRecordUnderlay(true);
        surface.setVisibility(View.VISIBLE);
        panel.setVisibility(View.VISIBLE);
    }

    private void resumePlayer() {
        getLocalActivityManager().dispatchResume();
        player.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        restorePageTheme();
    }

    private void showFrame() {
        if (failed || isDestroyed() || ready) return;
        ready = true;
        ui.removeCallbacks(timeout);
        event("rhineSurfaceReady", "");
        panel.postOnAnimation(this::attachControls);
        Log.i("KotobloomRhine", "GL callback handled on main thread in "
                + (SystemClock.uptimeMillis() - enteredAt) + " ms");
    }

    private void fail(Throwable error) {
        Log.e("KotobloomRhine", "Unable to display the record room", error);
        failed = true;
        hideRecordRoom();
        event("rhineIsland", "off");
        ui.removeCallbacks(timeout);
        if (player != null) getLocalActivityManager().dispatchPause(false);
        event("rhineUnavailable", "");
    }

    @Override protected void onResume() {
        super.onResume();
        resumed = true;
        if (failed || panelTop < 0) {
            if (player != null) getLocalActivityManager().dispatchPause(false);
            return;
        }
        activatePanel();
    }

    private void activatePanel() {
        if (panel == null) {
            ui.removeCallbacks(open);
            ui.post(open);
            return;
        }
        surface.resumeHost();
        placePanel();
        surface.activate(true);
        if (!ready) {
            ui.removeCallbacks(timeout);
            ui.postDelayed(timeout, STARTUP_TIMEOUT_MS);
        }
        if (player != null && player.getParent() != null) resumePlayer();
        else if (ready) panel.postOnAnimation(this::attachControls);
    }

    @Override protected void onPause() {
        resumed = false;
        if (waitingForPage) hideRecordRoom();
        ui.removeCallbacks(open);
        ui.removeCallbacks(timeout);
        ui.removeCallbacks(pauseHiddenPlayer);
        if (surface != null) surface.pauseHost();
        super.onPause();
    }

    @Override public void onBackPressed() {
        Activity child = getLocalActivityManager().getActivity(PLAYER);
        if (panelTop >= 0 && child != null) {
            pageView().evaluateJavascript("window.closeRhineTools?.() === true", closed -> {
                if (!"true".equals(closed) && panelTop >= 0 && !isDestroyed()
                        && child == getLocalActivityManager().getActivity(PLAYER)) child.onBackPressed();
            });
        }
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
        cancelHandoff();
        if (musicBridge != null) musicBridge.close();
        ui.removeCallbacksAndMessages(null);
        if (surface != null) pageRoot().removeView(surface);
        if (panel != null) pageRoot().removeView(panel);
        panel = null;
        player = null;
        super.onDestroy();
    }
}
