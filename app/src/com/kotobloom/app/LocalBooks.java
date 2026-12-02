package com.kotobloom.app;

import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.graphics.pdf.PdfRenderer;
import android.graphics.pdf.content.PdfPageTextContent;
import android.os.Build;
import android.os.ParcelFileDescriptor;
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

/** Keeps imported reading text in private app storage. */
final class LocalBooks {
    static final int REQUEST = 39;
    static final int RELINK_REQUEST = 40;
    private static final int MAX_TEXT = 4 * 1024 * 1024;
    private static final int MAX_ARCHIVE = 24 * 1024 * 1024;
    private final Context context;

    LocalBooks(Context context) { this.context = context; }

    static boolean supportsPdf() { return Build.VERSION.SDK_INT >= 35; }

    synchronized JSONObject importBook(Uri uri, String restoreId) throws Exception {
        String filename = filename(uri);
        String lower = filename.toLowerCase(Locale.ROOT);
        boolean epub = lower.endsWith(".epub"), pdf = lower.endsWith(".pdf");
        if (pdf && !supportsPdf()) throw new IOException("本地 PDF 文本导入需要 Android 15 或以上版本。");
        if (!epub && !pdf && !lower.endsWith(".txt")) throw new IOException("请选择受支持的本地读物文件。");
        String title = filename.substring(0, filename.lastIndexOf('.')).trim();
        if (title.isEmpty()) title = "本地读物";
        JSONObject pack;
        try (InputStream input = context.getContentResolver().openInputStream(uri)) {
            if (input == null) throw new IOException("无法读取所选文件。");
            if (epub) pack = readEpub(input, title);
            else if (pdf) pack = new JSONObject().put("title", title).put("text", readPdf(input));
            else pack = new JSONObject().put("title", title)
                    .put("text", decodeText(OnlineBooks.readLimited(input, MAX_TEXT)));
        }
        if (!epub && pack.getString("text").trim().isEmpty()) throw new IOException("TXT 文件没有正文。");
        String id = restoreId == null ? "local-" + UUID.randomUUID() : restoreId;
        AtomicFile destination = book(id);
        if (restoreId != null && destination.getBaseFile().exists())
            throw new IOException("本机已有这本书的正文。");
        OnlineBooks.writeCache(destination, pack.toString().getBytes(StandardCharsets.UTF_8));
        return metadata(id,pack,epub?"EPUB":pdf?"PDF":"TXT");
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

    private String readPdf(InputStream input) throws IOException {
        File temporary = File.createTempFile("local-book-", ".pdf", context.getCacheDir());
        try {
            copyArchive(input, temporary, "PDF");
            try (ParcelFileDescriptor document = ParcelFileDescriptor.open(temporary, ParcelFileDescriptor.MODE_READ_ONLY);
                 PdfRenderer renderer = new PdfRenderer(document)) {
                if (renderer.getPageCount() > 600) throw new IOException("PDF 超过 600 页。");
                int bytes = 0;
                StringBuilder text = new StringBuilder();
                for (int index = 0; index < renderer.getPageCount(); index++) {
                    try (PdfRenderer.Page page = renderer.openPage(index)) {
                        for (PdfPageTextContent content : page.getTextContents()) {
                            String block = content.getText().trim();
                            if (block.isEmpty()) continue;
                            bytes += block.getBytes(StandardCharsets.UTF_8).length + 1;
                            if (bytes > MAX_TEXT) throw new IOException("PDF 提取正文超过 4 MB。");
                            text.append(block).append('\n');
                        }
                    }
                }
                if (text.length()==0) throw new IOException("没有提取到正文。扫描件可先识别文字，再导入 TXT。");
                return text.toString();
            } catch (SecurityException encrypted) {
                throw new IOException("无法导入受保护的 PDF。", encrypted);
            }
        } finally {
            temporary.delete();
        }
    }

    private static void copyArchive(InputStream input, File destination, String format) throws IOException {
        try (FileOutputStream output = new FileOutputStream(destination)) {
            byte[] buffer = new byte[16384];
            int size = 0, count;
            while ((count = input.read(buffer)) != -1) {
                size += count;
                if (size > MAX_ARCHIVE) throw new IOException(format + " 文件超过 24 MB。");
                output.write(buffer, 0, count);
            }
        }
    }

    private JSONObject readEpub(InputStream input, String defaultTitle) throws Exception {
        File temporary = File.createTempFile("local-book-", ".epub", context.getCacheDir());
        try {
            copyArchive(input, temporary, "EPUB");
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
