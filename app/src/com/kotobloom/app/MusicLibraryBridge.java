package com.kotobloom.app;

import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.os.IBinder;
import android.os.Handler;
import android.os.Looper;
import java.io.IOException;
import java.util.*;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import java.util.function.BiConsumer;
import org.json.*;

final class MusicLibraryBridge {
    static final int PICK_AUDIO = 31, PICK_LYRICS = 32, PICK_PLAYLIST = 33, PICK_LX_SCRIPT = 34, PICK_PLUGIN = 42;
    private final Activity activity;
    private final Context context;
    private final MusicCatalog catalog;
    private final MusicOnlineBridge online;
    private final BiConsumer<String, JSONObject> events;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService files = Executors.newSingleThreadExecutor();
    private final List<Runnable> waiting = new ArrayList<>();
    private MusicPlaybackService.Connection player;
    private MusicPlaybackService.RoomObserver roomObserver;
    private Runnable roomPending;
    private volatile MusicCatalog.Song roomSong;
    private volatile byte[] roomCover;
    private String roomLines="";
    private boolean bound, visible, closed, importing;
    private String lyricTarget, lxHosts;

    MusicLibraryBridge(Activity activity, BiConsumer<String, JSONObject> events, java.util.function.Consumer<String> rhinePlay) {
        this.activity = activity;
        context = activity.getApplicationContext();
        catalog = new MusicCatalog(context);
        this.events = events;
        online = new MusicOnlineBridge(context, catalog, this::emit,
                order -> command("playOrdered", order, 0), rhinePlay, this::sendCatalog);
        files.execute(catalog::removeLegacyBatchLyrics);
    }

    private final ServiceConnection connection = new ServiceConnection() {
        @Override public void onServiceConnected(ComponentName name, IBinder binder) {
            player = (MusicPlaybackService.Connection)binder;
            player.attach(value -> emit("musicPlayback", value));
            player.observe(visible);
            player.observeRoom(roomObserver);
            if(roomPending!=null){roomPending.run();roomPending=null;}
            for (Runnable action : waiting) action.run();
            waiting.clear();
        }
        @Override public void onServiceDisconnected(ComponentName name) { player = null; }
    };

    void visibility(boolean visible) {
        this.visible = visible;
        if (player != null) player.observe(visible);
    }

    void command(String action, String value, int position) {
        if (action == null || online.command(action, value, position)) return;
        switch (action) {
            case "playlistFile": pick(PICK_PLAYLIST); return;
            case "pluginPick": pick(PICK_PLUGIN); return;
            case "lxScriptFile":
                if (value != null && value.length() <= 4096) { lxHosts = value; pick(PICK_LX_SCRIPT); }
                return;
            case "catalog": sendCatalog(); return;
            case "import": pick(PICK_AUDIO); return;
            case "attach":
                if (find(value) != null) { lyricTarget = value; pick(PICK_LYRICS); }
                return;
            case "lyrics": sendLyrics(value); return;
            case "favorite": favorite(value); return;
            case "remove": remove(value); return;
            case "pause":
                if (player == null) return;
                break;
            case "play": case "playFavorite": case "select": case "queueAdd": case "queueNext": case "queueMove": case "queueRemove":
                if (!MusicCatalog.validId(value)) return;
                break;
            case "playOrdered":
                if (value == null || value.length() > 80_000) return;
                break;
            case "shuffle": case "sleep": case "queueClear": case "rate": case "loopA": case "loopB": case "loopClear":
            case "toggle": case "previous": case "next": case "seek": case "repeat": case "snapshot": break;
            default: return;
        }
        if (!bound) {
            bound = activity.bindService(service(), connection, Context.BIND_AUTO_CREATE);
            if (!bound) { notice("无法连接音乐播放器。"); return; }
        }
        Runnable send = () -> {
            if (action.equals("play") || action.equals("playFavorite")
                    || action.equals("select") || action.equals("toggle") || action.equals("playOrdered")) {
                try { activity.startService(service()); }
                catch (RuntimeException failure) { notice("请回到音乐栏后再启动播放。"); return; }
            }
            player.command(action, value, position);
        };
        if (player != null) send.run();
        else if (waiting.size() < 12) waiting.add(send);
    }

    void observeRoom(MusicPlaybackService.RoomObserver next){
        roomObserver=next;
        if(player!=null)player.observeRoom(next);
        else if(next!=null)command("snapshot","",0);
    }

    java.io.InputStream rhineCover(String id) throws IOException {
        return online.rhineCover(id);
    }

