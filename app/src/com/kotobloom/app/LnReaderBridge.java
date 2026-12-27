package com.kotobloom.app;

import android.content.Context;
import android.net.Uri;
import android.util.AtomicFile;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.*;

final class LnReaderBridge {
    interface Vault {
        String read(String field) throws Exception;
        void write(String field,String value) throws Exception;
    }

    private static final int SCRIPT_LIMIT=384_000;
    private static final int DETAIL_LIMIT=4*1024*1024;
    private static final int CHAPTER_LIMIT=1_400_000;
    private static final String CONFIG="lnreader-config";
    private static final Pattern LITERAL_HTTPS_HOST=Pattern.compile("https://([a-z0-9.-]+)(?=[:/?#\\s\\x22\\x27]|$)",
            Pattern.CASE_INSENSITIVE);
    private final Context context;
    private final File root;
    private final Vault vault;
    private final OpdsCatalog opds;
    private final Map<String,Object> sourceLocks=new java.util.concurrent.ConcurrentHashMap<>();
    private Preview pending;

    private static final class Preview {
        final String ticket=UUID.randomUUID().toString();
        final long created=System.currentTimeMillis();
        final byte[] bytes;
        final JSONObject details;
        Preview(byte[] bytes,JSONObject details){this.bytes=bytes;this.details=details;}
    }

    private static final class Source {
        final String id,site,hash;
        final Set<String> hosts=new LinkedHashSet<>();
        Source(JSONObject row) throws Exception{
            id=row.getString("id");site=row.getString("site");hash=row.getString("fingerprint");
            JSONArray approved=row.getJSONArray("hosts");
            for(int i=0;i<approved.length();i++)hosts.add(approved.getString(i));
        }
    }

    LnReaderBridge(Context context,Vault vault,LocalBooks books){
        this.context=context;this.vault=vault;
        root=new File(context.getFilesDir(),"lnreader");
        opds=new OpdsCatalog(books);
    }

    private final android.util.LruCache<Integer,JSONObject> chineseGlossShards=new android.util.LruCache<>(4);

    private synchronized JSONObject offlineChineseGloss(String word) throws Exception {
        int shard=word.codePointAt(0)%256;
        JSONObject entries=chineseGlossShards.get(shard);
        if(entries==null){
            String name=String.format(Locale.ROOT,"chinese-gloss/%02x.gz",shard);
            try(InputStream input=context.getAssets().open(name);
                InputStream gzip=new java.util.zip.GZIPInputStream(input)){
                entries=new JSONObject(new String(MusicSource.bytes(gzip,4*1024*1024),StandardCharsets.UTF_8));
            }
            chineseGlossShards.put(shard,entries);
        }
        JSONArray entry=entries.optJSONArray(word);
        return entry==null?null:new JSONObject().put("reading",entry.getString(0)).put("meaning",entry.getString(1));
    }

