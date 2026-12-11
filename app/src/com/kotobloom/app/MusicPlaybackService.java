package com.kotobloom.app;

import android.app.*;
import android.content.*;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.*;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.*;
import java.io.InputStream;
import java.util.*;
import java.util.function.Consumer;
import org.json.*;

/** One Android-owned queue and timebase for the activity and system media controls. */
public final class MusicPlaybackService extends Service {
    private static final String CHANNEL = "kotobloom-music";
    private static final int NOTIFICATION = 74;
    private final Binder binder = new Connection();
    private final List<MusicCatalog.Song> queue = new ArrayList<>();
    private final List<MusicCatalog.Song> orderedQueue = new ArrayList<>();
    private final Deque<String> recentlyPlayed = new ArrayDeque<>();
    private HandlerThread thread;
    private Handler worker;
    private MusicCatalog catalog;
    private final java.util.concurrent.ExecutorService sourceResolver = java.util.concurrent.Executors.newSingleThreadExecutor();
    private java.util.concurrent.Future<?> pendingResolution;
    private MusicSource source;
    private MusicMediaCache mediaCache;
    private MediaSession session;
    private AudioManager audio;
    private AudioFocusRequest focus;
    private MediaPlayer player;
    interface RoomObserver {
        void frame(MusicCatalog.Song song,int position,int duration,boolean playing,float rate,long time);
    }
    private Consumer<JSONObject> listener;
    private RoomObserver roomObserver;
    private PluginMediaSource.Opener roomSource;
    private boolean followingRoom,roomWantsPlay;
    private float beforeRoomRate=1f;
    private Bitmap cover;
    private int index = -1, duration, position, repeat, loopA = -1, loopB = -1;
    private float rate = 1f;
    private long lastPublished;
    private long playbackRequest, frameSequence, queueVersion;
    private final String playbackSession=java.util.UUID.randomUUID().toString();
    private String publishedQueue="";

