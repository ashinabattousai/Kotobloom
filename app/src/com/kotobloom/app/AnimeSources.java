package com.kotobloom.app;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Environment;
import android.webkit.WebSettings;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

/** Only catalog data crosses into the app WebView, never a remote document or script. */
final class AnimeSources {
    static final String RAW="https://raw.githubusercontent.com/Predidit/KazumiRules/main/";
    private final SharedPreferences prefs;
    private final Activity activity;
    private final String ua;
    private final AnimeResolver resolver;
    // Compressed images only. Returning from Rhine should not download a whole day again.
    private final android.util.LruCache<String,byte[]> covers=new android.util.LruCache<String,byte[]>(4*1024*1024){
        @Override protected int sizeOf(String key,byte[] bytes){return bytes.length;}
    };
    // Only the single playback preparation executor accesses this one-shot entry.
    private String lastKey;
    private VideoSources.Playable lastStream;
    private long expires;
    private final Map<String,JSONObject> builtins=new LinkedHashMap<>();
    private final Map<String,JSONObject> episodes=Collections.synchronizedMap(new LinkedHashMap<String,JSONObject>(){
        protected boolean removeEldestEntry(Map.Entry<String,JSONObject> entry){return size()>32;}
    });

    AnimeSources(Activity activity){
        this.activity=activity;
        prefs=activity.getSharedPreferences("anime-rules",0);
        ua=WebSettings.getDefaultUserAgent(activity);
        resolver=new AnimeResolver(activity);
    }
    void cancel(){resolver.cancel();}
    void close(){resolver.close();}

    private synchronized JSONArray rules() throws Exception {
        if(builtins.isEmpty()){
            try(InputStream f=activity.getAssets().open("kazumi-rules.json")){
                JSONArray data=new JSONArray(new String(read(f,500000),StandardCharsets.UTF_8));
                for(int i=0;i<data.length();i++){
                    JSONObject r=data.getJSONObject(i);
                    builtins.put(r.getString("name"),r);
                }
            }
        }
        Map<String,JSONObject> all=new LinkedHashMap<>(builtins);
        for(Map.Entry<String,?> e:prefs.getAll().entrySet()){
            if(e.getKey().startsWith("rule:"))all.put(e.getKey().substring(5),new JSONObject((String)e.getValue()));
        }
        return new JSONArray(all.values());
    }

    private JSONObject find(String name)throws Exception{
        JSONArray list=rules();
        for(int i=0;i<list.length();i++)if(name.equals(list.getJSONObject(i).getString("name")))return list.getJSONObject(i);
        throw new IOException("请先下载这个片源。");
    }

    private static byte[] read(InputStream in,int max)throws IOException{
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        byte[] buf=new byte[16384];
        for(int count;(count=in.read(buf))!=-1;){
            if(out.size()+count>max)throw new IOException("片源响应过大。");
            out.write(buf,0,count);
        }
        return out.toByteArray();
    }

    static URL remote(String raw)throws IOException{
        URL u=new URL(raw);
        if(!"https".equals(u.getProtocol())||u.getUserInfo()!=null||u.getPort()!=-1&&u.getPort()!=443||
           !u.getHost().matches("(?i)[a-z0-9.-]+\\.[a-z]{2,}")||raw.contains("\\"))
            throw new IOException("片源未提供有效的 HTTPS 地址。");
        for(InetAddress ip:InetAddress.getAllByName(u.getHost())){
            if(ip.isLoopbackAddress()||ip.isLinkLocalAddress()||ip.isSiteLocalAddress()||ip.isAnyLocalAddress()||ip.isMulticastAddress())
                throw new IOException("片源地址不可用。");
        }
        return u;
    }
    private byte[] request(String url,String agent,String referer,String body,int max)throws IOException{
        for(int hop=0;hop<4;hop++){
            URL u=remote(url);
            HttpsURLConnection c=(HttpsURLConnection)u.openConnection();
            try{
                c.setInstanceFollowRedirects(false);
                c.setConnectTimeout(7500);c.setReadTimeout(10500);
                c.setRequestProperty("User-Agent",agent.isEmpty()?ua:agent);
                if(!referer.isEmpty())c.setRequestProperty("Referer",referer);
                if(!body.isEmpty()){
                    c.setDoOutput(true);
                    c.setRequestProperty("Content-Type","application/json");
                    try(OutputStream os=c.getOutputStream()){os.write(body.getBytes(StandardCharsets.UTF_8));}
                }
                int status=c.getResponseCode();
                if(status>=300&&status<400&&body.isEmpty()&&c.getHeaderField("Location")!=null){
                    url=new URL(u,c.getHeaderField("Location")).toString();continue;
                }
                if(status!=200)throw new IOException("站点返回 "+status+"，请稍后重试或切换片源。");
                try(InputStream in=c.getInputStream()){return read(in,max);}
            }finally{c.disconnect();}
        }
        throw new IOException("站点跳转过多。");
    }