    JSONObject command(String action,JSONObject input) throws Exception{
        switch(action){
            case "sources":return sources();
            case "segmentChinese":{
                String text=input.getString("text");
                android.icu.text.BreakIterator words=android.icu.text.BreakIterator.getWordInstance(Locale.SIMPLIFIED_CHINESE);
                words.setText(text);
                JSONArray lengths=new JSONArray();
                for(int start=words.first(),end=words.next();end!=android.icu.text.BreakIterator.DONE;start=end,end=words.next()){
                    lengths.put(end-start);
                }
                return new JSONObject().put("lengths",lengths);
            }
            case "chineseGloss":{
                String word=input.optString("word");
                if(!word.matches("[\\p{IsHan}]{1,24}"))throw new IOException("仅支持中文词条。");
                JSONObject local=offlineChineseGloss(word);
                if(local!=null)return local;
                String url="https://www.zdic.net/hans/"+android.net.Uri.encode(word);
                return new JSONObject().put("html",MusicSource.readText(new java.net.URL(url),900000));
            }
            case "inspectPreset":{
                String id=input.getString("id");
                if(!id.equals("narou")&&!id.equals("kakuyomu")&&!id.equals("wanderinginn")&&!id.equals("cite")&&!id.equals("sf"))throw new IOException("找不到这个公开书源。");
                JSONObject preset=inspect(MusicSource.bytes(context.getAssets().open("source-presets/"+id+".js"),SCRIPT_LIMIT));
                if(id.equals("narou"))preset.put("searchHost","yomou.syosetu.com");
                return preset;
            }
            case "inspectRemote":return inspect(downloadPlugin(input.getString("url")));
            case "approve":return approve(input.getString("ticket"),input.optString("hosts"));
            case "discard":discard(input.optString("ticket"));return new JSONObject();
            case "remove":return remove("plugins",input.getString("id"));
            case "index":return index(input.getString("url"));
            case "popular":case "search":return browse(action,input);
            case "detail":return detail(input.getString("id"),input.getString("path"));
            case "book":return publicBook(requireBook(input.getString("id")));
            case "chapter":return chapter(input.getString("id"),input.getInt("page"));
            case "login":return login(input);
            case "opdsSetup":return addOpds(input,true);
            case "opdsSave":return addOpds(input,false);
            case "opdsRemove":return remove("opds",input.getString("id"));
            case "opdsBrowse":return opds.browse(configurationItem("opds",input.getString("id")),input.optString("href"));
            case "opdsImport":return opds.download(configurationItem("opds",input.getString("id")),
                    input.getString("href"),limit(input.optString("title"),160));
            default:throw new IOException("书源操作无效。");
        }
    }

    JSONObject inspect(Uri uri) throws Exception{
        return inspect(MusicSource.bytes(context.getContentResolver().openInputStream(uri),SCRIPT_LIMIT));
    }

    private JSONObject inspect(byte[] bytes) throws Exception{
        String scriptText=new String(bytes,StandardCharsets.UTF_8);
        JSONObject envelope=execute(scriptText,"inspect",null,new JSONObject(),new JSONObject(),null);
        JSONObject info=envelope.getJSONObject("result");
        String id=info.optString("id"),name=info.optString("name");
        URL site=MusicSource.https(info.optString("site").trim(),false);
        if(!validId(id)||name.isEmpty()||site.getPort()!=-1&&site.getPort()!=443)
            throw new IOException("插件缺少有效的 ID、名称或 HTTPS 站点。");
        String host=hostname(site.getHost().toLowerCase(Locale.ROOT));
        info.put("site",site.toString()).put("host",host).put("fingerprint",MusicPluginPackage.hash(bytes));
        Preview preview=new Preview(bytes,info);
        synchronized(this){pending=preview;}
        Set<String> suggestions=new LinkedHashSet<>();
        Matcher literals=LITERAL_HTTPS_HOST.matcher(scriptText);
        while(suggestions.size()<7&&literals.find()){
            try {
                String candidate=hostname(literals.group(1).toLowerCase(Locale.ROOT));
                if(!candidate.equals(host))suggestions.add(candidate);
            } catch(IOException ignored) {}
        }
        return new JSONObject(info.toString()).put("ticket",preview.ticket).put("suggestedHosts",new JSONArray(suggestions));
    }

    private synchronized JSONObject approve(String ticket,String extra) throws Exception {
        Preview preview=pending;
        if(preview==null||!preview.ticket.equals(ticket)||System.currentTimeMillis()-preview.created>5*60*1000)
            throw new IOException("插件确认已过期，请重新选择文件。");
        JSONObject info=preview.details;
        Set<String> hosts=new LinkedHashSet<>();
        hosts.add(info.getString("host"));
        for(String item:extra.toLowerCase(Locale.ROOT).split("[\\s,，]+"))if(!item.isEmpty())hosts.add(hostname(item));
        if(hosts.size()>8)throw new IOException("每个书源最多授权 8 个主机名。");
        String id=info.getString("id"),hash=info.getString("fingerprint");
        JSONObject config=config(),plugins=group(config,"plugins"),old=plugins.optJSONObject(id);
        if(plugins.length()>=24&&old==null)throw new IOException("最多可安装 24 个轻小说源。");
        if(old!=null&&!old.getString("site").equals(info.getString("site")))throw new IOException("这个插件 ID 已关联另一站点。");
        AtomicFile file=script(id,hash);
        OnlineBooks.writeCache(file,preview.bytes);
        info.put("hosts",new JSONArray(hosts));
        plugins.put(id,info);
        vault.write(CONFIG,config.toString());
        if(old!=null&&!hash.equals(old.optString("fingerprint")))script(id,old.getString("fingerprint")).delete();
        pending=null;
        return sources();
    }

