package com.kotobloom.app;

import android.content.Context;
import android.util.AtomicFile;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.*;
import org.json.*;

final class MusicSourceSnapshot {
    private static final long TTL=24*60*60*1000L;
    private static final int LIMIT=16*1024*1024;
    private static final int MAX_TRACKS=20000;
    private final File directory;
    private String active="";
    private Entry current;

    MusicSourceSnapshot(Context context){directory=new File(context.getFilesDir(),"music-snapshots");}

    List<MusicCatalog.Song> find(MusicSource.Profile profile,String query) throws Exception {
        Entry entry=read(profile);
        if(entry==null||entry.timestamp>System.currentTimeMillis()||System.currentTimeMillis()-entry.timestamp>=TTL)return null;
        String term=normalize(query);
        List<MusicCatalog.Song> matches=new ArrayList<>();
        for(int i=0;i<entry.rows.length()&&matches.size()<60;i++){
            JSONObject row=entry.rows.getJSONObject(i);
            if(normalize(row.optString("title")+" "+row.optString("artist")+" "+row.optString("album")).contains(term)){
                MusicCatalog.Song song=profile.track(row);
                if(song!=null)matches.add(song);
            }
        }
        return matches;
    }

    JSONObject status(MusicSource.Profile profile) throws Exception {
        Entry entry=read(profile);
        if(entry==null)return new JSONObject();
        return new JSONObject().put("time",entry.timestamp).put("count",entry.rows.length());
    }

    JSONObject refresh(MusicSource.Profile profile) throws Exception {
        JSONArray rows=new JSONArray();
        Set<String> known=new HashSet<>();
        final int pageSize=200;
        for(int offset=0;;){
            if(Thread.currentThread().isInterrupted())throw new IOException("曲库快照已取消。");
            JSONObject result=profile.request("search3","query","","artistCount","0","albumCount","0",
                    "songCount",String.valueOf(pageSize),"songOffset",String.valueOf(offset)).optJSONObject("searchResult3");
            JSONArray page=result==null?null:result.optJSONArray("song");
            if(page==null||page.length()==0)break;
            if(offset>=MAX_TRACKS)throw new IOException("服务器曲库超过 20,000 首，仍可在线搜索。");
            int previous=known.size();
            for(int i=0;i<page.length();i++){
                JSONObject song=page.optJSONObject(i);
                if(song==null)continue;
                MusicCatalog.Song track=profile.track(song);
                if(track==null||!known.add(track.remote))continue;
                rows.put(new JSONObject().put("id",track.remote).put("title",track.title).put("artist",track.artist)
                        .put("album",track.album).put("coverArt",track.art).put("duration",track.duration/1000));
            }
            if(previous==known.size())throw new IOException("服务器没有返回下一页曲库。");
            offset+=page.length();
        }
        if(rows.length()==0)throw new IOException("服务器未返回曲目，仍可在线搜索。");
        long now=System.currentTimeMillis();
        byte[] data=new JSONObject().put("time",now).put("songs",rows).toString().getBytes(StandardCharsets.UTF_8);
        if(data.length>LIMIT)throw new IOException("曲库快照超过 16 MB。");
        if(!directory.isDirectory()&&!directory.mkdirs())throw new IOException("无法保存曲库快照。");
        AtomicFile target=file(profile);
        FileOutputStream output=target.startWrite();
        try{output.write(data);target.finishWrite(output);}
        catch(IOException failure){target.failWrite(output);throw failure;}
        active=profile.account;current=new Entry(now,rows);
        return status(profile);
    }

    void forget(MusicSource.Profile profile){
        file(profile).delete();
        if(active.equals(profile.account)){active="";current=null;}
    }

    private Entry read(MusicSource.Profile profile){
        if(active.equals(profile.account))return current;
        active=profile.account;current=null;
        try{
            JSONObject saved=new JSONObject(new String(MusicSource.bytes(file(profile).openRead(),LIMIT),StandardCharsets.UTF_8));
            current=new Entry(saved.getLong("time"),saved.getJSONArray("songs"));
        }catch(Exception ignored){}
        return current;
    }

    private AtomicFile file(MusicSource.Profile profile){return new AtomicFile(new File(directory,profile.account+".json"));}
    private static String normalize(String value){return Normalizer.normalize(value,Normalizer.Form.NFKC).toLowerCase(Locale.ROOT).trim();}
    private static final class Entry {
        final long timestamp;
        final JSONArray rows;
        Entry(long timestamp,JSONArray rows){this.timestamp=timestamp;this.rows=rows;}
    }
}
