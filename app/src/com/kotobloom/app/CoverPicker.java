package com.kotobloom.app;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.net.Uri;
import android.util.Base64;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

final class CoverPicker {
    static final int REQUEST = 12;
    private static final String[] TYPES = {"image/jpeg", "image/png", "image/webp"};
    private static final int MAX_BYTES = 16 * 1024 * 1024;
    private static final int MAX_EDGE = 1440;
    private static final int MAX_PIXELS = 64_000_000;

    interface Result {
        void send(String token, String image, String error);
    }

    private final Activity activity;
    private final Result result;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private String pendingToken;

    CoverPicker(Activity activity, Result result) {
        this.activity = activity;
        this.result = result;
    }

    void open(String token) {
        if (!token.matches("(music-cover-)?[0-9]{1,12}")) return;
        if (pendingToken != null) {
            result.send(token, "", "图片选择器已打开。请关闭后再试。");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("image/*");
        intent.putExtra(Intent.EXTRA_MIME_TYPES, TYPES);
        try {
            activity.startActivityForResult(intent, REQUEST);
            pendingToken = token;
        } catch (RuntimeException e) {
            result.send(token, "", "无法打开系统图片选择器。");
        }
    }

    void picked(int resultCode, Intent data) {
        String token = pendingToken;
        pendingToken = null;
        if (token == null) return;
        if (resultCode != Activity.RESULT_OK) {
            result.send(token, "", "");
            return;
        }
        Uri uri = data == null ? null : data.getData();
        if (uri == null || !"content".equals(uri.getScheme())) {
            result.send(token, "", "无法读取选中的图片。");
            return;
        }
        worker.execute(() -> {
            try {
                result.send(token, readCover(uri), "");
            } catch (IOException e) {
                result.send(token, "", e.getMessage());
            } catch (RuntimeException | OutOfMemoryError e) {
                result.send(token, "", "无法处理这张图片，请换一张较小的图片。");
            }
        });
    }

    private String readCover(Uri uri) throws IOException {
        byte[] bytes;
        try {
            bytes = readBytes(uri);
        } catch (CoverFormatException e) {
            throw e;
        } catch (IOException | SecurityException e) {
            throw new IOException("无法读取选中的图片。");
        }
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(bytes, 0, bytes.length, options);
        String mime = options.outMimeType;
        if (!TYPES[0].equals(mime) && !TYPES[1].equals(mime) && !TYPES[2].equals(mime)) {
            throw new IOException("请选择 JPEG、PNG 或 WebP 图片。");
        }
        if (options.outWidth < 1 || options.outHeight < 1 ||
                (long)options.outWidth * options.outHeight > MAX_PIXELS) {
            throw new IOException("图片尺寸过大或无效，请换一张图片。");
        }
        int edge = Math.max(options.outWidth, options.outHeight);
        options.inSampleSize = 1;
        while (edge / options.inSampleSize >= MAX_EDGE * 2) options.inSampleSize *= 2;
        options.inJustDecodeBounds = false;
        Bitmap decoded = BitmapFactory.decodeByteArray(bytes, 0, bytes.length, options);
        if (decoded == null) throw new IOException("无法解码图片，请换一张。");
        Bitmap oriented = decoded;
        Bitmap resized = decoded;
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Matrix matrix = rotation(bytes);
            if (!matrix.isIdentity()) {
                oriented = Bitmap.createBitmap(decoded, 0, 0, decoded.getWidth(), decoded.getHeight(), matrix, true);
            }
            float scale = Math.min(1f, (float)MAX_EDGE / Math.max(oriented.getWidth(), oriented.getHeight()));
            resized = Bitmap.createScaledBitmap(oriented, Math.max(1, Math.round(oriented.getWidth() * scale)),
                    Math.max(1, Math.round(oriented.getHeight() * scale)), true);
            if (!resized.compress(Bitmap.CompressFormat.WEBP, 85, out)) throw new IOException("无法生成封面预览。");
            if (out.size() > 3 * 1024 * 1024) throw new IOException("封面仍然过大，请选择较小的图片。");
            return "data:image/webp;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
        } finally {
            if (resized != decoded && resized != oriented) resized.recycle();
            if (oriented != decoded) oriented.recycle();
            decoded.recycle();
        }
    }

    private byte[] readBytes(Uri uri) throws IOException {
        try (InputStream in = activity.getContentResolver().openInputStream(uri);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            if (in == null) throw new IOException();
            byte[] chunk = new byte[8192];
            for (int read; (read = in.read(chunk)) != -1;) {
                if (out.size() + read > MAX_BYTES) throw new CoverFormatException("图片超过 16 MB，请换一张。");
                out.write(chunk, 0, read);
            }
            return out.toByteArray();
        }
    }

    private static Matrix rotation(byte[] bytes) {
        Matrix matrix = new Matrix();
        int orientation;
        try {
            orientation = new ExifInterface(new ByteArrayInputStream(bytes)).getAttributeInt(
                    ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
        } catch (IOException e) {
            return matrix;
        }
        switch (orientation) {
            case ExifInterface.ORIENTATION_FLIP_HORIZONTAL: matrix.setScale(-1, 1); break;
            case ExifInterface.ORIENTATION_ROTATE_180: matrix.setRotate(180); break;
            case ExifInterface.ORIENTATION_FLIP_VERTICAL: matrix.setScale(1, -1); break;
            case ExifInterface.ORIENTATION_TRANSPOSE: matrix.setRotate(90); matrix.postScale(-1, 1); break;
            case ExifInterface.ORIENTATION_ROTATE_90: matrix.setRotate(90); break;
            case ExifInterface.ORIENTATION_TRANSVERSE: matrix.setRotate(-90); matrix.postScale(-1, 1); break;
            case ExifInterface.ORIENTATION_ROTATE_270: matrix.setRotate(-90); break;
            default: break;
        }
        return matrix;
    }

    void close() {
        worker.shutdownNow();
    }

    private static final class CoverFormatException extends IOException {
        CoverFormatException(String message) {
            super(message);
        }
    }
}