    private String download(String file)throws IOException{
        try{return new String(request(RAW+file,"","","",256000),StandardCharsets.UTF_8);}
        catch(IOException e){
            return new String(request("https://raw.gitcode.com/gh_mirrors/ka/KazumiRules/raw/main/"+file,"","","",256000),StandardCharsets.UTF_8);
        }
    }
    byte[] cover(String path)throws IOException{
        if(!path.matches("/pic/cover/[a-z]/[a-zA-Z0-9/_-]+\\.(jpg|png|webp)"))throw new IOException();
        // Same public artwork mirror as Kazumi. Only the fixed Bangumi cover path is sent.
        byte[] image=covers.get(path);
        if(image!=null)return image;
        try{image=request("https://wsrv.nl/?url=lain.bgm.tv"+path,"","","",1500000);}
        catch(IOException e){image=request("https://lain.bgm.tv"+path,"","","",1500000);}
        if(image.length>0)covers.put(path,image);
        return image;
    }

    // Query only our own DownloadManager jobs. This also finds episodes saved by older builds.
    private JSONObject downloads()throws Exception{
        DownloadManager manager=activity.getSystemService(DownloadManager.class);
        JSONArray items=new JSONArray();
        String folder=android.os.Build.VERSION.SDK_INT>=29?"下载 / Download":
            "Android/data/"+activity.getPackageName()+"/files/Download";
        try(Cursor c=manager.query(new DownloadManager.Query())){
            if(c==null)throw new IOException("无法读取系统下载记录。");
            int id=c.getColumnIndexOrThrow(DownloadManager.COLUMN_ID);
            int title=c.getColumnIndexOrThrow(DownloadManager.COLUMN_TITLE);
            int bytes=c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR);
            int total=c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES);
            int status=c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS);
            int reason=c.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON);
            while(c.moveToNext()){
                String label;boolean active=false,ready=false;
                switch(c.getInt(status)){
                    case DownloadManager.STATUS_RUNNING:label="下载中";active=true;break;
                    case DownloadManager.STATUS_SUCCESSFUL:label="已完成";ready=true;break;
                    case DownloadManager.STATUS_PAUSED:
                        active=true;
                        switch(c.getInt(reason)){
                            case DownloadManager.PAUSED_QUEUED_FOR_WIFI:label="等待 Wi-Fi";break;
                            case DownloadManager.PAUSED_WAITING_FOR_NETWORK:label="等待网络";break;
                            default:label="已暂停，等待重试";
                        }
                        break;
                    case DownloadManager.STATUS_FAILED:
                        switch(c.getInt(reason)){
                            case DownloadManager.ERROR_INSUFFICIENT_SPACE:label="下载失败，空间不足";break;
                            case DownloadManager.ERROR_FILE_ALREADY_EXISTS:label="下载失败，已有同名文件";break;
                            default:label="下载失败，请重新选集下载";
                        }
                        break;
                    default:label="排队中";active=true;
                }
                items.put(new JSONObject().put("id",c.getLong(id)).put("title",c.getString(title))
                    .put("status",label).put("ready",ready).put("active",active)
                    .put("bytes",c.getLong(bytes)).put("total",c.getLong(total)));
            }
        }
        return new JSONObject().put("folder",folder).put("items",items);
    }

    JSONObject command(String action,JSONObject input)throws Exception{
        JSONObject out=new JSONObject();
        String name=input.optString("name");
        switch(action){
            case "animeRules":return out.put("rules",rules()).put("bundled",new JSONArray(builtins.keySet())).put("index",new JSONArray(prefs.getString("index","[]")));
            case "animeCalendar":{
                String agent="ashinabattousai/Kotobloom (Android; https://github.com/ashinabattousai/Kotobloom)";
                byte[] bytes;
                try{bytes=request("https://api.bgmapi.com/calendar",agent,"","",3000000);}
                catch(IOException e){bytes=request("https://api.bgm.tv/calendar",agent,"","",3000000);}
                return out.put("days",new JSONArray(new String(bytes,StandardCharsets.UTF_8)));
            }
            case "animeIndex":{
                JSONArray list=new JSONArray(download("index.json"));
                prefs.edit().putString("index",list.toString()).apply();
                return out.put("index",list);
            }
            case "animeInstall":{
                if(!name.matches("[a-zA-Z0-9_-]{1,64}"))throw new IOException("片源名称无效。");
                JSONObject rule=new JSONObject(download(name+".json"));
                if(!name.equals(rule.getString("name"))||!"anime".equals(rule.getString("type"))||rule.optBoolean("deprecated")||
                    !rule.getString("baseURL").startsWith("https://")||rule.optInt("api",99)>10||
                    !rule.has("version")||(!rule.has("searchApiConfig")&&rule.optString("searchURL").isEmpty()))
                    throw new IOException("当前版本不支持这条规则，已保留原设置。");
                prefs.edit().putString("rule:"+name,rule.toString()).apply();
                return out.put("rule",rule);
            }
            case "animeFetch":{
                JSONObject rule=find(name);
                String url=input.getString("url");
                URL target=new URL(url);
                boolean allowed=new URL(rule.getString("baseURL")).getHost().equalsIgnoreCase(target.getHost());
                for(String key:new String[]{"searchApiConfig","chapterApiConfig"}){
                    JSONObject cfg=rule.optJSONObject(key);
                    if(cfg!=null&&new URL(cfg.getJSONObject("request").getString("url")).getHost().equalsIgnoreCase(target.getHost()))allowed=true;
                }
                if(!allowed)throw new IOException("目标站点与片源规则不一致。");
                String ref=rule.optString("referer");
                if(ref.isEmpty())ref=rule.getString("baseURL");
                return out.put("text",new String(request(url,rule.optString("userAgent"),ref,input.optString("body"),3000000),StandardCharsets.UTF_8));
            }
            case "animeDownloads":return downloads();
            case "animeDownloadOpen":{
                Intent intent;
                if(input.has("id")){
                    Uri file=activity.getSystemService(DownloadManager.class).getUriForDownloadedFile(input.getLong("id"));
                    if(file==null)throw new IOException("文件尚未下载完成或已移除。");
                    intent=new Intent(Intent.ACTION_VIEW).setDataAndType(file,"video/mp4")
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                }else intent=new Intent(DownloadManager.ACTION_VIEW_DOWNLOADS);
                try{activity.startActivity(intent);}
                catch(android.content.ActivityNotFoundException|SecurityException e){
                    throw new IOException(input.has("id")?"请用文件管理器打开已下载的视频。":"请在文件管理器中查看下载目录。");
                }
                return out;
            }
            case "animeDownload":{
                JSONObject item=episodes.get(input.getString("id"));
                if(item==null||!item.optBoolean("direct"))throw new IOException("请重新选择可下载的 MP4 线路。");
                URL url=remote(item.getString("url"));
                if(!url.getPath().toLowerCase(Locale.ROOT).endsWith(".mp4"))throw new IOException("仅支持 MP4 直链下载。");
                JSONObject rule=find(item.getString("name"));
                String title=input.optString("title","番剧").replaceAll("[^\\p{L}\\p{N} ._-]","_");
                if(title.length()>60)title=title.substring(0,60);
                String agent=rule.optString("userAgent"),ref=rule.optString("referer");
                DownloadManager.Request req=new DownloadManager.Request(Uri.parse(url.toString()))
                    .setTitle(title).setMimeType("video/mp4")
                    .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    .addRequestHeader("User-Agent",agent.isEmpty()?ua:agent)
                    .addRequestHeader("Referer",ref.isEmpty()?rule.getString("baseURL"):ref);
                if(input.optBoolean("wifi",true))req.setAllowedNetworkTypes(DownloadManager.Request.NETWORK_WIFI);
                if(android.os.Build.VERSION.SDK_INT>=29)req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS,title+".mp4");
                else req.setDestinationInExternalFilesDir(activity,Environment.DIRECTORY_DOWNLOADS,title+".mp4");
                return out.put("download",activity.getSystemService(DownloadManager.class).enqueue(req));
            }
            case "animePrepare":{
                find(name);
                String id="anime-"+MusicSource.stable("anime",name+"|"+input.getString("key"));
                episodes.put(id,input);
                return out.put("id",id);
            }
            default:throw new IOException("未知的番剧操作。");
        }
    }

    VideoSources.Playable play(String id,boolean reuse)throws Exception{
        JSONObject item=episodes.get(id);
        if(item==null)throw new IOException("请重新选集。");
        JSONObject rule=find(item.getString("name"));
        String url=item.getString("url");
        remote(url);
        VideoSources.Playable cached=lastStream;
        lastStream=null;
        if(!item.optBoolean("direct")){
            String key=id+"\n"+url+"\n"+rule.toString();
            if(reuse&&cached!=null&&key.equals(lastKey)&&android.os.SystemClock.elapsedRealtime()<expires){
                remote(cached.streamUrl);
                return cached;
            }
            VideoSources.Playable stream=resolver.resolve(url,rule);
            if(reuse){
                lastKey=key;lastStream=stream;
                expires=android.os.SystemClock.elapsedRealtime()+90000;
            }else lastKey=null;
            return stream;
        }
        Map<String,String> headers=new HashMap<>();
        String ref=rule.optString("referer"),agent=rule.optString("userAgent");
        headers.put("Referer",ref.isEmpty()?rule.getString("baseURL"):ref);
        headers.put("User-Agent",agent.isEmpty()?ua:agent);
        return new VideoSources.Playable(url,headers);
    }
}