    void searchRecords(String request,java.util.function.Consumer<JSONObject> reply){
        online.aggregate(request,reply);
    }

    void roomLyrics(String id,java.util.function.Consumer<String> callback){online.lyrics(id,callback);}

    void followRoom(MusicCatalog.Song song,PluginMediaSource.Opener opener,int at,boolean play,float rate){
        boolean changed=roomSong==null||!roomSong.id.equals(song.id);
        if(changed){
            roomCover=null;roomLines="";roomSong=song;
            sendCatalog();
            try {activity.startService(service());}
            catch(RuntimeException failure){notice("请在唱片室打开应用后加入房间。");}
        }
        Runnable follow=()->player.followRoom(song,opener,at,play,rate);
        if(player!=null)follow.run();
        else{
            roomPending=follow;
            command("snapshot","",0);
        }
    }

    void clearRoomGuest(){
        roomPending=null;
        if(roomSong==null)return;
        roomSong=null;roomCover=null;roomLines="";
        if(player!=null)player.leaveRoom();
        sendCatalog();
    }

    void roomAssets(String id,byte[] cover,String lyrics){
        if(roomSong==null||!roomSong.id.equals(id))return;
        if(lyrics!=null){roomLines=lyrics;emitLyrics(id,lyrics);}
        if(cover!=null){
            roomCover=cover;
            JSONObject data=new JSONObject();
            MusicCatalog.put(data,"id",id);
            emit("lanArt",data);
        }
    }

    java.io.InputStream openCover(String id) throws IOException {
        MusicCatalog.Song shared=roomSong;
        byte[] bytes=roomCover;
        if(shared!=null&&shared.id.equals(id)&&bytes!=null)return new java.io.ByteArrayInputStream(bytes);
        try { return catalog.openCover(id); }
        catch (IOException missing) { return online.openCover(id); }
    }

    private Intent service() { return new Intent(context, MusicPlaybackService.class); }

    private void pick(int request) {
        if (importing) { notice("正在读取上次选中的文件。"); return; }
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
                .setType(request == PICK_AUDIO ? "audio/*" : "*/*");
        if (request == PICK_AUDIO || request == PICK_LX_SCRIPT) intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        try { activity.startActivityForResult(intent, request); }
        catch (RuntimeException failure) { notice("无法打开系统文件选择器。"); }
    }

    boolean picked(int request, int result, Intent data) {
        if (request != PICK_AUDIO && request != PICK_LYRICS && request != PICK_PLAYLIST && request != PICK_LX_SCRIPT && request != PICK_PLUGIN) return false;
        if (closed || result != Activity.RESULT_OK || data == null) return true;
        if (request == PICK_PLUGIN) {
            Uri uri=data.getData();
            if(uri!=null&&"content".equals(uri.getScheme()))online.inspectPlugin(uri);
            return true;
        }
        if (request == PICK_LX_SCRIPT) {
            LinkedHashSet<Uri> scripts = new LinkedHashSet<>();
            ClipData clip = data.getClipData();
            if (clip != null) for (int i = 0; i < clip.getItemCount(); i++) scripts.add(clip.getItemAt(i).getUri());
            if (data.getData() != null) scripts.add(data.getData());
            if (lxHosts != null && !scripts.isEmpty()) online.importLxScripts(scripts, lxHosts);
            lxHosts = null;
            return true;
        }
        if (request == PICK_PLAYLIST) {
            Uri uri = data.getData();
            if (uri != null && "content".equals(uri.getScheme())) online.importFile(uri);
            return true;
        }
        if (request == PICK_LYRICS) {
            String id = lyricTarget;
            lyricTarget = null;
            Uri uri = data.getData();
            if (uri != null && "content".equals(uri.getScheme()) && find(id) != null) {
                importing = true;
                files.execute(() -> importLyrics(id, uri));
            }
            return true;
        }
        LinkedHashSet<Uri> chosen = new LinkedHashSet<>();
        ClipData clip = data.getClipData();
        if (clip != null) for (int i = 0; i < clip.getItemCount(); i++) chosen.add(clip.getItemAt(i).getUri());
        if (data.getData() != null) chosen.add(data.getData());
        if (chosen.isEmpty()) return true;
        List<MusicCatalog.Song> current = catalog.list();
        Set<Uri> known = new HashSet<>();
        for (MusicCatalog.Song song : current) known.add(song.uri);
        int remaining = MusicCatalog.MAX_SONGS - current.size();
        if (remaining <= 0) { notice("本地歌曲已达到 2,000 首。"); return true; }
        List<Uri> allowed = new ArrayList<>();
        for (Uri uri : chosen) {
            if (allowed.size() >= remaining) break;
            if (uri == null || !"content".equals(uri.getScheme()) || known.contains(uri)) continue;
            try {
                context.getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                allowed.add(uri);
            } catch (RuntimeException ignored) { }
        }
        if (allowed.isEmpty()) { notice("所选歌曲已在曲库里，或文件授权不可用。"); return true; }
        importing = true;
        notice("正在导入歌曲…");
        files.execute(() -> {
            List<MusicCatalog.Song> additions = new ArrayList<>();
            for (Uri uri : allowed) additions.add(catalog.inspect(uri));
            main.post(() -> {
                List<MusicCatalog.Song> updated = catalog.list();
                updated.addAll(additions);
                catalog.save(updated);
                importing = false;
                sendCatalog();
                notice("已导入 " + additions.size() + " 首歌曲。");
            });
        });
        return true;
    }

