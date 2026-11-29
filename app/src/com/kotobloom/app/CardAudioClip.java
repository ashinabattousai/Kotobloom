package com.kotobloom.app;

import android.content.Context;
import android.media.AudioFormat;
import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.net.Uri;
import android.os.SystemClock;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.FileDescriptor;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

final class CardAudioClip {
    private CardAudioClip() {}

    static byte[] decode(Context context,Uri uri,int startMs,int endMs) throws IOException {
        return decode(source->source.setDataSource(context,uri,null),startMs,endMs);
    }

    static byte[] decode(FileDescriptor file,int startMs,int endMs) throws IOException {
        return decode(source->source.setDataSource(file),startMs,endMs);
    }

    private interface Source { void open(MediaExtractor extractor) throws IOException; }

    private static byte[] decode(Source input,int startMs,int endMs) throws IOException {
        if (startMs < 0 || endMs <= startMs || endMs - startMs > 20000) throw new IOException("原声区间无效。");
        final long start = startMs * 1000L, end = endMs * 1000L;
        MediaExtractor source = new MediaExtractor();
        MediaCodec decoder = null;
        try {
            input.open(source);
            MediaFormat track = null;
            for (int i = 0; i < source.getTrackCount(); i++) {
                MediaFormat candidate = source.getTrackFormat(i);
                if (candidate.getString(MediaFormat.KEY_MIME).startsWith("audio/")) {
                    source.selectTrack(i);
                    track = candidate;
                    break;
                }
            }
            if (track == null) throw new IOException("找不到音频轨。");
            source.seekTo(start, MediaExtractor.SEEK_TO_PREVIOUS_SYNC);
            decoder = MediaCodec.createDecoderByType(track.getString(MediaFormat.KEY_MIME));
            decoder.configure(track, null, null, 0);
            decoder.start();
            return readSegment(source, decoder, track, start, end);
        } finally {
            try { if (decoder != null) decoder.release(); } finally { source.release(); }
        }
    }

    private static byte[] readSegment(MediaExtractor source, MediaCodec decoder, MediaFormat track,
                                      long start, long end) throws IOException {
        MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        int rate = track.getInteger(MediaFormat.KEY_SAMPLE_RATE);
        int channels = track.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
        int storedRate = 0, storedChannels = 0;
        boolean eof = false;
        long deadline = SystemClock.elapsedRealtime() + 10000;
        while (SystemClock.elapsedRealtime() < deadline && !Thread.currentThread().isInterrupted()) {
            int input = eof ? -1 : decoder.dequeueInputBuffer(2000);
            if (input >= 0) {
                ByteBuffer buffer = decoder.getInputBuffer(input);
                long time = source.getSampleTime();
                int length = time < 0 || time > end + 1000000 ? -1 : source.readSampleData(buffer, 0);
                eof = length < 0;
                decoder.queueInputBuffer(input, 0, Math.max(length, 0), eof ? 0 : time,
                        eof ? MediaCodec.BUFFER_FLAG_END_OF_STREAM : 0);
                if (!eof) source.advance();
            }
            int output = decoder.dequeueOutputBuffer(info, 2000);
            if (output == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                MediaFormat format = decoder.getOutputFormat();
                if (format.containsKey(MediaFormat.KEY_PCM_ENCODING) &&
                        format.getInteger(MediaFormat.KEY_PCM_ENCODING) != AudioFormat.ENCODING_PCM_16BIT)
                    throw new IOException("此音频格式暂时无法切片。");
                rate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE);
                channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
            }
            if (output < 0) continue;
            if (rate < 8000 || rate > 192000 || channels < 1 || channels > 32) throw new IOException("音轨参数不受支持。");
            ByteBuffer buffer = decoder.getOutputBuffer(output);
            if (buffer != null && info.size > 0 && info.presentationTimeUs < end) {
                int frameSize = channels * 2, frames = info.size / frameSize;
                int first = (int)Math.max(0, Math.min(frames, ceilFrames(start - info.presentationTimeUs, rate)));
                int last = (int)Math.max(0, Math.min(frames, ceilFrames(end - info.presentationTimeUs, rate)));
                if (last > first) {
                    if (storedRate != 0 && (storedRate != rate || storedChannels != channels))
                        throw new IOException("片段内音轨参数发生变化。");
                    storedRate = rate;
                    storedChannels = channels;
                    int length = (last - first) * frameSize;
                    if (bytes.size() + length > CardMediaStore.CLIP_LIMIT - 44) throw new IOException("片段过大。");
                    byte[] samples = new byte[length];
                    buffer.position(info.offset + first * frameSize);
                    buffer.get(samples);
                    bytes.write(samples, 0, length);
                }
            }
            long bufferEnd = info.presentationTimeUs + (info.size / (channels * 2)) * 1000000L / rate;
            boolean finished = (info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0 || bufferEnd >= end;
            decoder.releaseOutputBuffer(output, false);
            if (finished) {
                if (bytes.size() == 0) throw new IOException("字幕区间没有可用音频。");
                return wave(bytes, storedRate, storedChannels);
            }
        }
        throw new IOException("裁切原声超时。");
    }

    private static long ceilFrames(long elapsedUs, int rate) {
        return elapsedUs <= 0 ? 0 : (elapsedUs * rate + 999999L) / 1000000L;
    }

    private static byte[] wave(ByteArrayOutputStream pcm, int rate, int channels) throws IOException {
        ByteBuffer header = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN);
        header.putInt(0x46464952).putInt(36 + pcm.size()).putInt(0x45564157);
        header.putInt(0x20746d66).putInt(16).putShort((short)1).putShort((short)channels);
        header.putInt(rate).putInt(rate * channels * 2).putShort((short)(channels * 2)).putShort((short)16);
        header.putInt(0x61746164).putInt(pcm.size());
        ByteArrayOutputStream wave = new ByteArrayOutputStream(44 + pcm.size());
        wave.write(header.array());
        pcm.writeTo(wave);
        return wave.toByteArray();
    }
}
