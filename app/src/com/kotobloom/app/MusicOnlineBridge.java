package com.kotobloom.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.provider.OpenableColumns;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

final class MusicOnlineBridge {
    private static final int PLAYLIST_LIMIT = 2 * 1024 * 1024;
    private final Context context;
    private final MusicCatalog catalog;
    private final MusicSource source;
    private final MusicMediaCache cache;
    private final MusicSourceSnapshot snapshots;
    private final LxMusic lx;
    private final MusicPluginActions plugins;
    private List<MusicCatalog.Song> pluginSearch=Collections.emptyList();
    private final Map<String, MusicPlaylistImport.Result> lxChoices = new LinkedHashMap<>();
    private List<MusicCatalog.Song> lxSearch = Collections.emptyList();
    private final SharedPreferences playlists;
    private final BiConsumer<String, JSONObject> send;
    private final Consumer<String> play;
    private final Consumer<String> rhinePlay;
    private final Runnable refreshCatalog;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService requests = Executors.newSingleThreadExecutor();
    private final ExecutorService attachments = Executors.newFixedThreadPool(2);
    private final ExecutorService downloads = Executors.newSingleThreadExecutor();
    private List<MusicCatalog.Song> search = Collections.emptyList();
    private MusicPlaylistImport.Result preview;
    private String previewId = "";
    private MusicCatalog.Song sirenChoice;
    private volatile Artwork currentCover;
    private volatile boolean caching;
    private boolean closed;

    MusicOnlineBridge(Context context, MusicCatalog catalog, BiConsumer<String, JSONObject> send,
                      Consumer<String> play, Consumer<String> rhinePlay, Runnable refreshCatalog) {
        this.context = context;
        this.catalog = catalog;
        this.send = send;
        this.play = play;
        this.rhinePlay = rhinePlay;
        this.refreshCatalog = refreshCatalog;
        source = new MusicSource(context);
        lx = new LxMusic(context);
        plugins = new MusicPluginActions(context);
        cache = new MusicMediaCache(context);
        snapshots = new MusicSourceSnapshot(context);
        playlists = context.getSharedPreferences("music-playlists", Context.MODE_PRIVATE);
    }

