package com.kotobloom.app;

import android.content.*;
import android.content.pm.ProviderInfo;
import android.database.Cursor;
import android.net.Uri;
import android.text.TextUtils;
import android.util.Base64;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

final class AnkiOptionalExport {
    static final String PERMISSION="com.ichi2.anki.permission.READ_WRITE_DATABASE";
    private static final String PROVIDER="com.ichi2.anki.flashcards";
    private static final String ROOT="content://"+PROVIDER;
    private final Context context;
    private final CardMediaStore media;

    AnkiOptionalExport(Context context,CardMediaStore media){this.context=context;this.media=media;}

    JSONObject export(JSONObject input) throws Exception{
        JSONArray cards=input.getJSONArray("cards");
        if(cards.length()==0||cards.length()>100)throw new IOException("请选择 1 至 100 张磁带词卡。");
        String deck=input.optString("deck").trim();
        if(deck.isEmpty())deck="Kotobloom";
        if(deck.length()>120||deck.matches("(?s).*[\\x00-\\x1f\\x7f].*"))throw new IOException("牌组名称无效。");
        Destination target;
        String mode=input.getString("type");
        if(mode.equals("droid"))target=new Droid(context,deck);
        else if(mode.equals("connect"))target=new Connect(input,deck);
        else throw new IOException("请选择 Anki 导出方式。");
        int sent=0,skipped=0;
        SharedPreferences receipts=context.getSharedPreferences("anki-export-receipts",Context.MODE_PRIVATE);
        String problem="";
        for(int i=0;i<cards.length();i++){
            JSONObject card=cards.getJSONObject(i);
            String word=card.optString("word"),id=card.optString("id");
            if(word.isEmpty()||word.length()>2000||!id.startsWith("custom-")||id.length()>2000)throw new IOException("词卡格式无效。");
            String tag="kotobloom_"+UUID.nameUUIDFromBytes(id.getBytes(StandardCharsets.UTF_8)).toString().replace("-","");
            String key=UUID.nameUUIDFromBytes((target.key()+":"+tag).getBytes(StandardCharsets.UTF_8)).toString();
            try{
                if(receipts.getBoolean(key,false)||target.exists(tag)){skipped++;continue;}
                String front=html(word),back=back(card);
                for(String field:Arrays.asList("imageSnap","audioClip")){
                    String reference=card.optString(field);
                    if(reference.isEmpty())continue;
                    if(!CardMediaStore.valid(reference)||!media.available(new JSONArray().put(reference)).optString(0).equals(reference))
                        throw new IOException("这张词卡的媒体文件已找不到。");
                    boolean image=field.equals("imageSnap");
                    if(image!=reference.endsWith(".webp"))throw new IOException("词卡媒体格式无效。");
                    String destination=target.media(reference);
                    if(!CardMediaStore.valid(destination)&&!destination.matches("[A-Za-z0-9][A-Za-z0-9_.-]{0,140}"))
                        throw new IOException("Anki 返回的媒体名称无效。");
                    back+="<br>"+(image?"<img src=\""+destination+"\">":"[sound:"+destination+"]");
                }
                target.add(front,back,tag);
                receipts.edit().putBoolean(key,true).commit();
                sent++;
            }catch(Exception failure){
                problem=failure instanceof IOException?failure.getMessage():"Anki 拒绝此词卡。";
                break;
            }
        }
        return new JSONObject().put("sent",sent).put("skipped",skipped).put("total",cards.length()).put("problem",problem);
    }

    private static String back(JSONObject card){
        StringJoiner content=new StringJoiner("<br>");
        for(String key:Arrays.asList("reading","meaning","example","translation")){
            String value=card.optString(key);
            if(!value.isEmpty())content.add(html(value.substring(0,Math.min(2000,value.length()))));
        }
        JSONObject source=card.optJSONObject("sourceRef");
        if(source!=null)content.add(html(source.optString("itemTitle")));
        return content.toString();
    }

    private static String html(String value){
        return TextUtils.htmlEncode(value.replace("\u001f","")).replace("\n","<br>");
    }

    private interface Destination{
        String key();
        default boolean exists(String tag) throws Exception{return false;}
        String media(String name) throws Exception;
        void add(String front,String back,String tag) throws Exception;
    }

    private final class Connect implements Destination{
        final URL url;
        final String deck,model,key;
        final JSONArray fields;

        Connect(JSONObject input,String deck) throws Exception{
            String raw=input.optString("url").trim();
            if(raw.matches("http://127\\.0\\.0\\.1(?::[0-9]{1,5})?/?"))url=new URL(raw);
            else url=MusicSource.https(raw,false);
            if(url.getPort()>65535)throw new IOException("AnkiConnect 端口无效。");
            key=input.optString("secret");
            if(key.length()>256)throw new IOException("AnkiConnect 密钥过长。");
            this.deck=deck;
            invoke("version",new JSONObject());
            JSONArray models=(JSONArray)invoke("modelNames",new JSONObject());
            String selected=input.optString("model","Basic").trim();
            if(selected.isEmpty())selected="Basic";
            boolean exists=false;
            for(int i=0;i<models.length();i++)if(selected.equals(models.getString(i)))exists=true;
            if(!exists)throw new IOException("AnkiConnect 中没有名为「"+selected+"」的笔记类型。");
            model=selected;
            fields=(JSONArray)invoke("modelFieldNames",new JSONObject().put("modelName",model));
            if(fields.length()<2)throw new IOException("请选择至少包含两个字段的 Anki 笔记类型。");
            invoke("createDeck",new JSONObject().put("deck",deck));
        }