    private MusicCatalog.Song find(String id) {
        if (!MusicCatalog.validId(id)) return null;
        for (MusicCatalog.Song song : catalog.list()) if (id.equals(song.id)) return song;
        return null;
    }

    private void favorite(String id) {
        List<MusicCatalog.Song> songs = catalog.list();
        for (MusicCatalog.Song song : songs) {
            if (!song.id.equals(id)) continue;
            song.favorite = !song.favorite;
            catalog.save(songs);
            sendCatalog();
            return;
        }
    }

    private void remove(String id) {
        if (!MusicCatalog.validId(id)) return;
        List<MusicCatalog.Song> songs = catalog.list();
        MusicCatalog.Song target = null;
        for (MusicCatalog.Song song : songs) if (song.id.equals(id)) { target = song; break; }
        if (target == null) return;
        songs.remove(target);
        catalog.save(songs);
        if (player != null) player.command("remove", id, 0);
        else if (bound) waiting.add(() -> player.command("remove", id, 0));
        String uri = target.uri.toString();
        if (target.kind.equals("local") &&
                !context.getSharedPreferences("personal-listening-files", Context.MODE_PRIVATE).getAll().containsValue(uri)) {
            try { context.getContentResolver().releasePersistableUriPermission(target.uri, Intent.FLAG_GRANT_READ_URI_PERMISSION); }
            catch (RuntimeException ignored) { }
        }
        files.execute(() -> catalog.discardAssets(id));
        sendCatalog();
        notice("歌曲已移出曲库。");
    }

    private void importLyrics(String id, Uri uri) {
        try {
            String text = MusicCatalog.readLyrics(context.getContentResolver().openInputStream(uri));
            if (!MusicSource.hasSyncedLyrics(text)) throw new IOException("没有识别到 LRC、TTML 或逐字歌词时间戳。");
            catalog.saveLyrics(id, text);
            emitLyrics(id, text);
            notice("歌词已添加。");
        } catch (IOException | RuntimeException failure) {
            notice(failure instanceof IOException && failure.getMessage() != null
                    ? failure.getMessage() : "无法读取歌词文件。");
        } finally {
            main.post(() -> importing = false);
        }
    }

    private void sendLyrics(String id) {
        if (!MusicCatalog.validId(id)) return;
        if(roomSong!=null&&id.equals(roomSong.id)){emitLyrics(id,roomLines);return;}
        online.lyrics(id, text -> emitLyrics(id, text));
    }

    private void emitLyrics(String id, String text) {
        JSONObject data = new JSONObject();
        MusicCatalog.put(data, "id", id);
        MusicCatalog.put(data, "text", text);
        emit("musicLyrics", data);
    }

    private void sendCatalog() {
        JSONObject data = new JSONObject();
        JSONArray list = new JSONArray();
        if(roomSong!=null)list.put(roomSong.json());
        for (MusicCatalog.Song song : catalog.list()) list.put(song.json());
        MusicCatalog.put(data, "songs", list);
        emit("musicCatalog", data);
    }

    private void emit(String name, JSONObject data) {
        main.post(() -> { if (!closed) events.accept(name, data); });
    }

    private void notice(String text) {
        JSONObject data = new JSONObject();
        MusicCatalog.put(data, "text", text);
        emit("musicNotice", data);
    }

    void close() {
        closed = true;
        waiting.clear();
        online.close();
        if (player != null) {
            player.observe(false);
            player.observeRoom(null);
            player.attach(null);
        }
        if (bound) activity.unbindService(connection);
        files.shutdown();
    }
}