    private synchronized void discard(String ticket){
        if(pending!=null&&pending.ticket.equals(ticket))pending=null;
    }

    // Only APK assets with a fixed identity and allow-list. Registration never evaluates JS.
    private void bundledBook(JSONObject plugins,String file,String id,String name,String host,
                             String version,String... extraHosts) throws Exception{
        if(plugins.has(id)||plugins.length()>=24)return;
        for(Iterator<String> keys=plugins.keys();keys.hasNext();)
            if(host.equalsIgnoreCase(plugins.getJSONObject(keys.next()).optString("host")))return;
        byte[] bytes=MusicSource.bytes(context.getAssets().open("source-presets/"+file+".js"),SCRIPT_LIMIT);
        String hash=MusicPluginPackage.hash(bytes);
        OnlineBooks.writeCache(script(id,hash),bytes);
        JSONArray hosts=new JSONArray().put(host);
        for(String extra:extraHosts)hosts.put(extra);
        plugins.put(id,new JSONObject().put("id",id).put("name",name).put("host",host).put("hosts",hosts)
                .put("site","https://"+host).put("version",version).put("fingerprint",hash));
    }

    private static String opdsId(String address,String user){
        return "opds-"+UUID.nameUUIDFromBytes((address+"\n"+user).getBytes(StandardCharsets.UTF_8));
    }

    private static void bundledOpds(JSONObject feeds,String name,String url) throws Exception{
        String id=opdsId(url,"");
        if(feeds.has(id)||feeds.length()>=12)return;
        for(Iterator<String> keys=feeds.keys();keys.hasNext();)
            if(url.equals(feeds.getJSONObject(keys.next()).optString("url")))return;
        feeds.put(id,new JSONObject().put("name",name).put("url",url).put("user","").put("password",""));
    }

    private synchronized JSONObject sources() throws Exception{
        JSONObject config=config();
        JSONArray sites=new JSONArray(),libraries=new JSONArray();
        JSONObject plugins=group(config,"plugins"),feeds=group(config,"opds");
        // One migration per vault, including existing installs. Respect later removals.
        if(!config.optBoolean("bundledV1")){
            bundledBook(plugins,"sf","sf-lightnovel","菠萝包轻小说","m.sfacg.com","1.0");
            bundledBook(plugins,"narou","narou","小説を読もう！· 日文原作","ncode.syosetu.com","1.0","yomou.syosetu.com");
            bundledBook(plugins,"cite","cite-preview","城邦讀書花園 · 小說試閱","www.cite.com.tw","1.0");
            bundledBook(plugins,"kakuyomu","kakuyomu","Kakuyomu · カクヨム","kakuyomu.jp","1.0.1-koto.1");
            bundledBook(plugins,"wanderinginn","wanderinginn","The Wandering Inn","wanderinginn.com","1.0.0");
            bundledOpds(feeds,"维基文库 · 英语","https://ws-export.wmcloud.org/opds/en/Ready_for_export.xml");
            bundledOpds(feeds,"textos.info · 西班牙语","https://www.textos.info/novedades.atom");
            bundledOpds(feeds,"The Anarchist Library · 英语","https://theanarchistlibrary.org/opds");
            vault.write(CONFIG,config.put("bundledV1",true).toString());
        }
        for(Iterator<String> keys=plugins.keys();keys.hasNext();){
            JSONObject row=plugins.getJSONObject(keys.next());
            sites.put(new JSONObject().put("id",row.getString("id")).put("name",row.getString("name"))
                    .put("host",row.getString("host")).put("fingerprint",row.optString("fingerprint")).put("version",row.optString("version")).put("login",row.optBoolean("login")));
        }
        for(Iterator<String> keys=feeds.keys();keys.hasNext();){
            String id=keys.next();
            libraries.put(new JSONObject().put("id",id).put("name",feeds.getJSONObject(id).getString("name")));
        }
        return new JSONObject().put("plugins",sites).put("opds",libraries).put("indexUrl",config.optString("index"));
    }

