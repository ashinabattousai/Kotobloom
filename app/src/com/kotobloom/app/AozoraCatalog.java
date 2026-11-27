package com.kotobloom.app;

import android.content.res.AssetManager;
import android.util.AtomicFile;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.PushbackReader;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.zip.ZipInputStream;
import org.json.JSONArray;
import org.json.JSONObject;

final class AozoraCatalog {
    static final String ORIGIN = "https://www.aozora.gr.jp";
    static final String INDEX = ORIGIN + "/index_pages/list_person_all_extended_utf8.zip";
    private static final int MAX_ZIP = 8 * 1024 * 1024;
    private static final long ONE_DAY = 24 * 60 * 60 * 1000L;
    private final File directory;
    private final AssetManager assets;
    private Map<String, Work> works;
    private boolean refreshAttempted;
    private boolean fromCache;

    AozoraCatalog(File directory, AssetManager assets) {
        this.directory = directory;
        this.assets = assets;
    }

    synchronized JSONObject search(String query, String style, int offset) throws Exception {
        loadSnapshot();
        String key = normalize(query);
        List<Work> exact = new ArrayList<>();
        List<Work> matches = new ArrayList<>();
        for (Work work : works.values()) {
            if (!work.matches(key) || !style.isEmpty() && !work.style.contains(style)) continue;
            if (work.titleKey.equals(key) || work.titleReadingKey.equals(key)) exact.add(work);
            else matches.add(work);
        }
        exact.addAll(matches);
        int pageSize = 18;
        int start = Math.min(offset, exact.size());
        JSONArray results = new JSONArray();
        for (int i = start; i < Math.min(start + pageSize, exact.size()); i++) {
            results.put(exact.get(i).forShelf());
        }
        return new JSONObject().put("books",results).put("count",exact.size())
                .put("total",works.size()).put("offset",start).put("cached",fromCache);
    }

    synchronized String bodyUrl(String id) throws Exception {
        loadSnapshot();
        Work work = works.get(id);
        if (work == null) throw new IOException("青空文庫未提供此作品的可用正文。");
        return work.bodyUrl;
    }

    private void loadSnapshot() throws IOException {
        if (works != null) return;
        try (InputStream input=cache().openRead()) {
            works = parse(OnlineBooks.readLimited(input,MAX_ZIP));
        } catch (IOException ignored) {
            try (InputStream input=assets.open("online-books/aozora-index-seed.zip")) {
                works = parse(OnlineBooks.readLimited(input,MAX_ZIP));
            }
        }
        fromCache=true;
    }

    synchronized boolean beginRefresh() {
        if(refreshAttempted) return false;
        refreshAttempted=true;
        File file=cache().getBaseFile();
        return !file.isFile() || System.currentTimeMillis()-file.lastModified()>=ONE_DAY;
    }

    void refresh() throws IOException {
        byte[] downloaded=OnlineBooks.fetch(INDEX,MAX_ZIP);
        Map<String,Work> verified=parse(downloaded);
        OnlineBooks.writeCache(cache(),downloaded);
        synchronized(this) {
            works=verified;
            fromCache=false;
        }
    }

    private AtomicFile cache() {
        return new AtomicFile(new File(directory,"aozora-index.zip"));
    }

