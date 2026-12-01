package com.kotobloom.app;

import android.media.MediaDataSource;
import java.io.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.net.ssl.HttpsURLConnection;

/** MediaPlayer reads through this local data source; only the broker communicates with the remote host. */
final class PluginMediaSource extends MediaDataSource {
    private static final int BLOCK=64*1024, INITIAL_BLOCK=8*1024, SMALL_FILE=8*1024*1024;
    private static final Pattern CONTENT_RANGE=Pattern.compile("bytes (\\d+)-(\\d+)/(\\d+)");
    interface Opener { HttpsURLConnection open(String range) throws Exception; }
    private final Opener stream;
    private final boolean video;
    private final MusicMediaCache cache;
    private final String trackId;
    private MusicMediaCache.Capture capture;
    private byte[] buffer=new byte[0];
    private long first=0,length=-1;
    private boolean closed;
    private String validator;

    PluginMediaSource(MusicPluginTracks.Stream stream,MusicMediaCache cache,String trackId){
        this.stream=stream::connect;this.cache=cache;this.trackId=trackId;video=false;
    }

    PluginMediaSource(Opener stream,boolean video){
        this.stream=stream;this.video=video;cache=null;trackId="";
    }

    @Override public synchronized int readAt(long position,byte[] target,int offset,int size) throws IOException{
        if(closed||position<0)throw new IOException("Audio source closed");
        if(size==0)return 0;
        if(length>=0&&position>=length)return -1;
        if(position<first||position-first>=buffer.length)fill(position,BLOCK);
        int index=(int)(position-first);
        int count=Math.min(size,buffer.length-index);
        if(count<=0)return -1;
        System.arraycopy(buffer,index,target,offset,count);
        return count;
    }

    @Override public synchronized long getSize() throws IOException{
        if(closed)throw new IOException("Audio source closed");
        if(length<0)fill(0,INITIAL_BLOCK);
        return length;
    }

    private void fill(long position,int block) throws IOException {
        HttpsURLConnection link=null;
        try{
            long end=position>Long.MAX_VALUE-block?Long.MAX_VALUE:position+block-1;
            if(length>0)end=Math.min(end,length-1);
            link=stream.open("bytes="+position+"-"+end);
            int status=link.getResponseCode();
            String mime=link.getContentType();
            if(mime!=null&&!mime.startsWith("audio/")&&!mime.startsWith("video/mp4")
                    &&!mime.startsWith("application/ogg")&&!mime.startsWith("application/octet-stream")&&!(video&&mime.startsWith("video/")))
                throw new IOException("源返回的内容不是可播放媒体。");
            String identity=link.getHeaderField("ETag");
            if(identity==null)identity=link.getHeaderField("Last-Modified");
            if(length<0)validator=identity;
            else if(validator!=null&&!validator.equals(identity))throw new IOException("音源内容在播放中发生变化。");
            if(status==200&&position==0){
                byte[] all=MusicSource.bytes(link.getInputStream(),SMALL_FILE);
                if(all.length==0)throw new IOException("音源返回空文件。");
                buffer=all;length=all.length;first=0;
                if(cache!=null)capture=cache.capture(trackId,length);
                if(capture!=null)capture.write(first,buffer);
                return;
            }
            Matcher range=CONTENT_RANGE.matcher(String.valueOf(link.getHeaderField("Content-Range")));
            if(status!=206||!range.matches())throw new IOException("音源不支持此范围请求。");
            long begin=Long.parseLong(range.group(1)),last=Long.parseLong(range.group(2)),total=Long.parseLong(range.group(3));
            if(begin!=position||last<begin||last>end||total<=last||length>=0&&total!=length)
                throw new IOException("音源返回了无效的字节范围。");
            byte[] part=MusicSource.bytes(link.getInputStream(),block);
            if(part.length!=last-begin+1)throw new IOException("音频范围响应不完整。");
            if(length<0&&cache!=null)capture=cache.capture(trackId,total);
            first=begin;length=total;buffer=part;
            if(capture!=null)capture.write(first,buffer);
        }catch(IOException failure){throw failure;}
        catch(Exception failure){throw new IOException("插件音频连接失败。",failure);}
        finally{if(link!=null)link.disconnect();}
    }

    @Override public synchronized void close(){
        closed=true;buffer=new byte[0];
        if(capture!=null){capture.close();capture=null;}
    }
}
