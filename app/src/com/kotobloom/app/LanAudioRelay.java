package com.kotobloom.app;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import java.io.*;
import java.net.URL;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.net.ssl.HttpsURLConnection;

final class LanAudioRelay implements Closeable{
    private static final Pattern RANGE=Pattern.compile("bytes=([0-9]{1,12})-([0-9]{1,12})");
    private static final int BLOCK=256*1024;
    private final Context context;
    private final MusicMediaCache cache;
    private MusicCatalog.Song remoteSong;
    private PluginMediaSource remote;

    LanAudioRelay(Context context){this.context=context;cache=new MusicMediaCache(context);}

    static final class Segment{
        final long start,size;
        final byte[] bytes;
        Segment(long start,long size,byte[] bytes){this.start=start;this.size=size;this.bytes=bytes;}
    }

    synchronized Segment read(MusicCatalog.Song song,String range) throws Exception{
        Matcher bounds=RANGE.matcher(range==null?"":range);
        if(!bounds.matches())throw new IOException("只支持单段音频读取。");
        long at=Long.parseLong(bounds.group(1)),end=Long.parseLong(bounds.group(2));
        if(end<at||end-at>=BLOCK)throw new IOException("请求的媒体片段过大。");
        int bytes=(int)(end-at+1);
        if(song.kind.equals("local")){
            try(AssetFileDescriptor descriptor=context.getContentResolver().openAssetFileDescriptor(song.uri,"r")){
                if(descriptor==null)throw new IOException("没有音频读取权限。");
                if(descriptor.getLength()<1)throw new IOException("此文档提供方没有可定位的音频长度。");
                try(InputStream input=descriptor.createInputStream()){return readStream(at,bytes,descriptor.getLength(),input);}
            }
        }
        try(FileInputStream input=cache.open(song.id,"audio")){
            long size=input.getChannel().size();
            if(at>size)throw new IOException("无效音频范围。");
            input.getChannel().position(at);
            return readStream(0,bytes,size-at,input,at,size);
        }catch(FileNotFoundException missing){
            if(remoteSong==null||!remoteSong.id.equals(song.id)){
                close();
                remote=resolve(song);
                remoteSong=song;
            }
            long size=remote.getSize();
            if(at>=size)throw new IOException("无效音频范围。");
            byte[] chunk=new byte[(int)Math.min(bytes,size-at)];
            int filled=0;
            while(filled<chunk.length){
                int n=remote.readAt(at+filled,chunk,filled,chunk.length-filled);
                if(n<=0)throw new EOFException();
                filled+=n;
            }
            return new Segment(at,size,chunk);
        }
    }

    private PluginMediaSource resolve(MusicCatalog.Song song) throws Exception{
        URL url;
        if(song.kind.equals("plugin")){
            try{
                MusicPluginTracks.Stream stream=MusicPluginTracks.resolve(context,song);
                return new PluginMediaSource(stream::connect,false);
            }catch(Exception failure){
                url=MusicPluginTracks.fallback(context,song);
                if(url==null)throw failure;
            }
        }else if(song.kind.equals("navidrome")||song.kind.equals("lx"))url=new MusicSource(context).audio(song);
        else throw new IOException("此曲目的来源不能共享。");
        URL endpoint=url;
        return new PluginMediaSource(range->{
            HttpsURLConnection connection=MusicSource.connect(endpoint);
            connection.setRequestProperty("Range",range);
            connection.setRequestProperty("Accept-Encoding","identity");
            return connection;
        },false);
    }

    private static Segment readStream(long skip,int count,long size,InputStream input) throws IOException{
        return readStream(skip,count,size,input,skip,size);
    }

    private static Segment readStream(long skip,int count,long available,InputStream input,long at,long full) throws IOException{
        if(skip>=available)throw new IOException("无效音频范围。");
        while(skip>0){
            long read=input.skip(skip);
            if(read==0){if(input.read()<0)throw new EOFException();read=1;}
            skip-=read;
        }
        byte[] bytes=new byte[(int)Math.min(count,full-at)];
        DataInputStream buffer=new DataInputStream(input);
        buffer.readFully(bytes);
        return new Segment(at,full,bytes);
    }

    @Override public synchronized void close(){
        if(remote!=null)remote.close();
        remote=null;remoteSong=null;
    }
}
