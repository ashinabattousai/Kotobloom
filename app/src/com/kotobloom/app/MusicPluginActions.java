package com.kotobloom.app;

import android.content.Context;
import android.net.Uri;
import java.io.IOException;
import java.io.InputStream;
import java.util.*;
import org.json.*;

final class MusicPluginActions {
    private final Context context;
    private final String kind;
    final MusicPluginStore store;
    private byte[] pending;
    private String ticket;
    private MusicPluginPackage candidate;

    MusicPluginActions(Context context){this(context,"music");}

    MusicPluginActions(Context context,String kind){this.context=context;this.kind=kind;store=new MusicPluginStore(context,kind);}

    JSONObject inspect(Uri uri) throws Exception{
        return inspect(context.getContentResolver().openInputStream(uri));
    }

    JSONObject inspectPreset(String id) throws Exception{
        String file;
        if(kind.equals("music") && id.equals("incompetech"))file="incompetech.kotoplug";
        else if(kind.equals("music") && id.equals("open-music"))file="open-music.kotoplug";
        else if(kind.equals("video") && id.equals("w3school"))file="w3school.kotoplug";
        else if(kind.equals("video") && id.equals("blender"))file="blender.kotoplug";
        else if(kind.equals("video") && id.equals("nasa"))file="nasa.kotoplug";
        else throw new IOException("找不到这个公开来源。");
        return inspect(context.getAssets().open("source-presets/"+file));
    }

    private JSONObject inspect(InputStream input) throws Exception{
        pending=null;ticket=null;candidate=null;
        byte[] bytes=MusicSource.bytes(input,MusicPluginPackage.LIMIT);
        MusicPluginPackage plugin=MusicPluginPackage.read(bytes);
        if(!plugin.kind.equals(kind))throw new IOException("插件类型与当前来源页不匹配。");
        pending=bytes;candidate=plugin;ticket=UUID.randomUUID().toString();
        return plugin.info().put("ticket",ticket);
    }

    void approve(String token) throws Exception{
        if(candidate==null||!ticket.equals(token))throw new IOException("插件确认已失效。");
        try{store.install(candidate,pending);}finally{discard(token);}
    }

    void discard(String token){
        if(ticket!=null&&ticket.equals(token)){pending=null;ticket=null;candidate=null;}
    }

    Object invoke(MusicPluginPackage pack,String action,JSONObject args) throws Exception{
        return PluginSandboxRuntime.invoke(context,store,pack,action,args);
    }

    JSONObject account(JSONObject input) throws Exception{
        MusicPluginPackage pack=store.load(input.getString("id"));
        boolean login=input.has("op");
        String op=input.optString("op");
        JSONObject args=new JSONObject();
        if(login){
            if(!op.equals("begin")&&!op.equals("poll"))throw new IOException("登录操作无效。");
            args.put("op",op);
            if(op.equals("poll"))args.put("session",bounded(input.getString("session"),512));
        }
        Object response=invoke(pack,login?"login":"account",args);
        if(!(response instanceof JSONObject))throw new IOException("插件登录结果格式无效。");
        JSONObject raw=(JSONObject)response;
        JSONObject result=new JSONObject().put("id",pack.id).put("epoch",input.optInt("epoch"));
        if(!login)return result.put("account",identity(raw));
        String state=raw.getString("state");
        if(!Arrays.asList("pending","done","failed").contains(state))throw new IOException("插件登录状态无效。");
        result.put("state",state).put("message",bounded(raw.optString("message"),240))
                .put("pollMs",Math.max(1200,Math.min(10000,raw.optInt("pollMs",2000))));
        if(state.equals("pending")){
            result.put("session",bounded(raw.optString("session",input.optString("session")),512));
            JSONObject qr=raw.optJSONObject("qr");
            if(qr!=null)result.put("qr",new JSONObject().put("content",bounded(qr.optString("content"),1500))
                    .put("imageBase64",bounded(qr.optString("imageBase64"),220000)).put("scanned",qr.optBoolean("scanned")));
        }else if(state.equals("done")){
            result.put("account",identity(raw.optJSONObject("account")));
        }
        return result;
    }