    boolean command(String action, String value, int at) {
        if (action == null) return false;
        int limit = action.equals("playlistSave") ? 80_000 : 4096;
        if (value == null || value.length() > limit) value = "";
        final String input = value;
        switch (action) {
            case "sirenCatalog": run("siren", () ->
                event("sirenCatalog", new JSONObject().put("items", SirenMusic.list()))); return true;
            case "sirenResolve": run("siren", () -> {
                MusicCatalog.Song song = SirenMusic.resolve(input);
                main.post(() -> {
                    if (closed) return;
                    sirenChoice = song;
                    JSONObject data = new JSONObject();
                    MusicCatalog.put(data, "cid", input);
                    MusicCatalog.put(data, "id", song.id);
                    event("sirenReady", data);
                });
            }); return true;
            case "sirenPlay":
                if (sirenChoice != null && sirenChoice.id.equals(input))
                    playSearch(input, Collections.singletonList(sirenChoice));
                return true;
            case "onlineStatus":
                run("settings", () -> {
                    event("settings",sourceSettings());
                });
                showPlaylists();
                cacheStatus();
                lxStatus();
                return true;
            case "onlineSetup": run("settings", () -> {
                MusicSource.Profile next = new MusicSource.Profile(new JSONObject(input));
                next.request("ping");
                source.save(next);
                event("configured",sourceSettings());
                cacheStatus();
            }); return true;
            case "onlineForget": run("settings", () -> {
                MusicSource.Profile old=source.profile();
                source.forget();
                if(old!=null)snapshots.forget(old);
                main.post(() -> { search = Collections.emptyList(); currentCover = null; });
                event("settings",sourceSettings());
                cacheStatus();
            }); return true;
            case "onlineSelect":run("settings",()->{
                source.select(input);
                main.post(()->{search=Collections.emptyList();currentCover=null;});
                event("settings",sourceSettings());
            });return true;
            case "onlineSnapshot":run("settings",()->{
                snapshots.refresh(source.require());
                event("snapshotReady",sourceSettings());
            });return true;
            case "pluginList": run("plugin",this::pluginList); return true;
            case "pluginPreset": run("plugin",()->event("pluginInspect",plugins.inspectPreset(input))); return true;
            case "pluginApprove": run("plugin",()->{plugins.approve(input);pluginList();}); return true;
            case "pluginDiscard": run("plugin",()->plugins.discard(input)); return true;
            case "pluginRemove": run("plugin",()->{plugins.store.remove(input);pluginList();}); return true;
            case "pluginBrowse": run("plugin",()->{
                List<MusicCatalog.Song> found=new ArrayList<>();
                JSONObject browse=plugins.browse(new JSONObject(input),found);
                main.post(()->{if(!closed)pluginSearch=found;});
                event("pluginResults",browse);
            }); return true;
            case "pluginPlay":playSearch(input,pluginSearch);return true;
            case "rhineSearch": aggregate(input); return true;
            case "rhineSearchPlay": playSearch(input,new ArrayList<>(combined.values()),true); return true;
            case "rhinePluginPlay": playSearch(input, pluginSearch, true); return true;
            case "pluginLogin": run("plugin",()->event("pluginLogin",plugins.account(new JSONObject(input)))); return true;
            case "pluginAccount": run("plugin",()->event("pluginAccount",plugins.account(new JSONObject(input)))); return true;
            case "pluginAttachLyric": run("plugin",()->{
                JSONObject request=new JSONObject(input);
                String track=request.getString("track");
                if(!MusicCatalog.validId(track)||catalogMap().get(track)==null)throw new IOException("没有选中可添加歌词的歌曲。");
                String lyrics=plugins.fetchLyrics(request);
                if(lyrics.isEmpty()||lyrics.length()>256000)throw new IOException("插件未返回可用歌词。");
                catalog.saveLyrics(track,lyrics);
                event("pluginLyricAttached",new JSONObject().put("id",track));
            }); return true;
            case "lxStatus": lxStatus(); return true;
            case "lxHosts": run("lx", () -> event("lxHostsSaved", lx.changeHosts(input))); return true;
            case "lxSelect": run("lx", () -> event("lxSettings", lx.select(input))); return true;
            case "lxForget": run("lx", () -> event("lxSettings", lx.remove())); return true;
            case "lxSearch": lxSearch(input); return true;
            case "lxPlay": playSearch(input, lxSearch); return true;
            case "rhineLxPlay": playSearch(input, lxSearch, true); return true;
            case "lxPickList":
                MusicPlaylistImport.Result choice = lxChoices.get(input);
                if (choice != null) {
                    lxChoices.clear();
                    try { offer(choice); }
                    catch (JSONException failure) { fail("preview", "无法读取洛雪歌单。"); }
                }
                return true;
            case "onlineSearch": run("search", () -> search(input)); return true;
            case "onlineLists": run("lists", this::remoteLists); return true;
            case "onlinePreview": run("preview", () -> remotePreview(input)); return true;
            case "playlistUrl": run("preview", () -> urlPreview(input)); return true;
            case "playlistCommit": commit(input); return true;
            case "playlistDelete": deleteList(input); return true;
            case "playlistSave": savePlaylist(input); return true;
            case "playlistPlay": playList(input); return true;
            case "onlinePlay": playSearch(input, search); return true;
            case "rhineOnlinePlay": playSearch(input, search, true); return true;
            case "onlineArt": if (MusicCatalog.validId(input)) attachments.execute(() -> artwork(input)); return true;
            case "musicCacheLimit": cache.setLimit(at); cacheStatus(); return true;
            case "musicCacheClear": cache.clear();cacheStatus(); return true;
            case "musicCacheTrack": cacheTrack(input); return true;
            default: return false;
        }
    }

    private interface Work { void run() throws Exception; }

