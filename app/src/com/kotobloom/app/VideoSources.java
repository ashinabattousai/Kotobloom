package com.kotobloom.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import java.io.*;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

final class VideoSources {
    static final class Playable {
        final Uri local;
        final String streamUrl;
        final Map<String,String> headers;
        Playable(Uri local){
            this.local=local;streamUrl=null;headers=Collections.emptyMap();
        }
        Playable(String url,Map<String,String> headers){
            streamUrl=Objects.requireNonNull(url);
            this.headers=new HashMap<>(headers);
            local=null;
        }
    }

    private final Context context;
    private final SharedPreferences library;
    VideoSources(Context context){
        this.context=context;
        library=context.getSharedPreferences("theater-library",Context.MODE_PRIVATE);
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
            try{JSONObject item=entry(id);if("local".equals(item.optString("kind")))rows.put(publicRow(item));}catch(Exception ignored){}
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
        if(!kind.equals("local"))throw new IOException("旧片源已停用，请到番剧重新搜索。");
        return new Playable(Uri.parse(ref));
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