    private static JSONObject identity(JSONObject raw) throws Exception{
        return raw==null?new JSONObject():new JSONObject().put("loggedIn",raw.optBoolean("loggedIn"))
                .put("name",bounded(raw.optString("name"),80)).put("badge",bounded(raw.optString("badge"),80));
    }

    static String bounded(String value,int cap){return value.substring(0,Math.min(cap,value.length()));}

    JSONObject browse(JSONObject input,List<MusicCatalog.Song> songs) throws Exception{
        MusicPluginPackage pack=store.load(input.getString("id"));
        String action=input.getString("action");
        if(!Arrays.asList("home","search","playlist","album","artist","lyricsSearch").contains(action))
            throw new IOException("插件浏览操作无效。");
        JSONObject args=input.optJSONObject("args");
        if(args==null)args=new JSONObject();
        Object result=invoke(pack,action,args);
        JSONArray rows=asRows(result,action);
        JSONArray items=new JSONArray();
        if(rows!=null)for(int i=0;i<rows.length()&&items.length()<60;i++){
            JSONObject row=rows.optJSONObject(i);
            if(row==null)continue;
            String title=bounded(row.optString("title",row.optString("name")),160);
            String id=row.optString("id",row.optString("ref"));
            if(title.isEmpty()||id.isEmpty()||id.length()>256)continue;
            String type=row.optString("type",row.optString("kind",args.optString("type","song")));
            if(action.equals("lyricsSearch")){
                items.put(new JSONObject().put("type","lyrics").put("title",title).put("ref",id)
                        .put("artist",bounded(row.optString("artist"),120)));
            }else if(Arrays.asList("playlist","album","artist").contains(type)){
                items.put(new JSONObject().put("type",type).put("title",title).put("ref",id));
            }else{
                MusicCatalog.Song song=MusicCatalog.Song.remote(MusicSource.stable(pack.id,id),"plugin",pack.id,id,"",
                        title,bounded(row.optString("artist"),160),bounded(row.optString("album"),160),
                        Math.max(0,row.optInt("durationMs",row.optInt("duration"))));
                song.requiresFallback=!row.optBoolean("playable",true)||!row.isNull("trial");
                songs.add(song);
                items.put(song.json().put("type","song"));
            }
        }
        return new JSONObject().put("id",pack.id).put("items",items).put("epoch",input.optInt("epoch"))
                .put("hasMore",result instanceof JSONObject&&((JSONObject)result).optBoolean("hasMore"));
    }

    private static JSONArray asRows(Object result,String action) throws JSONException{
        if(result instanceof JSONArray)return (JSONArray)result;
        if(!(result instanceof JSONObject))return null;
        JSONObject wrapper=(JSONObject)result;
        for(String key:Arrays.asList("items","tracks","songs"))if(wrapper.optJSONArray(key)!=null)return wrapper.optJSONArray(key);
        JSONArray sections=wrapper.optJSONArray("sections");
        if(sections==null||!action.equals("home"))return null;
        JSONArray rows=new JSONArray();
        for(int i=0;i<sections.length()&&rows.length()<60;i++){
            JSONObject section=sections.optJSONObject(i);
            JSONArray items=section==null?null:section.optJSONArray("items");
            if(items==null)continue;
            for(int j=0;j<items.length()&&rows.length()<60;j++)rows.put(items.opt(j));
        }
        return rows;
    }

    String lyrics(MusicCatalog.Song song) throws Exception{
        MusicPluginPackage pack=store.load(song.account);
        return pack.capabilities.contains("lyrics")?lyricText(invoke(pack,"lyrics",new JSONObject().put("id",song.remote))):"";
    }

    String fetchLyrics(JSONObject input) throws Exception{
        MusicPluginPackage pack=store.load(input.getString("id"));
        return lyricText(invoke(pack,"lyricsFetch",new JSONObject().put("ref",input.getString("ref"))));
    }

    private static String lyricText(Object raw) throws Exception{
        if(raw instanceof String)return (String)raw;
        if(!(raw instanceof JSONObject))return "";
        JSONObject lyrics=(JSONObject)raw;
        return new JSONObject().put("text",lyrics.optString("text",lyrics.optString("lyrics")))
                .put("translation",lyrics.optString("translation")).put("romanization",lyrics.optString("romanization")).toString();
    }
}