    private void run(String scope, Work work) {
        requests.execute(() -> {
            try { work.run(); }
            catch (Exception failure) { report(scope, failure); }
        });
    }

    void inspectPlugin(Uri uri){
        run("plugin",()->event("pluginInspect",plugins.inspect(uri)));
    }

    private void pluginList() throws Exception{
        event("pluginList",new JSONObject().put("items",plugins.store.list()));
    }

    private void lxStatus() { run("lx", () -> event("lxSettings", lx.status())); }

    void importLxScripts(Set<Uri> scripts, String hosts) {
        run("lx", () -> {
            if (scripts.size() > 12) throw new IOException("每次最多导入 12 个洛雪音源。");
            int installed = 0;
            JSONArray failed = new JSONArray();
            for (Uri uri : scripts) {
                if (uri == null || !"content".equals(uri.getScheme())) continue;
                String name = displayName(uri, "洛雪自定义源");
                try {
                    if (!name.toLowerCase(Locale.ROOT).endsWith(".js")) throw new IOException("请选择洛雪的原始 .js 音源文件。");
                    byte[] bytes = MusicSource.bytes(context.getContentResolver().openInputStream(uri), LxMusic.SCRIPT_LIMIT);
                    lx.install(bytes, name, hosts);
                    installed++;
                } catch (Exception failure) {
                    if (scripts.size() == 1) throw failure;
                    failed.put(MusicSource.label(name));
                }
            }
            event("lxInstalled", lx.status().put("imported", installed).put("failed", failed));
        });
    }

    private void lxSearch(String query) {
        String needle = query.trim().toLowerCase(Locale.ROOT);
        lxSearch = new ArrayList<>();
        JSONArray rows = new JSONArray();
        for (MusicCatalog.Song song : catalog.list()) {
            if (!song.kind.equals("lx")) continue;
            if (!(song.title+" "+song.artist+" "+song.album).toLowerCase(Locale.ROOT).contains(needle)) continue;
            lxSearch.add(song);
            rows.put(song.json());
            if (rows.length() >= 200) break;
        }
        JSONObject result = new JSONObject();
        MusicCatalog.put(result, "items", rows);
        MusicCatalog.put(result, "query", query);
        event("lxSearch", result);
    }

    private JSONObject sourceSettings() throws Exception{
        MusicSource.Profile profile=source.profile();
        JSONObject settings=profile==null?new JSONObject():profile.publicInfo().put("snapshot",snapshots.status(profile));
        return settings.put("profiles",source.profiles());
    }

    // Each provider publishes independently. Playback resolves only an ID from this search.
    private final Map<String,MusicCatalog.Song> combined = new LinkedHashMap<>();
    private final ThreadPoolExecutor queries = new ThreadPoolExecutor(3,3,15,TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(64));
    private volatile long queryEpoch;
    private interface SearchTask { List<MusicCatalog.Song> get() throws Exception; }

    private void aggregate(String input){ aggregate(input,null); }

