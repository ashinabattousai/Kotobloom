package com.kotobloom.app;

import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.system.Os;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.HttpURLConnection;
import java.security.MessageDigest;
import java.text.Normalizer;
import javax.net.ssl.HttpsURLConnection;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Arrays;
import java.util.List;
import java.util.function.LongConsumer;
import java.util.zip.GZIPInputStream;

final class OfflineFoodPack {
    private static final int APPLICATION_ID = 0x4B464F4F;
    private static final int VERSION = 1;
    private static final int PAGE_SIZE = 16;
    private static final long MAX_INSTALLED_BYTES = 3L * 1024 * 1024 * 1024;
    private static final long PROGRESS_STEP = 32L * 1024 * 1024;
    private static final List<String> SOURCES = Arrays.asList("usda","off","mext","pc-china");
    private static final String[] NUTRIENTS = {"kcal","protein","fat","carbs","fiber","sugars","sodiumMg"};
    private static final double[] LIMITS = {9000,1000,1000,1000,1000,1000,1000000};
    private final File catalog;
    private final File pending;
    private final File downloaded;
    private volatile boolean installing;

    OfflineFoodPack(File files) {
        catalog = new File(files,"offline-food-v1.sqlite");
        pending = new File(files,"offline-food-v1.pending");
        downloaded = new File(files,"offline-food-v1.download");
    }

    boolean hasPack() {
        return catalog.isFile();
    }

    boolean isInstalling() {
        return installing;
    }

    private SQLiteDatabase open(File file) {
        return SQLiteDatabase.openDatabase(file.getPath(),null,
                SQLiteDatabase.OPEN_READONLY | SQLiteDatabase.NO_LOCALIZED_COLLATORS);
    }

    private static long integer(SQLiteDatabase db, String statement) {
        try (Cursor cursor = db.rawQuery(statement,null)) {
            if (!cursor.moveToFirst()) throw new IllegalArgumentException("Incomplete food pack");
            return cursor.getLong(0);
        }
    }

    private long validate(File file) throws IOException {
        try (SQLiteDatabase db = open(file)) {
            db.execSQL("PRAGMA trusted_schema=OFF");
            if (integer(db,"PRAGMA application_id") != APPLICATION_ID || integer(db,"PRAGMA user_version") != VERSION
                    || integer(db,"SELECT count(*) FROM sqlite_master WHERE type='table' AND name IN ('foods','names','metadata','origins')") != 4)
                throw new IOException("这个文件不是受支持的 Kotobloom 离线食物库。");
            long count = integer(db,"SELECT value FROM metadata WHERE key='total'");
            if (count < 1 || count > 30_000_000 || integer(db,"SELECT count(*) FROM foods") != count)
                throw new IOException("数据包记录数校验失败。");
            try (Cursor check = db.rawQuery("PRAGMA quick_check(1)",null)) {
                if (!check.moveToFirst() || !"ok".equals(check.getString(0)))
                    throw new IOException("数据包完整性校验失败。");
            }
            return count;
        }
    }

    synchronized long install(InputStream source, LongConsumer progress) throws Exception {
        return install(source,progress,null);
    }

    private long install(InputStream source, LongConsumer progress, FoodPackRelease expected) throws Exception {
        installing = true;
        try {
            if (source == null) throw new IOException("无法读取选中的文件。");
            try (InputStream raw = source; InputStream zipped = new BufferedInputStream(raw,256*1024);
                 GZIPInputStream in = new GZIPInputStream(zipped,256*1024);
                 FileOutputStream out = new FileOutputStream(pending)) {
                byte[] buffer = new byte[256*1024];
                long total = 0;
                long next = PROGRESS_STEP;
                for (int count; (count = in.read(buffer)) != -1;) {
                    if (Thread.currentThread().isInterrupted()) throw new IOException("安装已中断。");
                    total += count;
                    if (total > MAX_INSTALLED_BYTES) throw new IOException("离线食物库超过支持的大小。");
                    out.write(buffer,0,count);
                    if (total >= next) {
                        progress.accept(total);
                        next += PROGRESS_STEP;
                    }
                }
            }
            progress.accept(-1);
            if (expected!=null && pending.length()!=expected.installedBytes)
                throw new IOException("离线库解压大小不符。");
            long count = validate(pending);
            if (expected!=null && count!=expected.records) throw new IOException("离线库条目数不符。");
            Os.rename(pending.getAbsolutePath(),catalog.getAbsolutePath());
            return count;
        } finally {
            installing = false;
            if (pending.isFile()) pending.delete();
        }
    }