    private Integer pendingSeek;
    private boolean retriedStream;
    private boolean ready, seeking, wantPlay, playing, foreground, observe, focused;
    private boolean shuffled, focusInterrupted;
    private long sleepUntil;
    private boolean sleepAfterTrack;
    private final Runnable sleep = () -> { sleepUntil = 0; pause(); };
    private String error = "", substitute = "";
    private PluginMediaSource pluginMedia;
    private long lastSaved;
    private final Runnable clock = this::tick;
    private final Runnable expireNotification = () -> {
        if (!wantPlay && foreground) {
            stopForeground(STOP_FOREGROUND_REMOVE);
            foreground = false;
            session.setActive(false);
            stopSelf();
        }
    };
    private final BroadcastReceiver unplug = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) { worker.post(MusicPlaybackService.this::pause); }
    };

    final class Connection extends Binder {
        void attach(Consumer<JSONObject> next) {
            worker.post(() -> { listener = next; queueChanged = true; publish(false); });
        }

        void observe(boolean active) { worker.post(() -> { observe = active; publish(false); schedule(); }); }
        void command(String action, String value, int at) { worker.post(() -> execute(action, value, at)); }
        void observeRoom(RoomObserver next){worker.post(()->{roomObserver=next;publish(false);schedule();});}
        void followRoom(MusicCatalog.Song song,PluginMediaSource.Opener opener,int at,boolean play,float speed){
            worker.post(()->applyRoomFrame(song,opener,at,play,speed));
        }
        void leaveRoom(){worker.post(MusicPlaybackService.this::leaveRoom);}
    }

    @Override public void onCreate() {
        super.onCreate();
        catalog = new MusicCatalog(this);
        source = new MusicSource(this);
        mediaCache = new MusicMediaCache(this);
        thread = new HandlerThread("kotobloom-music");
        thread.start();
        worker = new Handler(thread.getLooper());
        audio = getSystemService(AudioManager.class);
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(attributes()).setWillPauseWhenDucked(true)
                .setOnAudioFocusChangeListener(this::audioFocusChanged, worker).build();
        NotificationManager notifications = getSystemService(NotificationManager.class);
        notifications.createNotificationChannel(new NotificationChannel(CHANNEL, "音乐播放", NotificationManager.IMPORTANCE_LOW));
        session = new MediaSession(this, "KotobloomMusic");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { resume(); }
            @Override public void onPause() { pause(); }
            @Override public void onSkipToNext() { move(1, false); }
            @Override public void onSkipToPrevious() { move(-1, false); }
            @Override public void onSeekTo(long time) { seek((int)Math.max(0, Math.min(Integer.MAX_VALUE, time))); }
            @Override public void onStop() { pause(); expireNotification.run(); }
        }, worker);
        session.setSessionActivity(openApp());
        IntentFilter filter = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(unplug, filter, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(unplug, filter);
        worker.post(this::restore);
    }

    @Override public IBinder onBind(Intent intent) { return binder; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && intent.getAction() != null) {
            String command = intent.getAction();
            worker.post(() -> execute(command, "", 0));
        }
        return START_NOT_STICKY;
    }

    private void execute(String action, String value, int time) {
        if(followingRoom&&!action.equals("snapshot")&&!action.equals("pause"))return;
        switch (action) {
            case "play": select(value, false); break;
            case "playFavorite": select(value, true); break;
            case "playOrdered": ordered(value); break;
            case "shuffle": toggleShuffle(); break;
            case "sleep": setSleepTimer(time); break;
            case "queueNext": editQueue(value, true); break;
            case "queueAdd": editQueue(value, false); break;
            case "queueRemove": remove(value); break;
            case "queueMove": moveQueuedSong(value, time); break;
            case "queueClear": clearQueue(); break;
            case "rate": setRate(time); break;
            case "loopA": loopA = bounded(time); loopB = -1; publish(false); schedule(); break;
            case "loopB":
                if (loopA >= 0 && bounded(time) - loopA >= 300) {
                    sleepAfterTrack = false;
                    loopB = bounded(time); seek(loopA); schedule();
                }
                break;
            case "loopClear": loopA = loopB = -1; publish(false); schedule(); break;
            case "select":
                for (int i = 0; i < queue.size(); i++) {
                    if (queue.get(i).id.equals(value)) { load(i, 0, true); break; }
                }
                break;
            case "toggle": if (wantPlay || playing) pause(); else resume(); break;
            case "pause": if (wantPlay || playing) pause(); break;
            case "next": move(1, false); break;
            case "previous": move(-1, false); break;
            case "seek": seek(time); break;
            case "remove": remove(value); break;
            case "repeat": repeat = (repeat + 1) % 3; save(); publish(true); break;
            case "snapshot": publish(false); break;
            default: break;
        }
    }

    private void select(String id, boolean favorites) {
        List<MusicCatalog.Song> songs = catalog.list();
        if (favorites) songs.removeIf(song -> !song.favorite);
        for (int i = 0; i < songs.size(); i++) {
            if (!songs.get(i).id.equals(id)) continue;
            boolean sameSong = current() != null && id.equals(current().id);
            int start = sameSong ? currentPosition() : 0;
            int target = replaceQueue(songs, i);
            if (sameSong && player != null) { index = target; save(); resume(); return; }
            load(target, start, true);
            return;
        }
    }

    private void ordered(String value) {
        try {
            JSONObject request = new JSONObject(value);
            JSONArray ids = request.getJSONArray("tracks");
            String requested = request.optString("selected");
            Map<String, MusicCatalog.Song> library = new HashMap<>();
            for (MusicCatalog.Song song : catalog.list()) library.put(song.id, song);
            List<MusicCatalog.Song> ordered = new ArrayList<>();
            int start = 0;
            for (int i = 0; i < ids.length() && i < MusicCatalog.MAX_SONGS; i++) {
                MusicCatalog.Song track = library.get(ids.optString(i));
                if (track == null) continue;
                if (track.id.equals(requested)) start = ordered.size();
                ordered.add(track);
            }
            if (!ordered.isEmpty()) {
                MusicCatalog.Song selected = ordered.get(start);
                int resumeAt = current() != null && current().id.equals(selected.id) ? currentPosition() : 0;
                load(replaceQueue(ordered, start), resumeAt, true);
            }
            else { error = "歌单里没有可用的曲目。"; publish(false); }
        } catch (JSONException ignored) { }
    }

    private int replaceQueue(List<MusicCatalog.Song> songs, int selected) {
        MusicCatalog.Song currentSong = songs.get(selected);
        orderedQueue.clear();
        orderedQueue.addAll(songs);
        queue.clear();
        queue.addAll(songs);
        if (!shuffled) return selected;
        queue.remove(selected);
        Collections.shuffle(queue);
        queue.add(0, currentSong);
        return 0;
    }

    private void toggleShuffle() {
        shuffled = !shuffled;
        if (current() == null) {
            playback().edit().putBoolean("shuffled", shuffled).apply();
        } else {
            MusicCatalog.Song currentSong = current();
            if (shuffled) {
                List<MusicCatalog.Song> songs = new ArrayList<>(queue);
                index = replaceQueue(songs, index);
            } else {
                queue.clear();
                queue.addAll(orderedQueue);
                index = queue.indexOf(currentSong);
            }
            save();
        }
        publish(true);
    }

    private void editQueue(String id, boolean next) {
        if (current() == null || current().id.equals(id)) return;
        MusicCatalog.Song target = null;
        for (MusicCatalog.Song song : catalog.list()) {
            if (id.equals(song.id)) { target = song; break; }
        }
        if (target == null) return;
        MusicCatalog.Song currentSong = current();
        if (next) {
            queue.removeIf(item -> item.id.equals(id));
            orderedQueue.removeIf(item -> item.id.equals(id));
        } else if (queue.stream().anyMatch(item -> item.id.equals(id))) return;
        index = queue.indexOf(currentSong);
        queue.add(next ? index + 1 : queue.size(), target);
        orderedQueue.add(next ? orderedQueue.indexOf(currentSong) + 1 : orderedQueue.size(), target);
        save();
        publish(true);
    }

    private void moveQueuedSong(String id, int destination) {
        MusicCatalog.Song playingSong = current();
        if (playingSong == null || destination < 0 || destination >= queue.size()) return;
        MusicCatalog.Song neighbor = queue.get(destination);
        if (playingSong == neighbor || playingSong.id.equals(id) || neighbor.id.equals(id)) return;
        for (int i = 0; i < queue.size(); i++) {
            MusicCatalog.Song item = queue.get(i);
            if (!item.id.equals(id)) continue;
            queue.remove(i);
            queue.add(destination, item);
            orderedQueue.remove(item);
            int near = orderedQueue.indexOf(neighbor);
            orderedQueue.add(near < 0 ? orderedQueue.size() : near + (i < destination ? 1 : 0), item);
            index = queue.indexOf(playingSong);
            save();
            publish(true);
            return;
        }
    }

    private void clearQueue() {
        MusicCatalog.Song song = current();
        if (song == null) return;
        queue.clear();
        orderedQueue.clear();
        queue.add(song);
        orderedQueue.add(song);
        index = 0;
        save();
        publish(true);
    }

    private void setSleepTimer(int minutes) {
        if (minutes < -1 || minutes > 120) return;
        worker.removeCallbacks(sleep);
        sleepAfterTrack = minutes == -1;
        sleepUntil = minutes <= 0 ? 0 : SystemClock.elapsedRealtime() + minutes * 60_000L;
        if (sleepUntil != 0) worker.postDelayed(sleep, minutes * 60_000L);
        if (sleepAfterTrack && loopB >= 0) loopA = loopB = -1;
        publish(false);
    }

    private void audioFocusChanged(int change) {
        if (change == AudioManager.AUDIOFOCUS_GAIN) {
            if (!focusInterrupted) return;
            focusInterrupted = false;
            if (wantPlay && ready && !seeking && player != null) begin();
        } else if (change == AudioManager.AUDIOFOCUS_LOSS) {
            pause();
        } else if (change < 0 && wantPlay) {
            focusInterrupted = true;
            position = currentPosition();
            if (playing && player != null) player.pause();
            playing = false;
            save();
            publish(true);
            schedule();
        }
    }

    private void applyRoomFrame(MusicCatalog.Song song,PluginMediaSource.Opener opener,int at,boolean play,float speed){
        boolean changed=!followingRoom||current()==null||!current().id.equals(song.id);
        if(!followingRoom){save();beforeRoomRate=rate;}
        followingRoom=true;
        roomWantsPlay=play;
        boolean speedChanged=rate!=speed;
        rate=speed;
        if(changed){
            roomSource=opener;
            queue.clear();orderedQueue.clear();queue.add(song);
            sleepUntil=0;sleepAfterTrack=false;worker.removeCallbacks(sleep);shuffled=false;repeat=0;
            queueChanged=true;
            load(0,at,true);
            return;
        }
        if(speedChanged&&playing)applyRate();
        if(!play&&(playing||wantPlay))pause();
        if(!ready){position=bounded(at);if(player==null&&play)resume();else wantPlay=play;return;}
        if(Math.abs(currentPosition()-at)>(play?260:80))seek(at);
        if(play&&!wantPlay)resume();
    }

    private void leaveRoom(){
        if(!followingRoom)return;
        followingRoom=false;roomSource=null;roomWantsPlay=false;wantPlay=false;
        releasePlayer();abandonFocus();
        queue.clear();orderedQueue.clear();recentlyPlayed.clear();index=-1;
        position=duration=0;error="";cover=null;rate=beforeRoomRate;
        queueChanged=true;
        restore();
        publish(true);expireNotification.run();
    }

    private int bounded(int position) { return Math.max(0, duration > 0 ? Math.min(duration, position) : position); }

    private void setRate(int value) {
        if (value != 600 && value != 800 && value != 1000 && value != 1200) return;
        rate = value / 1000f;
        if (playing && player != null) applyRate();
        publish(true);
    }

    private void applyRate() {
        try { if (player.getPlaybackParams().getSpeed() != rate) player.setPlaybackParams(player.getPlaybackParams().setSpeed(rate)); }
        catch (IllegalStateException | IllegalArgumentException ignored) { }
    }

    private void load(int target, int at, boolean autoplay) {
        playbackRequest++;
        retriedStream=false;
        substitute="";
        releasePlayer();
        index = target;
        loopA = loopB = -1;
        MusicCatalog.Song song = current();
        duration = song.duration;
        position = Math.max(0, at);
        error = "";
        wantPlay = autoplay&&(!followingRoom||roomWantsPlay);
        cover = null;
        if (wantPlay && !promote()) return;
        try (InputStream in = catalog.openCover(song.id)) { cover = BitmapFactory.decodeStream(in); }
        catch (Exception ignored) {
            try (InputStream in = mediaCache.open(song.id, "cover")) { cover = BitmapFactory.decodeStream(in); }
            catch (Exception missing) { }
        }
        MediaMetadata.Builder metadata = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, song.title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, song.artist)
                .putString(MediaMetadata.METADATA_KEY_ALBUM, song.album)
                .putLong(MediaMetadata.METADATA_KEY_DURATION, duration);
        if (cover != null) metadata.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, cover);
        session.setMetadata(metadata.build());
        save();
        publish(true);
        if (!autoplay) return; // Restore the queue without opening media during app startup.
        openPlayer(song);
        publish(false);
    }

    private void openPlayer(MusicCatalog.Song song) {
        MediaPlayer next = new MediaPlayer();
        player = next;
        if(song.kind.equals("lan")&&roomSource!=null){
            PluginMediaSource data=new PluginMediaSource(roomSource,false);
            pendingResolution=sourceResolver.submit(()->{
                boolean available;
                try{available=data.getSize()>0;}catch(Exception error){available=false;}
                boolean ready=available;
                worker.post(()->{
                    if(next!=player){data.close();return;}
                    pendingResolution=null;
                    if(ready)preparePlayer(next,song,null,data);
                    else{data.close();fail("房间的音频暂时无法读取。");}
                });
            });
            return;
        }
        if(song.kind.equals("plugin")){
            pendingResolution=sourceResolver.submit(()->{
                PluginMediaSource data=null;
                java.net.URL fallback=null;
                String error=null;
                try(java.io.FileInputStream cached=mediaCache.open(song.id,"audio")){
                    // A cached copy remains playable offline.
                }catch(java.io.FileNotFoundException missing){
                    try{
                        data=new PluginMediaSource(MusicPluginTracks.resolve(this,song),mediaCache,song.id);
                        data.getSize();
                    }catch(Exception failure){
                        if(data!=null)data.close();
                        data=null;
                        try{fallback=MusicPluginTracks.fallback(this,song);}catch(Exception ignored){}
                        if(fallback==null)error="插件曲目暂不可播，也没有匹配的洛雪替补。";
                    }
                }catch(Exception failure){error="无法读取音频缓存。";}
                PluginMediaSource resolved=data;
                java.net.URL substitute=fallback;
                String reason=error;
                worker.post(()->{
                    if(next!=player){if(resolved!=null)resolved.close();return;}
                    pendingResolution=null;
                    if(reason!=null)fail(reason);
                    else {
                        if(substitute!=null)this.substitute="洛雪";
                        preparePlayer(next,song,substitute,resolved);
                    }
                });
            });
            return;
        }
        if (song.kind.equals("lx")) {
            pendingResolution = sourceResolver.submit(() -> {
                java.net.URL resolved = null;
                String error = null;
                try {
                    try (java.io.FileInputStream cached = mediaCache.open(song.id,"audio")) { }
                    catch (java.io.FileNotFoundException missing) { resolved = source.audio(song); }
                } catch (Exception failure) {
                    error = failure.getClass() == java.io.IOException.class
                            ? failure.getMessage() : "洛雪音源无法获取播放地址。";
                }
                java.net.URL url = resolved;
                String reason = error;
                worker.post(() -> {
                    if (next != player) return;
                    pendingResolution = null;
                    if (reason != null) fail(reason);
                    else preparePlayer(next, song, url);
                });
            });
            return;
        }
        preparePlayer(next, song, null);
    }

    private void preparePlayer(MediaPlayer next, MusicCatalog.Song song, java.net.URL resolved) {
        preparePlayer(next,song,resolved,null);
    }

    private void preparePlayer(MediaPlayer next, MusicCatalog.Song song, java.net.URL resolved,PluginMediaSource pluginSource) {
        try {
            next.setAudioAttributes(attributes());
            next.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
            if(pluginSource!=null){pluginMedia=pluginSource;next.setDataSource(pluginSource);}
            else if(song.kind.equals("plugin")&&resolved!=null)
                next.setDataSource(this,android.net.Uri.parse(resolved.toString()),Collections.singletonMap("android-allow-cross-domain-redirect","0"));
            else if (song.kind.equals("local")) next.setDataSource(this, song.uri);
            else {
                if (song.kind.equals("navidrome")) source.forSong(song);
                try (java.io.FileInputStream cached = mediaCache.open(song.id, "audio")) {
                    next.setDataSource(cached.getFD());
                } catch (java.io.FileNotFoundException missing) {
                    java.net.URL url = resolved != null ? resolved : (song.kind.equals("lx")||song.kind.equals("plugin")) ? null : source.audio(song);
                    if (url == null) throw new java.io.IOException("缓存已被清除，请重新播放。");
                    next.setDataSource(this, android.net.Uri.parse(url.toString()),
                            Collections.singletonMap("android-allow-cross-domain-redirect", "0"));
                }
            }
            next.setOnPreparedListener(p -> {
                if (p != player) return;
                ready = true;
                duration = p.getDuration();
                if (duration > 0 && position >= duration) position = 0;
                if (position > 0) seek(position);
                else if (wantPlay) begin();
                else publish(true);
            });
            next.setOnSeekCompleteListener(p -> {
                if (p != player) return;
                seeking = false;
                if (pendingSeek != null) { int target = pendingSeek; pendingSeek = null; seek(target); return; }
                position = p.getCurrentPosition();
                if (wantPlay && !playing) begin();
                else { save(); publish(true); }
            });
            next.setOnCompletionListener(p -> {
                if(p!=player)return;
                if(followingRoom){playing=false;wantPlay=false;position=duration;publish(true);}
                else move(1,true);
            });
            next.setOnErrorListener((p, what, extra) -> {
                if(p==player){
                    if((pluginSource!=null && song.kind.equals("plugin") || resolved!=null && song.kind.equals("lx"))
                            && substitute.isEmpty() && !retriedStream && wantPlay
                            && (extra==MediaPlayer.MEDIA_ERROR_IO || extra==MediaPlayer.MEDIA_ERROR_TIMED_OUT)) {
                        retriedStream=true;
                        position=currentPosition();
                        releasePlayer();
                        openPlayer(song);
                        publish(true);
                    } else if(song.kind.equals("plugin")&&substitute.isEmpty())retryPluginFallback(song);
                    else fail("这首歌无法播放。请检查文件权限或音频格式。");
                }
                return true;
            });
            next.prepareAsync();
        } catch (Exception failure) {
            if(pluginSource!=null)pluginSource.close();
            if(song.kind.equals("plugin")&&substitute.isEmpty()){retryPluginFallback(song);return;}
            fail(song.kind.equals("local") ? "无法打开这首歌。请检查原文件是否仍在。"
                    : "在线音频无法播放，请检查音源连接或曲目权限。");
        }
    }

    private void retryPluginFallback(MusicCatalog.Song song){
        position=currentPosition();
        releasePlayer();
        substitute="洛雪";
        MediaPlayer next=new MediaPlayer();
        player=next;
        pendingResolution=sourceResolver.submit(()->{
            java.net.URL alternate=null;
            try{alternate=MusicPluginTracks.fallback(this,song);}catch(Exception ignored){}
            java.net.URL result=alternate;
            worker.post(()->{
                if(next!=player)return;
                pendingResolution=null;
                if(result==null){substitute="";fail("插件曲目暂不可播，也没有匹配的洛雪替补。");}
                else preparePlayer(next,song,result);
            });
        });
    }

    private void resume() {
        if (current() == null || playing) { publish(false); return; }
        wantPlay = true;
        error = "";
        if (!promote()) return;
        if (player == null) openPlayer(current());
        else if (ready && !seeking) {
            if (duration > 0 && currentPosition() >= duration - 30) seek(0);
            else begin();
        }
        publish(true);
    }

    private void begin() {
        if (focusInterrupted) return;
        if (!focused) {
            focused = audio.requestAudioFocus(focus) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
            if (!focused) { fail("其他应用正在使用音频，稍后再试。"); return; }
        }
        try {
            player.start();
            applyRate();
            playing = true;
            rememberPlayed();
            publish(true);
            schedule();
        } catch (IllegalStateException failure) {
            fail("这首歌无法继续播放。");
        }
    }

    private void rememberPlayed() {
        if(followingRoom)return;
        String id = current().id;
        if (id.equals(recentlyPlayed.peekFirst())) return;
        recentlyPlayed.remove(id);
        recentlyPlayed.addFirst(id);
        if (recentlyPlayed.size() > 40) recentlyPlayed.removeLast();
        playback().edit().putString("recentlyPlayed", new JSONArray(recentlyPlayed).toString()).apply();
    }

    private void pause() {
        focusInterrupted = false;
        wantPlay = false;
        position = currentPosition();
        if (playing && player != null) player.pause();
        playing = false;
        abandonFocus();
        save();
        publish(true);
        schedule();
        if (foreground) {
            worker.removeCallbacks(expireNotification);
            worker.postDelayed(expireNotification, 60_000);
        }
    }

    private void seek(int target) {
        position = bounded(target);
        if (ready && player != null) {
            if (seeking) pendingSeek = position;
            else {
                seeking = true;
                try { player.seekTo(position, MediaPlayer.SEEK_CLOSEST); }
                catch (IllegalStateException failure) { fail("无法跳到该位置。"); return; }
            }
        }
        publish(false);
        if (!seeking) save();
    }

    private void move(int delta, boolean finished) {
        if (current() == null) return;
        if (finished && sleepAfterTrack) {
            sleepAfterTrack = false;
            playing = false;
            position = duration;
            pause();
            return;
        }
        boolean autoplay = finished || wantPlay;
        if (finished && loopB >= 0) { playing = false; seek(loopA); return; }
        if (finished && repeat == 2) { playing = false; seek(0); return; }
        if (delta < 0 && currentPosition() > 3000) { seek(0); return; }
        int target = index + delta;
        if (target < 0 || target >= queue.size()) {
            if (repeat == 1) target = Math.floorMod(target, queue.size());
            else {
                if (finished) { playing = false; position = duration; pause(); }
                return;
            }
        }
        load(target, 0, autoplay);
        if (!autoplay) pause();
    }

    private void remove(String id) {
        MusicCatalog.Song song = current();
        if (song == null) return;
        if (!queue.removeIf(item -> item.id.equals(id))) return;
        orderedQueue.removeIf(item -> item.id.equals(id));
        if (!song.id.equals(id)) {
            index = queue.indexOf(song);
            save();
            publish(true);
            return;
        }
        pause();
        if (!queue.isEmpty()) {
            load(Math.min(index, queue.size() - 1), 0, false);
            return;
        }
        releasePlayer();
        index = -1;
        position = duration = 0;
        cover = null;
        playback().edit().remove("queue").remove("track").remove("position").apply();
        session.setMetadata(new MediaMetadata.Builder().build());
        publish(true);
        expireNotification.run();
    }

    private MusicCatalog.Song current() { return index < 0 || index >= queue.size() ? null : queue.get(index); }

    private int currentPosition() {
        if (ready && !seeking && player != null) {
            try { return player.getCurrentPosition(); }
            catch (IllegalStateException ignored) { }
        }
        return position;
    }

    private boolean promote() {
        worker.removeCallbacks(expireNotification);
        if (foreground) return true;
        try {
            startForeground(NOTIFICATION, notification());
            foreground = true;
            session.setActive(true);
            return true;
        } catch (RuntimeException failure) {
            fail("系统暂时无法启动后台音乐，请回到音乐栏再试。");
            stopSelf();
            return false;
        }
    }

    private PendingIntent openApp() {
        Intent intent = new Intent(this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(this, 0, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private Notification.Action button(int icon, String label, String action, int id) {
        Intent intent = new Intent(this, MusicPlaybackService.class).setAction(action);
        return new Notification.Action.Builder(icon, label,
                PendingIntent.getService(this, id, intent, PendingIntent.FLAG_IMMUTABLE)).build();
    }

    private Notification notification() {
        MusicCatalog.Song song = current();
        boolean active = playing || wantPlay;
        Notification.Builder notification = new Notification.Builder(this, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle(song == null ? "放課後テープ" : song.title)
                .setContentText(song == null ? "" : song.artist)
                .setContentIntent(openApp()).setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOnlyAlertOnce(true).setShowWhen(false).setOngoing(active)
                .addAction(button(android.R.drawable.ic_media_previous, "上一首", "previous", 1))
                .addAction(button(active ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
                        active ? "暂停" : "播放", "toggle", 2))
                .addAction(button(android.R.drawable.ic_media_next, "下一首", "next", 3))
                .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken())
                        .setShowActionsInCompactView(0, 1, 2));
        if (cover != null) notification.setLargeIcon(cover);
        return notification.build();
    }

    private void publish(boolean updateNotification) {
        MusicCatalog.Song song = current();
        int at = currentPosition();
        String state = song == null ? "idle" : !error.isEmpty() ? "error" : playing ? "playing"
                : wantPlay && !focusInterrupted ? pendingResolution != null ? "resolving" : "buffering"
                : duration > 0 && at >= duration ? "ended" : "paused";
        int mediaState = song == null ? PlaybackState.STATE_NONE : playing ? PlaybackState.STATE_PLAYING
                : !error.isEmpty() ? PlaybackState.STATE_ERROR
                : wantPlay && !focusInterrupted ? PlaybackState.STATE_BUFFERING : PlaybackState.STATE_PAUSED;
        if (updateNotification) {
            long actions = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
                    | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                    | PlaybackState.ACTION_SEEK_TO | PlaybackState.ACTION_STOP;
            session.setPlaybackState(new PlaybackState.Builder().setActions(actions)
                    .setState(mediaState, at, playing ? rate : 0f, SystemClock.elapsedRealtime()).build());
            if (foreground) getSystemService(NotificationManager.class).notify(NOTIFICATION, notification());
        }
        if(roomObserver!=null&&!followingRoom){
            roomObserver.frame(song,at,duration,playing,rate,SystemClock.elapsedRealtime());
            lastPublished=SystemClock.elapsedRealtime();
        }
        if (listener == null || !observe) return;
        JSONObject data = new JSONObject();
        MusicCatalog.put(data, "id", song == null ? "" : song.id);
        MusicCatalog.put(data, "state", state);
        MusicCatalog.put(data, "sessionId", playbackSession);
        MusicCatalog.put(data, "requestId", playbackRequest);
        MusicCatalog.put(data, "sequence", ++frameSequence);
        MusicCatalog.put(data, "position", at);
        MusicCatalog.put(data, "duration", duration);
        MusicCatalog.put(data, "playing", playing);
        MusicCatalog.put(data, "loading", wantPlay && !playing && !focusInterrupted);
        MusicCatalog.put(data, "substitute", substitute);
        MusicCatalog.put(data, "shuffle", shuffled);
        MusicCatalog.put(data, "sleepRemaining", Math.max(0, sleepUntil - SystemClock.elapsedRealtime()));
        MusicCatalog.put(data, "sleepAfterTrack", sleepAfterTrack);
        MusicCatalog.put(data, "repeat", repeat);
        MusicCatalog.put(data, "rate", rate);
        MusicCatalog.put(data, "a", loopA);
        MusicCatalog.put(data, "b", loopB);
        lastPublished = SystemClock.elapsedRealtime();
        MusicCatalog.put(data, "error", error);
        if (updateNotification || queueChanged) {
            JSONArray ids = new JSONArray();
            for (MusicCatalog.Song item : queue) ids.put(item.id);
            String fingerprint=ids.toString();
            if(!fingerprint.equals(publishedQueue)){
                queueVersion++;
                publishedQueue=fingerprint;
            }
            MusicCatalog.put(data, "queue", ids);
            MusicCatalog.put(data, "recent", new JSONArray(recentlyPlayed));
            queueChanged = false;
        }
        MusicCatalog.put(data, "queueVersion", queueVersion);
        listener.accept(data);
    }

    private boolean queueChanged = true;

    private void tick() {
        int at = currentPosition();
        if (loopB >= 0 && !seeking && at >= loopB) seek(loopA);
        long now = SystemClock.elapsedRealtime();
        if (now - lastSaved >= 5000) save();
        if (now - lastPublished >= (observe ? 200 : 650)) publish(false);
        schedule();
    }

    private void schedule() {
        worker.removeCallbacks(clock);
        if (playing) worker.postDelayed(clock, loopB >= 0 ? 65 : observe ? 200 : roomObserver != null ? 650 : 5000);
    }

    private SharedPreferences playback() { return getSharedPreferences("music-playback", MODE_PRIVATE); }

    private void save() {
        if (current() == null||followingRoom) return;
        JSONArray ids = new JSONArray();
        for (MusicCatalog.Song song : queue) ids.put(song.id);
        JSONArray ordered = new JSONArray();
        for (MusicCatalog.Song song : orderedQueue) ordered.put(song.id);
        playback().edit().putString("queue", ids.toString()).putString("track", current().id)
                .putString("ordered", ordered.toString()).putBoolean("shuffled", shuffled)
                .putInt("position", currentPosition()).putInt("repeat", repeat).apply();
        lastSaved = SystemClock.elapsedRealtime();
    }

    private void restore() {
        SharedPreferences saved = playback();
        repeat = saved.getInt("repeat", 0);
        shuffled = saved.getBoolean("shuffled", false);
        try {
            JSONArray recent = new JSONArray(saved.getString("recentlyPlayed", "[]"));
            for (int i = 0; i < recent.length() && i < 40; i++) {
                String track = recent.optString(i);
                if (MusicCatalog.validId(track)) recentlyPlayed.addLast(track);
            }
        } catch (JSONException ignored) { }
        String id = saved.getString("track", "");
        if (id.isEmpty()) return;
        Map<String, MusicCatalog.Song> available = new HashMap<>();
        for (MusicCatalog.Song song : catalog.list()) available.put(song.id, song);
        try {
            JSONArray ids = new JSONArray(saved.getString("queue", "[]"));
            for (int i = 0; i < ids.length(); i++) {
                MusicCatalog.Song song = available.get(ids.getString(i));
                if (song != null) queue.add(song);
            }
        } catch (JSONException ignored) { }
        try {
            JSONArray ids = new JSONArray(saved.getString("ordered", "[]"));
            for (int i = 0; i < ids.length(); i++) {
                MusicCatalog.Song song = available.get(ids.optString(i));
                if (song != null) orderedQueue.add(song);
            }
        } catch (JSONException ignored) { }
        if (orderedQueue.isEmpty()) orderedQueue.addAll(queue);
        for (int i = 0; i < queue.size(); i++) {
            if (id.equals(queue.get(i).id)) { load(i, saved.getInt("position", 0), false); return; }
        }
    }

    private void releasePlayer() {
        if (pendingResolution != null) {
            pendingResolution.cancel(true);
            pendingResolution = null;
        }
        if (player != null) player.release();
        player = null;
        if(pluginMedia!=null){pluginMedia.close();pluginMedia=null;}
        ready = seeking = playing = false;
        pendingSeek = null;
        worker.removeCallbacks(clock);
    }

    private void abandonFocus() {
        if (!focused) return;
        audio.abandonAudioFocusRequest(focus);
        focused = false;
    }

    private void fail(String message) {
        position = currentPosition();
        releasePlayer();
        wantPlay = false;
        abandonFocus();
        error = message;
        save();
        publish(true);
        expireNotification.run();
    }

    private static AudioAttributes attributes() {
        return new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();
    }

    @Override public void onDestroy() {
        unregisterReceiver(unplug);
        sourceResolver.shutdownNow();
        worker.post(() -> {
            save();
            releasePlayer();
            abandonFocus();
            worker.removeCallbacksAndMessages(null);
            session.release();
            thread.quitSafely();
        });
        super.onDestroy();
    }
}