    void aggregate(String input, Consumer<JSONObject> nativeReply){
        try{
            JSONObject request=new JSONObject(input);
            String text=request.getString("query").trim();
            if(text.isEmpty()||text.length()>150)return;
            long epoch=request.getLong("epoch");
            queryEpoch=epoch;
            combined.clear();
            queries.getQueue().clear();
            List<SearchTask> tasks=new ArrayList<>();
            tasks.add(()->{
                List<MusicCatalog.Song> hits=new ArrayList<>();
                String needle=text.toLowerCase(Locale.ROOT);
                for(MusicCatalog.Song song:catalog.list()){
                    if(SirenMusic.owns(song)||song.kind.equals("local"))continue;
                    if((song.title+" "+song.artist+" "+song.album).toLowerCase(Locale.ROOT).contains(needle))hits.add(song);
                    if(hits.size()==200)break;
                }
                return hits;
            });
            queries.execute(()->{
                try{
                    for(MusicSource.Profile profile:source.searchProfiles())tasks.add(()->{
                        JSONObject results=profile.request("search3","query",text,"artistCount","0","albumCount","0",
                                "songCount","60").optJSONObject("searchResult3");
                        return songs(profile,results==null?null:results.optJSONArray("song")).list;
                    });
                }catch(Exception ignored){}
                try{
                    JSONArray list=plugins.store.list();
                    for(int i=0;i<list.length();i++){
                        JSONObject pack=list.getJSONObject(i);
                        JSONArray caps=pack.optJSONArray("capabilities");
                        if(caps==null||pack.optBoolean("unavailable"))continue;
                        for(int k=0;k<caps.length();k++)if("search".equals(caps.optString(k))){
                            String id=pack.getString("id");
                            tasks.add(()->{
                                List<MusicCatalog.Song> found=new ArrayList<>();
                                JSONObject args=new JSONObject().put("query",text).put("page",1).put("pageSize",40).put("type","song");
                                plugins.browse(new JSONObject().put("id",id).put("action","search").put("args",args),found);
                                return found;
                            });
                            break;
                        }
                    }
                }catch(Exception ignored){}
                java.util.concurrent.atomic.AtomicInteger pending=new java.util.concurrent.atomic.AtomicInteger(tasks.size());
                for(SearchTask task:tasks){
                    if(closed||queryEpoch!=epoch)return;
                    Runnable run=()->{
                        if(closed||queryEpoch!=epoch)return;
                        List<MusicCatalog.Song> hits=null;
                        try{hits=task.get();}catch(Exception ignored){}
                        publishHits(epoch,hits,pending,nativeReply);
                    };
                    try{queries.execute(run);}catch(RejectedExecutionException full){publishHits(epoch,null,pending,nativeReply);}
                }
            });
        }catch(JSONException ignored){}
    }

    private void publishHits(long epoch,List<MusicCatalog.Song> hits,java.util.concurrent.atomic.AtomicInteger pending, Consumer<JSONObject> nativeReply){
        main.post(()->{
            if(closed||queryEpoch!=epoch)return;
            JSONArray rows=new JSONArray();
            if(hits!=null)for(MusicCatalog.Song song:hits){
                if(combined.putIfAbsent(song.id,song)==null)rows.put(song.json());
            }
            JSONObject data=new JSONObject();
            MusicCatalog.put(data,"epoch",epoch);
            MusicCatalog.put(data,"items",rows);
            MusicCatalog.put(data,"failed",hits==null);
            MusicCatalog.put(data,"remaining",pending.decrementAndGet());
            if(nativeReply==null)event("rhineResults",data);
            else nativeReply.accept(data);
        });
    }

    private void search(String query) throws Exception {
        MusicSource.Profile profile = source.require();
        String text = query.trim();
        if (text.isEmpty() || text.length() > 150) throw new IOException("请输入 1–150 个字符搜索。");
        List<MusicCatalog.Song> saved=snapshots.find(profile,text);
        final List<MusicCatalog.Song> found;
        if(saved!=null)found=saved;
        else {
            JSONObject results=profile.request("search3","query",text,"artistCount","0","albumCount","0",
                    "songCount","60").optJSONObject("searchResult3");
            found=songs(profile,results==null?null:results.optJSONArray("song")).list;
        }
        JSONArray rows = new JSONArray();
        for (MusicCatalog.Song song : found) rows.put(song.json());
        main.post(() -> { if (!closed) search = found; });
        event("search", new JSONObject().put("items", rows).put("query", text));
    }

    private void remoteLists() throws Exception {
        JSONObject response = source.require().request("getPlaylists").optJSONObject("playlists");
        JSONArray entries = response == null ? null : response.optJSONArray("playlist");
        JSONArray rows = new JSONArray();
        if (entries != null) for (int i = 0; i < entries.length() && rows.length() < 200; i++) {
            JSONObject item = entries.optJSONObject(i);
            if (item == null) continue;
            String id = item.optString("id");
            if (!id.isEmpty() && id.length() <= 256) rows.put(new JSONObject().put("id", id)
                    .put("name", MusicSource.label(item.optString("name"))).put("count", item.optInt("songCount")));
        }
        event("lists", new JSONObject().put("items", rows));
    }

