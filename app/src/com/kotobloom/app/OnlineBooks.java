package com.kotobloom.app;

import android.content.Context;
import android.util.AtomicFile;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONObject;

final class OnlineBooks {
    private static final int MAX_BODY_BYTES = 4 * 1024 * 1024;
    private static final int RANGE_BYTES = 256 * 1024;
    private static final Pattern CONTENT_RANGE = Pattern.compile("bytes (\\d+)-(\\d+)/(\\d+)");
    private final Context context;
    private AozoraCatalog catalog;

    OnlineBooks(Context context) {
        this.context = context;
    }

    synchronized JSONObject open(String id) throws Exception {
        JSONObject featured = featuredEntry(id);
        AtomicFile cache = fileForBook(id);
        byte[] data = null;
        try (InputStream in = cache.openRead()) {
            data = readLimited(in, MAX_BODY_BYTES);
        } catch (IOException ignored) {
            // An empty or unreadable cache can be downloaded again.
        }
        if (data == null || data.length == 0) {
            data = fetch(featured!=null?featured.getString("bodyUrl"):catalog().bodyUrl(id),MAX_BODY_BYTES);
            if (!new String(data,StandardCharsets.ISO_8859_1).contains("main_text")) {
                throw new IOException("源站未返回可阅读的正文。");
            }
            writeCache(cache,data);
        }
        boolean prepared = featured!=null && matchesChecksum(data,featured.getString("sha256"));
        return new JSONObject().put("cacheUrl","online-book-cache/"+id).put("prepared",prepared);
    }

    JSONObject search(String query,String style,int offset) throws Exception {
        return catalog().search(query,style,offset);
    }

    synchronized AozoraCatalog catalog() throws IOException {
        if (catalog == null) catalog = new AozoraCatalog(directory(),context.getAssets());
        return catalog;
    }

    private File directory() throws IOException {
        File folder=new File(context.getFilesDir(),"online-books");
        if (!folder.isDirectory()&&!folder.mkdirs()&&!folder.isDirectory()) {
            throw new IOException("无法创建本机阅读缓存。");
        }
        return folder;
    }

    private AtomicFile fileForBook(String id) throws IOException {
        if (!id.matches("aozora-[0-9]{1,8}")) throw new IOException("书号无效。");
        return new AtomicFile(new File(directory(),id+".xhtml"));
    }

    InputStream readBook(String id) throws IOException {
        return fileForBook(id).openRead();
    }

    private JSONObject featuredEntry(String id) throws Exception {
        try (InputStream in = context.getAssets().open("online-books/catalog.json")) {
            JSONArray catalog = new JSONArray(new String(readLimited(in, 64 * 1024), StandardCharsets.UTF_8));
            for (int i = 0; i < catalog.length(); i++) {
                JSONObject item = catalog.getJSONObject(i);
                if (id.equals(item.getString("id"))) return item;
            }
        }
        return null;
    }

    static boolean isBodyAddress(String address) {
        return address.matches("https://www\\.aozora\\.gr\\.jp/cards/[0-9]{6}/files/[0-9]+_[0-9]+\\.html?");
    }

    static void writeCache(AtomicFile cache,byte[] data) throws IOException {
        FileOutputStream out=null;
        try {
            out=cache.startWrite();
            out.write(data);
            cache.finishWrite(out);
        } catch(IOException error) {
            if(out!=null) cache.failWrite(out);
            throw new IOException("无法保存书源数据，请检查设备存储空间。",error);
        }
    }

    static byte[] fetch(String address,int limit) throws IOException {
        if (!AozoraCatalog.INDEX.equals(address) && !isBodyAddress(address)) throw new IOException("书源地址无效。");
        ByteArrayOutputStream data = new ByteArrayOutputStream();
        int total=-1;
        int attempts=0;
        String validator=null;
        do {
            int start=data.size();
            HttpsURLConnection connection=connect(address,start,validator);
            try {
                int status=connection.getResponseCode();
                if(status==200) {
                    try(InputStream in=connection.getInputStream()) { return readLimited(in,limit); }
                }
                if(status!=206) throw new IOException("源站暂时无法提供文件。");
                Matcher range=CONTENT_RANGE.matcher(String.valueOf(connection.getHeaderField("Content-Range")));
                if(!range.matches()||Long.parseLong(range.group(1))!=start) {
                    throw new IOException("源站分段响应不完整。");
                }
                long fullSize=Long.parseLong(range.group(3)), end=Long.parseLong(range.group(2));
                if(fullSize>limit||end>=fullSize||end<start||end-start>=RANGE_BYTES
                        ||(total!=-1&&total!=fullSize)) throw new IOException("源站文件大小无效。");
                total=(int)fullSize;
                if(start==0) {
                    validator=connection.getHeaderField("ETag");
                    if(validator==null||validator.startsWith("W/")) validator=connection.getHeaderField("Last-Modified");
                }
                int size=(int)(end-start+1);
                try(InputStream in=connection.getInputStream()) {
                    byte[] buffer=new byte[8192];
                    int left=size;
                    while(left>0) {
                        int read=in.read(buffer,0,Math.min(buffer.length,left));
                        if(read<0) throw new IOException("源站分段响应不完整。");
                        data.write(buffer,0,read);
                        left-=read;
                    }
                }
            } catch(IOException error) {
                if(++attempts>5 || (total<0 && attempts>1))
                    throw new IOException("无法下载书源，请检查网络后重试。",error);
            } finally {
                connection.disconnect();
            }
        } while(total<0 || data.size()<total);
        return data.toByteArray();
    }

    private static HttpsURLConnection connect(String address,int start,String validator) throws IOException {
        HttpsURLConnection connection = (HttpsURLConnection) new URL(address).openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setConnectTimeout(8000);
        connection.setReadTimeout(12000);
        connection.setRequestProperty("User-Agent", "Kotobloom Aozora Reader");
        connection.setRequestProperty("Accept-Encoding","identity");
        connection.setRequestProperty("Range","bytes="+start+"-"+(start+RANGE_BYTES-1));
        if (validator!=null) connection.setRequestProperty("If-Range",validator);
        return connection;
    }

    static byte[] readLimited(InputStream in, int limit) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int read;
        while ((read = in.read(buffer)) != -1) {
            if (out.size() + read > limit) throw new IOException("书源文件超过大小限制。");
            out.write(buffer, 0, read);
        }
        return out.toByteArray();
    }

    private static boolean matchesChecksum(byte[] data, String expected) throws Exception {
        byte[] hash = MessageDigest.getInstance("SHA-256").digest(data);
        StringBuilder hex = new StringBuilder(hash.length * 2);
        for (byte value : hash) {
            hex.append(Character.forDigit((value >> 4) & 15, 16));
            hex.append(Character.forDigit(value & 15, 16));
        }
        return expected.contentEquals(hex);
    }
}
