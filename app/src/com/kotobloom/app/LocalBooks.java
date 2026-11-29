package com.kotobloom.app;

import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.util.AtomicFile;
import android.util.Xml;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import org.json.JSONArray;
import org.json.JSONObject;
import org.xmlpull.v1.XmlPullParser;

/** Keeps imported text and EPUB reading order in private app storage. */
final class LocalBooks {
    static final int REQUEST = 39;
    static final int RELINK_REQUEST = 40;
    private static final int MAX_TEXT = 4 * 1024 * 1024;
    private static final int MAX_ARCHIVE = 24 * 1024 * 1024;
    private final Context context;

    LocalBooks(Context context) { this.context = context; }

    synchronized JSONObject importBook(Uri uri, String restoreId) throws Exception {
        String filename = filename(uri);
        String lower = filename.toLowerCase(Locale.ROOT);
        boolean epub = lower.endsWith(".epub");
        if (!epub && !lower.endsWith(".txt")) throw new IOException("请选择 TXT 或 EPUB 文件。");
        String title = filename.substring(0, filename.lastIndexOf('.')).trim();
        if (title.isEmpty()) title = "本地读物";
        JSONObject pack;
        try (InputStream input = context.getContentResolver().openInputStream(uri)) {
            if (input == null) throw new IOException("无法读取所选文件。");
            pack = epub ? readEpub(input, title) : new JSONObject().put("title", title)
                    .put("text", decodeText(OnlineBooks.readLimited(input, MAX_TEXT)));
        }
        if (!epub && pack.getString("text").trim().isEmpty()) throw new IOException("TXT 文件没有正文。");
        String id = restoreId == null ? "local-" + UUID.randomUUID() : restoreId;
        AtomicFile destination = book(id);
        if (restoreId != null && destination.getBaseFile().exists())
            throw new IOException("本机已有这本书的正文。");
        OnlineBooks.writeCache(destination, pack.toString().getBytes(StandardCharsets.UTF_8));
        return metadata(id,pack,epub?"EPUB":"TXT");
    }

    synchronized JSONObject importEpub(InputStream input,String title,String id) throws Exception {
        AtomicFile destination=book(id);
        if(destination.getBaseFile().isFile()){
            byte[] saved=MusicSource.bytes(destination.openRead(),12*1024*1024);
            return metadata(id,new JSONObject(new String(saved,StandardCharsets.UTF_8)),"EPUB");
        }
        JSONObject pack=readEpub(input,title);
        OnlineBooks.writeCache(destination,pack.toString().getBytes(StandardCharsets.UTF_8));
        return metadata(id,pack,"EPUB");
    }

    private static JSONObject metadata(String id,JSONObject pack,String kind) throws Exception {
        return new JSONObject().put("id",id).put("title",limit(pack.getString("title"),160))
                .put("author",limit(pack.optString("author"),120)).put("kind",kind);
    }

    InputStream read(String id) throws IOException { return book(id).openRead(); }

    synchronized void remove(String id) throws IOException {
        AtomicFile destination = book(id);
        destination.delete();
        if (destination.getBaseFile().exists()) throw new IOException("无法清除本机正文。");
    }

    static boolean validId(String id) { return id != null && id.matches("local-[a-f0-9-]{36}"); }

    private AtomicFile book(String id) throws IOException {
        if (!validId(id)) throw new IOException("书号无效。");
        File directory = new File(context.getFilesDir(), "local-books");
        if (!directory.isDirectory() && !directory.mkdirs() && !directory.isDirectory())
            throw new IOException("无法创建本地读物目录。");
        return new AtomicFile(new File(directory, id + ".json"));
    }

