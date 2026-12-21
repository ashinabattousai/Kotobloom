package com.kotobloom.app;

import android.app.Activity;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.PixelCopy;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.View;
import android.widget.FrameLayout;
import java.io.IOException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

final class StudyVideoHost implements SurfaceHolder.Callback {
    interface Events { void emit(String name,JSONObject value); }
    interface Resolve { VideoSources.Playable load() throws Exception; }
    interface Capture { void finish(Bitmap bitmap,Uri audio); }

    private final Context context;
    private final Events events;
    private final SurfaceView surface;
    private final Handler ui=new Handler(Looper.getMainLooper());
    private final ExecutorService preparation=Executors.newSingleThreadExecutor();
    // Release the old stream on the same queue before preparing the next SurfaceView owner.
    private final Runnable tick=this::tick;
    private final Runnable streamTimeout=()->fail("片源连接超时，请重试或更换线路。");
    private final Runnable seekTimeout=()->fail("定位超时，请重试或更换线路。");
    private int seekSerial, seekTarget;
    private boolean buffering,rendered;
    private long openedAt;
    private int firstPosition=-1;

    private void timing(String phase){
        if(id.startsWith("anime-"))android.util.Log.i("TheaterPerf",phase+" "+(android.os.SystemClock.elapsedRealtime()-openedAt)+" ms");
    }
    private MediaPlayer player;
    private VideoSources.Playable source;
    private volatile String token="";
    private String id="";
    private boolean ready, visible, foreground=true, desired, lookup, seekPending, canvas, destroyed;
    private int queuedSeek=-1, duration, cachedPosition, loopEnd=-1, loopStart=-1;
    private float rate=1,volume=1;
    private boolean background;
    boolean canFloat(){return visible&&ready&&desired&&!lookup&&id.startsWith("anime-");}
    void configure(boolean keepAudio,float gain){
        background=keepAudio;
        volume=Math.max(0,Math.min(1,gain));
        if(player!=null)player.setVolume(volume,volume);
    }
    private String error="";
    private Capture waiting;
    private int capturePosition=-1;

    StudyVideoHost(Activity activity,FrameLayout root,Events events){
        context=activity;
        this.events=events;
        surface=new SurfaceView(activity);
        surface.setBackgroundColor(Color.TRANSPARENT);
        surface.setVisibility(View.INVISIBLE);
        surface.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        surface.getHolder().addCallback(this);
        root.addView(surface,0,new FrameLayout.LayoutParams(1,1,Gravity.TOP|Gravity.LEFT));
    }

    void layout(int left,int top,int width,int height){
        if(width<1||height<1){setVisible(false);return;}
        FrameLayout.LayoutParams current=(FrameLayout.LayoutParams)surface.getLayoutParams();
        if(current.leftMargin!=left||current.topMargin!=top||current.width!=width||current.height!=height){
            FrameLayout.LayoutParams next=new FrameLayout.LayoutParams(width,height,Gravity.TOP|Gravity.LEFT);
            next.leftMargin=left;next.topMargin=top;
            surface.setLayoutParams(next);
        }
        setVisible(true);
    }

    void setVisible(boolean value){
        if(visible==value)return;
        visible=value;
        surface.setVisibility(value?View.VISIBLE:View.INVISIBLE);
        if(!value){desired=false;lookup=false;}
        reconcile();
    }

    void foreground(boolean value){
        foreground=value;
        reconcile();
    }

    void open(String nextId,String nextToken,int start,Resolve resolve){
        closePlayer();
        id=nextId;token=nextToken;cachedPosition=start;queuedSeek=Math.max(0,start);
        desired=false;lookup=false;error="";duration=0;loopStart=loopEnd=-1;
        openedAt=android.os.SystemClock.elapsedRealtime();
        publish("loading");
        preparation.execute(()->{
            if(!nextToken.equals(token))return;
            VideoSources.Playable result=null;
            String reason="";
            try{
                result=resolve.load();
            }
            catch(IOException failure){reason=failure.getMessage();}
            catch(Exception failure){reason="无法读取视频来源。";}
            VideoSources.Playable loaded=result;
            String failed=reason;
            ui.post(()->{
                if(destroyed||!nextToken.equals(token))return;
                if(loaded==null){fail(failed);return;}
                source=loaded;
                timing("resolved");publish("preparing");
                startIfPossible();
            });
        });
    }

    boolean matches(String expected){return token.equals(expected);}

    void play(boolean value){
        desired=value;
        reconcile();
    }

    void lookup(boolean value){
        lookup=value;
        reconcile();
    }

