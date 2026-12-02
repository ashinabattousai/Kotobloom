package com.kotobloom.app;

import android.content.Context;
import java.io.IOException;
import java.net.URL;
import java.util.Locale;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

final class MusicPluginTracks {
    static final class Stream {
        final MusicPluginStore store;
        final MusicPluginPackage pack;
        final String url;
        final JSONObject headers;
        final long expires;

        Stream(MusicPluginStore store,MusicPluginPackage pack,JSONObject result) throws Exception {
            this.store=store;this.pack=pack;
            url=result.getString("url");
            headers=result.optJSONObject("headers");
            expires=result.optLong("expiresAt",0);
            URL endpoint=MusicSource.https(url,true);
            if(!PluginNetwork.matches(endpoint.getHost().toLowerCase(Locale.ROOT),pack.domains))
                throw new IOException("曲目地址超出插件授权。");
        }

        HttpsURLConnection connect(String range) throws Exception {
            if(!store.active(pack)||expires>0&&expires<=System.currentTimeMillis())
                throw new IOException("插件授权已撤销或曲目地址已过期。");
            return PluginNetwork.stream(url,pack,headers,"GET",range);
        }
    }

    static Stream resolve(Context context,MusicCatalog.Song song) throws Exception {
        if(song.requiresFallback)throw new IOException("原音源暂不可播。");
        MusicPluginStore store=new MusicPluginStore(context);
        MusicPluginPackage pack=store.load(song.account);
        Object result=PluginSandboxRuntime.invoke(context,store,pack,"stream",
                new JSONObject().put("id",song.remote).put("quality","high"));
        if(!(result instanceof JSONObject))throw new IOException("插件未返回可播音频。");
        JSONObject stream=(JSONObject)result;
        if(!stream.optBoolean("playable",true)||!stream.isNull("trial"))throw new IOException("原音源暂不可播。");
        return new Stream(store,pack,stream);
    }

    static URL fallback(Context context,MusicCatalog.Song song) throws Exception {
        if(!fallbackEnabled(context)||song.artist.isEmpty())return null;
        LxMusic lx=new LxMusic(context);
        if(!lx.installed())return null;
        for(MusicCatalog.Song candidate:new MusicCatalog(context).list()){
            if(candidate.kind.equals("lx")&&normalized(candidate.title).equals(normalized(song.title))
                    &&normalized(candidate.artist).equals(normalized(song.artist))
                    &&candidate.duration>0&&song.duration>0&&Math.abs(candidate.duration-song.duration)<=5000){
                try{return lx.audio(candidate);}catch(Exception ignored){}
            }
        }
        return null;
    }

    static boolean fallbackEnabled(Context context) {
        return context.getSharedPreferences("music-playback",Context.MODE_PRIVATE).getBoolean("allow-lx-fallback",false);
    }

    static boolean setFallbackEnabled(Context context,boolean enabled) {
        return context.getSharedPreferences("music-playback",Context.MODE_PRIVATE).edit()
                .putBoolean("allow-lx-fallback",enabled).commit();
    }

    private static String normalized(String value){
        return java.text.Normalizer.normalize(value,java.text.Normalizer.Form.NFKC).trim().toLowerCase(Locale.ROOT);
    }
}
