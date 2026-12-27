package com.kotobloom.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import android.util.Base64;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import org.json.*;

final class MusicPluginStore {
    private static final Object LOCK=new Object();
    private static final String KEY_ALIAS="kotobloom.music-plugin.credentials";
    private final File root;
    private final Context context;
    private final String kind;
    private final SharedPreferences trusted;

    MusicPluginStore(Context context){this(context,"music");}

    MusicPluginStore(Context context,String kind){
        this.kind=kind;
        this.context=context.getApplicationContext();
        String namespace=kind+"-plugins";
        root=new File(context.getFilesDir(),namespace);
        trusted=context.getSharedPreferences(namespace,Context.MODE_PRIVATE);
    }

    MusicPluginPackage load(String id) throws Exception {
        synchronized(LOCK){
            if(!MusicPluginPackage.validId(id))throw new IOException("插件 ID 无效。");
            String hash=trusted.getString(id,"");
            if(!hash.matches("[0-9a-f]{64}"))throw new IOException("此音乐插件未安装。");
            byte[] archive=MusicSource.bytes(new AtomicFile(bundle(id,hash)).openRead(),MusicPluginPackage.LIMIT);
            if(!hash.equals(MusicPluginPackage.hash(archive)))throw new IOException("插件已偏离确认过的版本，请重新导入。");
            MusicPluginPackage pack=MusicPluginPackage.read(archive);
            if(!pack.id.equals(id)||!pack.kind.equals(kind))throw new IOException("插件身份无效。");
            pack.fingerprint=hash;
            return pack;
        }
    }

    // Keep the migration marker out of the trusted plugin ID -> hash map.
    private void ensureBundledMusic() throws Exception {
        if(!"music".equals(kind))return;
        synchronized(LOCK){
            SharedPreferences seeds=context.getSharedPreferences("bundled-sources",Context.MODE_PRIVATE);
            if(seeds.getBoolean("musicV1",false))return;
            for(String name:new String[]{"incompetech","open-music","archive-audio"}){
                byte[] bytes=MusicSource.bytes(context.getAssets().open("source-presets/"+name+".kotoplug"),MusicPluginPackage.LIMIT);
                MusicPluginPackage pack=MusicPluginPackage.read(bytes);
                if(trusted.contains(pack.id)||trusted.getAll().size()>=24)continue;
                if(!pack.permissions.equals(Collections.singleton("network"))
                        ||!pack.methods.equals(Collections.singleton("GET")))continue;
                install(pack,bytes);
            }
            seeds.edit().putBoolean("musicV1",true).apply();
        }
    }

    JSONArray list() throws Exception {
        ensureBundledMusic();
        JSONArray rows=new JSONArray();
        for(String id:new TreeSet<>(trusted.getAll().keySet())){
            try{rows.put(load(id).info());}
            catch(Exception failure){rows.put(new JSONObject().put("id",id).put("name",id).put("unavailable",true));}
        }
        return rows;
    }

    void install(MusicPluginPackage pack,byte[] archive) throws Exception {
        synchronized(LOCK){
            if(!pack.kind.equals(kind))throw new IOException("插件类型与当前来源页不匹配。");
            if(!trusted.contains(pack.id)&&trusted.getAll().size()>=24)throw new IOException("已达到音乐插件数量上限。");
            if(!root.isDirectory()&&!root.mkdirs()&&!root.isDirectory())throw new IOException("无法创建插件目录。");
            String hash=MusicPluginPackage.hash(archive);
            String previous=trusted.getString(pack.id,"");
            if(!previous.isEmpty()&&!previous.equals(hash))
                throw new IOException("请先移除旧版本，再信任新插件。");
            put(bundle(pack.id,hash),archive);
            if(!trusted.edit().putString(pack.id,hash).commit())throw new IOException("无法保存插件授权。");
        }
    }

