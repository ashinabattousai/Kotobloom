package com.kotobloom.app;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

final class CardMediaStore {
    static final int CLIP_LIMIT = 8 * 1024 * 1024;
    private static final long ARCHIVE_LIMIT = 512L * 1024 * 1024;
    private static final int ENTRY_LIMIT = 10002;
    private static final String PREFIX = "card-media/";
    private final File pool;
    private final File cache;
    private File pending;
    private String token;

    CardMediaStore(File files, File cache) {
        pool = new File(files, "card-media");
        this.cache = cache;
    }

    static boolean valid(String name) {
        return name != null && name.matches("(?:clip-[a-f0-9]{64}\\.(?:wav|m4a)|snap-[a-f0-9]{64}\\.webp)");
    }

    InputStream open(String name) throws IOException {
        if (!valid(name)) throw new IOException("Invalid card clip");
        return new FileInputStream(new File(pool, name));
    }

    synchronized String put(byte[] bytes) throws Exception { return put(bytes,"wav"); }

    synchronized String put(byte[] bytes,String format) throws Exception {
        if(!format.equals("wav")&&!format.equals("m4a")&&!format.equals("webp"))throw new IOException("Unsupported card media");
        if (bytes.length > CLIP_LIMIT) throw new IOException("原声片段太大。");
        String name = mediaName(MessageDigest.getInstance("SHA-256").digest(bytes),format);
        File target = new File(directory(pool), name);
        if (target.isFile()) return name;
        File temp = File.createTempFile("tape-", ".part", pool);
        try {
            Files.write(temp.toPath(), bytes);
            Files.move(temp.toPath(), target.toPath(), StandardCopyOption.ATOMIC_MOVE);
            return name;
        } finally { Files.deleteIfExists(temp.toPath()); }
    }

    synchronized void putVerified(String name,byte[] bytes) throws Exception{
        if(!valid(name)||bytes.length>CLIP_LIMIT)throw new IOException("同步词卡媒体格式不受支持。");
        String format=name.substring(name.lastIndexOf('.')+1);
        byte[] hash=MessageDigest.getInstance("SHA-256").digest(bytes);
        if(!mediaName(hash,format).equals(name))throw new IOException("同步词卡媒体未通过哈希校验。");
        put(bytes,format);
    }

    synchronized JSONArray available(JSONArray references) throws Exception {
        JSONArray available = new JSONArray();
        for (String name : names(references)) {
            if (new File(pool,name).isFile()) available.put(name);
        }
        return available;
    }

    synchronized void remove(JSONArray names, JSONArray retained) throws Exception {
        Set<String> keep = names(retained);
        for (String name : names(names)) {
            if (!keep.contains(name)) Files.deleteIfExists(new File(pool,name).toPath());
        }
    }

    synchronized void exportArchive(byte[] learning, JSONArray refs, OutputStream destination) throws Exception {
        Set<String> files = names(refs);
        long total = learning.length;
        for (String name : files) {
            File file = new File(pool, name);
            if (!file.isFile()) throw new IOException("找不到某段词卡原声。");
            total += file.length();
        }
        if (total > ARCHIVE_LIMIT) throw new IOException("备份超过 512 MB。");
        JSONArray media = new JSONArray();
        for (String name : files) media.put(name);
        byte[] manifest = new JSONObject().put("format","kotobloom-card-backup")
                .put("version",1).put("media",media).toString().getBytes(StandardCharsets.UTF_8);
        try (ZipOutputStream zip = new ZipOutputStream(destination)) {
            zip.putNextEntry(new ZipEntry("manifest.json"));
            zip.write(manifest);
            zip.closeEntry();
            zip.putNextEntry(new ZipEntry("learning.json"));
            zip.write(learning);
            zip.closeEntry();
            for (String name : files) {
                zip.putNextEntry(new ZipEntry(PREFIX+name));
                try (InputStream file = open(name)) { copy(file, zip, CLIP_LIMIT, null); }
                zip.closeEntry();
            }
        }
    }