    private void remotePreview(String input) throws Exception {
        MusicSource.Profile profile = source.require();
        String id = input.trim();
        if (id.contains("://")) {
            URL address = MusicSource.https(id.split("#", 2)[0], true);
            URL account = new URL(profile.base);
            if (!address.getAuthority().equalsIgnoreCase(account.getAuthority())) throw new IOException("歌单地址须来自已配置的服务器。");
            java.util.regex.Matcher match = java.util.regex.Pattern.compile("(?:^|/)playlist(?:s)?/([^/?#]+)").matcher(id);
            if (!match.find()) throw new IOException("请输入 Navidrome 歌单 ID 或歌单页面地址。");
            id = Uri.decode(match.group(1));
        }
        if (id.isEmpty() || id.length() > 256) throw new IOException("请输入有效的歌单 ID。");
        JSONObject row = profile.request("getPlaylist", "id", id).getJSONObject("playlist");
        MusicPlaylistImport.Result result = new MusicPlaylistImport.Result(row.optString("name"));
        Songs found = songs(profile, row.optJSONArray("entry"));
        for (MusicCatalog.Song song : found.list) result.add(song);
        result.skipped = found.skipped;
        offer(result);
    }

    private Songs songs(MusicSource.Profile profile, JSONArray rows) throws IOException {
        Songs result = new Songs();
        if (rows == null) return result;
        if (rows.length() > MusicCatalog.MAX_SONGS) throw new IOException("歌单最多支持 2,000 首。");
        for (int i = 0; i < rows.length(); i++) {
            JSONObject item = rows.optJSONObject(i);
            MusicCatalog.Song song = item == null ? null : profile.track(item);
            if (song != null) result.list.add(song); else result.skipped++;
        }
        return result;
    }

    private void urlPreview(String raw) throws Exception {
        URL url = MusicSource.https(raw.trim(), true);
        parse(MusicSource.readText(url, PLAYLIST_LIMIT), MusicPlaylistImport.basename(url.getPath()), url);
    }

    void importFile(Uri uri) {
        run("preview", () -> {
            String name = displayName(uri, "导入的歌单");
            byte[] bytes = MusicSource.bytes(context.getContentResolver().openInputStream(uri), PLAYLIST_LIMIT);
            String text = MusicPlaylistImport.decodeFile(bytes, PLAYLIST_LIMIT);
            if (text.startsWith("{")) {
                List<MusicPlaylistImport.Result> lists = MusicPlaylistImport.lxPlaylists(new JSONObject(text));
                if (!lists.isEmpty()) {
                    if (lists.size() == 1) offer(lists.get(0)); else offerLxLists(lists);
                    return;
                }
            }
            parse(text, name, null);
        });
    }

    private String displayName(Uri uri, String fallback) {
        try (Cursor row = context.getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (row != null && row.moveToFirst() && !row.isNull(0)) return row.getString(0);
        } catch (RuntimeException ignored) { }
        return fallback;
    }

    private void offerLxLists(List<MusicPlaylistImport.Result> lists) throws JSONException {
        Map<String, MusicPlaylistImport.Result> choices = new LinkedHashMap<>();
        JSONArray rows = new JSONArray();
        for (MusicPlaylistImport.Result list : lists) {
            String id = UUID.randomUUID().toString();
            choices.put(id, list);
            rows.put(new JSONObject().put("id",id).put("name",list.name)
                    .put("count",list.songs.size()).put("skipped",list.skipped));
        }
        main.post(() -> { lxChoices.clear(); lxChoices.putAll(choices); preview = null; });
        event("lxListChoices",new JSONObject().put("items",rows));
    }

    private void parse(String text, String name, URL base) throws Exception {
        offer(MusicPlaylistImport.parse(context, text, name, base, source.profile(), catalog.list()));
    }