    void rate(float value){
        if(!Float.isFinite(value)||value<.5f||value>3f)return;
        rate=value;
        if(ready&&playing())applySpeed();
    }

    void seek(int at,int serial){
        seekSerial=serial;
        seek(at);
    }

    void seek(int at){
        seekTarget=queuedSeek=Math.max(0,at);
        if(ready&&!seekPending)performSeek();
    }

    void singleLoop(int start,int end){
        loopStart=start;loopEnd=end>start?end:-1;
    }

    void frame(int at,Capture job){
        if(!ready||!canvas||!visible||waiting!=null){job.finish(null,null);return;}
        waiting=job;capturePosition=at;
        if(seekPending)return;
        if(at>=0&&Math.abs(position()-at)>180)seek(at);
        else copyFrame();
    }

    private void copyFrame(){
        Capture request=waiting;
        waiting=null;capturePosition=-1;
        if(request==null)return;
        Uri audio=source==null?null:source.local;
        int w=surface.getWidth(),h=surface.getHeight();
        if(!canvas||w<1||h<1){request.finish(null,audio);return;}
        float scale=Math.min(1,640f/Math.max(w,h));
        Bitmap frame=Bitmap.createBitmap(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)),Bitmap.Config.ARGB_8888);
        String active=token;
        Runnable attempt=()->{
            try{
                PixelCopy.request(surface,frame,result->{
                    if(result==PixelCopy.SUCCESS&&active.equals(token))request.finish(frame,audio);
                    else {frame.recycle();request.finish(null,active.equals(token)?audio:null);}
                },ui);
            }catch(RuntimeException failure){frame.recycle();request.finish(null,audio);}
        };
        surface.postOnAnimation(attempt);
    }

    private void startIfPossible(){
        if(player!=null||source==null||!canvas)return;
        MediaPlayer next=new MediaPlayer();
        player=next;
        try{
            next.setDisplay(surface.getHolder());
            next.setVolume(volume,volume);
            next.setScreenOnWhilePlaying(true);
            next.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MOVIE).build());
            boolean streaming=source.streamUrl!=null;
            if(streaming){
                // Keep HLS playlists intact so the platform fetches their media segments.
                ui.postDelayed(streamTimeout,60000);
                next.setDataSource(context,Uri.parse(source.streamUrl),source.headers);
            }else next.setDataSource(context,source.local);
            next.setOnVideoSizeChangedListener((p,w,h)->{if(p==player)publish("geometry");});
            next.setOnInfoListener((p,what,extra)->{
                if(p!=player)return false;
                if(what==MediaPlayer.MEDIA_INFO_VIDEO_RENDERING_START&&!rendered&&!seekPending){
                    rendered=true;timing("frame");publish("frame");
                }
                if(what==MediaPlayer.MEDIA_INFO_BUFFERING_START||what==MediaPlayer.MEDIA_INFO_BUFFERING_END){
                    buffering=what==MediaPlayer.MEDIA_INFO_BUFFERING_START;
                    if(ready)publish("state");
                }
                return false;
            });
            next.setOnPreparedListener(p->{
                if(p!=player)return;
                ui.removeCallbacks(streamTimeout);
                timing("prepared");ready=true;duration=Math.max(0,p.getDuration());
                p.setVideoScalingMode(MediaPlayer.VIDEO_SCALING_MODE_SCALE_TO_FIT);
                if(queuedSeek>0&&duration>0)performSeek();else{queuedSeek=-1;reconcile();}
                publish("ready");
            });
            next.setOnSeekCompleteListener(p->{
                if(p!=player)return;
                ui.removeCallbacks(seekTimeout);
                seekPending=false;
                cachedPosition=position();
                if(queuedSeek>=0){performSeek();return;}
                if(waiting!=null){
                    if(capturePosition>=0&&Math.abs(position()-capturePosition)>200){
                        int target=capturePosition;capturePosition=-1;seek(target);return;
                    }
                    copyFrame();
                }
                reconcile();
            });
            next.setOnCompletionListener(p->{
                if(p!=player||seekPending)return;
                if(loopEnd>=0&&desired)seek(loopStart);
                else{
                    desired=false;
                    ui.removeCallbacks(tick);
                    publish("ended");
                    return;
                }
                reconcile();
            });
            next.setOnErrorListener((p,what,extra)->{if(p==player)fail(streaming?"当前线路无法播放，请重试或切换线路。":"无法播放视频，请检查文件或服务器格式。");return true;});
            next.prepareAsync();
        }catch(Exception failure){fail("无法打开这个视频。");}
    }

    private void performSeek(){
        if(!ready||queuedSeek<0)return;
        int next=Math.min(Math.max(0,duration-1),queuedSeek);
        queuedSeek=-1;seekPending=true;seekTarget=next;firstPosition=-1;
        ui.removeCallbacks(tick);
        ui.postDelayed(seekTimeout,20000);
        try{
            if(playing())player.pause();
            player.seekTo(next,MediaPlayer.SEEK_CLOSEST);
            publish("seeking");
        }
        catch(RuntimeException failure){fail("无法定位视频。");}
    }

    private void reconcile(){
        ui.removeCallbacks(tick);
        if(ready){
            try{
                boolean run=desired&&visible&&(foreground&&canvas||background&&!foreground)&&!lookup&&!seekPending;
                if(run&&!playing()){player.start();applySpeed();}
                else if(!run&&playing())player.pause();
                if(playing())ui.postDelayed(tick,100);
            }catch(RuntimeException failure){fail("视频播放暂时不可用。");return;}
        }
        if(!token.isEmpty())publish("state");
    }

    private void applySpeed(){
        try{player.setPlaybackParams(new android.media.PlaybackParams().setSpeed(rate).setPitch(1));}
        catch(IllegalArgumentException|IllegalStateException unavailable){
            rate=1;
            try{player.setPlaybackParams(new android.media.PlaybackParams().setSpeed(1).setPitch(1));}
            catch(IllegalArgumentException|IllegalStateException ignored){}
            publish("rateUnavailable");
        }
    }

    private void tick(){
        if(!playing())return;
        if(duration<=0)duration=Math.max(0,player.getDuration());
        if(loopEnd>=0&&position()>=loopEnd&&!seekPending)seek(loopStart);
        publish("state");
        ui.postDelayed(tick,100);
    }

    private int position(){
        if(ready)try{return player.getCurrentPosition();}catch(RuntimeException ignored){}
        return cachedPosition;
    }

    private boolean playing(){
        try{return ready&&player!=null&&player.isPlaying();}catch(RuntimeException ignored){return false;}
    }

    private void publish(String status){
        try{
            // Some decoders never signal VIDEO_RENDERING_START. Drop the curtain
            // once playback is running, even if the device omits that event.
            if(!rendered&&ready&&!seekPending&&playing()&&!buffering){
                int cursor=position();
                if(firstPosition<0)firstPosition=cursor;
                else if(cursor-firstPosition>900)rendered=true;
            }
            String phase=rendered||!error.isEmpty()?"":source==null?"connecting":!ready?"preparing":
                    seekPending?"resuming":desired?"buffering":"";
            events.emit("theaterState",new JSONObject().put("token",token).put("id",id)
                    .put("phase",phase).put("status",status).put("buffering",buffering).put("ready",ready).put("playing",playing())
                    .put("seekSerial",seekSerial).put("seeking",seekPending)
                    .put("desired",desired).put("position",seekPending?seekTarget:position()).put("duration",duration).put("error",error)
                    .put("width",ready?player.getVideoWidth():0).put("height",ready?player.getVideoHeight():0));
        }catch(Exception ignored){}
    }

    private void fail(String problem){
        cachedPosition=position();desired=false;
        closePlayer();
        error=problem==null||problem.isEmpty()?"视频无法打开。":problem;
        publish("error");
    }

    private void closePlayer(){
        ui.removeCallbacks(tick);
        ui.removeCallbacks(streamTimeout);
        ui.removeCallbacks(seekTimeout);
        seekSerial=0;
        firstPosition=-1;rendered=ready=seekPending=buffering=false;queuedSeek=-1;
        if(waiting!=null){Capture request=waiting;waiting=null;request.finish(null,null);}
        MediaPlayer previousPlayer=player;
        VideoSources.Playable previousSource=source;
        player=null;
        source=null;
        if(previousPlayer==null)return;
        if(previousSource!=null&&previousSource.streamUrl!=null)preparation.execute(previousPlayer::release);
        else previousPlayer.release();
    }

    void leave(){
        closePlayer();
        token="";id="";desired=false;lookup=false;
        setVisible(false);
    }

    void close(){
        destroyed=true;
        leave();
        preparation.shutdown();
    }

    @Override public void surfaceCreated(SurfaceHolder holder){
        canvas=true;
        if(player!=null){player.setDisplay(holder);reconcile();}
        else startIfPossible();
    }
    @Override public void surfaceChanged(SurfaceHolder holder,int format,int width,int height){}
    @Override public void surfaceDestroyed(SurfaceHolder holder){
        canvas=false;
        reconcile();
        if(player!=null)try{player.setDisplay(null);}catch(RuntimeException ignored){}
    }
}