    private String filename(Uri uri) {
        try (Cursor cursor = context.getContentResolver().query(uri,
                new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (cursor != null && cursor.moveToFirst() && cursor.getString(0) != null) return cursor.getString(0);
        }
        String name = uri.getLastPathSegment();
        return name == null ? "" : name;
    }

    private JSONObject readEpub(InputStream input, String defaultTitle) throws Exception {
        File temporary = File.createTempFile("local-book-", ".epub", context.getCacheDir());
        try {
            try (FileOutputStream output = new FileOutputStream(temporary)) {
                byte[] buffer = new byte[16384];
                int size = 0, count;
                while ((count = input.read(buffer)) != -1) {
                    size += count;
                    if (size > MAX_ARCHIVE) throw new IOException("EPUB 文件超过 24 MB。");
                    output.write(buffer, 0, count);
                }
            }
            try (ZipFile zip = new ZipFile(temporary)) {
                if (zip.size() > 4000) throw new IOException("EPUB 文件条目过多。");
                XmlPullParser container = xml(readEntry(zip, "META-INF/container.xml", 64 * 1024));
                String packagePath = null;
                for (int event; (event = container.next()) != XmlPullParser.END_DOCUMENT;) {
                    if (event == XmlPullParser.START_TAG && "rootfile".equals(container.getName())) {
                        packagePath = container.getAttributeValue(null, "full-path");
                        if (packagePath != null) break;
                    }
                }
                if (packagePath == null) throw new IOException("EPUB 缺少阅读目录。");
                return readSpine(zip, packagePath, defaultTitle);
            }
        } finally {
            temporary.delete();
        }
    }

    private static JSONObject readSpine(ZipFile zip, String packagePath, String title) throws Exception {
        XmlPullParser opf = xml(readEntry(zip, packagePath, 512 * 1024));
        Map<String, String> files = new LinkedHashMap<>();
        ArrayList<String> spine = new ArrayList<>();
        String author = "";
        boolean hasTitle = false;
        for (int event; (event = opf.next()) != XmlPullParser.END_DOCUMENT;) {
            if (event != XmlPullParser.START_TAG) continue;
            switch (opf.getName()) {
                case "title":
                    if (!hasTitle) { String name = opf.nextText().trim(); if (!name.isEmpty()) title = name; hasTitle = true; }
                    break;
                case "creator": if (author.isEmpty()) author = opf.nextText().trim(); break;
                case "item":
                    if ("application/xhtml+xml".equals(opf.getAttributeValue(null, "media-type"))
                            || "text/html".equals(opf.getAttributeValue(null, "media-type"))) {
                        files.put(opf.getAttributeValue(null, "id"), opf.getAttributeValue(null, "href"));
                    }
                    break;
                case "itemref":
                    if (!"no".equals(opf.getAttributeValue(null, "linear"))) spine.add(opf.getAttributeValue(null, "idref"));
                    break;
                default: break;
            }
        }
        if (spine.size() > 500) throw new IOException("EPUB 的章节过多。");
        int remaining = MAX_TEXT;
        JSONArray sections = new JSONArray();
        for (String id : spine) {
            String href = files.get(id);
            if (href == null || href.isEmpty()) continue;
            java.net.URI path = new java.net.URI(null, null, "/" + packagePath, null)
                    .resolve(new java.net.URI(href)).normalize();
            if (path.isAbsolute() || path.getAuthority() != null || path.getPath() == null || !path.getPath().startsWith("/"))
                throw new IOException("EPUB 章节路径无效。");
            byte[] content = readEntry(zip, path.getPath().substring(1), remaining);
            remaining -= content.length;
            sections.put(decodeText(content));
        }
        if (sections.length() == 0) throw new IOException("EPUB 没有可导入的正文。");
        return new JSONObject().put("title", limit(title, 160)).put("author", limit(author, 120)).put("sections", sections);
    }

    private static XmlPullParser xml(byte[] data) throws Exception {
        XmlPullParser parser = Xml.newPullParser();
        parser.setFeature(XmlPullParser.FEATURE_PROCESS_NAMESPACES, true);
        parser.setFeature(XmlPullParser.FEATURE_PROCESS_DOCDECL, false);
        parser.setInput(new ByteArrayInputStream(data), null);
        return parser;
    }

    private static byte[] readEntry(ZipFile zip, String name, int limit) throws IOException {
        ZipEntry entry = zip.getEntry(name);
        if (entry == null || entry.isDirectory()) throw new IOException("EPUB 缺少必要的章节文件。");
        try (InputStream input = zip.getInputStream(entry)) {
            return OnlineBooks.readLimited(input, limit);
        }
    }

    private static String decodeText(byte[] data) throws CharacterCodingException {
        if (data.length >= 2 && ((data[0] == (byte)0xff && data[1] == (byte)0xfe)
                || (data[0] == (byte)0xfe && data[1] == (byte)0xff))) return new String(data, StandardCharsets.UTF_16);
        try {
            String text = StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(data)).toString();
            return text.startsWith("\uFEFF") ? text.substring(1) : text;
        } catch (CharacterCodingException notUtf8) {
            return Charset.forName("windows-31j").newDecoder().decode(ByteBuffer.wrap(data)).toString();
        }
    }

    private static String limit(String value, int count) {
        return value.substring(0, Math.min(value.length(), count));
    }
}