    private void offer(MusicPlaylistImport.Result result) throws JSONException {
        String id = UUID.randomUUID().toString();
        main.post(() -> { if (!closed) { lxChoices.clear(); previewId = id; preview = result; } });
        event("preview", new JSONObject().put("id", id).put("name", result.name)
                .put("count", result.songs.size()).put("skipped", result.skipped));
    }

    private JSONArray storedLists() {
        try { return new JSONArray(playlists.getString("lists", "[]")); }
        catch (JSONException ignored) { return new JSONArray(); }
    }

    private void commit(String ticket) {
        if (preview == null || !previewId.equals(ticket)) return;
        MusicPlaylistImport.Result result = preview;
        preview = null;
        if (result.songs.isEmpty()) return;
        JSONArray saved = storedLists();
        if (saved.length() >= 80) { fail("preview", "练习歌单已达 80 张，请删除不用的歌单。"); return; }
        try {
            Map<String, MusicCatalog.Song> all = catalogMap();
            int added = 0;
            for (String id : result.songs.keySet()) if (!all.containsKey(id)) added++;
            if (all.size() + added > MusicCatalog.MAX_SONGS) { fail("preview", "曲库容量不足，无法完整导入这张歌单。"); return; }
            JSONArray ids = new JSONArray();
            for (MusicCatalog.Song song : result.songs.values()) {
                MusicCatalog.Song old = all.putIfAbsent(song.id, song);
                if (old != null && old.kind.equals("lx") && old.art.isEmpty()) old.art = song.art;
                ids.put(song.id);
            }
            for (int i = 0; i < saved.length(); i++) {
                JSONObject previous = saved.optJSONObject(i);
                if (previous != null && result.name.equals(previous.optString("name")) &&
                        ids.toString().equals(previous.optString("tracks"))) {
                    catalog.save(new ArrayList<>(all.values()));
                    refreshCatalog.run();
                    event("imported", new JSONObject().put("id", previous.getString("id"))
                            .put("name", result.name).put("count", ids.length()));
                    return;
                }
            }
            String id = UUID.randomUUID().toString();
            JSONObject row = new JSONObject().put("id", id).put("name", result.name).put("tracks", ids);
            saved.put(row);
            catalog.save(new ArrayList<>(all.values()));
            playlists.edit().putString("lists", saved.toString()).apply();
            refreshCatalog.run();
            showPlaylists();
            event("imported", new JSONObject().put("id", id).put("name", result.name).put("count", ids.length()));
        } catch (JSONException failure) { fail("preview", "歌单保存失败。"); }
    }

    private void showPlaylists() {
        JSONObject data = new JSONObject();
        MusicCatalog.put(data, "items", storedLists());
        event("playlists", data);
    }

    private void savePlaylist(String input) {
        try {
            JSONObject request = new JSONObject(input);
            String name = request.getString("name").trim();
            if (name.isEmpty() || name.length() > 100) { fail("playlist", "请输入歌单名称。"); return; }
            String id = request.optString("id");
            JSONArray rows = storedLists(), requested = request.getJSONArray("tracks");
            Map<String, MusicCatalog.Song> songs = catalogMap();
            Set<String> ids = new LinkedHashSet<>();
            for (int i = 0; i < requested.length() && i < MusicCatalog.MAX_SONGS; i++) {
                String track = requested.optString(i);
                if (songs.containsKey(track)) ids.add(track);
            }
            if (ids.isEmpty()) { fail("playlist", "请至少选择一首曲目。"); return; }
            int index = rows.length();
            if (id.isEmpty()) {
                if (index >= 80) { fail("playlist", "歌单已达 80 张。"); return; }
                id = UUID.randomUUID().toString();
            } else {
                for (int i = 0; i < rows.length(); i++) {
                    if (id.equals(rows.getJSONObject(i).optString("id"))) { index = i; break; }
                }
                if (index == rows.length()) return;
            }
            rows.put(index, new JSONObject().put("id", id).put("name", name).put("tracks", new JSONArray(ids)));
            playlists.edit().putString("lists", rows.toString()).apply();
            showPlaylists();
        } catch (JSONException failure) { fail("playlist", "歌单保存失败。"); }
    }