    static Map<String,Work> parse(byte[] archive) throws IOException {
        String csv;
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(archive))) {
            if (zip.getNextEntry() == null) throw new IOException("书目压缩包没有数据。");
            csv = new String(OnlineBooks.readLimited(zip,32 * 1024 * 1024),StandardCharsets.UTF_8);
        }
        Map<String,Work> works = new LinkedHashMap<>();
        try (PushbackReader reader = new PushbackReader(new StringReader(csv))) {
            List<String> head = row(reader);
            if (head == null) throw new IOException("书目为空。");
            Map<String,Integer> columns=new HashMap<>();
            for (int i=0;i<head.size();i++) columns.put(head.get(i).replace("\ufeff",""),i);
            String[] fields={"作品ID","作品名","作品名読み","副題","作品著作権フラグ","図書カードURL",
                    "姓","名","姓読み","名読み","役割フラグ","XHTML/HTMLファイルURL","文字遣い種別"};
            int[] index=new int[fields.length];
            for (int i=0;i<fields.length;i++) {
                Integer position=columns.get(fields[i]);
                if(position==null) throw new IOException("书目字段已变更。");
                index[i]=position;
            }
            List<String> item;
            while ((item = row(reader)) != null) {
                if (item.size() < head.size() || !"なし".equals(item.get(index[4]))
                        || !"著者".equals(item.get(index[10]))) continue;
                String id=item.get(index[0]).replaceFirst("^0+(?=\\d)","");
                if (!id.matches("[0-9]{1,8}")) continue;
                String source=secure(item.get(index[5]));
                String body=secure(item.get(index[11]));
                if (!source.matches("https://www\\.aozora\\.gr\\.jp/cards/[0-9]{6}/card"+id+"\\.html")
                        || !OnlineBooks.isBodyAddress(body)) continue;
                String subtitle=item.get(index[3]);
                Work work=new Work("aozora-"+id,item.get(index[1]),item.get(index[2]),
                        (item.get(index[6])+" "+item.get(index[7])).trim(),
                        item.get(index[8])+item.get(index[9]),subtitle,item.get(index[12]),source,body);
                if (!work.title.isEmpty()) works.putIfAbsent(work.id,work);
            }
        }
        if (works.size() < 100) throw new IOException("书目同步结果不完整。");
        return works;
    }

    private static String secure(String value) {
        return value.startsWith("http://www.aozora.gr.jp/") ? "https" + value.substring(4) : value;
    }

    static List<String> row(PushbackReader reader) throws IOException {
        ArrayList<String> cells=new ArrayList<>();
        StringBuilder cell=new StringBuilder();
        boolean quoted=false;
        int next;
        while ((next=reader.read())!=-1) {
            if (next=='"') {
                if (!quoted) quoted=true;
                else {
                    int following=reader.read();
                    if (following=='"') cell.append('"');
                    else {
                        quoted=false;
                        if (following!=-1) reader.unread(following);
                    }
                }
            } else if (!quoted && (next==',' || next=='\r' || next=='\n')) {
                cells.add(cell.toString());
                cell.setLength(0);
                if(next==',') continue;
                if(next=='\r') {
                    int following=reader.read();
                    if(following!=-1 && following!='\n') reader.unread(following);
                }
                return cells;
            } else {
                cell.append((char)next);
            }
        }
        if (quoted) throw new IOException("青空文庫书目行不完整。");
        if (cells.isEmpty() && cell.length()==0) return null;
        cells.add(cell.toString());
        return cells;
    }

    private static String normalize(String value) {
        String text=Normalizer.normalize(value,Normalizer.Form.NFKC).toLowerCase(Locale.ROOT);
        StringBuilder key=new StringBuilder(text.length());
        for(int i=0;i<text.length();i++) {
            char c=text.charAt(i);
            if(!Character.isWhitespace(c)) key.append(c>='ァ'&&c<='ヶ'?(char)(c-96):c);
        }
        return key.toString();
    }

    static final class Work {
        final String id,title,titleKey,titleReadingKey,author,authorKey,authorReadingKey,subtitle,style,sourceUrl,bodyUrl;

        Work(String id,String title,String titleReading,String author,String authorReading,
                String subtitle,String style,String sourceUrl,String bodyUrl) {
            this.id=id;
            this.title=title;
            this.titleKey=normalize(title);
            this.titleReadingKey=normalize(titleReading);
            this.author=author;
            this.authorKey=normalize(author);
            this.authorReadingKey=normalize(authorReading);
            this.subtitle=subtitle;
            this.style=style;
            this.sourceUrl=sourceUrl;
            this.bodyUrl=bodyUrl;
        }

        boolean matches(String key) {
            return titleKey.contains(key)||titleReadingKey.contains(key)||authorKey.contains(key)||authorReadingKey.contains(key);
        }

        JSONObject forShelf() throws Exception {
            String[] bindings={"moss","plum","indigo"};
            return new JSONObject().put("id",id).put("title",title).put("author",author)
                    .put("kind",style).put("summary",subtitle).put("source","青空文庫").put("sourceUrl",sourceUrl)
                    .put("cover",bindings[Math.floorMod(id.hashCode(),bindings.length)]).put("dynamic",true);
        }
    }
}
