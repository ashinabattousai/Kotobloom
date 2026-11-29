package com.kotobloom.app;

import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.util.AtomicFile;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Collections;
import org.json.JSONArray;
import org.json.JSONObject;

final class OnlineBookDictionary {
    private final Context context;

    OnlineBookDictionary(Context context) {
        this.context=context;
    }

    JSONObject lookup(String input) throws Exception {
        JSONArray query=new JSONArray(input);
        if(query.length()>420) throw new IOException("本页待查词语过多。");
        if(query.length()==0) return new JSONObject();
        JSONObject matches=new JSONObject();
        List<String> args=new ArrayList<>(query.length()*2);
        for(int i=0;i<query.length();i++){
            JSONArray pair=query.getJSONArray(i);
            String form=pair.getString(0),reading=pair.getString(1);
            if(form.length()>80||reading.length()>100||form.isEmpty()||reading.isEmpty())continue;
            args.add(form);
            args.add(reading);
        }
        if(args.isEmpty())return matches;
        String values=String.join(",",Collections.nCopies(args.size()/2,"(?,?)"));
        String sql="WITH requested(form,reading) AS (VALUES "+values+") "
                +"SELECT requested.form,requested.reading,definitions.meaning,definitions.language "
                +"FROM requested CROSS JOIN words ON words.form=requested.form AND words.reading=requested.reading "
                +"JOIN definitions ON definitions.id=words.definition";
        File dbFile=databaseFile();
        try(SQLiteDatabase db=SQLiteDatabase.openDatabase(dbFile.getPath(),null,SQLiteDatabase.OPEN_READONLY);
            Cursor cursor=db.rawQuery(sql,args.toArray(new String[0]))){
            while(cursor.moveToNext()){
                String form=cursor.getString(0),reading=cursor.getString(1);
                JSONObject variants=matches.optJSONObject(form);
                if(variants==null){
                    variants=new JSONObject();
                    matches.put(form,variants);
                }
                String meaning=cursor.getString(2);
                variants.put(reading,new JSONArray().put(meaning.substring(0,Math.min(meaning.length(),450)))
                        .put(cursor.getString(3)));
            }
        }
        return matches;
    }

    private synchronized File databaseFile() throws IOException {
        File folder=new File(context.getFilesDir(),"online-books");
        if (!folder.isDirectory()&&!folder.mkdirs()&&!folder.isDirectory()) throw new IOException("无法创建词典缓存。");
        AtomicFile target=new AtomicFile(new File(folder,"definitions-v1.sqlite"));
        if(!target.getBaseFile().isFile()) {
            FileOutputStream output=null;
            try(InputStream zipped=PackedDictionaries.open(context.getAssets(),"online-books/definitions-v1.sqlite.xz")) {
                output=target.startWrite();
                byte[] buffer=new byte[32768];
                int length;
                while((length=zipped.read(buffer))!=-1) output.write(buffer,0,length);
                target.finishWrite(output);
            } catch(IOException error) {
                if(output!=null) target.failWrite(output);
                throw new IOException("无法准备离线词典，请检查设备存储空间。",error);
            }
        }
        return target.getBaseFile();
    }
}