    private void deleteList(String id) {
        JSONArray rows = storedLists(), kept = new JSONArray();
        for (int i = 0; i < rows.length(); i++) {
            JSONObject row = rows.optJSONObject(i);
            if (row != null && !id.equals(row.optString("id"))) kept.put(row);
        }
        playlists.edit().putString("lists", kept.toString()).apply();
        showPlaylists();
    }

    private void playList(String input) {
        try {
            JSONObject request = new JSONObject(input);
            String id = request.optString("list");
            String selected = request.optString("selected");
            JSONArray lists = storedLists();
            for (int i = 0; i < lists.length(); i++) {
                JSONObject row = lists.getJSONObject(i);
                if (!id.equals(row.optString("id"))) continue;
                JSONArray order = row.getJSONArray("tracks");
                play.accept(new JSONObject().put("tracks", order).put("selected", selected).toString());
                return;
            }
        } catch (JSONException ignored) { }
    }

    private void playSearch(String id, List<MusicCatalog.Song> results) {
        playSearch(id, results, false);
    }

    private void playSearch(String id, List<MusicCatalog.Song> results, boolean inRhine) {
        MusicCatalog.Song target = null;
        for (MusicCatalog.Song song : results) if (song.id.equals(id)) { target = song; break; }
        if (target == null) return;
        Map<String, MusicCatalog.Song> all = catalogMap();
        if (!all.containsKey(id)) {
            if (all.size() >= MusicCatalog.MAX_SONGS) {
                fail("search", "曲库已满，请先移除不用的曲目。");
                return;
            }
            all.put(id, target);
            catalog.save(new ArrayList<>(all.values()));
            refreshCatalog.run();
        }
        if (inRhine) {
            rhinePlay.accept(id);
            return;
        }
        JSONObject args = new JSONObject();
        MusicCatalog.put(args, "tracks", new JSONArray().put(id));
        MusicCatalog.put(args, "selected", id);
        play.accept(args.toString());
    }

    private Map<String, MusicCatalog.Song> catalogMap() {
        Map<String, MusicCatalog.Song> map = new LinkedHashMap<>();
        for (MusicCatalog.Song song : catalog.list()) map.put(song.id, song);
        return map;
    }

    void lyrics(String id, Consumer<String> response) {
        attachments.execute(() -> {
            try {
                String attached = catalog.lyrics(id);
                if (!attached.isEmpty()) { response.accept(attached); return; }
                MusicCatalog.Song song = catalogMap().get(id);
                if (song != null && SirenMusic.owns(song)) {
                    response.accept(SirenMusic.lyrics(song));
                    return;
                }
                if(song!=null&&song.kind.equals("plugin")){
                    response.accept(plugins.lyrics(song));
                    return;
                }
                if (song == null || !song.kind.equals("lx") && !song.kind.equals("navidrome")) {
                    response.accept("");
                    return;
                }
                String text = onlineLyrics(song);
                attached = catalog.lyrics(id);
                response.accept(attached.isEmpty() ? text : attached);
            } catch (Exception failure) { response.accept(""); }
        });
    }

    private String onlineLyrics(MusicCatalog.Song song) throws Exception {
        boolean isLx = song.kind.equals("lx");
        try {
            String text = isLx ? LxPlatformLyrics.lookup(song) : source.lyrics(song);
            if (MusicSource.hasSyncedLyrics(text)) return text;
        } catch (Exception ignored) { }
        if (!isLx || Thread.currentThread().isInterrupted()) return "";
        if (lx.installed()) {
            try {
                String text = lx.lyrics(song);
                if (MusicSource.hasSyncedLyrics(text)) return text;
            } catch (Exception ignored) { }
        }
        try {
            String text = MusicSource.lrclibLyrics(song);
            if (!text.isEmpty()) return text;
        } catch (IOException | JSONException ignored) { }
        return Thread.currentThread().isInterrupted() ? "" : lx.alternateLyrics(song);
    }