    private synchronized JSONObject remove(String type,String id) throws Exception{
        JSONObject config=config();
        Object previous=group(config,type).remove(id);
        if(previous==null)return sources();
        vault.write(CONFIG,config.toString());
        if(type.equals("plugins")&&previous instanceof JSONObject){
            script(id,((JSONObject)previous).getString("fingerprint")).delete();
            vault.write(sessionKey("cookies",id),"[]");
            vault.write(sessionKey("storage",id),"{}");
        }
        return sources();
    }

    private JSONObject index(String rawUrl) throws Exception{
        URL url=MusicSource.https(rawUrl.trim(),false);
        JSONObject result=publicGet(url,2*1024*1024,false);
        Object value=new JSONTokener(result.getString("text")).nextValue();
        JSONArray raw=value instanceof JSONArray?(JSONArray)value:
                value instanceof JSONObject?((JSONObject)value).optJSONArray("plugins"):null;
        if(raw==null)throw new IOException("未识别到 LNReader 插件索引。");
        JSONArray rows=new JSONArray();
        for(int i=0;i<raw.length()&&rows.length()<1200;i++){
            JSONObject row=raw.optJSONObject(i);
            if(row==null)continue;
            String name=limit(row.optString("name"),120),link=row.optString("url");
            if(name.isEmpty()||link.isEmpty())continue;
            try{
                URL script=MusicSource.https(new URL(url,link).toString(),true);
                rows.put(new JSONObject().put("name",name).put("url",script.toString())
                        .put("lang",limit(row.optString("lang",row.optString("language")),24)));
            }catch(IOException ignored){}
        }
        synchronized(this){
            JSONObject config=config().put("index",url.toString());
            vault.write(CONFIG,config.toString());
        }
        return new JSONObject().put("items",rows).put("url",url.toString());
    }

    private static byte[] downloadPlugin(String raw) throws Exception{
        URL url=MusicSource.https(raw,true);
        return android.util.Base64.decode(publicGet(url,SCRIPT_LIMIT,true).getString("bytesBase64"),android.util.Base64.NO_WRAP);
    }

    private static JSONObject publicGet(URL url,int limit,boolean binary) throws Exception{
        String host=hostname(url.getHost().toLowerCase(Locale.ROOT));
        JSONObject input=new JSONObject().put("url",url.toString()).put("responseType",binary?"bytes":"text");
        JSONObject result=PluginNetwork.novelRequest(input,Collections.singleton(host),null,limit);
        if(result.getInt("status")!=200)throw new IOException("插件索引或文件返回 HTTP "+result.getInt("status")+"。");
        return result;
    }

    private JSONObject browse(String action,JSONObject input) throws Exception{
        Source source=source(input.getString("id"));
        int page=Math.max(1,Math.min(500,input.optInt("page",1)));
        JSONObject args=new JSONObject().put("page",page).put("query",limit(input.optString("query").trim(),100));
        return new JSONObject().put("items",invoke(source,action,args));
    }

