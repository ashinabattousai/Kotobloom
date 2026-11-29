package com.kotobloom.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.MediaMuxer;
import android.net.Uri;
import android.os.Build;
import java.io.*;
import java.nio.ByteBuffer;
import java.nio.file.Files;

final class MediaClipExporter {
    private MediaClipExporter(){}

    static String screenshot(CardMediaStore storage,Bitmap bitmap) throws Exception {
        try(ByteArrayOutputStream out=new ByteArrayOutputStream()){
            Bitmap.CompressFormat format=Build.VERSION.SDK_INT>=30?Bitmap.CompressFormat.WEBP_LOSSY:Bitmap.CompressFormat.WEBP;
            if(!bitmap.compress(format,80,out))throw new IOException("剧照压缩失败。");
            return storage.put(out.toByteArray(),"webp");
        }
    }

    static String audio(Context context,CardMediaStore storage,Uri uri,int start,int end) throws Exception {
        File stage=File.createTempFile("video-audio-",".m4a",context.getCacheDir());
        try{
            if(copyAac(context,uri,start,end,stage))return storage.put(Files.readAllBytes(stage.toPath()),"m4a");
        }finally{stage.delete();}
        return storage.put(CardAudioClip.decode(context,uri,start,end));
    }

    private static boolean copyAac(Context context,Uri uri,int start,int end,File stage) throws IOException {
        MediaExtractor source=new MediaExtractor();
        MediaMuxer muxer=null;
        try{
            source.setDataSource(context,uri,null);
            for(int index=0;index<source.getTrackCount();index++){
                MediaFormat track=source.getTrackFormat(index);
                String mime=track.getString(MediaFormat.KEY_MIME);
                if(mime==null||!mime.startsWith("audio/"))continue;
                if(!mime.equals("audio/mp4a-latm"))return false;
                source.selectTrack(index);
                long from=start*1000L,to=end*1000L;
                source.seekTo(from,MediaExtractor.SEEK_TO_PREVIOUS_SYNC);
                while(source.getSampleTime()>=0&&source.getSampleTime()<from)source.advance();
                long first=source.getSampleTime();
                if(first<0||first>=to)return false;
                muxer=new MediaMuxer(stage.getPath(),MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
                int output=muxer.addTrack(track);
                muxer.start();
                ByteBuffer data=ByteBuffer.allocateDirect(512*1024);
                MediaCodec.BufferInfo info=new MediaCodec.BufferInfo();
                long count=0;
                while(source.getSampleTime()>=0&&source.getSampleTime()<to){
                    data.clear();
                    int size=source.readSampleData(data,0);
                    if(size<=0||size>data.capacity())throw new IOException("无法读取音频采样。");
                    count+=size;
                    if(count>CardMediaStore.CLIP_LIMIT-65536)throw new IOException("原声片段过大。");
                    info.set(0,size,source.getSampleTime()-first,MediaCodec.BUFFER_FLAG_KEY_FRAME);
                    muxer.writeSampleData(output,data,info);
                    source.advance();
                }
                muxer.stop();
                return count>0&&stage.length()<=CardMediaStore.CLIP_LIMIT;
            }
            return false;
        }catch(RuntimeException failure){return false;}
        finally{
            if(muxer!=null)muxer.release();
            source.release();
        }
    }
}