    private static void requireHttps(URI url) throws IOException {
        if (!"https".equalsIgnoreCase(url.getScheme()) || url.getHost()==null
                || url.getUserInfo()!=null || url.getRawFragment()!=null)
            throw new IOException("请使用完整的 HTTPS 数据包下载链接。");
    }

    synchronized long download(String address, LongConsumer progress) throws Exception {
        URI url;
        try { url=new URI(address); }
        catch (Exception invalid) { throw new IOException("请检查数据包下载链接。"); }
        requireHttps(url);
        installing=true;
        try {
            for (int redirects=0; redirects<=3; redirects++) {
                HttpsURLConnection connection=(HttpsURLConnection)url.toURL().openConnection();
                try {
                    connection.setInstanceFollowRedirects(false);
                    connection.setConnectTimeout(10000);
                    connection.setReadTimeout(20000);
                    connection.setRequestProperty("Accept-Encoding","identity");
                    int status=connection.getResponseCode();
                    if (status==200) return install(connection.getInputStream(),progress);
                    String location=connection.getHeaderField("Location");
                    if (status<300 || status>=400 || location==null)
                        throw new IOException("数据包未能下载，请检查链接是否仍有效。");
                    url=url.resolve(location);
                    requireHttps(url);
                } finally {
                    connection.disconnect();
                }
            }
            throw new IOException("下载链接跳转过多。");
        } finally {
            installing=false;
        }
    }

    synchronized long downloadPublished(FoodPackRelease release, LongConsumer received, LongConsumer extracting) throws Exception {
        installing=true;
        try {
            if (downloaded.exists() && !downloaded.delete()) throw new IOException("无法清理上次未完成的下载。");
            if (catalog.getParentFile().getUsableSpace() < release.bytes + release.installedBytes)
                throw new IOException("空间不足。下载和安装时需要同时容纳压缩包和解压后的数据。");
            HttpURLConnection connection=AppUpdater.openReleaseAsset(release.downloadUrl());
            try {
                if (connection.getResponseCode()!=200) throw new IOException("暂时无法下载离线食物库。");
                String length=connection.getHeaderField("Content-Length");
                if(length!=null && Long.parseLong(length)!=release.bytes) throw new IOException("数据包大小不符。");
                MessageDigest digest=MessageDigest.getInstance("SHA-256");
                try (InputStream in=connection.getInputStream(); FileOutputStream out=new FileOutputStream(downloaded)) {
                    byte[] buffer=new byte[256*1024];
                    long bytes=0,lastUpdate=0;
                    for (int count; (count=in.read(buffer))!=-1;) {
                        if (Thread.currentThread().isInterrupted()) throw new IOException("下载已中断。");
                        bytes+=count;
                        if (bytes>release.bytes) throw new IOException("数据包大小不符。");
                        digest.update(buffer,0,count);
                        out.write(buffer,0,count);
                        if (bytes-lastUpdate >= 4L*1024*1024) {
                            received.accept(bytes);
                            lastUpdate=bytes;
                        }
                    }
                    StringBuilder hex=new StringBuilder(64);
                    for (byte item : digest.digest()) hex.append(Character.forDigit((item>>4)&15,16)).append(Character.forDigit(item&15,16));
                    if(bytes!=release.bytes || !release.sha256.contentEquals(hex))
                        throw new IOException("数据包校验失败，请重新下载。");
                }
            } finally {
                connection.disconnect();
            }
            extracting.accept(0);
            return install(new FileInputStream(downloaded),extracting,release);
        } finally {
            installing=false;
            if (downloaded.isFile()) downloaded.delete();
        }
    }

    synchronized boolean remove() {
        return !hasPack() || catalog.delete();
    }

    private static String normalize(String title) {
        return Normalizer.normalize(title,Normalizer.Form.NFKC).trim().replaceAll("[\\s\\p{Z}]+"," ").toLowerCase(Locale.ROOT);
    }

    private static void appendIds(SQLiteDatabase db, LinkedHashSet<String> ids, String sql, String... args) {
        try (Cursor cursor = db.rawQuery(sql,args)) {
            while (cursor.moveToNext()) ids.add(cursor.getString(0));
        }
    }

