package com.kotobloom.app;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.*;
import java.net.URL;
import java.util.*;
import javax.net.ssl.HttpsURLConnection;

final class MusicMediaCache {
    private static final Object LOCK = new Object();
    private static final long MIB = 1024L * 1024L;
    private static int generation;
    private final File directory;
    private final SharedPreferences prefs;

    MusicMediaCache(Context context) {
        directory = new File(context.getCacheDir(), "online-music");
        prefs = context.getSharedPreferences("music-cache", Context.MODE_PRIVATE);
    }

    int limit() { return prefs.getInt("limit", 256); }
    void setLimit(int megabytes) {
        if (megabytes != 0 && megabytes != 128 && megabytes != 256 && megabytes != 512 && megabytes != 1024) return;
        synchronized (LOCK) {
            prefs.edit().putInt("limit", megabytes).apply();
            generation++;
            for (File file : entries()) if (file.getName().endsWith(".part")) file.delete();
            trim(0);
        }
    }

    void clear() {
        synchronized (LOCK) {
            generation++;
            for (File file : entries()) file.delete();
        }
    }

    long size() {
        synchronized (LOCK) {
            long total = 0;
            for (File file : entries()) total += file.length();
            return total;
        }
    }

    FileInputStream open(String id, String type) throws IOException {
        synchronized (LOCK) {
            File file = item(id, type);
            FileInputStream in = new FileInputStream(file);
            file.setLastModified(System.currentTimeMillis());
            return in;
        }
    }

    void put(String id, String type, byte[] bytes) throws IOException {
        synchronized (LOCK) {
            if (bytes.length == 0 || bytes.length > limit() * MIB) return;
            if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException();
            File target = item(id, type);
            File stage = item(id, type + ".part");
            target.delete();
            trim(bytes.length);
            if (size() + bytes.length > limit() * MIB) return;
            try (FileOutputStream out = new FileOutputStream(stage)) { out.write(bytes); }
            catch (IOException error) { stage.delete(); throw error; }
            if (!stage.renameTo(target)) stage.delete();
        }
    }

    boolean cacheAudio(String id, URL url) throws IOException {
        return cacheAudio(id,()->MusicSource.connect(url));
    }

    boolean cachePlugin(String id,MusicPluginTracks.Stream stream) throws IOException {
        return cacheAudio(id,()->{
            try{return stream.connect(null);}
            catch(IOException error){throw error;}
            catch(Exception error){throw new IOException("插件音频下载失败。",error);}
        });
    }

    private interface Connection { HttpsURLConnection open() throws IOException; }

    private boolean cacheAudio(String id, Connection source) throws IOException {
        File target = item(id, "audio");
        File stage = item(id, "audio." + UUID.randomUUID() + ".part");
        final int revision;
        synchronized (LOCK) {
            if (target.isFile()) return true;
            if (limit() == 0 || (!directory.isDirectory() && !directory.mkdirs())) return false;
            revision = generation;
        }
        HttpsURLConnection connection = source.open();
        try {
            if (connection.getResponseCode() != 200) throw new IOException("在线音频下载失败。");
            String type = connection.getContentType();
            if (type != null && !type.startsWith("audio/") && !type.startsWith("application/octet-stream")
                    && !type.startsWith("video/mp4") && !type.startsWith("application/ogg"))
                throw new IOException("音源没有返回可缓存的音频。");
            long expected = connection.getContentLengthLong();
            if (expected > limit() * MIB) return false;
            long total = 0;
            FileOutputStream output;
            synchronized (LOCK) {
                if (revision != generation || stage.isFile() || target.isFile()) return target.isFile();
                output = new FileOutputStream(stage);
            }
            try (OutputStream out = output; InputStream in = connection.getInputStream()) {
                byte[] buffer = new byte[64 * 1024];
                int n;
                while ((n = in.read(buffer)) != -1) {
                    synchronized (LOCK) {
                        if (revision != generation || total + n > limit() * MIB) return false;
                        trim(n);
                        if (size() + n > limit() * MIB) return false;
                        out.write(buffer, 0, n);
                        total += n;
                    }
                }
            }
            synchronized (LOCK) {
                if (revision != generation || total == 0 || expected >= 0 && total != expected) return false;
                return stage.renameTo(target);
            }
        } finally {
            connection.disconnect();
            synchronized (LOCK) { stage.delete(); }
        }
    }

    Capture capture(String id,long length) {
        synchronized(LOCK){
            if(length<=0||length>limit()*MIB)return null;
            File target=item(id,"audio");
            if(target.isFile()||!directory.isDirectory()&&!directory.mkdirs())return null;
            trim(length);
            if(size()+length>limit()*MIB)return null;
            File stage=item(id,"audio."+UUID.randomUUID()+".part");
            try{return new Capture(stage,target,length,generation);}
            catch(IOException failure){stage.delete();return null;}
        }
    }

    static final class Capture implements Closeable {
        private final File stage,target;
        private final long length;
        private final int revision;
        private final TreeMap<Long,Long> spans=new TreeMap<>();
        private RandomAccessFile output;

        Capture(File stage,File target,long length,int revision) throws IOException{
            this.stage=stage;this.target=target;this.length=length;this.revision=revision;
            RandomAccessFile file=new RandomAccessFile(stage,"rw");
            try{file.setLength(length);output=file;}
            catch(IOException e){file.close();throw e;}
        }

        void write(long first,byte[] bytes){
            synchronized(LOCK){
                if(output==null)return;
                if(revision!=generation||target.isFile()){close();return;}
                try{
                    output.seek(first);output.write(bytes);
                    long last=first+bytes.length;
                    Map.Entry<Long,Long> before=spans.floorEntry(first);
                    if(before!=null&&before.getValue()>=first){
                        first=before.getKey();last=Math.max(last,before.getValue());spans.remove(first);
                    }
                    Map.Entry<Long,Long> after=spans.ceilingEntry(first);
                    while(after!=null&&after.getKey()<=last){
                        last=Math.max(last,after.getValue());spans.remove(after.getKey());after=spans.ceilingEntry(first);
                    }
                    spans.put(first,last);
                    if(first==0&&last==length){
                        output.close();output=null;
                        if(!stage.renameTo(target))stage.delete();
                    }
                }catch(IOException failure){close();}
            }
        }

        @Override public void close(){
            synchronized(LOCK){
                if(output==null)return;
                try{output.close();}catch(IOException ignored){}
                output=null;stage.delete();
            }
        }
    }

    private void trim(long reserve) {
        File[] files = entries();
        Arrays.sort(files, Comparator.comparingLong(File::lastModified));
        long size = 0, allowed = limit() * MIB;
        for (File file : files) size += file.length();
        for (File file : files) {
            if (size + reserve <= allowed) break;
            if (!file.getName().endsWith(".part")) {
                long bytes = file.length();
                if (file.delete()) size -= bytes;
            }
        }
        if (allowed == 0) for (File file : files) file.delete();
    }

    private File[] entries() {
        File[] files = directory.listFiles((parent, name) ->
                name.matches("[0-9a-f-]{36}\\.(?:audio|cover|lyrics)(?:\\.[0-9a-f-]{36})?(?:\\.part)?"));
        return files == null ? new File[0] : files;
    }

    private File item(String id, String type) {
        if (!MusicCatalog.validId(id)) throw new IllegalArgumentException("Invalid music ID");
        return new File(directory, id + "." + type);
    }
}
