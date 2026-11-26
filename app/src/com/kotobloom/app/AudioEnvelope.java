package com.kotobloom.app;

import android.content.Context;
import android.media.AudioFormat;
import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.net.Uri;
import android.os.SystemClock;
import org.json.JSONArray;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/** Fixed-size envelope. Decode off the UI thread, without retaining the PCM track. */
final class AudioEnvelope {
    private AudioEnvelope() {}

    static JSONArray read(Context context, Uri uri) {
        MediaExtractor source = new MediaExtractor();
        MediaCodec decoder = null;
        try {
            source.setDataSource(context, uri, null);
            MediaFormat track = null;
            for (int i = 0; i < source.getTrackCount(); i++) {
                MediaFormat candidate = source.getTrackFormat(i);
                if (candidate.getString(MediaFormat.KEY_MIME).startsWith("audio/")) {
                    track = candidate;
                    source.selectTrack(i);
                    break;
                }
            }
            if (track == null || !track.containsKey(MediaFormat.KEY_DURATION)) return null;
            long duration = track.getLong(MediaFormat.KEY_DURATION);
            if (duration <= 0) return null;
            decoder = MediaCodec.createDecoderByType(track.getString(MediaFormat.KEY_MIME));
            decoder.configure(track, null, null, 0);
            decoder.start();
            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
            int[] peaks = new int[200];
            boolean eof = false;
            int rate = track.getInteger(MediaFormat.KEY_SAMPLE_RATE);
            int channels = track.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
            long deadline = SystemClock.elapsedRealtime() + 12000;
            while (SystemClock.elapsedRealtime() < deadline) {
                int input = eof ? -1 : decoder.dequeueInputBuffer(2000);
                if (input >= 0) {
                    ByteBuffer buf = decoder.getInputBuffer(input);
                    int length = source.readSampleData(buf, 0);
                    eof = length < 0;
                    decoder.queueInputBuffer(input, 0, Math.max(0, length), eof ? 0 : source.getSampleTime(),
                            eof ? MediaCodec.BUFFER_FLAG_END_OF_STREAM : 0);
                    if (!eof) source.advance();
                }
                int output = decoder.dequeueOutputBuffer(info, 2000);
                if (output == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    MediaFormat format = decoder.getOutputFormat();
                    if (format.containsKey(MediaFormat.KEY_PCM_ENCODING) &&
                            format.getInteger(MediaFormat.KEY_PCM_ENCODING) != AudioFormat.ENCODING_PCM_16BIT) return null;
                    rate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE);
                    channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
                }
                if (output < 0) continue;
                ByteBuffer pcm = decoder.getOutputBuffer(output);
                if (pcm != null && info.size > 0) {
                    pcm.order(ByteOrder.LITTLE_ENDIAN);
                    for (int i = 0; i + 1 < info.size; i += 2 * channels * 8) {
                        long time = info.presentationTimeUs + i / (2 * channels) * 1000000L / rate;
                        int bin = (int) Math.max(0, Math.min(199, time * 200 / duration));
                        peaks[bin] = Math.max(peaks[bin], Math.abs((int) pcm.getShort(info.offset + i)));
                    }
                }
                decoder.releaseOutputBuffer(output, false);
                if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {
                    JSONArray result = new JSONArray();
                    for (int peak : peaks) result.put(Math.min(255, peak * 255 / 32768));
                    return result;
                }
            }
        } catch (Exception unavailable) {
            // Playback can still use the time slider for unsupported formats.
        } finally {
            if (decoder != null) decoder.release();
            source.release();
        }
        return null;
    }
}