    private JSONObject detail(String sourceId,String path) throws Exception{
        Source source=source(sourceId);
        validatePath(path);
        String id="ln-"+UUID.nameUUIDFromBytes((source.id+"\n"+source.site+"\n"+path).getBytes(StandardCharsets.UTF_8));
        synchronized(lock(sourceId)){
            JSONObject response=(JSONObject)invoke(source,"detail",new JSONObject().put("path",path));
            JSONArray chapters=response.getJSONArray("chapters");
            if(chapters.length()==0)throw new IOException("没有找到章节。请确认书源是否需要登录。");
            JSONObject book=response.put("id",id).put("path",path).put("sourceId",source.id).put("site",source.site);
            try{
                JSONObject previous=readBook(id);
                book.put("chapters",mergeDirectory(previous.getJSONArray("chapters"),chapters));
            }catch(FileNotFoundException ignored){}
            write(bookFile(id),book,DETAIL_LIMIT);
            return publicBook(book);
        }
    }

    private static JSONArray mergeDirectory(JSONArray previous,JSONArray latest) throws Exception{
        Map<String,JSONObject> rows=new LinkedHashMap<>();
        for(int i=0;i<previous.length();i++){
            JSONObject row=previous.getJSONObject(i);
            rows.put(row.getString("path"),row);
        }
        for(int i=0;i<latest.length();i++){
            JSONObject row=latest.getJSONObject(i);
            String path=row.getString("path");
            if(rows.size()<5000||rows.containsKey(path))rows.put(path,row);
        }
        return new JSONArray(rows.values());
    }

    private JSONObject chapter(String id,int page) throws Exception{
        JSONObject book=requireBook(id),row=book.getJSONArray("chapters").optJSONObject(page);
        if(row==null)throw new IOException("章节编号无效。");
        String path=row.getString("path"),sourceId=book.getString("sourceId");
        AtomicFile file=chapterFile(id,path);
        synchronized(lock(sourceId)){
            try{return new JSONObject().put("html",readText(file,CHAPTER_LIMIT)).put("cached",true);}
            catch(FileNotFoundException ignored){}
            Source source=source(sourceId);
            if(!source.site.equals(book.getString("site")))throw new IOException("请重新安装这部作品原来的书源。");
            JSONObject result=(JSONObject)invoke(source,"chapter",new JSONObject().put("path",path));
            String html=result.getString("html");
            if(html.isEmpty())throw new IOException("书源没有返回章节正文。");
            byte[] bytes=html.getBytes(StandardCharsets.UTF_8);
            if(bytes.length>CHAPTER_LIMIT)throw new IOException("章节正文超过大小限制。");
            OnlineBooks.writeCache(file,bytes);
            return new JSONObject().put("html",html).put("cached",true);
        }
    }

    private JSONObject publicBook(JSONObject book) throws Exception{
        String id=book.getString("id");
        JSONArray rows=book.getJSONArray("chapters"),chapters=new JSONArray();
        for(int i=0;i<rows.length();i++){
            JSONObject row=rows.getJSONObject(i);
            chapters.put(new JSONObject().put("title",row.getString("title"))
                    .put("cached",chapterFile(id,row.getString("path")).getBaseFile().isFile()));
        }
        return new JSONObject().put("id",id).put("title",book.getString("title"))
                .put("author",book.optString("author")).put("summary",book.optString("summary"))
                .put("chapters",chapters).put("partial",book.optBoolean("partial"));
    }

    JSONObject loginTarget(String id) throws Exception{
        Source source=source(id);
        return new JSONObject().put("site",source.site).put("hosts",new JSONArray(source.hosts));
    }

    void takeBrowserCookies(String id,JSONObject values) throws Exception{
        synchronized(lock(id)){
            Source source=source(id);
            jar(source).importBrowser(values);
        }
    }