    synchronized JSONObject prepareArchive(InputStream stream, int learningLimit) throws Exception {
        discard(token);
        File stage = directory(new File(cache, "tape-restore-" + UUID.randomUUID()));
        String learning = null, manifest = null;
        Set<String> media = new HashSet<>();
        long total = 0;
        int count = 0;
        boolean ready = false;
        try (ZipInputStream zip = new ZipInputStream(stream)) {
            for (ZipEntry entry; (entry=zip.getNextEntry())!=null; zip.closeEntry()) {
                if (++count > ENTRY_LIMIT) throw new IOException("备份中文件过多。");
                String path = entry.getName();
                if (!entry.isDirectory() && (path.equals("learning.json") && learning==null ||
                        path.equals("manifest.json") && manifest==null)) {
                    ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                    total += copy(zip, bytes, path.equals("manifest.json") ? 1024*1024 : learningLimit, null);
                    String json = new String(bytes.toByteArray(), StandardCharsets.UTF_8);
                    if (path.equals("learning.json")) learning=json; else manifest=json;
                } else if (!entry.isDirectory() && path.startsWith(PREFIX)) {
                    String name = path.substring(PREFIX.length());
                    if (!valid(name) || !media.add(name)) throw new IOException("备份媒体文件名无效。");
                    MessageDigest digest = MessageDigest.getInstance("SHA-256");
                    try (OutputStream file = new FileOutputStream(new File(stage,name))) {
                        total += copy(zip, file, CLIP_LIMIT, digest);
                    }
                    if (!name.equals(mediaName(digest.digest(),name.substring(name.lastIndexOf('.')+1)))) throw new IOException("词卡音频校验失败。");
                } else if (!entry.isDirectory() || !path.equals(PREFIX) || zip.read()!=-1) {
                    throw new IOException("备份包含不受支持的文件。");
                }
                if (total > ARCHIVE_LIMIT) throw new IOException("备份超过 512 MB。");
            }
            if (learning==null || manifest==null) throw new IOException("备份缺少学习记录或清单。");
            JSONObject header = new JSONObject(manifest);
            if (!"kotobloom-card-backup".equals(header.optString("format")) ||
                    header.optInt("version")!=1 || !media.equals(names(header.getJSONArray("media"))))
                throw new IOException("备份清单与媒体不一致。");
            JSONArray files = new JSONArray();
            for (String name : media) files.put(name);
            JSONObject result = new JSONObject().put("raw",learning).put("token",stage.getName()).put("media",files);
            pending=stage;
            token=stage.getName();
            ready=true;
            return result;
        } finally { if (!ready) clear(stage); }
    }

    synchronized void commit(String key) throws Exception {
        if (pending==null || !token.equals(key)) throw new IOException("备份预览已失效，请重新导入。");
        File[] files = pending.listFiles();
        if (files==null) throw new IOException("无法读取临时备份。");
        directory(pool);
        ArrayList<File> installed = new ArrayList<>();
        try {
            for (File file : files) {
                File target = new File(pool,file.getName());
                if (target.isFile()) continue;
                Files.move(file.toPath(),target.toPath(),StandardCopyOption.ATOMIC_MOVE);
                installed.add(target);
            }
        } catch (IOException e) {
            for (File file : installed) file.delete();
            throw e;
        } finally { discard(key); }
    }

    synchronized void discard(String key) {
        if (pending != null && token.equals(key)) {
            clear(pending);
            pending=null;
            token=null;
        }
    }

    synchronized void close() { discard(token); }

    private static File directory(File folder) throws IOException {
        if (!folder.isDirectory() && !folder.mkdirs() && !folder.isDirectory()) throw new IOException("无法创建词卡媒体目录。");
        return folder;
    }

    private static long copy(InputStream input, OutputStream output, long limit, MessageDigest sha) throws IOException {
        byte[] buffer = new byte[32768];
        long size = 0;
        for (int read; (read=input.read(buffer))!=-1;) {
            size += read;
            if (size > limit || Thread.currentThread().isInterrupted()) throw new IOException("备份文件过大或操作已中断。");
            if (sha!=null) sha.update(buffer,0,read);
            output.write(buffer,0,read);
        }
        return size;
    }

    private static Set<String> names(JSONArray data) throws Exception {
        if (data.length()>ENTRY_LIMIT-2) throw new IOException("备份媒体数量过多。");
        Set<String> names = new HashSet<>();
        for (int i=0;i<data.length();i++) {
            String name=data.getString(i);
            if (!valid(name) || !names.add(name)) throw new IOException("词卡媒体清单无效。");
        }
        return names;
    }

    private static String mediaName(byte[] sha,String format) {
        StringBuilder name = new StringBuilder(format.equals("webp")?"snap-":"clip-");
        for (byte b : sha) name.append(String.format(Locale.ROOT,"%02x",b&255));
        return name.append('.').append(format).toString();
    }

    private static void clear(File folder) {
        File[] files = folder.listFiles();
        if (files!=null) for (File file : files) file.delete();
        folder.delete();
    }
}