    private static String aliasOf(String label) {
        switch (label) {
            case "爆米花": return "popcorn";
            case "燕麦片": return "oatmeal";
            case "马苏里拉": return "mozzarella";
            case "牛油果": return "avocado";
            case "鹰嘴豆": return "chickpeas";
            case "藜麦": return "quinoa";
            case "奇亚籽": return "chia seeds";
            default: return null;
        }
    }

    private static String labelColumn(String source, String name) {
        if ("pc-china".equals(source)) return "zh";
        if ("usda".equals(source)) return "en";
        if ("mext".equals(source) && name.matches(".*[\\u3040-\\u30ff].*")) return "ja";
        return name.matches(".*[\\u3040-\\u30ff\\u3400-\\u9fff].*") ? "zh" : "en";
    }

    JSONObject search(String query, int page) throws Exception {
        String text = normalize(query);
        int skip = (page-1)*PAGE_SIZE;
        int target = page*PAGE_SIZE+1;
        LinkedHashSet<String> ids = new LinkedHashSet<>();
        if (!hasPack() || text.isEmpty()) return new JSONObject().put("foods",new JSONArray()).put("more",false);
        try (SQLiteDatabase db = open(catalog)) {
            String limit = Integer.toString(target+PAGE_SIZE);
            String digits = text.replaceAll("[ -]","");
            if (digits.matches("[0-9]{4,24}")) {
                String normalized = digits.length() <= 14 ? ("00000000000000"+digits).substring(digits.length()) : digits;
                appendIds(db,ids,"SELECT id FROM foods WHERE barcode IN (?,?) ORDER BY kcal IS NULL, source='usda', id LIMIT ?",
                        digits,normalized,limit);
            } else {
                ArrayList<String> labels = new ArrayList<>();
                labels.add(text);
                String alias = aliasOf(text);
                if (alias != null) labels.add(alias);
                for (String label : labels)
                    appendIds(db,ids,"SELECT food_id FROM names WHERE key=? LIMIT ?",label,limit);
                for (String label : labels) {
                    if (ids.size() >= target) break;
                    appendIds(db,ids,"SELECT food_id FROM names WHERE key>? AND key<? LIMIT ?",label,label+"\uDBFF\uDFFF",limit);
                }
            }
            ArrayList<String> selected = new ArrayList<>(ids);
            JSONArray result = new JSONArray();
            if (selected.size() > skip) {
                selected = new ArrayList<>(selected.subList(skip,Math.min(selected.size(),skip+PAGE_SIZE)));
                String bind = String.join(",",Collections.nCopies(selected.size(),"?"));
                java.util.HashMap<String,JSONObject> byId = new java.util.HashMap<>();
                try (Cursor cursor = db.rawQuery("SELECT id,source,code,name,brand,barcode,basis,serving,dataset,"
                        +"kcal,protein,fat,carbs,fiber,sugars,sodium FROM foods WHERE id IN ("+bind+")",
                        selected.toArray(new String[0]))) {
                    while (cursor.moveToNext()) {
                        String source = cursor.getString(1);
                        String name = cursor.getString(3);
                        if (!SOURCES.contains(source) || name == null || name.trim().isEmpty()) continue;
                        String basis = cursor.getString(6);
                        JSONObject food = new JSONObject().put("source",source).put("id",source+"-"+cursor.getString(2).toLowerCase(Locale.ROOT))
                                .put(labelColumn(source,name),name).put("brand",cursor.getString(4)).put("lookupBarcode",cursor.getString(5))
                                .put("basis",basis).put("unit","100ml".equals(basis)?"mL":"serving".equals(basis)?"份":"g")
                                .put("serving",cursor.getString(7)).put("datasetType",cursor.getString(8));
                        for (int i=0;i<NUTRIENTS.length;i++) {
                            if (cursor.isNull(i+9)) continue;
                            double value = cursor.getDouble(i+9);
                            if (value >= 0 && value <= LIMITS[i]) food.put(NUTRIENTS[i],value);
                        }
                        byId.put(cursor.getString(0),food);
                    }
                }
                for (String id : selected) {
                    JSONObject found = byId.get(id);
                    if (found != null) result.put(found);
                }
            }
            return new JSONObject().put("foods",result).put("more",ids.size()>skip+PAGE_SIZE);
        }
    }
}