    private JSONObject login(JSONObject input) throws Exception{
        String id=input.getString("id"),op=input.getString("op");
        if(!Arrays.asList("begin","poll").contains(op))throw new IOException("扫码登录操作无效。");
        JSONObject args=new JSONObject().put("op",op).put("session",limit(input.optString("session"),512));
        JSONObject raw=(JSONObject)invoke(source(id),"login",args);
        String state=raw.optString("state");
        if(!Arrays.asList("pending","done","failed").contains(state))throw new IOException("插件未返回有效二维码。");
        JSONObject result=new JSONObject().put("state",state).put("id",id).put("epoch",input.optInt("epoch"))
                .put("pollMs",Math.max(1200,Math.min(10000,raw.optInt("pollMs",2000))))
                .put("session",limit(raw.optString("session",args.optString("session")),512));
        JSONObject qr=raw.optJSONObject("qr");
        if(qr!=null)result.put("qr",new JSONObject().put("content",limit(qr.optString("content"),1500))
                .put("imageBase64",limit(qr.optString("imageBase64"),220000)).put("scanned",qr.optBoolean("scanned")));
        return result;
    }

    private JSONObject addOpds(JSONObject input,boolean browseNow) throws Exception{
        URL address=MusicSource.https(input.getString("url").trim(),true);
        String user=limit(input.optString("user"),120),password=limit(input.optString("password"),512);
        if(user.indexOf(':')>=0)throw new IOException("用户名不能包含冒号。");
        String title=limit(input.optString("name").trim(),100);
        String id=opdsId(address.toString(),user);
        JSONObject profile=new JSONObject().put("url",address.toString()).put("user",user)
                .put("password",password).put("name",title.isEmpty()?address.getHost():title);
        JSONObject first=browseNow?opds.browse(profile,""):null;
        synchronized(this){
            JSONObject config=config(),systems=group(config,"opds");
            if(!systems.has(id)&&systems.length()>=12)throw new IOException("最多可连接 12 个 OPDS 书库。");
            systems.put(id,profile);
            vault.write(CONFIG,config.toString());
        }
        return sources().put("id",id).put("feed",first);
    }

    private Object invoke(Source source,String action,JSONObject args) throws Exception{
        synchronized(lock(source.id)){
            if(!active(source))throw new IOException("书源已更换，请重新打开。");
            byte[] bytes=MusicSource.bytes(script(source.id,source.hash).openRead(),SCRIPT_LIMIT);
            if(!MusicPluginPackage.hash(bytes).equals(source.hash))throw new IOException("书源文件已变化，请重新导入。");
            String key=sessionKey("storage",source.id),saved=vault.read(key);
            JSONObject storage=saved.isEmpty()?new JSONObject():new JSONObject(saved);
            JSONObject envelope=execute(new String(bytes,StandardCharsets.UTF_8),action,source,args,storage,jar(source));
            synchronized(this){
                if(!active(source))throw new IOException("书源授权已撤销。");
                JSONObject next=envelope.optJSONObject("storage");
                if(next!=null&&!next.toString().equals(storage.toString())){
                    String data=next.toString();
                    if(data.length()>64000)throw new IOException("书源存储空间已满。");
                    vault.write(key,data);
                }
            }
            return envelope.get("result");
        }
    }

    private JSONObject execute(String code,String action,Source source,JSONObject args,JSONObject storage,LnReaderCookieJar cookies) throws Exception{
        Set<String> hosts=source==null?Collections.emptySet():source.hosts;
        JSONObject call=new JSONObject().put("mode","lnreader").put("action",action).put("args",args)
                .put("code",code).put("site",source==null?"":source.site).put("storage",storage);
        Object raw=LxScriptRuntime.execute(context,call,hosts,request->{
            if(source==null||!active(source)||!"http".equals(request.optString("type")))
                throw new IOException("书源没有这项授权。");
            return PluginNetwork.novelRequest(request,hosts,cookies,2*1024*1024);
        });
        if(!(raw instanceof JSONObject))throw new IOException("书源返回格式不受支持。");
        return (JSONObject)raw;
    }

    private LnReaderCookieJar jar(Source source) throws Exception{
        String key=sessionKey("cookies",source.id),saved=vault.read(key);
        JSONArray rows=saved.isEmpty()?new JSONArray():new JSONArray(saved);
        return new LnReaderCookieJar(source.hosts,rows,cookies->{
            synchronized(this){
                if(active(source))vault.write(key,cookies.toString());
            }
        });
    }

