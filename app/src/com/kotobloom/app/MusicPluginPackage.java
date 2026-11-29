package com.kotobloom.app;

import java.io.*;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.json.*;

final class MusicPluginPackage {
    static final int LIMIT = 8 * 1024 * 1024;
    final JSONObject manifest, scripts;
    final String id,kind;
    String fingerprint;
    final Set<String> capabilities, permissions, domains, methods;

    private MusicPluginPackage(JSONObject spec, JSONObject scripts) throws Exception {
        manifest = spec;
        this.scripts = scripts;
        id = spec.getString("id");
        kind=spec.getString("kind");
        if (spec.getInt("schema")!=1 || !validId(id) || !Arrays.asList("music","video").contains(kind))
            throw new IOException("请选择格式 1 的音乐或视频插件。");
        for (String key : Arrays.asList("name","version")) {
            String value=spec.getString(key);
            if (value.trim().isEmpty() || value.length()>120) throw new IOException("插件身份信息无效。");
        }
        capabilities=values(spec.getJSONArray("capabilities"),20);
        permissions=values(spec.getJSONArray("permissions"),4);
        List<String> available=kind.equals("music")?Arrays.asList("home","search","playlist","album","artist","stream","lyrics",
                "lyricsSearch","lyricsFetch","login","account"):Arrays.asList("home","search","categories","detail","streams","login","account");
        if(capabilities.isEmpty() || !available.containsAll(capabilities)
                || !Arrays.asList("network","storage","credentials").containsAll(permissions))
            throw new IOException("插件能力或权限不受支持。");
        JSONObject network=spec.optJSONObject("network");
        domains=network==null?Collections.emptySet():values(network.getJSONArray("domains"),32);
        methods=network==null?Collections.emptySet():values(network.getJSONArray("methods"),6);
        if ((!domains.isEmpty() || !methods.isEmpty()) != permissions.contains("network")
                || permissions.contains("network") && (domains.isEmpty() || methods.isEmpty())
                || !Arrays.asList("GET","POST","HEAD").containsAll(methods)) throw new IOException("插件网络权限声明无效。");
        for(String domain:domains) if(!domain.matches("(?:\\*\\.)?(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z][a-z0-9-]{0,62}")
                || domain.length()>253) throw new IOException("插件域名必须是明确的主机名或子域范围。");
    }

    static boolean validId(String id) { return id!=null&&id.matches("[a-z0-9][a-z0-9._-]{0,63}")&&!id.contains(".."); }

    static MusicPluginPackage read(byte[] archive) throws Exception {
        if(archive.length>LIMIT)throw new IOException("插件超过 8 MB。");
        Map<String,byte[]> entries=new LinkedHashMap<>();
        int total=0;
        byte[] buffer=new byte[16384];
        try (ZipInputStream zip=new ZipInputStream(new ByteArrayInputStream(archive))) {
            for (ZipEntry entry;(entry=zip.getNextEntry())!=null;zip.closeEntry()) {
                String name=entry.getName();
                if (entries.size()>=64 || entry.isDirectory() || !name.matches("[A-Za-z0-9_-][A-Za-z0-9_.-]*(?:/[A-Za-z0-9_-][A-Za-z0-9_.-]*){0,8}")
                        || name.length()>160 || entries.containsKey(name)) throw new IOException("插件包路径或文件数无效。");
                ByteArrayOutputStream out=new ByteArrayOutputStream();
                for (int n;(n=zip.read(buffer))!=-1;) {
                    total+=n;
                    if(total>LIMIT)throw new IOException("插件解压后超过 8 MB。");
                    out.write(buffer,0,n);
                }
                entries.put(name,out.toByteArray());
            }
        }
        if(!entries.containsKey("main.js")||!entries.containsKey("manifest.json")||!entries.containsKey("files.json"))
            throw new IOException("插件包缺少 manifest.json、files.json 或 main.js。");
        JSONObject checklist=new JSONObject(text(entries.remove("files.json"))).getJSONObject("files");
        if(checklist.length()!=entries.size())throw new IOException("插件文件清单不完整。");
        JSONObject scripts=new JSONObject();
        for(Map.Entry<String,byte[]> entry:entries.entrySet()) {
            String name=entry.getKey();
            if(!hash(entry.getValue()).equals(checklist.optString(name)))throw new IOException("插件 SHA-256 校验失败。");
            if(name.endsWith(".js"))scripts.put(name,text(entry.getValue()));
        }
        return new MusicPluginPackage(new JSONObject(text(entries.get("manifest.json"))),scripts);
    }

    JSONObject info() throws Exception {
        return new JSONObject().put("id",id).put("kind",kind).put("name",manifest.getString("name")).put("version",manifest.getString("version"))
                .put("capabilities",new JSONArray(capabilities)).put("domains",new JSONArray(domains))
                .put("methods",new JSONArray(methods)).put("permissions",new JSONArray(permissions));
    }

    private static Set<String> values(JSONArray rows,int max) throws Exception {
        if(rows.length()>max)throw new IOException("插件声明项目过多。");
        Set<String> values=new LinkedHashSet<>();
        for(int i=0;i<rows.length();i++)if(!values.add(rows.getString(i)))throw new IOException("插件声明含重复项。");
        return values;
    }

    static String hash(byte[] data) throws Exception {
        StringBuilder text=new StringBuilder();
        for(byte b:MessageDigest.getInstance("SHA-256").digest(data))text.append(String.format(Locale.ROOT,"%02x",b&255));
        return text.toString();
    }

    private static String text(byte[] input) throws Exception {
        return StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(input)).toString();
    }
}