    private void artwork(String id) {
        try {
            MusicCatalog.Song song = catalogMap().get(id);
            if (song == null) return;
            boolean isLx = song.kind.equals("lx");
            if (!isLx && !SirenMusic.owns(song)) {
                if (!song.kind.equals("navidrome") || song.art.isEmpty()) return;
                source.forSong(song);
            }
            byte[] bytes;
            try { bytes = MusicSource.bytes(cache.open(id, "cover"), 1024 * 1024); }
            catch (IOException missing) {
                java.net.URL url = SirenMusic.owns(song) ? MusicSource.https(song.art, true)
                        : isLx ? (song.art.isEmpty() ? lx.artwork(song) : MusicSource.https(song.art, true))
                        : source.artwork(song);
                if (url == null) return;
                HttpsURLConnection connection = MusicSource.connect(url);
                try {
                    if (connection.getResponseCode() != 200 || connection.getContentType() == null
                            || !connection.getContentType().startsWith("image/")) return;
                    bytes = MusicSource.bytes(connection.getInputStream(), 1024 * 1024);
                } finally { connection.disconnect(); }
                cache.put(id, "cover", bytes);
                cacheStatus();
            }
            currentCover = new Artwork(id, bytes);
            event("art", new JSONObject().put("id", id));
        } catch (Exception ignored) { }
    }

    InputStream rhineCover(String id) throws IOException {
        try { return openCover(id); }
        catch (FileNotFoundException missing) {
            artwork(id);
            return openCover(id);
        }
    }

    InputStream openCover(String id) throws IOException {
        Artwork art = currentCover;
        if (art != null && art.id.equals(id)) return new ByteArrayInputStream(art.bytes);
        return cache.open(id, "cover");
    }

    private void cacheTrack(String id) {
        MusicCatalog.Song song = catalogMap().get(id);
        if (song == null || song.kind.equals("local") || caching) return;
        if (cache.limit() == 0) { fail("cache", "音乐缓存已关闭，请先设置上限。"); return; }
        caching = true;
        cacheStatus();
        downloads.execute(() -> {
            try {
                if (!(song.kind.equals("plugin")?cache.cachePlugin(id,MusicPluginTracks.resolve(context,song)):cache.cacheAudio(id,source.audio(song)))) throw new IOException("音频未存入缓存，请检查缓存上限或重试。");
                event("cached", new JSONObject().put("id", id));
            } catch (Exception failure) { report("cache", failure); }
            finally { main.post(() -> { caching = false; cacheStatus(); }); }
        });
    }

    private void cacheStatus() {
        JSONObject data = new JSONObject();
        MusicCatalog.put(data, "used", cache.size());
        MusicCatalog.put(data, "limit", cache.limit());
        MusicCatalog.put(data, "busy", caching);
        event("cache", data);
    }

    private void report(String scope, Exception failure) {
        String message = failure.getClass() == IOException.class ? failure.getMessage() : null;
        fail(scope, message == null ? "在线音源读取失败，请检查 HTTPS 连接、账号或文件格式。" : message);
    }

    private void fail(String scope, String message) {
        JSONObject data = new JSONObject();
        MusicCatalog.put(data, "scope", scope);
        MusicCatalog.put(data, "message", message);
        event("error", data);
    }

    private void event(String type, JSONObject data) {
        MusicCatalog.put(data, "type", type);
        send.accept("musicOnline", data);
    }

    void close() {
        closed = true;
        queries.shutdownNow();
        requests.shutdownNow();
        attachments.shutdownNow();
        downloads.shutdownNow();
    }

    private static final class Songs {
        final List<MusicCatalog.Song> list = new ArrayList<>();
        int skipped;
    }
    private static final class Artwork {
        final String id;
        final byte[] bytes;
        Artwork(String id, byte[] bytes) { this.id = id; this.bytes = bytes; }
    }
}
