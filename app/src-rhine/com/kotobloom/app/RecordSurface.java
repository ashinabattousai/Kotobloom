package com.kotobloom.app;

import android.content.Context;
import android.content.res.AssetManager;
import android.opengl.GLSurfaceView;
import android.os.SystemClock;
import android.util.Log;
import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;

/** Android owns the GL context. Only the GL thread may touch the scene. */
final class RecordSurface extends GLSurfaceView implements GLSurfaceView.Renderer {
    static { System.loadLibrary("record"); }
    private static native void publishTheme(int value);
    private static native boolean create(AssetManager assets);
    private static native int frame(AssetManager assets,int width,int height,boolean dark,float dt);

    private final AssetManager assets;
    private final Runnable firstFrame, failed;
    private int width, height;
    private long previous;
    private boolean valid, first;
    private volatile boolean dark, active;
    private final Runnable wake = () -> { if (active) requestRender(); };

    RecordSurface(Context context, boolean night, Runnable ready, Runnable failure) {
        super(context);
        assets = context.getAssets();
        dark = night;
        firstFrame = ready;
        failed = failure;
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        // A tab switch hides the rack, it need not destroy the EGL surface.
        if (android.os.Build.VERSION.SDK_INT >= 34) {
            setSurfaceLifecycle(SURFACE_LIFECYCLE_FOLLOWS_ATTACHMENT);
        }
        setEGLContextClientVersion(3);
        setEGLConfigChooser(8,8,8,8,24,0);
        setPreserveEGLContextOnPause(true);
        setRenderer(this);
        setRenderMode(RENDERMODE_WHEN_DIRTY);
    }

    // Only the 3D underlay uses a bounded render target. Coordinates for
    // picking are normalized and the controls and lyrics remain native size.
    @Override protected void onSizeChanged(int w,int h,int oldW,int oldH) {
        super.onSizeChanged(w,h,oldW,oldH);
        if (w<=0 || h<=0) return;
        double ratio=Math.sqrt(3200000.0 / ((double) w*h));
        if (ratio<1.0) {
            getHolder().setFixedSize((int)Math.round(w*ratio), (int)Math.round(h*ratio));
        } else if ((long)oldW*oldH>3200000L) {
            getHolder().setSizeFromLayout();
        }
    }

    void theme(boolean night, String tape) {
        // Share the warm case material. The host publishes the exact tape
        // separately for the controls and text, including the brass palette.
        int index = "clubroom".equals(tape) || "lotm".equals(tape) ? 1 : "after-school".equals(tape) ? 2 :
                "original".equals(tape) ? 3 : "p5r".equals(tape) ? 4 : "p3r".equals(tape) ? 5 : 0;
        publishTheme((index << 1) | (night ? 1 : 0));
        dark = night;
        if (active) requestRender();
    }

    void activate(boolean visible) {
        if (visible == active) return;
        active = visible;
        removeCallbacks(wake);
        if (visible) requestRender();
    }

    private boolean hostPaused;
    void pauseHost() {
        activate(false);
        if (!hostPaused) { hostPaused = true; onPause(); }
    }

    void resumeHost() {
        if (hostPaused) { hostPaused = false; onResume(); }
    }

    @Override public void onSurfaceCreated(GL10 unused, EGLConfig config) {
        long start = SystemClock.uptimeMillis();
        valid = create(assets);
        first = true;
        previous = 0;
        Log.i("RecordGL", "GL setup " + (SystemClock.uptimeMillis()-start) + " ms, ok=" + valid);
        if (!valid) post(failed);
    }

    @Override public void onSurfaceChanged(GL10 unused, int w, int h) {
        width = w;
        height = h;
    }

    @Override public void onDrawFrame(GL10 unused) {
        if (!valid || width <= 0 || height <= 0 || !active) return;
        long now = System.nanoTime();
        int moving = frame(assets,width,height,dark,previous==0 ? 0f : (now-previous)*1e-9f);
        previous = now;
        if (moving < 0) {
            valid = false;
            post(failed);
            return;
        }
        if (first) {
            first = false;
            Log.i("RecordGL", "First render ns=" + System.nanoTime() + " dark=" + dark);
            post(firstFrame);
        }
        if (active) {
            removeCallbacks(wake);
            if (moving > 0) postOnAnimation(wake);
            else postDelayed(wake,32);
        }
    }
}
