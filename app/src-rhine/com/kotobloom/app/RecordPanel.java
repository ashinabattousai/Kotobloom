package com.kotobloom.app;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.animation.DecelerateInterpolator;
import android.widget.FrameLayout;

/** A small untouchable overlay on Flutter's controls, outside the GL album rack. */
final class RecordPanel extends FrameLayout {
    private final float density;
    private final int slop;
    private Pulse pulse;
    private boolean enabled;
    private boolean red;
    private boolean brass;
    private boolean held;
    private boolean leaving;
    private final Runnable onTap;
    private boolean candidate;
    private float startX, startY;

    RecordPanel(Context context, Runnable onTap) {
        super(context);
        this.onTap = onTap;
        density = getResources().getDisplayMetrics().density;
        slop = ViewConfiguration.get(context).getScaledTouchSlop();
    }

    void theme(String tape) {
        boolean nextBrass = "lotm".equals(tape);
        boolean active = nextBrass || "p5r".equals(tape) || "p3r".equals(tape);
        boolean nextRed = "p5r".equals(tape);
        if (active != enabled || red != nextRed || nextBrass != brass) stop();
        brass = nextBrass;
        enabled = active;
        red = nextRed;
    }

    void setLeaving(boolean value) {
        if (leaving == value) return;
        leaving = value;
        if (value) stop();
        setImportantForAccessibility(value ? IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
                : IMPORTANT_FOR_ACCESSIBILITY_AUTO);
    }

    @Override public boolean dispatchTouchEvent(MotionEvent event) {
        if (leaving && event.getActionMasked() == MotionEvent.ACTION_DOWN) return false;
        // Observe the existing stream without intercepting, synthesizing or retiming it.
        boolean handled = super.dispatchTouchEvent(event);
        if (leaving || !enabled) return handled;
        switch (event.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                stop();
                if (!handled) break;
                startX = event.getX();
                startY = event.getY();
                candidate = !brass;
                if (!ValueAnimator.areAnimatorsEnabled()) break;
                if (pulse == null) {
                    pulse = new Pulse(getContext());
                    int size = Math.round(144 * density);
                    addView(pulse, new LayoutParams(size, size));
                }
                pulse.setTranslationX(startX - 72 * density);
                pulse.setTranslationY(startY - 72 * density);
                pulse.progress = 0f;
                pulse.setVisibility(VISIBLE);
                pulse.invalidate();
                held = true;
                break;
            case MotionEvent.ACTION_MOVE:
                if ((held || candidate) && (Math.abs(event.getX() - startX) > slop ||
                        Math.abs(event.getY() - startY) > slop)) stop();
                break;
            case MotionEvent.ACTION_POINTER_DOWN:
            case MotionEvent.ACTION_CANCEL:
                stop();
                break;
            case MotionEvent.ACTION_UP:
                if (candidate && handled && isShown()
                        && event.getEventTime() - event.getDownTime() < ViewConfiguration.getLongPressTimeout()
                        && Math.abs(event.getX() - startX) <= slop && Math.abs(event.getY() - startY) <= slop) {
                    onTap.run();
                }
                candidate = false;
                if (held && isShown()) {
                    held = false;
                    pulse.animator.setDuration(brass ? 435 : red ? 208 : 245);
                    pulse.animator.start();
                } else stop();
                break;
        }
        return handled;
    }

    private void stop() {
        held = false;
        candidate = false;
        if (pulse != null) {
            pulse.animator.cancel();
            pulse.setVisibility(INVISIBLE);
        }
    }

    @Override protected void onVisibilityChanged(View changedView, int visibility) {
        super.onVisibilityChanged(changedView, visibility);
        if (visibility != VISIBLE) stop();
    }

    @Override protected void onDetachedFromWindow() {
        stop();
        super.onDetachedFromWindow();
    }

    private final class Pulse extends View {
        final Paint ink = new Paint(Paint.ANTI_ALIAS_FLAG);
        final Path star = new Path();
        final ValueAnimator animator = ValueAnimator.ofFloat(0f, 1f);
        float progress;

        Pulse(Context context) {
            super(context);
            setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
            setClickable(false);
            for (int i = 0; i < 10; i++) {
                double angle = Math.PI * i / 5 - Math.PI / 2;
                float radius = (i & 1) == 0 ? 12 : 5;
                float x = (float) Math.cos(angle) * radius, y = (float) Math.sin(angle) * radius;
                if (i == 0) star.moveTo(x, y);
                else star.lineTo(x, y);
            }
            star.close();
            animator.setInterpolator(new DecelerateInterpolator());
            animator.addUpdateListener(a -> {
                progress = (float) a.getAnimatedValue();
                if (progress >= 1) setVisibility(INVISIBLE);
                else invalidate();
            });
        }

        @Override protected void onDraw(Canvas canvas) {
            float t = progress;
            int alpha = Math.round(255 * (1 - t * t)) << 24;
            canvas.translate(getWidth() * .5f, getHeight() * .5f);
            canvas.scale(density, density);
            if (brass) {
                ink.setStyle(Paint.Style.STROKE);
                ink.setColor(alpha | 0xf6cb76);
                ink.setStrokeWidth(1.3f);
                float radius = 9 + t * 30;
                canvas.drawCircle(0, 0, radius, ink);
                canvas.drawCircle(0, 0, radius * .76f, ink);
                canvas.rotate(t * 30);
                for (int i = 0; i < 8; i++) {
                    canvas.drawLine(0, radius * .84f, 0, radius * 1.14f, ink);
                    canvas.rotate(45);
                }
                ink.setColor(alpha | 0xf2806b);
                ink.setStyle(Paint.Style.FILL);
                canvas.drawCircle(0, 0, 3, ink);
            } else if (red) {
                canvas.rotate(-25 + t * 22);
                ink.setColor(alpha | 0xffffff);
                ink.setStrokeWidth(3);
                canvas.drawLine(-10 - 36*t, -2, -24 - 36*t, 3, ink);
                canvas.translate(11 + 24*t, -9 - 19*t);
                ink.setStyle(Paint.Style.FILL);
                canvas.drawPath(star, ink);
                ink.setColor(alpha | 0xe60012);
                canvas.scale(.66f, .66f);
                canvas.drawPath(star, ink);
            } else {
                ink.setStyle(Paint.Style.STROKE);
                ink.setStrokeWidth(1.7f);
                ink.setColor(alpha | 0x53faff);
                canvas.drawCircle(0, 0, 12 + 37*t, ink);
                ink.setStrokeWidth(1);
                ink.setColor(alpha | 0xffffff);
                canvas.drawCircle(0, 0, 6 + 28*t, ink);
                canvas.drawCircle(12 + 19*t, -9 - 32*t, 3, ink);
            }
        }
    }
}
