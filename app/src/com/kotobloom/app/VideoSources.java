package com.kotobloom.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.media.MediaDataSource;
import android.net.Uri;
import android.provider.OpenableColumns;
import java.io.*;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

final class VideoSources {
    interface Vault {
        String read() throws Exception;
        void write(String value) throws Exception;
    }

    static final class Playable implements Closeable {
        final Uri local;
        final MediaDataSource media;
        Playable(Uri local,MediaDataSource media){this.local=local;this.media=media;}
        @Override public void close(){if(media!=null)try{media.close();}catch(IOException ignored){}}
    }

    private final Context context;
    private final SharedPreferences library;
    private final Vault vault;
    private final MusicPluginActions plugins;

    VideoSources(Context context,Vault vault){
        this.context=context;
        this.vault=vault;
        library=context.getSharedPreferences("theater-library",Context.MODE_PRIVATE);
        plugins=new MusicPluginActions(context,"video");
    }

    JSONObject addLocal(Uri uri) throws Exception{
        String title="本机视频";
        try(Cursor rows=context.getContentResolver().query(uri,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){
            if(rows!=null&&rows.moveToFirst()&&!rows.isNull(0))title=rows.getString(0);
        }
        String id=MusicSource.stable("theater-local",uri.toString());
        JSONObject row=new JSONObject().put("id",id).put("title",limit(title,160)).put("ref",uri.toString()).put("kind","local");
        save(row);
        return publicRow(row);
    }

    JSONArray library(){
        JSONArray rows=new JSONArray();
        for(String id:new TreeSet<>(library.getAll().keySet())){
            try{rows.put(publicRow(entry(id)));}catch(Exception ignored){}
        }
        return rows;
    }

    void forget(String id) throws Exception{
        JSONObject saved=entry(id);
        if(!library.edit().remove(id).commit())throw new IOException("无法移出片库。");
        if(saved.optString("kind").equals("local")){
            String ref=saved.optString("ref");
            if(!ref.isEmpty())try{context.getContentResolver().releasePersistableUriPermission(Uri.parse(ref),
                    android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION);}catch(RuntimeException ignored){}
        }
    }

    private static JSONObject publicRow(JSONObject row) throws JSONException {
        return new JSONObject().put("id",row.getString("id")).put("title",row.getString("title")).put("kind",row.getString("kind"));
    }

    private JSONObject entry(String id) throws Exception {
        if(!MusicCatalog.validId(id))throw new IOException("视频 ID 无效。");
        String value=library.getString(id,null);
        if(value==null)throw new IOException("这部视频已不在片库。");
        return new JSONObject(value);
    }

    private void save(JSONObject row) throws Exception{
        String id=row.getString("id");
        if(!library.contains(id)&&library.getAll().size()>=1000)throw new IOException("片库已达到 1,000 项。");
        if(!library.edit().putString(id,row.toString()).commit())throw new IOException("片库保存失败。");
    }

    Playable play(String id) throws Exception{
        JSONObject row=entry(id);
        String ref=row.getString("ref"),kind=row.getString("kind");
        if(kind.equals("local"))return new Playable(Uri.parse(ref),null);
        if(kind.equals("server")){
            JSONObject profile=profile(row.getString("source"));
            String path="/Videos/"+Uri.encode(ref)+"/stream?static=true";
            return new Playable(null,new PluginMediaSource(range->connect(profile,path,"GET",range,null),true));
        }
        MusicPluginPackage pack=plugins.store.load(row.getString("source"));
        JSONObject streamInfo=pluginStream(pack,ref);
        MusicPluginTracks.Stream stream=new MusicPluginTracks.Stream(plugins.store,pack,streamInfo);
        return new Playable(null,new PluginMediaSource(stream::connect,true));
    }

    private JSONObject pluginStream(MusicPluginPackage pack,String ref) throws Exception{
        Object response=plugins.invoke(pack,"streams",new JSONObject().put("episodeId",ref));
        JSONObject wrapper=response instanceof JSONObject?(JSONObject)response:null;
        JSONArray options=wrapper==null?(response instanceof JSONArray?(JSONArray)response:null):wrapper.optJSONArray("streams");
        if(options==null&&wrapper!=null&&wrapper.optString("format","mp4").equals("mp4"))return wrapper;
        if(options!=null)for(int i=0;i<options.length()&&i<20;i++){
            JSONObject item=options.optJSONObject(i);
            if(item==null||!item.optString("format","mp4").equals("mp4"))continue;
            if(!item.has("subtitles")&&wrapper!=null&&wrapper.has("subtitles"))item.put("subtitles",wrapper.get("subtitles"));
            return item;
        }
        throw new IOException("此插件未提供可用的 MP4 直播放源。");
    }

    JSONObject catalog() throws Exception{
        JSONArray rows=new JSONArray();
        JSONObject all=profiles();
        for(Iterator<String> ids=all.keys();ids.hasNext();){
            String id=ids.next();
            JSONObject row=all.getJSONObject(id);
            rows.put(new JSONObject().put("id",id).put("title",row.getString("title")).put("type",row.getString("type")));
        }
        return new JSONObject().put("servers",rows).put("plugins",plugins.store.list());
    }

    JSONObject setup(JSONObject input) throws Exception{
        String base=MusicSource.https(input.getString("server").trim().replaceFirst("/+$",""),false).toString();
        String type=input.getString("type"), user=input.getString("user").trim(), password=input.optString("password");
        if(!type.equals("Jellyfin")&&!type.equals("Emby")||user.isEmpty()||user.length()>120||password.length()>512)
            throw new IOException("请填写有效的服务器和用户名。");
        String id=MusicSource.stable("theater-server",base+"\n"+user);
        JSONObject profile=new JSONObject().put("server",base).put("type",type).put("title",limit(input.optString("title",type+" · "+user),100))
                .put("device",id);
        JSONObject reply=json(profile,"/Users/AuthenticateByName","POST",
                new JSONObject().put("Username",user).put("Pw",password));
        String uid=reply.getJSONObject("User").getString("Id");
        String token=reply.getString("AccessToken");
        if(uid.isEmpty()||uid.length()>128||!token.matches("[A-Za-z0-9._~-]{1,512}"))
            throw new IOException("服务器登录响应无效。");
        JSONObject all=profiles();
        if(!all.has(id)&&all.length()>=12)throw new IOException("放映室最多保存 12 台服务器。");
        profile.put("uid",uid).put("access",token);
        all.put(id,profile);
        vault.write(all.toString());
        return catalog();
    }

    JSONObject removeServer(String id) throws Exception{
        JSONObject all=profiles();
        all.remove(id);
        vault.write(all.toString());
        return catalog();
    }

    JSONObject browseServer(JSONObject input) throws Exception{
        JSONObject profile=profile(input.getString("id"));
        String parent=input.optString("parent");
        int offset=Math.max(0,Math.min(300000,input.optInt("offset")));
        if(parent.length()>256)throw new IOException("媒体目录无效。");
        String user=Uri.encode(profile.getString("uid"));
        boolean jellyfin=profile.getString("type").equals("Jellyfin");
        String path;
        if(parent.isEmpty())path=jellyfin?"/UserViews?userId="+user:"/Users/"+user+"/Views";
        else path=(jellyfin?"/Items?userId="+user+"&":"/Users/"+user+"/Items?")
                +"ParentId="+Uri.encode(parent)+"&Recursive=false&StartIndex="+offset
                +"&Limit=30&IncludeItemTypes=Folder,Series,Season,Episode,Movie,Video,BoxSet,MusicVideo";
        JSONObject reply=json(profile,path,"GET",null);
        JSONArray raw=reply.optJSONArray("Items"),items=new JSONArray();
        if(raw!=null)for(int i=0;i<raw.length()&&i<200;i++){
            JSONObject item=raw.optJSONObject(i);
            if(item==null)continue;
            String ref=item.optString("Id"),title=limit(item.optString("Name"),160),type=item.optString("Type");
            if(ref.isEmpty()||ref.length()>256||title.isEmpty())continue;
            boolean folder=item.optBoolean("IsFolder")||Arrays.asList("Series","Season","CollectionFolder","Folder","BoxSet","UserView").contains(type);
            items.put(new JSONObject().put("ref",ref).put("title",title).put("folder",folder));
        }
        return new JSONObject().put("items",items).put("more",!parent.isEmpty()&&
                (reply.has("TotalRecordCount")?offset+30<reply.optInt("TotalRecordCount"):raw!=null&&raw.length()==30));
    }

    JSONObject playRemote(JSONObject input) throws Exception{
        String ref=input.getString("ref"),source=input.getString("id"),kind=input.getString("kind");
        if(ref.isEmpty()||ref.length()>256)throw new IOException("视频来源无效。");
        if(kind.equals("server"))profile(source);
        else if(kind.equals("plugin"))plugins.store.load(source);
        else throw new IOException("视频来源无效。");
        String id=MusicSource.stable("theater-"+kind+"-"+source,ref);
        JSONObject row=new JSONObject().put("id",id).put("title",limit(input.getString("title"),160))
                .put("kind",kind).put("source",source).put("ref",ref);
        save(row);
        return publicRow(row);
    }

    JSONArray subtitles(String id) throws Exception{
        JSONObject row=entry(id);
        String kind=row.getString("kind"), ref=row.getString("ref");
        JSONArray tracks=new JSONArray();
        if(kind.equals("plugin")){
            MusicPluginPackage pack=plugins.store.load(row.getString("source"));
            JSONArray subs=pluginStream(pack,ref).optJSONArray("subtitles");
            if(subs!=null)for(int i=0;i<subs.length()&&i<12;i++){
                JSONObject sub=subs.optJSONObject(i);
                if(sub==null||!sub.has("url"))continue;
                tracks.put(new JSONObject().put("label",limit(sub.optString("lang","字幕"),80)).put("key",Integer.toString(i)));
            }
        }else if(kind.equals("server")){
            JSONObject profile=profile(row.getString("source"));
            JSONObject item=json(profile,"/Items/"+Uri.encode(ref)+"/PlaybackInfo?UserId="+Uri.encode(profile.getString("uid")),"GET",null);
            JSONArray sources=item.optJSONArray("MediaSources");
            if(sources!=null)for(int i=0;i<sources.length()&&i<3;i++){
                JSONObject media=sources.optJSONObject(i);
                if(media!=null)appendServerTracks(tracks,media.optString("Id",ref),media.optJSONArray("MediaStreams"));
            }
            if(tracks.length()==0)appendServerTracks(tracks,ref,item.optJSONArray("MediaStreams"));
        }
        return tracks;
    }

    String subtitle(String id,String key) throws Exception{
        JSONObject row=entry(id);
        String ref=row.getString("ref");
        if(row.getString("kind").equals("plugin")){
            MusicPluginPackage pack=plugins.store.load(row.getString("source"));
            if(!key.matches("[0-9]|1[01]"))throw new IOException("字幕轨无效。");
            JSONObject sub=pluginStream(pack,ref).getJSONArray("subtitles").getJSONObject(Integer.parseInt(key));
            return PluginNetwork.request(new JSONObject().put("url",sub.getString("url")).put("method","GET"),pack).getString("text");
        }
        JSONObject profile=profile(row.getString("source"));
        String[] fields=key.split(":",3);
        if(fields.length!=3||fields[0].length()>256||!fields[1].matches("\\d{1,6}")
                ||!Arrays.asList("srt","ass","ssa","vtt").contains(fields[2]))throw new IOException("字幕轨无效。");
        String path="/Videos/"+Uri.encode(ref)+"/"+Uri.encode(fields[0])+"/Subtitles/"+fields[1]+"/Stream."+fields[2];
        HttpsURLConnection link=connect(profile,path,"GET",null,null);
        try{return readSubtitle(link.getInputStream());}finally{link.disconnect();}
    }

    private static void appendServerTracks(JSONArray tracks,String source,JSONArray streams) throws JSONException{
        if(streams==null||source.length()>256||source.contains(":"))return;
        for(int i=0;i<streams.length()&&tracks.length()<24;i++){
            JSONObject row=streams.optJSONObject(i);
            if(row==null||!row.optString("Type").equals("Subtitle"))continue;
            String codec=row.optString("Codec").toLowerCase(Locale.ROOT);
            if(codec.equals("subrip"))codec="srt";
            if(codec.equals("webvtt"))codec="vtt";
            if(!Arrays.asList("srt","ass","ssa","vtt").contains(codec)||row.optInt("Index",-1)<0)continue;
            tracks.put(new JSONObject().put("label",limit(row.optString("DisplayTitle",row.optString("Language","字幕")),80))
                    .put("key",source+":"+row.getInt("Index")+":"+codec));
        }
    }

    JSONObject inspectPlugin(Uri data) throws Exception{return plugins.inspect(data);}
    JSONObject pluginCommand(String action,JSONObject input) throws Exception{
        String id=input.optString("id");
        switch(action){
            case "pluginPreset":return plugins.inspectPreset(id);
            case "pluginApprove":plugins.approve(input.getString("ticket"));return catalog();
            case "pluginDiscard":plugins.discard(input.getString("ticket"));return new JSONObject();
            case "pluginRemove":plugins.store.remove(id);return catalog();
            case "pluginLogin":case "pluginAccount":return plugins.account(input);
            case "pluginBrowse":
                MusicPluginPackage pack=plugins.store.load(id);
                String method=input.getString("method");
                if(!Arrays.asList("search","home","categories","detail").contains(method))throw new IOException("插件浏览操作无效。");
                JSONObject args=input.optJSONObject("args");
                Object reply=plugins.invoke(pack,method,args==null?new JSONObject():args);
                JSONArray rows=new JSONArray();
                appendPluginRows(rows,reply,method);
                return new JSONObject().put("items",rows).put("more",reply instanceof JSONObject&&((JSONObject)reply).optBoolean("hasMore"));
            default:throw new IOException("插件操作无效。");
        }
    }

    private static void appendPluginRows(JSONArray rows,Object raw,String method) throws JSONException {
        JSONArray entries=raw instanceof JSONArray?(JSONArray)raw:null;
        if(raw instanceof JSONObject){
            JSONObject value=(JSONObject)raw;
            entries=value.optJSONArray("items");
            if(entries==null)entries=value.optJSONArray("episodes");
            JSONArray routes=value.optJSONArray("routes");
            if(routes!=null&&method.equals("detail"))for(int i=0;i<routes.length()&&i<20;i++){
                JSONObject route=routes.optJSONObject(i);
                if(route!=null)appendPluginRows(rows,route.optJSONArray("episodes"),"detail");
            }
        }
        if(entries==null)return;
        for(int i=0;i<entries.length()&&rows.length()<120;i++){
            JSONObject item=entries.optJSONObject(i);
            if(item==null)continue;
            String ref=item.optString("id",item.optString("episodeId")),title=limit(item.optString("title",item.optString("name")),160);
            if(ref.isEmpty()||ref.length()>256||title.isEmpty())continue;
            boolean folder=!method.equals("detail")&&!item.optString("type").equals("episode");
            rows.put(new JSONObject().put("ref",ref).put("title",title).put("folder",folder));
        }
    }

    private JSONObject profiles() throws Exception{return new JSONObject(vault.read());}
    private JSONObject profile(String id) throws Exception{
        JSONObject row=profiles().optJSONObject(id);
        if(row==null)throw new IOException("视频服务器已移除，请重新连接。");
        return row;
    }

    private static HttpsURLConnection connect(JSONObject profile,String path,String method,String range,JSONObject data) throws Exception{
        HttpsURLConnection link=MusicSource.connect(MusicSource.https(profile.getString("server")+path,true));
        boolean success=false;
        try{
            link.setRequestMethod(method);
            boolean jellyfin=profile.getString("type").equals("Jellyfin");
            String auth=(jellyfin?"MediaBrowser":"Emby")+" Client=\"Kotobloom\", Device=\"Android\", DeviceId=\""
                    +profile.getString("device")+"\", Version=\"0.14.4\"";
            if(profile.has("access"))auth+=", Token=\""+profile.getString("access")+"\"";
            link.setRequestProperty(jellyfin?"Authorization":"X-Emby-Authorization",auth);
            link.setRequestProperty("Accept-Encoding","identity");
            if(range!=null)link.setRequestProperty("Range",range);
            if(data!=null){
                link.setDoOutput(true);
                link.setRequestProperty("Content-Type","application/json");
                try(OutputStream output=link.getOutputStream()){output.write(data.toString().getBytes(StandardCharsets.UTF_8));}
            }
            int status=link.getResponseCode();
            if(status!=200&&status!=206)throw new IOException("视频服务器返回 HTTP "+status+"。");
            success=true;
            return link;
        }finally{if(!success)link.disconnect();}
    }

    private static JSONObject json(JSONObject profile,String path,String method,JSONObject data) throws Exception{
        HttpsURLConnection link=connect(profile,path,method,null,data);
        try{return new JSONObject(new String(MusicSource.bytes(link.getInputStream(),4*1024*1024),StandardCharsets.UTF_8));}
        finally{link.disconnect();}
    }

    static String readSubtitle(InputStream input) throws IOException{
        byte[] bytes=MusicSource.bytes(input,2*1024*1024);
        Charset charset=StandardCharsets.UTF_8;
        if(bytes.length>=2&&((bytes[0]&255)==255&&(bytes[1]&255)==254||(bytes[0]&255)==254&&(bytes[1]&255)==255))
            charset=StandardCharsets.UTF_16;
        return new String(bytes,charset);
    }

    private static String limit(String value,int length){return value.substring(0,Math.min(value.length(),length));}
}
