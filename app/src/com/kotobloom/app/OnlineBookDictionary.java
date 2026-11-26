package com.kotobloom.app;

import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.util.AtomicFile;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.zip.GZIPInputStream;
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
        File dbFile=databaseFile();
        try (SQLiteDatabase db=SQLiteDatabase.openDatabase(dbFile.getPath(),null,SQLiteDatabase.OPEN_READONLY)) {
            for(int i=0;i<query.length();i++){
                JSONArray pair=query.getJSONArray(i);
                String form=pair.getString(0),reading=pair.getString(1);
                if(form.length()>80||reading.length()>100||form.isEmpty()||reading.isEmpty()) continue;
                try (Cursor cursor=db.rawQuery("SELECT meaning,language FROM words JOIN definitions "
                        +"ON definitions.id=words.definition WHERE form=? AND reading=?",
                        new String[]{form,reading})) {
                    if(!cursor.moveToFirst()) continue;
                    JSONObject variants=matches.optJSONObject(form);
                    if(variants==null) {
                        variants=new JSONObject();
                        matches.put(form,variants);
                    }
                    String meaning=cursor.getString(0);
                    variants.put(reading,new JSONArray().put(meaning.substring(0,Math.min(meaning.length(),450)))
                            .put(cursor.getString(1)));
                }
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
            try(InputStream asset=context.getAssets().open("online-books/definitions-v1.sqlite.gz");
                InputStream zipped=new GZIPInputStream(asset)) {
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
