package com.kotobloom.app;

import android.animation.ObjectAnimator;
import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.text.TextUtils;
import android.view.*;
import android.view.animation.LinearInterpolator;
import android.view.animation.OvershootInterpolator;
import android.webkit.WebView;
import android.widget.*;
import java.io.*;
import java.util.function.Consumer;

/** Transport only. Rhine owns playback, playlist and playback state. */
final class LiquidGlassIslandView extends FrameLayout {
    private enum IslandState { COMPACT, COLLAPSED, EXPANDED }
    private IslandState state = IslandState.COMPACT;
    private final WebView page;
    private final ImageView glass;
    private final LinearLayout row, labels;
    private final TextView title, artist;
    private final ImageButton toggle, next;
    private final GradientDrawable grooves;
    private final ObjectAnimator spin;
    private final ValueAnimator release = ValueAnimator.ofFloat(.45f, 0);
    private boolean playing;
    private Bitmap backdrop;
    private Optics optics;
    private final Runnable sample = this::samplePage;
    private final ViewTreeObserver.OnScrollChangedListener scroll = this::refreshBackdrop;

    LiquidGlassIslandView(Context context, WebView page, Runnable open, Consumer<String> command) {
        super(context);
        this.page = page;
        setVisibility(GONE);
        glass = new ImageView(context);
        glass.setScaleType(ImageView.ScaleType.FIT_XY);
        addView(glass, new LayoutParams(-1,-1));
        fallback();
        if (Build.VERSION.SDK_INT >= 33 && page.isHardwareAccelerated()) {
            try {
                optics = new Optics(glass);
                glass.setImageDrawable(new android.graphics.drawable.ColorDrawable(0xff234744));
                glass.setBackground(null);
            } catch (IOException | IllegalArgumentException failure) {
                android.util.Log.w("RhineGlass", "Using tinted capsule", failure);
            }
        }
        row = new LinearLayout(context);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(dp(4),0,dp(4),0);
        addView(row);
        ImageButton disc = button(android.R.drawable.ic_menu_view, "返回影音", open);
        disc.setImageDrawable(null);
        grooves = new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                new int[]{0xffb5ffeb,0xff337069,0xff10242b,0xff71efcf});
        grooves.setShape(GradientDrawable.OVAL);
        grooves.setStroke(dp(1),0x99ffffff);
        disc.setBackground(grooves);
        disc.setPadding(dp(10),dp(10),dp(10),dp(10));
        GradientDrawable hub = new GradientDrawable();
        hub.setShape(GradientDrawable.OVAL);
        hub.setColor(0xff0f1f1e);
        hub.setSize(dp(10),dp(10));
        disc.setImageDrawable(hub);
        LinearLayout.LayoutParams badge = new LinearLayout.LayoutParams(dp(30),dp(30));
        badge.setMargins(dp(9),0,dp(9),0);
        row.addView(disc,badge);
        spin = ObjectAnimator.ofFloat(disc, View.ROTATION,0,360);
        spin.setDuration(20000);
        spin.setRepeatCount(ValueAnimator.INFINITE);
        spin.setInterpolator(new LinearInterpolator());
        labels = new LinearLayout(context);
        labels.setOrientation(LinearLayout.VERTICAL);
        labels.setGravity(Gravity.CENTER_VERTICAL);
        labels.setOnClickListener(v -> open.run());
        labels.setOnLongClickListener(this::cycle);
        title = label(14,Color.WHITE);
        artist = label(12,0xffbde9e1);
        row.addView(labels,new LinearLayout.LayoutParams(0,-1,1));
        toggle = button(android.R.drawable.ic_media_play,"播放",() -> command.accept("toggle"));
        next = button(android.R.drawable.ic_media_next,"下一首",() -> command.accept("next"));
        row.addView(toggle,dp(48),dp(48));
        row.addView(next,dp(48),dp(48));
        setOnLongClickListener(this::cycle);
        release.setDuration(260);
        release.setInterpolator(new OvershootInterpolator(1.5f));
        release.addUpdateListener(a -> {
            float amount = (float)a.getAnimatedValue();
            row.setScaleX(1 - amount * .035f);
            row.setScaleY(1 - amount * .055f);
            if (optics != null) optics.morph(amount / .45f);
        });
        layoutState();
    }

    int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }

    private TextView label(int size, int color) {
        TextView view = new TextView(getContext());
        view.setTextSize(size);
        view.setTextColor(color);
        view.setShadowLayer(dp(2),0,dp(1),0xcc071625);
        view.setSingleLine();
        view.setEllipsize(TextUtils.TruncateAt.END);
        labels.addView(view,new LinearLayout.LayoutParams(-1,-2));
        return view;
    }

    private ImageButton button(int icon, String name, Runnable action) {
        ImageButton button = new ImageButton(getContext());
        button.setBackgroundColor(Color.TRANSPARENT);
        button.setImageResource(icon);
        button.setColorFilter(Color.WHITE);
        button.setContentDescription(name);
        button.setOnClickListener(v -> action.run());
        button.setOnLongClickListener(this::cycle);
        return button;
    }

    void applyTapeTheme(String tape) {
        int flash,shade;
        switch (tape) {
            case "p5r": flash=0xffff5362; shade=0xff18080e; break;
            case "lotm": flash=0xffedca81; shade=0xff34231e; break;
            case "p3r": flash=0xff85faff; shade=0xff092575; break;
            case "clubroom": flash=0xffffdb9e; shade=0xff60351e; break;
            case "after-school": flash=0xffffcdf6; shade=0xff493063; break;
            case "original": flash=0xffb6ddff; shade=0xff1a446b; break;
            default: flash=0xff89f5fa; shade=0xff10414d;
        }
        artist.setTextColor(flash);
        grooves.setColors(new int[]{flash,shade,0xff10242b,flash});
        if (optics != null) optics.tint(flash);
        else if (glass.getBackground() instanceof GradientDrawable) {
            GradientDrawable capsule=(GradientDrawable)glass.getBackground();
            capsule.setColor(shade);
            capsule.setStroke(dp(1),flash);
        }
        refreshBackdrop();
    }

    void bind(String song, String performer, boolean active) {
        title.setText(song);
        artist.setText(performer);
        playing = active;
        toggle.setImageResource(active ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play);
        toggle.setContentDescription(active ? "暂停" : "播放");
        syncSpin();
    }

    private boolean cycle(View v) {
        state = IslandState.values()[(state.ordinal()+1)%3];
        layoutState();
        return true;
    }

    private void layoutState() {
        boolean tiny = state == IslandState.COLLAPSED;
        boolean full = state == IslandState.EXPANDED;
        labels.setVisibility(tiny ? GONE : VISIBLE);
        artist.setVisibility(full ? VISIBLE : GONE);
        next.setVisibility(tiny ? GONE : VISIBLE);
        row.setLayoutParams(new LayoutParams(-1,dp(full ? 68 : 54)));
        requestLayout();
    }

    @Override protected void onMeasure(int width, int height) {
        int ideal = dp(state == IslandState.COLLAPSED ? 104 : state == IslandState.EXPANDED ? 372 : 310);
        super.onMeasure(MeasureSpec.makeMeasureSpec(Math.min(ideal, MeasureSpec.getSize(width)),MeasureSpec.EXACTLY),height);
    }

    private void syncSpin() {
        if (spin == null) return;
        if (playing && isShown() && isAttachedToWindow() && ValueAnimator.areAnimatorsEnabled()) {
            if (spin.isPaused()) spin.resume();
            else if (!spin.isStarted()) spin.start();
        } else if (spin.isStarted()) spin.pause();
    }

    @Override public void onVisibilityAggregated(boolean visible) {
        super.onVisibilityAggregated(visible);
        syncSpin();
        if (visible) refreshBackdrop();
        else removeCallbacks(sample);
    }

    @Override protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        page.getViewTreeObserver().addOnScrollChangedListener(scroll);
    }

    @Override protected void onDetachedFromWindow() {
        page.getViewTreeObserver().removeOnScrollChangedListener(scroll);
        removeCallbacks(sample);
        spin.cancel();
        release.cancel();
        super.onDetachedFromWindow();
    }

    @Override protected void onLayout(boolean changed, int l, int t, int r, int b) {
        super.onLayout(changed,l,t,r,b);
        if (changed && optics != null) {
            optics.size(r-l,b-t);
            refreshBackdrop();
        }
    }

    void refreshBackdrop() {
        if (optics == null || !isShown()) return;
        removeCallbacks(sample);
        postDelayed(sample,80);
    }

    // RenderEffect only sees its own layer. Sample the page beneath the capsule
    // after scrolling settles, keeping the text and controls out of the shader.
    private void samplePage() {
        if (!isShown() || getWidth()<2 || getHeight()<2) return;
        int w=getWidth()/2, h=getHeight()/2;
        if (backdrop == null || backdrop.getWidth()!=w || backdrop.getHeight()!=h)
            backdrop = Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
        backdrop.eraseColor(0xff234744);
        Canvas canvas = new Canvas(backdrop);
        canvas.scale(.5f,.5f);
        canvas.translate(page.getLeft()-getLeft()-page.getScrollX(),page.getTop()-getTop()-page.getScrollY());
        page.draw(canvas);
        glass.setImageBitmap(backdrop);
        glass.invalidate();
    }

    @Override public boolean dispatchTouchEvent(MotionEvent e) {
        int action = e.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN || action == MotionEvent.ACTION_MOVE) {
            release.cancel();
            if (optics != null) optics.touch(e.getX()/getWidth()*2-1,e.getY()/getHeight()*2-1);
        } else if (action == MotionEvent.ACTION_CANCEL || action == MotionEvent.ACTION_UP) release.start();
        return super.dispatchTouchEvent(e);
    }

    private void fallback() {
        GradientDrawable capsule = new GradientDrawable();
        capsule.setColor(0xe0143336);
        capsule.setCornerRadius(dp(40));
        capsule.setStroke(dp(1),0x8871efcf);
        glass.setBackground(capsule);
    }

    @android.annotation.TargetApi(33)
    private static final class Optics {
        final RuntimeShader shader;
        final View layer;
        Optics(View layer) throws IOException {
            this.layer = layer;
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                    layer.getContext().getAssets().open("shaders/liquid_glass.agsl"),"UTF-8"))) {
                StringBuilder source = new StringBuilder();
                String line;
                while ((line = reader.readLine()) != null) source.append(line).append('\n');
                shader = new RuntimeShader(source.toString());
            }
            // Lengths in the material preset are logical pixels. AGSL samples physical pixels.
            float density = layer.getResources().getDisplayMetrics().density;
            shader.setFloatUniform("uRefract",55f*density);
            shader.setFloatUniform("uChroma",8f*density);
            shader.setFloatUniform("uBand",87f*density);
            shader.setFloatUniform("uBlur",1.5f*density);
            shader.setFloatUniform("uEdgeWidth",1.5f*density);
            shader.setFloatUniform("uEdgeOpacity",.9f);
            morph(0);
        }
        void tint(int rgb) {
            shader.setFloatUniform("uTint",Color.red(rgb)/255f,Color.green(rgb)/255f,Color.blue(rgb)/255f);
            apply();
        }
        void size(float w,float h) {
            shader.setFloatUniform("uSize",w,h);
            apply();
        }
        void touch(float x,float y) {
            shader.setFloatUniform("uPointer",Math.max(-1,Math.min(1,x)),Math.max(-1,Math.min(1,y)));
            morph(1f);
        }
        void morph(float amount) {
            if (amount == 0) shader.setFloatUniform("uPointer",0f,0f);
            shader.setFloatUniform("uMorph",Math.min(1f,Math.max(0f,amount)));
            apply();
        }
        void apply() {
            layer.setRenderEffect(RenderEffect.createRuntimeShaderEffect(shader,"content"));
        }
    }
}
