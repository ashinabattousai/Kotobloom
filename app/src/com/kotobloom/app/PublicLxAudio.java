package com.kotobloom.app;

import android.net.Uri;
import android.icu.text.Transliterator;
import java.io.IOException;
import java.net.URL;
import java.text.Normalizer;
import java.util.*;
import org.json.*;

/** Online resolver for LX metadata. Stream links expire; resolve them at playback time. */
final class PublicLxAudio {
    private static final String SEARCH = "https://music.163.com/api/search/get";
    private static final String API = "https://music-api.gdstudio.xyz/api.php";
    private static final ThreadLocal<Transliterator> SIMPLIFIED = new ThreadLocal<Transliterator>() {
        @Override protected Transliterator initialValue() { return Transliterator.getInstance("Traditional-Simplified"); }
    };

    static URL resolve(MusicCatalog.Song song) throws Exception {
        JSONObject meta = new JSONObject(song.remote);
        LinkedHashSet<String> ids = new LinkedHashSet<>();
        if ("wy".equals(meta.optString("source"))) ids.add(meta.getString("songmid"));
        else {
            String title = song.title.replaceFirst("\\s*[(（][^()（）]*(?:[\\p{IsHan}])[^()（）]*[)）]$", "").trim();
            if (song.title.toLowerCase(Locale.ROOT).matches(".*(?:remix|mix|live|cover|solo|inst|现场|伴奏|翻唱|版).*")) title = song.title;
            String endpoint = SEARCH+"?s="+Uri.encode(title)+"&type=1&limit=40";
            JSONArray rows = new JSONObject(read(endpoint,1048576)).getJSONObject("result").optJSONArray("songs");
            Set<String> artists = new HashSet<>();
            for (String name : song.artist.split("[、,，;/]")) artists.add(key(name.replaceFirst("\\s*[（(].*$","")));
            for (int i=0; rows!=null && i<rows.length() && ids.size()<3; i++) {
                JSONObject row = rows.getJSONObject(i);
                if (!key(row.optString("name")).equals(key(title)) || song.duration<=0 ||
                        Math.abs(row.optLong("duration")-song.duration)>3000) continue;
                JSONArray credits = row.optJSONArray("artists");
                boolean match=false;
                for(int j=0; credits!=null && j<credits.length(); j++){
                    JSONObject artist=credits.getJSONObject(j);
                    if (artists.contains(key(artist.optString("name"))) || aliasMatches(artists,artist.optJSONArray("alias"))) match=true;
                }
                if (match) ids.add(row.getString("id"));
            }
        }
        if(ids.isEmpty()) throw new IOException("没有匹配到同一录音的在线版本。");
        for(String id:ids){
            if(Thread.currentThread().isInterrupted())throw new InterruptedException();
            if(!id.matches("[0-9]{1,20}"))continue;
            JSONObject result=new JSONObject(read(API+"?types=url&source=netease&id="+id+"&br=128",65536));
            String link=result.optString("url","");
            if(link.isEmpty() || result.optLong("size") <= 0) continue;
            URL url=MusicSource.https(link,true);
            String host=url.getHost().toLowerCase(Locale.ROOT);
            if((host.endsWith(".music.126.net")||host.endsWith(".music.163.com")) && url.getPort()==-1) return url;
        }
        throw new IOException("当前在线音源没有提供这首歌的可播放版本。");
    }

    private static String read(String endpoint,int limit) throws Exception {
        for(int attempt=0; ;attempt++){
            javax.net.ssl.HttpsURLConnection connection=MusicSource.connect(new URL(endpoint));
            try {
                int status=connection.getResponseCode();
                if(status==200)return new String(MusicSource.bytes(connection.getInputStream(),limit),java.nio.charset.StandardCharsets.UTF_8);
                if(attempt==1 || (status!=502 && status!=503 && status!=504))
                    throw new IOException("音源返回 HTTP "+status+"。");
            } finally { connection.disconnect(); }
            Thread.sleep(1000);
        }
    }

    private static boolean aliasMatches(Set<String> names,JSONArray aliases){
        for(int j=0;aliases!=null && j<aliases.length();j++) if(names.contains(key(aliases.optString(j))))return true;
        return false;
    }
    private static String key(String value){
        String text=Normalizer.normalize(value,Normalizer.Form.NFKC).toLowerCase(Locale.ROOT);
        // Official platform credits for artists commonly exported under a translated name.
        if("中島みゆき".equals(text))text="中岛美雪";
        if(android.os.Build.VERSION.SDK_INT>=29)text=SIMPLIFIED.get().transliterate(text);
        return text.replaceAll("[\\p{Z}\\p{P}]","");
    }
}