    private Source source(String id) throws Exception {return new Source(configurationItem("plugins",id));}

    private synchronized boolean active(Source source) throws Exception{
        JSONObject row=group(config(),"plugins").optJSONObject(source.id);
        return row!=null&&source.hash.equals(row.optString("fingerprint"))
                &&new Source(row).hosts.equals(source.hosts);
    }

    private synchronized JSONObject configurationItem(String group,String id) throws Exception{
        JSONObject selected=group(config(),group).optJSONObject(id);
        if(selected==null)throw new IOException("该书源不可用。请检查或重新添加。");
        return selected;
    }

    private JSONObject config() throws Exception{
        String text=vault.read(CONFIG);
        return text.isEmpty()?new JSONObject():new JSONObject(text);
    }

    private static JSONObject group(JSONObject config,String name) throws Exception{
        JSONObject selected=config.optJSONObject(name);
        if(selected==null){selected=new JSONObject();config.put(name,selected);}
        return selected;
    }

    private AtomicFile script(String id,String hash) throws IOException{
        if(!validId(id)||!hash.matches("[a-f0-9]{64}"))throw new IOException("书源 ID 无效。");
        return new AtomicFile(new File(directory("scripts"),id+"-"+hash+".js"));
    }

    private AtomicFile bookFile(String id) throws IOException{
        if(!validBookId(id))throw new IOException("作品 ID 无效。");
        return new AtomicFile(new File(directory("books"),id+".json"));
    }

    private AtomicFile chapterFile(String id,String path) throws Exception{
        if(!validBookId(id))throw new IOException("作品 ID 无效。");
        validatePath(path);
        UUID hash=UUID.nameUUIDFromBytes(path.getBytes(StandardCharsets.UTF_8));
        return new AtomicFile(new File(directory("chapters/"+id),hash+".html"));
    }

    private File directory(String name) throws IOException{
        File path=new File(root,name);
        if(!path.isDirectory()&&!path.mkdirs()&&!path.isDirectory())throw new IOException("无法创建章节缓存目录。");
        return path;
    }

    private JSONObject requireBook(String id) throws Exception{
        try{return readBook(id);}
        catch(FileNotFoundException missing){throw new IOException("本机没有这部作品的目录。请从书源重新打开作品。");}
    }

    private JSONObject readBook(String id) throws Exception{
        return new JSONObject(readText(bookFile(id),DETAIL_LIMIT));
    }

    private static String readText(AtomicFile file,int limit) throws IOException{
        return new String(MusicSource.bytes(file.openRead(),limit),StandardCharsets.UTF_8);
    }

    private static void write(AtomicFile file,JSONObject data,int limit) throws Exception{
        byte[] bytes=data.toString().getBytes(StandardCharsets.UTF_8);
        if(bytes.length>limit)throw new IOException("目录超过大小限制。");
        OnlineBooks.writeCache(file,bytes);
    }

    private static String sessionKey(String type,String id){
        return "lnreader-"+type+"-"+UUID.nameUUIDFromBytes(id.getBytes(StandardCharsets.UTF_8));
    }

    private Object lock(String source){return sourceLocks.computeIfAbsent(source,id->new Object());}

    private static boolean validId(String id){return id!=null&&id.matches("[A-Za-z0-9][A-Za-z0-9_.-]{0,63}")&&!id.contains("..");}
    private static boolean validBookId(String id){return id!=null&&id.matches("ln-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}");}

    private static void validatePath(String path) throws IOException{
        if(path.isEmpty()||path.length()>512||path.matches("(?s).*[\\x00-\\x1f\\x7f].*"))throw new IOException("作品或章节路径无效。");
    }

    private static String hostname(String value) throws IOException{
        if(value.length()>253||!value.matches("(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z][a-z0-9-]{1,62}"))
            throw new IOException("请输入明确的 HTTPS 主机名。");
        return value;
    }

    private static String limit(String value,int max){return value.substring(0,Math.min(value.length(),max));}
}