    void remove(String id) throws Exception {
        synchronized(LOCK){
            if(!MusicPluginPackage.validId(id)||!trusted.contains(id))return;
            String hash=trusted.getString(id,"");
            if(!trusted.edit().remove(id).commit())throw new IOException("无法移除插件授权。");
            new AtomicFile(bundle(id,hash)).delete();
            new AtomicFile(new File(root,id+".state")).delete();
        }
    }

    boolean active(MusicPluginPackage pack){
        return pack.fingerprint!=null&&pack.fingerprint.equals(trusted.getString(pack.id,""));
    }

    JSONObject storage(MusicPluginPackage pack,String type,JSONObject message) throws Exception {
        synchronized(LOCK){
            if(!active(pack)||!pack.permissions.contains(type))throw new IOException("插件权限未授予或已撤销。");
            String key=message.getString("key"), op=message.getString("op");
            if(!key.matches("[A-Za-z0-9._-]{1,80}"))throw new IOException("插件存储键无效。");
            boolean credential=type.equals("credentials");
            File file=new File(root,pack.id+".state");
            JSONObject data;
            try{data=new JSONObject(new String(MusicSource.bytes(new AtomicFile(file).openRead(),512*1024),
                            StandardCharsets.UTF_8));}
            catch(FileNotFoundException missing){data=new JSONObject();}
            JSONObject part=data.optJSONObject(type);
            if(part==null){part=new JSONObject();data.put(type,part);}
            switch(op){
                case "get":
                    Object value=part.opt(key);
                    if(credential&&value!=null)value=decrypt(aadId(pack.id),key,part.getString(key));
                    return new JSONObject().put("value",value==null?JSONObject.NULL:value);
                case "set":
                    Object next=message.get("value");
                    if(credential){
                        if(!(next instanceof String)||((String)next).length()>16_384)throw new IOException("凭据格式无效。");
                        next=encrypt(aadId(pack.id),key,(String)next);
                    }
                    part.put(key,next);
                    break;
                case "remove":part.remove(key);break;
                default:throw new IOException("插件存储操作无效。");
            }
            byte[] bytes=data.toString().getBytes(StandardCharsets.UTF_8);
            if(bytes.length>512*1024)throw new IOException("插件存储空间已满。");
            put(file,bytes);
            return new JSONObject();
        }
    }

    private String aadId(String id){return kind.equals("music")?id:kind+"/"+id;}

    private File bundle(String id,String hash){return new File(root,id+"-"+hash+".kotoplug");}

    private static void put(File file,byte[] bytes) throws IOException{
        AtomicFile writer=new AtomicFile(file);
        FileOutputStream output=writer.startWrite();
        try{output.write(bytes);writer.finishWrite(output);}
        catch(IOException error){writer.failWrite(output);throw error;}
    }

    private static SecretKey key() throws Exception {
        KeyStore store=KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        SecretKey key=(SecretKey)store.getKey(KEY_ALIAS,null);
        if(key!=null)return key;
        KeyGenerator generator=KeyGenerator.getInstance("AES","AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(KEY_ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256).build());
        return generator.generateKey();
    }

    private static String encrypt(String id,String name,String value) throws Exception{
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE,key());
        cipher.updateAAD((id+"\0"+name).getBytes(StandardCharsets.UTF_8));
        return Base64.encodeToString(cipher.getIV(),Base64.NO_WRAP)+":"+
                Base64.encodeToString(cipher.doFinal(value.getBytes(StandardCharsets.UTF_8)),Base64.NO_WRAP);
    }

    private static String decrypt(String id,String name,String value) throws Exception{
        String[] parts=value.split(":",2);
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(parts[0],Base64.DEFAULT)));
        cipher.updateAAD((id+"\0"+name).getBytes(StandardCharsets.UTF_8));
        return new String(cipher.doFinal(Base64.decode(parts[1],Base64.DEFAULT)),StandardCharsets.UTF_8);
    }
}