        @Override public String key(){return "connect:"+url+":"+deck+":"+model;}
        @Override public boolean exists(String tag) throws Exception{
            JSONArray notes=(JSONArray)invoke("findNotes",new JSONObject().put("query","tag:"+tag));
            return notes.length()>0;
        }
        @Override public String media(String name) throws Exception{
            byte[] bytes=MusicSource.bytes(media.open(name),CardMediaStore.CLIP_LIMIT);
            Object fn=invoke("storeMediaFile",new JSONObject().put("filename",name)
                    .put("data",Base64.encodeToString(bytes,Base64.NO_WRAP)));
            return fn instanceof String?(String)fn:name;
        }
        @Override public void add(String front,String back,String tag) throws Exception{
            JSONObject values=new JSONObject().put(fields.getString(0),front).put(fields.getString(1),back);
            for(int i=2;i<fields.length();i++)values.put(fields.getString(i),"");
            Object result=invoke("addNote",new JSONObject().put("note",new JSONObject()
                    .put("modelName",model).put("deckName",deck).put("fields",values)
                    .put("options",new JSONObject().put("allowDuplicate",true)).put("tags",new JSONArray().put(tag))));
            if(!(result instanceof Number))throw new IOException("AnkiConnect 没有返回笔记编号。");
        }
        Object invoke(String action,JSONObject params) throws Exception{
            JSONObject request=new JSONObject().put("action",action).put("version",6).put("params",params);
            if(!key.isEmpty())request.put("key",key);
            HttpURLConnection link=(HttpURLConnection)url.openConnection(Proxy.NO_PROXY);
            link.setConnectTimeout(7000);link.setReadTimeout(20000);link.setInstanceFollowRedirects(false);
            try{
                byte[] bytes=request.toString().getBytes(StandardCharsets.UTF_8);
                link.setRequestMethod("POST");link.setDoOutput(true);
                link.setFixedLengthStreamingMode(bytes.length);link.setRequestProperty("Content-Type","application/json");
                try(OutputStream out=link.getOutputStream()){out.write(bytes);}
                if(link.getResponseCode()!=200)throw new IOException("AnkiConnect 服务返回 HTTP "+link.getResponseCode()+"。");
                JSONObject value=new JSONObject(new String(MusicSource.bytes(link.getInputStream(),512*1024),StandardCharsets.UTF_8));
                if(!value.isNull("error"))throw new IOException("AnkiConnect 操作失败（"+action+"）。");
                return value.get("result");
            }finally{link.disconnect();}
        }
    }

    private static final class Droid implements Destination{
        private final Context context;
        private final ContentResolver resolver;
        private final String packageName;
        private final long deck,model;

        Droid(Context context,String name) throws Exception{
            this.context=context;resolver=context.getContentResolver();
            ProviderInfo provider=context.getPackageManager().resolveContentProvider(PROVIDER,0);
            if(provider==null)throw new IOException("请先安装并打开 AnkiDroid。");
            packageName=provider.packageName;
            long foundDeck=find(ROOT+"/decks","deck_id","deck_name",name,false);
            if(foundDeck<0){
                ContentValues values=new ContentValues();
                values.put("deck_name",name);
                Uri created=resolver.insert(Uri.parse(ROOT+"/decks"),values);
                if(created==null)throw new IOException("无法创建 AnkiDroid 牌组。");
                foundDeck=Long.parseLong(created.getLastPathSegment());
            }
            deck=foundDeck;
            model=find(ROOT+"/models","_id","name","Basic",true);
            if(model<0)throw new IOException("AnkiDroid 中缺少双字段基本笔记类型。");
        }

        long find(String uri,String id,String label,String name,boolean models){
            long fallback=-1;
            try(Cursor rows=resolver.query(Uri.parse(uri),null,null,null,null)){
                if(rows!=null)while(rows.moveToNext()){
                    if(models){
                        String fields=rows.getString(rows.getColumnIndexOrThrow("field_names"));
                        int type=rows.getColumnIndex("type");
                        if(fields==null||fields.split("\u001f",-1).length!=2||type>=0&&rows.getInt(type)!=0)continue;
                    }
                    long found=rows.getLong(rows.getColumnIndexOrThrow(id));
                    if(name.equalsIgnoreCase(rows.getString(rows.getColumnIndexOrThrow(label))))return found;
                    if(models&&fallback<0)fallback=found;
                }
            }
            return fallback;
        }

        @Override public String key(){return "droid:"+deck+":"+model;}
        @Override public String media(String name) throws Exception{
            Uri uri=new Uri.Builder().scheme("content").authority(context.getPackageName()+".anki-media").appendPath(name).build();
            ContentValues values=new ContentValues();
            values.put("file_uri",uri.toString());
            values.put("preferred_name",name.substring(0,name.lastIndexOf('.')));
            context.grantUriPermission(packageName,uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);
            try{
                Uri installed=resolver.insert(Uri.parse(ROOT+"/media"),values);
                if(installed==null||installed.getLastPathSegment()==null)throw new IOException("AnkiDroid 无法导入词卡媒体。");
                return installed.getLastPathSegment();
            }finally{context.revokeUriPermission(packageName,uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);}
        }

        @Override public void add(String front,String back,String tag) throws Exception{
            ContentValues values=new ContentValues();
            values.put("mid",model);values.put("flds",front+"\u001f"+back);values.put("tags"," "+tag+" ");
            Uri target=Uri.parse(ROOT+"/notes").buildUpon().appendQueryParameter("deckId",Long.toString(deck)).build();
            if(resolver.bulkInsert(target,new ContentValues[]{values})!=1)throw new IOException("AnkiDroid 没有保存这张笔记。");
        }
    }
}
