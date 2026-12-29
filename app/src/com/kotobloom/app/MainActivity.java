package com.kotobloom.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.MediaPlayer;
import android.media.AudioAttributes;
import android.media.PlaybackParams;
import android.content.res.AssetFileDescriptor;
import android.net.Uri;
import android.os.Bundle;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.speech.RecognizerIntent;
import android.util.Base64;
import android.view.View;
import android.webkit.*;
import android.widget.FrameLayout;
import org.json.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.HttpsURLConnection;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.*;
import java.util.concurrent.*;

public class MainActivity extends PageActivity {
    private WebView web;
    private ReaderWindow readerWindow;
    private StudySpeech studySpeech;
    private MediaPlayer player;
    private OnlineSpeech onlineSpeech;
    private LessonRecording lessonRecording;
    private CoverPicker coverPicker;
    private PersonalListening personalListening;
    private CardMediaStore cardMedia;
    private StudyVideoHost theater;
    private boolean theaterAutoPip,cinemaWindowChanged;
    private float originalBrightness,originalRefresh;
    private void resetCinemaWindow(){
        theaterAutoPip=false;
        theater.configure(false,1);
        if(!cinemaWindowChanged)return;
        android.view.WindowManager.LayoutParams lp=getWindow().getAttributes();
        lp.screenBrightness=originalBrightness;
        lp.preferredRefreshRate=originalRefresh;
        getWindow().setAttributes(lp);
        cinemaWindowChanged=false;
    }
    private void cinemaWindow(JSONObject input){
        readerWindow.leave();
        theaterAutoPip=input.optBoolean("autoPip");
        theater.configure(input.optBoolean("background"),(float)input.optDouble("volume",1));
        android.view.WindowManager.LayoutParams lp=getWindow().getAttributes();
        if(!cinemaWindowChanged){
            originalBrightness=lp.screenBrightness;
            originalRefresh=lp.preferredRefreshRate;
            cinemaWindowChanged=true;
        }
        float brightness=(float)input.optDouble("brightness",-1);
        lp.screenBrightness=brightness<0?originalBrightness:Math.min(1,brightness);
        int hz=input.optInt("hz");
        lp.preferredRefreshRate=hz==60||hz==90||hz==120?hz:originalRefresh;
        getWindow().setAttributes(lp);
    }
    private void theaterPip(){
        if(!theater.canFloat()){messageCinema("请先播放番剧。");return;}
        try{
            if(getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)
                &&enterPictureInPictureMode(new android.app.PictureInPictureParams.Builder()
                    .setAspectRatio(new android.util.Rational(16,9)).build()))return;
        }catch(RuntimeException ignored){}
        messageCinema("小窗不可用，请检查系统画中画权限。");
    }
    private void messageCinema(String text){
        android.widget.Toast.makeText(this,text,android.widget.Toast.LENGTH_SHORT).show();
    }
    @Override protected void onUserLeaveHint(){
        super.onUserLeaveHint();
        if(theaterAutoPip&&theater.canFloat()&&theaterPick==null&&!isInPictureInPictureMode())theaterPip();
    }
    @Override public void onPictureInPictureModeChanged(boolean active,android.content.res.Configuration config){
        super.onPictureInPictureModeChanged(active,config);
        if(theater==null||web==null)return;
        theater.foreground(active||studyForeground);
        web.evaluateJavascript("window.cinemaPipChanged&&window.cinemaPipChanged("+active+")",null);
    }
    private AnimeSources anime;
    private final ExecutorService animeNetwork=Executors.newFixedThreadPool(4);
    private final ExecutorService animeDirectory=Executors.newSingleThreadExecutor();
    private VideoSources videoSources;
    private final ExecutorService videoFiles=Executors.newSingleThreadExecutor();
    private static final int THEATER_PICKER=44;
    private static final int NOVEL_PICKER=47;
    private static final int ANKI_PERMISSION_REQUEST=48;
    private final ExecutorService syncNetwork=Executors.newSingleThreadExecutor();
    private final ExecutorService ankiNetwork=Executors.newSingleThreadExecutor();
    private CloudSync cloudSync;
    private AccountPreviewStore accountPreviewStore;
    private AccountBackend accountBackend;
    private AppUpdater appUpdater;
    private AnkiOptionalExport ankiExport;
    private LanListenTogether listeningRoom;
    private String pendingAnkiToken;
    private JSONObject pendingAnki;
    private final ExecutorService novelNetwork=novelPool();
    private final WebNovelSources webNovelSources=new WebNovelSources();
    private final LnReaderLogin novelLogin=new LnReaderLogin();
    private LnReaderBridge novelSources;
    private String novelPicker;
    private String theaterPick, theaterPickToken;
    private JSONArray pendingBackupMedia;
    private MusicLibraryBridge music;
    private volatile boolean destroyed;
    private volatile boolean studyForeground;
    private String pendingSpeechLang="en-US", pendingSpeechTarget="chat";
    private static final int BACKUP_SIZE_LIMIT = 16 * 1024 * 1024;
    private byte[] pendingBackupContents;
    private int pendingBackupPicker;
    private final ExecutorService backupFiles=Executors.newSingleThreadExecutor();
    private final ExecutorService gameNetwork=networkPool();
    private final ExecutorService gameScans=networkPool();
    private final ExecutorService gameCovers=new ThreadPoolExecutor(2, 2, 30, TimeUnit.SECONDS, new ArrayBlockingQueue<>(4));
    private final ExecutorService foodNetwork=networkPool();
    private static final int FOOD_PACK_PICKER=49;
    private final ExecutorService foodPackFiles=Executors.newSingleThreadExecutor();
    private final ExecutorService foodPackQueries=networkPool();
    private OfflineFoodPack offlineFoodPack;
    private volatile FoodPackRelease publishedFoodPack;
    private final ExecutorService bookNetwork=networkPool();
    private final OnlineBooks onlineBooks=new OnlineBooks(this);
    private final LocalBooks localBooks=new LocalBooks(this);
    private String relinkLocalBook;
    private final OnlineBookDictionary bookDictionary=new OnlineBookDictionary(this);
    private static final int DICTIONARY_PICKER=41;
    private UserDictionaryStore userDictionaries;
    private final ExecutorService dictionaryReads=networkPool();
    private final ExecutorService dictionaryWrites=Executors.newSingleThreadExecutor();
    private final ExecutorService bookCatalogNetwork=Executors.newSingleThreadExecutor();
    private final ExecutorService bookCatalogRefresh=Executors.newSingleThreadExecutor();
    private final ExecutorService chatNetwork=networkPool();

    // Aggregate search has three concurrent readers. Allow short overlaps when
    // a query changes or the catalog is refreshed while searches finish.
    private static ExecutorService novelPool() {
        ThreadPoolExecutor pool=new ThreadPoolExecutor(3,3,30,TimeUnit.SECONDS,new ArrayBlockingQueue<>(6));
        pool.allowCoreThreadTimeOut(true);
        return pool;
    }

    private static ExecutorService networkPool() {
        return new ThreadPoolExecutor(0, 2, 30, TimeUnit.SECONDS, new SynchronousQueue<>());
    }

    private boolean submitNetwork(ExecutorService executor, Runnable work) {
        if (destroyed) return false;
        try {
            executor.execute(work);
            return true;
        } catch (RejectedExecutionException busy) {
            return false;
        }
    }
    private static final String ORIGIN="https://appassets.androidplatform.net/";
    private SharedPreferences prefs;
    private ThemeCues themeCues;
    protected final void playThemeCue(String type) {
        if (!destroyed && hasWindowFocus()) themeCues.play(type);
    }
    private WebViewInsets viewportInsets;
    private boolean theaterUnderlay, windowDark, mysteryOverlay;

    protected final boolean startupDark() {
        String mode = prefs.getString("appearanceTheme", "system");
        return mode.equals("dark") || (!mode.equals("light") &&
            (getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK)
                == android.content.res.Configuration.UI_MODE_NIGHT_YES);
    }

    protected final String startupTapeTheme() {
        return prefs.getString("appearanceTape", "studio");
    }

    private int startupColor(boolean dark) {
        switch (startupTapeTheme()) {
            case "p5r": return dark ? 0xff0b0709 : 0xfffff7f1;
            case "lotm": return dark ? 0xff14151b : 0xffeee5d3;
            case "p3r": return dark ? 0xff06123c : 0xffe4f8ff;
            case "clubroom": return dark ? 0xff201814 : 0xfff6efe6;
            case "after-school": return dark ? 0xff181a2c : 0xffedf0fa;
            case "original": return dark ? 0xff0f1720 : 0xffeef3f9;
            default: return dark ? 0xff101729 : 0xffeef5ff;
        }
    }

    protected void onTapeThemeChanged(String tape) {}

    private int windowColor, pageColor;
    private void applyWindowTheme(boolean dark) {
        windowDark=dark;
        themeCues.select(startupTapeTheme());
        onTapeThemeChanged(startupTapeTheme());
        int color = startupColor(dark);
        // Resuming the embedded controls still needs the bar icons restored,
        // but replacing the window drawable invalidates the entire host.
        if (color != windowColor) {
            windowColor = color;
            getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(color));
            ((View) web.getParent()).setBackgroundColor(color);
        }
        syncUnderlayBackground();
        applyBarIcons(dark || mysteryOverlay);
    }

    private void applyBarIcons(boolean dark) {
        int flags = View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
        if (!dark) flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        getWindow().getDecorView().setSystemUiVisibility(flags);
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            android.view.WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                int light = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS |
                    android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                controller.setSystemBarsAppearance(dark ? 0 : light, light);
            }
        }
        readerWindow.themeChanged(flags);
    }

    private boolean recordUnderlay;

    protected final void setRecordUnderlay(boolean visible) {
        if (recordUnderlay == visible) return;
        recordUnderlay = visible;
        syncUnderlayBackground();
    }

    private void setTheaterUnderlay(boolean visible) {
        if (theaterUnderlay == visible) return;
        theaterUnderlay = visible;
        syncUnderlayBackground();
    }

    private void syncUnderlayBackground() {
        int color = recordUnderlay || theaterUnderlay ? Color.TRANSPARENT : windowColor;
        if (color != pageColor) {
            pageColor = color;
            web.setBackgroundColor(color);
        }
    }

    @Override public void onCreate(Bundle b){
        super.onCreate(b);
        userDictionaries=UserDictionaryStore.get(this);
        if (b != null) relinkLocalBook=b.getString("relinkLocalBook");
        lessonRecording = new LessonRecording(this, (token, status, error) ->
            event("lessonRecording", obj("token", token, "status", status, "error", error)));
        coverPicker = new CoverPicker(this, (token, image, error) ->
            event("coverPickResult", obj("token", token, "image", image, "error", error)));
        personalListening = new PersonalListening(this, this::event);
        cardMedia = new CardMediaStore(getFilesDir(),getCacheDir());
        offlineFoodPack = new OfflineFoodPack(getFilesDir());
        music = new MusicLibraryBridge(this, this::event, this::playRhineSong);
        prefs=getSharedPreferences("kotobloom",MODE_PRIVATE);
        themeCues = new ThemeCues(this, result -> event("themeCue", result),
                b == null ? null : b.getString("pendingCue"));
        if(getPackageName().equals(AccountPreviewStore.PACKAGE))accountPreviewStore=new AccountPreviewStore(getFilesDir());
        accountBackend=AccountBackend.open(this);
        if (AppUpdateRelease.PACKAGE_NAME.equals(getPackageName())) {
            try { appUpdater=new AppUpdater(this, status->event("appUpdate",status)); }
            catch(PackageManager.NameNotFoundException ignored){}
        }
        cloudSync=new CloudSync(new CloudSync.Vault(){
            public String read() throws Exception{return readSecret("cloud-sync","{}");}
            public void write(String value) throws Exception{writeSecret("cloud-sync",value);}
        },cardMedia);
        ankiExport=new AnkiOptionalExport(this,cardMedia);
        listeningRoom=new LanListenTogether(this,music,this::event);
        novelSources=new LnReaderBridge(this,new LnReaderBridge.Vault(){
            public String read(String field) throws Exception{return readSecret(field,"");}
            public void write(String field,String value) throws Exception{writeSecret(field,value);}
        },localBooks);
        if(android.os.Build.VERSION.SDK_INT>=30)getWindow().setDecorFitsSystemWindows(false);
        getWindow().setStatusBarColor(Color.TRANSPARENT);getWindow().setNavigationBarColor(Color.TRANSPARENT);
        if(android.os.Build.VERSION.SDK_INT>=29){getWindow().setStatusBarContrastEnforced(false);getWindow().setNavigationBarContrastEnforced(false);}
        FrameLayout root = new FrameLayout(this);
        web=new WebView(this);
        readerWindow=new ReaderWindow(this,web);
        web.setBackgroundColor(Color.TRANSPARENT);
        anime=new AnimeSources(this);
        theater=new StudyVideoHost(this,root,this::event);
        videoSources=new VideoSources(this);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        viewportInsets = new WebViewInsets(root, web);
        applyWindowTheme(startupDark());
        setContentView(root);
        WebSettings ws=web.getSettings();
        ws.setSupportZoom(false);
        ws.setBuiltInZoomControls(false);
        ws.setDisplayZoomControls(false);
        ws.setJavaScriptEnabled(true);ws.setDomStorageEnabled(true);ws.setAllowFileAccess(false);ws.setAllowContentAccess(false);ws.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);ws.setMediaPlaybackRequiresUserGesture(true);
        ws.setTextZoom(Math.round(getResources().getConfiguration().fontScale*100));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setWebViewClient(new WebViewClient(){
            @Override public void onPageStarted(WebView v,String url,android.graphics.Bitmap icon){readerWindow.leave();}
            @Override public void onPageFinished(WebView v,String url){viewportInsets.publish();}
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
                String u=req.getUrl().toString();
                if(!u.startsWith(ORIGIN))return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
                String path=req.getUrl().getPath();if(path==null||path.equals("/"))path="/index.html";
                if(path.contains(".."))return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
                try{
                    if(path.startsWith("/anime-cover/"))return new WebResourceResponse("image/jpeg",null,new ByteArrayInputStream(anime.cover(path.substring(12))));
                    if(path.matches("/book-tokenizer/dict/[a-z_]+\\.dat\\.gz")){
                        String asset=path.substring(1,path.length()-3)+".xz";
                        WebResourceResponse dictionary=new WebResourceResponse("application/octet-stream",null,
                                PackedDictionaries.open(getAssets(),asset));
                        dictionary.setResponseHeaders(Collections.singletonMap("X-Kotobloom-Dictionary","raw"));
                        return dictionary;
                    }
                    String clipPrefix="/card-media/";
                    if (path.startsWith(clipPrefix)) {
                        try {
                            String name=path.substring(clipPrefix.length());
                            String mime=name.endsWith(".webp")?"image/webp":name.endsWith(".m4a")?"audio/mp4":"audio/wav";
                            return new WebResourceResponse(mime,null,cardMedia.open(name));
                        } catch (IOException error) {
                            return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",
                                    Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
                        }
                    }
                    String coverPrefix="/record-cover/";
                    if(path.startsWith(coverPrefix)&&path.endsWith(".jpg")) {
                        String id=path.substring(coverPrefix.length(),path.length()-4);
                        return new WebResourceResponse("image/jpeg",null,music.openCover(id));
                    }
                    String localPrefix="/local-book-cache/";
                    if(path.startsWith(localPrefix)){
                        try {
                            WebResourceResponse body=new WebResourceResponse("application/json","UTF-8",localBooks.read(path.substring(localPrefix.length())));
                            body.setResponseHeaders(Collections.singletonMap("X-Content-Type-Options","nosniff"));
                            return body;
                        } catch (IOException error) {
                            return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",
                                    Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
                        }
                    }
                    String prefix="/online-book-cache/";
                    if(path.startsWith(prefix)){
                        WebResourceResponse body=new WebResourceResponse("text/plain",null,onlineBooks.readBook(path.substring(prefix.length())));
                        body.setResponseHeaders(Collections.singletonMap("X-Content-Type-Options","nosniff"));
                        return body;
                    }
                    String mime=path.endsWith(".js")?"application/javascript":path.endsWith(".json")?"application/json":(path.endsWith(".gz")||path.endsWith(".glb"))?"application/octet-stream":path.endsWith(".css")?"text/css":path.endsWith(".ttf")?"font/ttf":path.endsWith(".woff2")?"font/woff2":path.endsWith(".svg")?"image/svg+xml":path.endsWith(".webp")?"image/webp":path.endsWith(".png")?"image/png":(path.endsWith(".jpg")||path.endsWith(".jpeg"))?"image/jpeg":path.endsWith(".ogg")?"audio/ogg":"text/html";
                    return new WebResourceResponse(mime,"UTF-8",getAssets().open(path.substring(1)));
                }
                catch(Exception e){return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));}
            }
        });
        web.addJavascriptInterface(new Bridge(),"Android");
        studySpeech=new StudySpeech(this,(name,token,error)->
            event(name,error==null?token:obj("token",token,"error",error)));
        onlineSpeech=new OnlineSpeech(this,(name,value)->event(name,value));
        web.loadUrl(ORIGIN+"index.html");
        if(android.os.Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::onBackPressed);
    }

    protected WebView pageView(){return web;}
    protected void setRhineIslandAllowed(boolean allowed){}
    protected void rhineControl(String command){}
    protected void pauseRhineForExamples(){}
    protected void playerAppearanceChanged(){}
    protected FrameLayout pageRoot(){return (FrameLayout)web.getParent();}
    protected MusicLibraryBridge musicLibrary(){return music;}
    protected void playRhineSong(String id){}
    protected boolean hasEmbeddedRhine(){return false;}
    protected void setRhinePanel(int top,boolean dark){}
    protected void prepareRecordControls(boolean night){}
    protected void prepareRhineAudio(){music.command("pause","",0);prepareAudio(AudioSource.MUSIC);}
    protected void restorePageTheme(){applyWindowTheme(windowDark);}
    protected void event(String name,Object value){String json=value instanceof JSONObject?value.toString():JSONObject.quote(String.valueOf(value));runOnUiThread(()->{if(!destroyed)web.evaluateJavascript("window.NativeEvent&&window.NativeEvent("+JSONObject.quote(name)+","+json+")",null);});}
    private JSONObject obj(String... pairs){JSONObject o=new JSONObject();try{for(int i=0;i<pairs.length;i+=2)o.put(pairs[i],pairs[i+1]);}catch(Exception ignored){}return o;}
    private javax.crypto.SecretKey key() throws Exception {
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
        if(!ks.containsAlias("kotobloom.api")){KeyGenerator g=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");g.init(new KeyGenParameterSpec.Builder("kotobloom.api",KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());g.generateKey();}
        return (javax.crypto.SecretKey)ks.getKey("kotobloom.api",null);
    }
    private synchronized String readSettings() throws Exception {
        return readSecret("settings","{\"providers\":[],\"active\":\"\"}");
    }
    private synchronized String readSecret(String field,String fallback) throws Exception {
        String value=prefs.getString(field,null);if(value==null)return fallback;
        String[] p=value.split(":",2);Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(p[0],Base64.NO_WRAP)));
        return new String(c.doFinal(Base64.decode(p[1],Base64.NO_WRAP)),StandardCharsets.UTF_8);
    }
    private synchronized void writeSettings(String value) throws Exception {
        if(value.length()>100000)throw new Exception("配置过大");JSONObject settings=new JSONObject(value);JSONArray ps=settings.getJSONArray("providers");
        if(ps.length()>20)throw new Exception("最多保存 20 家服务");
        for(int i=0;i<ps.length();i++){JSONObject p=ps.getJSONObject(i);URL u=new URL(p.getString("url"));if(!u.getProtocol().equals("https")||u.getHost().isEmpty()||u.getUserInfo()!=null||u.getQuery()!=null||u.getRef()!=null)throw new Exception("请填写不含查询参数的 HTTPS API 地址");}
        writeSecret("settings",value);
    }
    private synchronized void writeSecret(String field,String value) throws Exception {
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key());String encrypted=Base64.encodeToString(c.getIV(),Base64.NO_WRAP)+":"+Base64.encodeToString(c.doFinal(value.getBytes(StandardCharsets.UTF_8)),Base64.NO_WRAP);
        if(!prefs.edit().putString(field,encrypted).commit())throw new Exception("保存失败，请检查存储空间");
    }
    private enum AudioSource { MUSIC, PERSONAL, ONLINE_SPEECH, SYSTEM_SPEECH, LOCAL_CLIP, THEATER, RECORDING, EXAMPLES }

    private void prepareAudio(AudioSource source) {
        if (source != AudioSource.MUSIC) music.command("pause", "", 0);
        if (source != AudioSource.PERSONAL) personalListening.pause();
        if (source != AudioSource.ONLINE_SPEECH) onlineSpeech.stop();
        stopPlayer();
        if (source != AudioSource.SYSTEM_SPEECH) studySpeech.stop();
        if (source != AudioSource.THEATER) theater.play(false);
    }
    private void stopPlayer(){if(player!=null){player.release();player=null;}}
    private final MediaExamples mediaExamples = new MediaExamples();
    private class Bridge {
        @JavascriptInterface public void previewMediaExamples(String theme, boolean dark) {
            if (destroyed || (!"p5r".equals(theme) && !"p3r".equals(theme))) return;
            runOnUiThread(() -> {
                if (destroyed || !studyForeground) return;
                prepareAudio(AudioSource.EXAMPLES);
                pauseRhineForExamples();
                mediaExamples.show(MainActivity.this, theme, dark);
            });
        }
        @JavascriptInterface public void readerWindow(String raw){
            if(destroyed||raw==null||raw.length()>4096)return;
            final JSONObject options;
            try{options=new JSONObject(raw);}catch(JSONException invalid){return;}
            runOnUiThread(()->{
                if(destroyed)return;
                if(options.optBoolean("active")&&cinemaWindowChanged)resetCinemaWindow();
                readerWindow.configure(options);
            });
        }
        @JavascriptInterface public int readerBattery(){
            android.os.BatteryManager battery=getSystemService(android.os.BatteryManager.class);
            if(battery==null)return -1;
            int level=battery.getIntProperty(android.os.BatteryManager.BATTERY_PROPERTY_CAPACITY);
            return level>=0&&level<=100?level:-1;
        }
        @JavascriptInterface public boolean hasEmbeddedRhine(){return MainActivity.this.hasEmbeddedRhine();}
        @JavascriptInterface public void playerStyle(String language, int size, int gap, boolean translation){
            String lang="en".equals(language)?"en":"ja".equals(language)?"ja":"zh";
            android.content.SharedPreferences prefs=getSharedPreferences("rhine_basic_settings",MODE_PRIVATE);
            boolean changed=!lang.equals(prefs.getString("panel/kotoLang","zh"))
                    || !String.valueOf(size).equals(prefs.getString("panel/kotoSize","18"))
                    || !String.valueOf(gap).equals(prefs.getString("panel/kotoGap","20"))
                    || !String.valueOf(translation).equals(prefs.getString("panel/kotoTranslation","true"));
            if (!changed) return;
            prefs.edit()
                .putString("panel/kotoLang",lang)
                .putString("panel/kotoSize",String.valueOf(Math.max(15,Math.min(25,size))))
                .putString("panel/kotoGap",String.valueOf(Math.max(8,Math.min(34,gap))))
                .putString("panel/kotoTranslation",String.valueOf(translation)).apply();
            runOnUiThread(()->{if(!destroyed)playerAppearanceChanged();});
        }
        @JavascriptInterface public void rhineControl(String command){
            runOnUiThread(()->{if(!destroyed) MainActivity.this.rhineControl(command);});
        }
        @JavascriptInterface public void setRhineIslandAllowed(boolean allowed){
            runOnUiThread(()->{if(!destroyed)MainActivity.this.setRhineIslandAllowed(allowed);});
        }
        @JavascriptInterface public void prepareRecordControls(boolean night){
            runOnUiThread(()->{if(!destroyed)MainActivity.this.prepareRecordControls(night);});
        }
        @JavascriptInterface public void setRhinePanel(int top,boolean dark){
            runOnUiThread(()->{if(!destroyed)MainActivity.this.setRhinePanel(top,dark);});
        }
        @JavascriptInterface public boolean accountPreviewAvailable(){return accountPreviewStore!=null;}
        @JavascriptInterface public String accountProfile(){
            return accountBackend==null ? "" : accountBackend.profile().toString();
        }
        @JavascriptInterface public String appUpdateState(){
            return appUpdater==null ? "" : appUpdater.state().toString();
        }
        @JavascriptInterface public void appUpdateCommand(String action){
            if(!destroyed&&appUpdater!=null&&action!=null)appUpdater.request(action);
        }

        @JavascriptInterface public void phase6Command(String domain,String action,String raw,String token){
            if(destroyed||domain==null||action==null||raw==null||raw.length()>4*1024*1024
                    ||token==null||!token.matches("phase6-[0-9]{1,10}"))return;
            try{
                JSONObject input=new JSONObject(raw);
                if(domain.equals("room"))runOnUiThread(()->phase6(token,()->listeningRoom.command(action,input)));
                else if(domain.equals("anki")&&action.equals("export"))runOnUiThread(()->startAnkiExport(input,token));
                else if(domain.equals("account-preview")&&accountPreviewStore!=null){
                    if(!submitNetwork(syncNetwork,()->phase6(token,()->accountPreviewStore.execute(action,input))))
                        replyPhase6(token,null,"测试备份暂不可用。");
                }
                else if(domain.equals("account")&&accountBackend!=null){
                    if(action.equals("login"))runOnUiThread(()->{
                        try{accountBackend.signIn((profile,error)->replyPhase6(token,profile,error));}
                        catch(RuntimeException unavailable){replyPhase6(token,null,"无法打开 Google 登录，请检查 Google Play 服务。");}
                    });
                    else if(action.equals("logout"))runOnUiThread(()->phase6(token,()->{
                        accountBackend.signOut();
                        return new JSONObject();
                    }));
                    else if(!submitNetwork(syncNetwork,()->phase6(token,()->accountBackend.execute(action,input))))
                        replyPhase6(token,null,"账号同步暂不可用。");
                }
                else if(domain.equals("cloud")&&!submitNetwork(syncNetwork,()->phase6(token,()->cloudSync.execute(action,input))))
                    replyPhase6(token,null,"同步暂不可用。");
            }catch(Exception failure){replyPhase6(token,null,"无法读取这项请求。");}
        }
        @JavascriptInterface public void novelCommand(String action,String raw,String token){
            if(destroyed||action==null||raw==null||raw.length()>20000||token==null||!token.matches("novel-[0-9]{1,10}"))return;
            try{
                JSONObject input=new JSONObject(raw);
                if(action.equals("pick")){runOnUiThread(()->pickNovelSource(token));return;}
                if(action.equals("webCatalog")||action.equals("webSearch")||action.equals("webPage")){
                    runNovel(token,()->webNovelSources.command(MainActivity.this,action,input));return;
                }
                runNovel(token,()->novelSources.command(action,input));
            }catch(Exception error){replyNovel(token,null,"书源请求无效。");}
        }

        @JavascriptInterface public void novelWebLogin(String id,String token){
            if(destroyed||id==null||id.length()>64||token==null||!token.matches("novel-[0-9]{1,10}"))return;
            if(!submitNetwork(novelNetwork,()->{
                try{
                    JSONObject target=novelSources.loginTarget(id);
                    runOnUiThread(()->{
                        if(destroyed)return;
                        try{
                            novelLogin.open(MainActivity.this,target,cookies->{
                                if(destroyed)return;
                                if(cookies==null){replyNovel(token,obj("cancelled","true"),null);return;}
                                runNovel(token,()->{novelSources.takeBrowserCookies(id,cookies);return new JSONObject();});
                            });
                        }catch(Exception error){replyNovel(token,null,"无法打开书源登录页面。");}
                    });
                }catch(Exception error){replyNovel(token,null,"该书源未安装。");}
            }))replyNovel(token,null,"书源正在处理其他操作。");
        }
        @JavascriptInterface public int musicOnlineVersion() { return 4; }
        @JavascriptInterface public boolean theaterAvailable(){return true;}
        @JavascriptInterface public void theaterCommand(String action,String raw,String token) {
            if(destroyed||action==null||raw==null||raw.length()>100000||token==null||!token.matches("video-[0-9]{1,12}"))return;
            try{MainActivity.this.theaterCommand(action,new JSONObject(raw),token);}
            catch(Exception error){theaterReply(action,token,null,"无法处理放映室操作。");}
        }
        @JavascriptInterface public void captureVideoCard(String token,int start,int end,int at,String request) {
            if(destroyed||token==null||!validTapeRequest(request)||start<0||end<=start||end-start>20000)return;
            runOnUiThread(()->{
                if(!theater.matches(token)){event("tapeMedia",obj("token",request,"error","视频已切换。"));return;}
                theater.frame(at,(bitmap,uri)->{
                    if(bitmap==null&&uri==null){event("tapeMedia",obj("token",request,"error","画面尚未准备好，请重试。"));return;}
                    if(!submitNetwork(backupFiles,()->{
                        JSONObject data=obj("token",request);
                        try{
                            if(bitmap!=null)data.put("image",MediaClipExporter.screenshot(cardMedia,bitmap));
                        }catch(Exception ignored){}
                        finally{if(bitmap!=null)bitmap.recycle();}
                        try{
                            if(uri!=null)data.put("audio",MediaClipExporter.audio(MainActivity.this,cardMedia,uri,start,end));
                        }catch(Exception ignored){}
                        if(!data.has("image")&&!data.has("audio"))MusicCatalog.put(data,"error","无法裁切画面或原声。");
                        event("tapeMedia",data);
                    })){
                        if(bitmap!=null)bitmap.recycle();
                        event("tapeMedia",obj("token",request,"error","词卡媒体服务暂不可用。"));
                    }
                });
            });
        }
        @JavascriptInterface public boolean musicLxFallbackEnabled() {
            return !destroyed && MusicPluginTracks.fallbackEnabled(MainActivity.this);
        }
        @JavascriptInterface public boolean setMusicLxFallback(boolean enabled) {
            return !destroyed && MusicPluginTracks.setFallbackEnabled(MainActivity.this,enabled);
        }
        @JavascriptInterface public void musicCommand(String action, String value, int at) {
            runOnUiThread(() -> {
                if(destroyed)return;
                if("play".equals(action)||"playFavorite".equals(action)||"playOrdered".equals(action)||"select".equals(action)||"toggle".equals(action)||"onlinePlay".equals(action)||"playlistPlay".equals(action)||"lxPlay".equals(action)) {
                    prepareAudio(AudioSource.MUSIC);
                }
                music.command(action,value,at);
            });
        }
        @JavascriptInterface public void privateGameScreen(boolean visible) {
            runOnUiThread(() -> {
                if (visible) getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
                else getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
            });
        }
        @JavascriptInterface public void pickPersonalFile(String token, String kind) {
            runOnUiThread(() -> { if (!destroyed) personalListening.pick(token, kind); });
        }
        @JavascriptInterface public void openPersonalAudio(String id, String token) {
            runOnUiThread(() -> { if (!destroyed) personalListening.open(id, token); });
        }
        @JavascriptInterface public void seekPersonalAudio(String token, int position, int end, boolean play) {
            runOnUiThread(() -> { if (!destroyed) { if(play) prepareAudio(AudioSource.PERSONAL); personalListening.seek(token, position, end, play); } });
        }
        @JavascriptInterface public void analyzeMusicTake(String token) {
            runOnUiThread(() -> { if (!destroyed) personalListening.analyzeTake(token, lessonRecording.getTake(token)); });
        }
        @JavascriptInterface public void personalSpeed(String token, float rate) {
            runOnUiThread(() -> { if (!destroyed) personalListening.speed(token, rate); });
        }
        @JavascriptInterface public void pausePersonalAudio() {
            runOnUiThread(() -> { if (!destroyed) personalListening.pause(); });
        }
        @JavascriptInterface public void releasePersonalAudio() {
            runOnUiThread(() -> { if (!destroyed) personalListening.release(); });
        }
        @JavascriptInterface public void forgetPersonalAudio(String id) {
            runOnUiThread(() -> { if (!destroyed) personalListening.forget(id); });
        }
        @JavascriptInterface public void pickCover(String token) {
            runOnUiThread(() -> { if (!destroyed) coverPicker.open(token); });
        }
        @JavascriptInterface public String startupInsets() { return viewportInsets.snapshot(); }
        @JavascriptInterface public boolean startupDark() { return MainActivity.this.startupDark(); }
        @JavascriptInterface public String startupTapeTheme() { return MainActivity.this.startupTapeTheme(); }
        @JavascriptInterface public int themeCueSettings(String tape) { return themeCues.settings(tape); }
        @JavascriptInterface public void playThemeCue(String type) {
            runOnUiThread(() -> MainActivity.this.playThemeCue(type));
        }
        @JavascriptInterface public void setThemeCueVolume(int level) {
            runOnUiThread(() -> { if (!destroyed) themeCues.volume(level); });
        }
        @JavascriptInterface public void pickThemeCue(String type) {
            runOnUiThread(() -> { if (!destroyed && hasWindowFocus()) themeCues.pick(MainActivity.this, type); });
        }
        @JavascriptInterface public void resetThemeCue(String type) {
            runOnUiThread(() -> { if (!destroyed && hasWindowFocus()) themeCues.reset(type); });
        }
        // The occult overlay has a dark sky even when the page uses light paper.
        // Only change system icon contrast. Never persist a temporary theme.
        @JavascriptInterface public void setMysteryOverlay(boolean visible) {
            runOnUiThread(() -> {
                if (destroyed || mysteryOverlay == visible) return;
                mysteryOverlay = visible;
                if (!windowDark) applyBarIcons(visible);
            });
        }
        @JavascriptInterface public void setTheme(boolean dark, String mode, String tape) {
            if (("studio".equals(tape) || "clubroom".equals(tape) ||
                    "after-school".equals(tape) || "original".equals(tape) ||
                    "p5r".equals(tape) || "p3r".equals(tape) || "lotm".equals(tape)) && !tape.equals(startupTapeTheme())) {
                prefs.edit().putString("appearanceTape", tape).apply();
            }
            if (mode.equals("dark") || mode.equals("light") || mode.equals("system")) {
                if (!mode.equals(prefs.getString("appearanceTheme", "system"))) {
                    prefs.edit().putString("appearanceTheme", mode).apply();
                }
            }
            runOnUiThread(() -> { if (!destroyed) applyWindowTheme(dark); });
        }
        @JavascriptInterface public void haptic(){runOnUiThread(()->web.performHapticFeedback(android.view.HapticFeedbackConstants.CONTEXT_CLICK));}
        @JavascriptInterface public void minimize(){runOnUiThread(()->moveTaskToBack(true));}
        @JavascriptInterface public String gameOrigin() {
            try { return new JSONObject(readSecret("gameService","{}")).optString("url"); }
            catch (Exception e) { return ""; }
        }
        @JavascriptInterface public String pairGames(String url,String token) {
            try {
                if (!token.matches("[A-Za-z0-9_-]{32,128}")) return "配对密钥应为 32 至 128 位字母、数字、下划线或连字符。";
                writeSecret("gameService",obj("url",GameService.origin(url),"token",token).toString());
                return "";
            } catch(Exception e) { return "请填写有效的 HTTPS 服务地址，并检查设备存储。"; }
        }
        @JavascriptInterface public void gameCall(String id,String action,String body) {
            if (id==null || !id.matches("game-[0-9]{1,14}")) return;
            final JSONObject config;
            try { config=new JSONObject(readSecret("gameService","{}")); }
            catch(Exception e) {
                event("gameResult",obj("id",id,"error","请重新配对游戏同步服务。"));
                return;
            }
            ExecutorService executor=gameNetwork;
            if ("steam/cover".equals(action)) executor=gameCovers;
            else if ("steam/achievement-summary".equals(action)) executor=gameScans;
            boolean accepted=submitNetwork(executor,()->{
                JSONObject value;
                try { value=GameService.request(config,action,body); }
                catch(Exception e) { value=obj("error","无法连接游戏服务，请检查地址、证书和网络。"); }
                try { value.put("id",id); } catch(JSONException ignored) {}
                event("gameResult",value);
            });
            if(!accepted)event("gameResult",obj("id",id,"error","游戏服务正在同步，请稍后重试。"));
        }
        @JavascriptInterface public void gameBrowser(String address) { runOnUiThread(()->{
            try {
                Uri u=Uri.parse(address);
                if (!"https".equals(u.getScheme()) || !"steamcommunity.com".equals(u.getAuthority())
                    || !"/openid/login".equals(u.getPath())) throw new IllegalArgumentException();
                startActivity(new Intent(Intent.ACTION_VIEW,u).addCategory(Intent.CATEGORY_BROWSABLE));
            } catch(Exception e) { event("notice","无法打开 Steam 官方登录页面。"); }
        }); }
        @JavascriptInterface public boolean isStudyForeground(){return studyForeground;}
        @JavascriptInterface public void openExternal(String value){runOnUiThread(()->{
            try{
                Uri uri=Uri.parse(value);String host=uri.getHost();
                if(!"https".equalsIgnoreCase(uri.getScheme())||uri.getUserInfo()!=null||!("fw-robot.feishu.cn".equals(host)||"pan.baidu.com".equals(host)||"mastergo.com".equals(host)
                    ||("nlc.chinanutri.cn".equals(host)&&uri.getPath().matches("/fq/(?:foodinfo/[0-9]{1,6}\\.html)?"))
                    ||("www.nhc.gov.cn".equals(host)&&"/ewebeditor/uploadfile/2018/03/20180312095210298.pdf".equals(uri.getPath()))
                    ||("data.gov.tw".equals(host)&&"/dataset/8543".equals(uri.getPath()))
                    ||"www.mext.go.jp".equals(host)||"fooddb.mext.go.jp".equals(host)
                    ||"world.openfoodfacts.org".equals(host)||"fdc.nal.usda.gov".equals(host)
                    ||("www.aozora.gr.jp".equals(host)&&uri.getPath().matches("/cards/[0-9]{6}/card[0-9]+\\.html"))))throw new IllegalArgumentException();
                Intent intent=new Intent(Intent.ACTION_VIEW,uri);intent.addCategory(Intent.CATEGORY_BROWSABLE);startActivity(intent);
            }catch(Exception e){event("notice","无法打开资料，请检查链接或安装浏览器。");}
        });}
        @JavascriptInterface public String loadSettings(){try{return readSettings();}catch(Exception e){return "{\"providers\":[],\"active\":\"\",\"error\":\"API 配置无法解密，请重新填写。\"}";}}
        @JavascriptInterface public String saveSettings(String s){try{writeSettings(s);return "";}catch(Exception e){return "保存失败：请检查 HTTPS 地址和配置格式。";}}
        @JavascriptInterface public boolean supportsLocalPdf() { return LocalBooks.supportsPdf(); }
        @JavascriptInterface public void pickLocalBook() { runOnUiThread(()->openLocalBookPicker(null)); }
        @JavascriptInterface public void relinkLocalBook(String id) {
            if (LocalBooks.validId(id)) runOnUiThread(()->openLocalBookPicker(id));
        }
        @JavascriptInterface public void removeLocalBook(String id) {
            if (!LocalBooks.validId(id) || destroyed) return;
            try { localBooks.remove(id); }
            catch (IOException error) { event("notice", "无法清除本机正文。"); }
        }
        @JavascriptInterface public void openOnlineBook(String id, String token) {
            if (destroyed || id == null || token == null || !id.matches("aozora-[0-9]{1,8}")
                    || !token.matches("book-[0-9]{1,12}")) return;
            boolean accepted=submitNetwork(bookNetwork,()->{
                try {
                    JSONObject result=onlineBooks.open(id).put("token",token);
                    event("onlineBook",result);
                } catch (java.io.IOException error) {
                    event("onlineBook",obj("token",token,"error",error.getMessage()));
                } catch (Exception error) {
                    event("onlineBook",obj("token",token,"error","无法读取书源，请重试。"));
                }
            });
            if(!accepted)event("onlineBook",obj("token",token,"error","正在打开其他书籍，请稍后重试。"));
        }
        @JavascriptInterface public void searchOnlineBooks(String query, int offset, String token) {
            filterOnlineBooks(query,"",offset,token);
        }
        @JavascriptInterface public void filterOnlineBooks(String query, String style, int offset, String token) {
            if (!"".equals(style) && !"新仮名".equals(style) && !"旧仮名".equals(style)) return;
            if (destroyed || query == null || query.length()>100 || offset<0
                    || token == null || !token.matches("catalog-[0-9]{1,12}")) return;
            boolean accepted=submitNetwork(bookCatalogNetwork,()->{
                try {
                    event("onlineBookCatalog",onlineBooks.search(query,style,offset).put("token",token));
                    AozoraCatalog catalog=onlineBooks.catalog();
                    if(catalog.beginRefresh()) submitNetwork(bookCatalogRefresh,()->{
                        try {
                            catalog.refresh();
                            event("onlineBookCatalogRefresh","updated");
                        } catch (java.io.IOException error) {
                            android.util.Log.i("KotobloomBooks","Catalog refresh will retry in a later session.",error);
                        }
                    });
                }
                catch (java.io.IOException error) { event("onlineBookCatalog",obj("token",token,"error",error.getMessage())); }
                catch (Exception error) { event("onlineBookCatalog",obj("token",token,"error","书目暂时无法读取。")); }
            });
            if (!accepted) event("onlineBookCatalog",obj("token",token,"error","书目暂时无法读取。"));
        }
        @JavascriptInterface public void importUserDictionary() {
            runOnUiThread(()->{
                Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("*/*").putExtra(Intent.EXTRA_MIME_TYPES,
                                new String[]{"application/zip","application/x-zip-compressed","application/octet-stream"});
                try { startActivityForResult(intent,DICTIONARY_PICKER); }
                catch (RuntimeException error) { event("userDictionaryChanged",obj("error","无法打开词典文件选择器。")); }
            });
        }
        @JavascriptInterface public void listUserDictionaries(String token) {
            if (!dictionaryToken(token) || destroyed) return;
            if (!submitNetwork(dictionaryReads,()->{
                try { event("userDictionaryList",new JSONObject().put("token",token).put("items",userDictionaries.list())); }
                catch (Exception error) { event("userDictionaryList",obj("token",token,"error","暂时无法读取词典列表。")); }
            })) event("userDictionaryList",obj("token",token,"error","词典正在处理其他请求。"));
        }
        @JavascriptInterface public void lookupUserDictionaries(String candidates, String token) {
            if (!dictionaryToken(token) || destroyed || candidates==null || candidates.length()>60000) return;
            if (!submitNetwork(dictionaryReads,()->{
                try { event("userDictionaryLookup",new JSONObject().put("token",token).put("items",userDictionaries.lookup(candidates))); }
                catch (Exception error) { event("userDictionaryLookup",obj("token",token,"error","暂时无法读取导入的词典。")); }
            })) event("userDictionaryLookup",obj("token",token,"error","词典正在处理其他请求。"));
        }
        @JavascriptInterface public void removeUserDictionary(long id) {
            if (destroyed || id<1) return;
            if (!submitNetwork(dictionaryWrites,()->{
                try { userDictionaries.remove(id); event("userDictionaryChanged",obj("message","已移除词典。")); }
                catch (Exception error) { event("userDictionaryChanged",obj("error","词典移除失败。")); }
            })) event("userDictionaryChanged",obj("error","暂时无法移除词典。"));
        }
        @JavascriptInterface public void lookupOnlineBookWords(String query, String token) {
            if (destroyed || query == null || query.length()>96000 || token == null
                    || !token.matches("book-words-[0-9]{1,12}")) return;
            boolean accepted=submitNetwork(bookNetwork,()->{
                try { event("onlineBookWords",new JSONObject().put("token",token).put("matches",bookDictionary.lookup(query))); }
                catch (Exception error) { event("onlineBookWords",obj("token",token,"error","离线词典暂时无法读取。")); }
            });
            if (!accepted) event("onlineBookWords",obj("token",token,"error","离线词典正在处理另一页。"));
        }
        @JavascriptInterface public String saveFoodKey(String value) {
            if (destroyed || value == null || !value.matches("[A-Za-z0-9_-]{0,128}"))
                return "请检查 USDA API 密钥格式。";
            try { writeSecret("food-usda-key",value); return ""; }
            catch (Exception error) { return "密钥保存失败，请检查设备存储。"; }
        }
        @JavascriptInterface public boolean hasFoodKey() {
            try { return !destroyed && !readSecret("food-usda-key","").isEmpty(); }
            catch (Exception error) { return false; }
        }
        @JavascriptInterface public boolean hasOfflineFoodPack() {
            return !destroyed && offlineFoodPack.hasPack();
        }
        @JavascriptInterface public boolean isInstallingFoodPack() {
            return !destroyed && offlineFoodPack.isInstalling();
        }
        @JavascriptInterface public void chooseFoodPack() {
            runOnUiThread(()->{
                if (destroyed || offlineFoodPack.isInstalling()) return;
                Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("*/*");
                try { startActivityForResult(intent,FOOD_PACK_PICKER); }
                catch (android.content.ActivityNotFoundException error) {
                    event("foodPack",obj("error","这台设备无法打开文件选择器。"));
                }
            });
        }
        @JavascriptInterface public void checkPublishedFoodPack() {
            submitNetwork(foodPackFiles,()->{
                try {
                    publishedFoodPack=FoodPackRelease.check();
                    FoodPackRelease release=publishedFoodPack;
                    event("foodPack",release==null?obj("releaseStatus","unpublished"):
                        obj("releaseStatus","ready").put("size",release.bytes).put("installedSize",release.installedBytes)
                            .put("records",release.records));
                } catch (Exception error) {
                    publishedFoodPack=null;
                    event("foodPack",obj("releaseStatus","unavailable"));
                }
            });
        }
        @JavascriptInterface public void downloadPublishedFoodPack() {
            FoodPackRelease release=publishedFoodPack;
            if (release==null || offlineFoodPack.isInstalling()) {
                event("foodPack",obj("error","请先检查可用的离线食物库。"));
                return;
            }
            submitNetwork(foodPackFiles,()->{
                foodPackDownloadProgress(0);
                try {
                    long count=offlineFoodPack.downloadPublished(release,MainActivity.this::foodPackDownloadProgress,
                            MainActivity.this::foodPackProgress);
                    event("foodPack",new JSONObject(Collections.singletonMap("total",count)));
                } catch (IOException error) {
                    String detail=error.getMessage();
                    if(detail==null || !detail.matches("[\\p{IsHan}\\s，。]+")) detail="下载失败，请检查网络或剩余空间后重试。";
                    event("foodPack",obj("error",detail));
                } catch (Exception error) {
                    event("foodPack",obj("error","下载或安装失败，请重试。现有食物库仍可使用。"));
                }
            });
        }
        @JavascriptInterface public void downloadFoodPack(String address) {
            if (address==null || address.length()>4096 || offlineFoodPack.isInstalling()) return;
            submitNetwork(foodPackFiles,()->{
                foodPackProgress(0);
                try {
                    long count=offlineFoodPack.download(address,MainActivity.this::foodPackProgress);
                    event("foodPack",new JSONObject(Collections.singletonMap("total",count)));
                } catch (Exception error) {
                    event("foodPack",obj("error","下载或安装失败。请检查 HTTPS 下载链接、网络和剩余空间。"));
                }
            });
        }
        @JavascriptInterface public void removeFoodPack() {
            if (offlineFoodPack.isInstalling()) return;
            submitNetwork(foodPackFiles,()->{
                if (offlineFoodPack.remove()) event("foodPack",new JSONObject(Collections.singletonMap("removed",true)));
                else event("foodPack",obj("error","暂时无法移除，请稍后重试。"));
            });
        }
        @JavascriptInterface public void searchOfflineFood(String token, String query, int page) {
            if (destroyed || token==null || !token.matches("food-search-[a-z0-9-]{1,64}")
                    || query==null || query.length()>100 || page<1 || page>20) return;
            boolean accepted=submitNetwork(foodPackQueries,()->{
                try {
                    event("foodOnline",obj("token",token).put("data",offlineFoodPack.search(query,page)));
                } catch (Exception error) {
                    event("foodOnline",obj("token",token,"kind","invalid-pack"));
                }
            });
            if (!accepted) event("foodOnline",obj("token",token,"kind","busy"));
        }
        @JavascriptInterface public void searchFood(String token, String address) {
            if (destroyed || token == null || address == null || !token.matches("food-search-[a-z0-9-]{1,64}")) return;
            boolean accepted=submitNetwork(foodNetwork,()->{
                String version;
                try { version=getPackageManager().getPackageInfo(getPackageName(),0).versionName; }
                catch (android.content.pm.PackageManager.NameNotFoundException error) { version="unknown"; }
                String key="";
                try {
                    if (OnlineFood.isUsda(java.net.URI.create(address))) key=readSecret("food-usda-key","");
                } catch (Exception ignored) { }
                if (!key.matches("[A-Za-z0-9_-]{0,128}")) key="";
                event("foodOnline",OnlineFood.request(token,address,version,key));
            });
            if(!accepted)event("foodOnline",obj("token",token,"kind","busy"));
        }
        @JavascriptInterface public void searchActivityReference(String token, String group) {
            if(destroyed||token==null||!token.matches("activity-search-[a-z0-9-]{1,64}")||group==null
                    ||!group.matches("bicycling|conditioning-exercise|dancing|running|sports|walking|water-activities|winter-activities|home-activities|lawn-garden|transportation|video-games"))return;
            if(!submitNetwork(foodNetwork,()->{
                java.net.HttpURLConnection connection=null;
                try{
                    connection=(java.net.HttpURLConnection)new URL("https://pacompendium.com/"+group+"/").openConnection();
                    connection.setInstanceFollowRedirects(false);
                    connection.setConnectTimeout(6000);
                    connection.setReadTimeout(6000);
                    connection.setRequestProperty("User-Agent","Kotobloom (Android; https://github.com/ashinabattousai/Kotobloom)");
                    if(connection.getResponseCode()!=200)throw new IOException("Activity reference unavailable");
                    event("activityReference",obj("token",token,"html",readLimited(connection.getInputStream(),512*1024)));
                }catch(IOException failure){event("activityReference",obj("token",token));}
                finally{if(connection!=null)connection.disconnect();}
            }))event("activityReference",obj("token",token));
        }
        @JavascriptInterface public void chat(String payload) {
            final JSONObject request;
            try { request=new JSONObject(payload); }
            catch(JSONException e) { return; }
            String id=request.optString("id");
            if(!id.matches("req-[0-9]{1,14}"))return;
            if(!submitNetwork(chatNetwork,()->request(request,id)))
                event("api",obj("id",id,"error","已有请求正在处理，请稍后重试。"));
        }
        @JavascriptInterface public void speak(String text,String lang,float speed){speakTracked(text,lang,speed,"system-speech");}
        @JavascriptInterface public void speakOnline(String request){runOnUiThread(()->{prepareAudio(AudioSource.ONLINE_SPEECH);try{onlineSpeech.play(readSettings(),request);}catch(Exception e){event("notice","语音配置读取失败。");}});}
        @JavascriptInterface public void clearSpeechCache(){runOnUiThread(()->onlineSpeech.clearCache());}
        @JavascriptInterface public void speakTracked(String text,String lang,float speed,String token){runOnUiThread(()->{
            prepareAudio(AudioSource.SYSTEM_SPEECH);
            studySpeech.speak(text,lang,speed,token);
        });}
        @JavascriptInterface public void playAudio(String path, float speed) {
            if (path == null || !path.matches("audio/[a-zA-Z0-9_-]+\\.ogg")) {
                event("notice", "音频路径无效。");
                return;
            }
            runOnUiThread(() -> playPackagedAudio(path, speed, path));
        }
        @JavascriptInterface public void playLessonAudio(String id, float speed, String token) {
            if (id == null || !id.matches("(?:en|ja)-[a-z]{2,24}")) {
                event("audioError", obj("token", token, "error", "内置音频无法打开。"));
                return;
            }
            runOnUiThread(() -> playPackagedAudio("lesson-audio/" + id + ".ogg", speed, token));
        }
        @JavascriptInterface public void startLessonTake(String token) {
            runOnUiThread(() -> {
                prepareAudio(AudioSource.RECORDING);
                lessonRecording.start(token);
            });
        }
        @JavascriptInterface public void finishLessonTake(String token) {
            runOnUiThread(() -> lessonRecording.finish(token));
        }
        @JavascriptInterface public void cancelLessonTake() {
            runOnUiThread(() -> lessonRecording.cancel());
        }
        @JavascriptInterface public boolean keepLessonTake(String token, String id) {
            return lessonRecording.archiveTake(token, id);
        }
        @JavascriptInterface public boolean hasSavedLessonTake(String id) {
            return lessonRecording.hasArchivedTake(id);
        }
        @JavascriptInterface public boolean deleteSavedLessonTake(String id) {
            return lessonRecording.deleteArchivedTake(id);
        }
        @JavascriptInterface public void playLessonTake(String recordingToken, String playToken) {
            runOnUiThread(() -> MainActivity.this.playLessonTake(recordingToken, playToken));
        }
        @JavascriptInterface public void stopSpeech(){runOnUiThread(()->{onlineSpeech.stop();stopPlayer();studySpeech.stop();});}
        @JavascriptInterface public void listen(String lang,String target){runOnUiThread(()->{pendingSpeechLang=lang;pendingSpeechTarget=target;if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},7);else startListening();});}
        @JavascriptInterface public void captureCardAudio(String id, int start, int end, String token) {
            if (!validTapeRequest(token) || id==null || !id.matches("[a-zA-Z0-9-]{1,100}")) return;
            runCardMedia(token,()->obj("name",cardMedia.put(
                    CardAudioClip.decode(MainActivity.this,personalListening.sourceUri(id),start,end))));
        }
        @JavascriptInterface public void musicCardInfo(String id,String token) {
            if(!validTapeRequest(token)||!MusicCatalog.validId(id))return;
            runCardMedia(token,()->{
                MusicCatalog.Song song=cardSong(id);
                if(song.kind.equals("local"))return new JSONObject().put("available",true);
                try(FileInputStream ignored=new MusicMediaCache(MainActivity.this).open(id,"audio")){
                    return new JSONObject().put("available",true);
                }catch(IOException missing){return new JSONObject().put("available",false);}
            });
        }
        @JavascriptInterface public void captureMusicCardAudio(String id,int start,int end,String token) {
            if(!validTapeRequest(token)||!MusicCatalog.validId(id))return;
            runCardMedia(token,()->{
                MusicCatalog.Song song=cardSong(id);
                byte[] clip;
                if(song.kind.equals("local"))clip=CardAudioClip.decode(MainActivity.this,song.uri,start,end);
                else try(FileInputStream input=new MusicMediaCache(MainActivity.this).open(id,"audio")){
                    clip=CardAudioClip.decode(input.getFD(),start,end);
                }
                return obj("name",cardMedia.put(clip));
            });
        }
        @JavascriptInterface public void availableCardMedia(String names, String token) {
            if (!validTapeRequest(token) || names==null || names.length()>800000) return;
            runCardMedia(token,()->new JSONObject().put("available",cardMedia.available(new JSONArray(names))));
        }
        @JavascriptInterface public void removeCardMedia(String names, String keep, String token) {
            if (!validTapeRequest(token) || names==null || keep==null || names.length()>800000 || keep.length()>800000) return;
            runCardMedia(token,()->{
                cardMedia.remove(new JSONArray(names),new JSONArray(keep));
                return new JSONObject();
            });
        }
        @JavascriptInterface public void commitCardBackup(String key, String token) {
            if (!validTapeRequest(token) || key==null || key.length()>80) return;
            runCardMedia(token,()->{
                cardMedia.commit(key);
                return new JSONObject();
            });
        }
        @JavascriptInterface public void discardCardBackup(String key) {
            if (key!=null && key.length()<=80) submitNetwork(backupFiles,()->cardMedia.discard(key));
        }
        @JavascriptInterface public void exportCardBackup(String text, String files) {
            try {
                byte[] contents=text.getBytes(StandardCharsets.UTF_8);
                if (contents.length>BACKUP_SIZE_LIMIT || files.length()>800000) throw new IOException();
                JSONArray media=new JSONArray(files);
                runOnUiThread(()->openBackupPicker(true,contents,media));
            } catch (Exception error) { event("notice","备份清单无效或太大。"); }
        }
        @JavascriptInterface public void exportBackup(String text) {
            byte[] contents=text.getBytes(StandardCharsets.UTF_8);
            if(contents.length>BACKUP_SIZE_LIMIT){event("notice","备份超过 16 MB，无法创建文件。");return;}
            runOnUiThread(()->openBackupPicker(true,contents,null));
        }
        @JavascriptInterface public void importBackup() {
            runOnUiThread(()->openBackupPicker(false,null,null));
        }
        @JavascriptInterface public void ttsSettings(){runOnUiThread(()->{try{startActivity(new Intent("com.android.settings.TTS_SETTINGS"));}catch(Exception e){event("notice","请在系统设置中搜索“文字转语音”。");}});}
        @JavascriptInterface public void japaneseVoiceData(){runOnUiThread(()->{
            Intent install=new Intent(android.speech.tts.TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA);
            install.setPackage(StudySpeech.GOOGLE_ENGINE);
            try { startActivity(install); }
            catch (RuntimeException error) { ttsSettings(); }
        });}
    }
    private void startListening(){
        prepareAudio(AudioSource.RECORDING);
        Intent i=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);i.putExtra(RecognizerIntent.EXTRA_LANGUAGE,pendingSpeechLang);i.putExtra(RecognizerIntent.EXTRA_PROMPT,"请说出你想练习的内容");i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,1);
        try{startActivityForResult(i,8);}catch(Exception e){event("notice","这台设备没有可用的系统语音识别服务。可输入跟读文本，或安装支持英日语的识别服务。");}
    }
    private void playPackagedAudio(String path, float speed, String token) {
        prepareAudio(AudioSource.LOCAL_CLIP);
        try (AssetFileDescriptor audio = getAssets().openFd(path)) {
            player = new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            player.setDataSource(audio.getFileDescriptor(), audio.getStartOffset(), audio.getLength());
            player.setOnPreparedListener(current -> {
                if (player != current) return;
                try {
                    current.setPlaybackParams(new PlaybackParams().setSpeed(Math.max(.5f, Math.min(1.2f, speed))));
                    current.start();
                    event("audioStarted", token);
                } catch (IllegalStateException | IllegalArgumentException e) {
                    packagedAudioError(token);
                }
            });
            player.setOnCompletionListener(current -> {
                if (player != current) return;
                stopPlayer();
                event("audioEnded", token);
            });
            player.setOnErrorListener((current, what, extra) -> {
                if (player == current) packagedAudioError(token);
                return true;
            });
            player.prepareAsync();
        } catch (Exception e) {
            packagedAudioError(token);
        }
    }

    private void packagedAudioError(String token) {
        stopPlayer();
        event("audioError", obj("token", token, "error", "内置音频无法播放，请检查安装包。"));
    }

    private void playLessonTake(String recordingToken, String playToken) {
        prepareAudio(AudioSource.LOCAL_CLIP);
        File take = lessonRecording.getTake(recordingToken);
        if (take == null) {
            event("audioError", obj("token", playToken, "error", "这次录音已不可用，请重新录一遍。"));
            return;
        }
        try {
            player = new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            player.setDataSource(take.getAbsolutePath());
            player.setOnPreparedListener(current -> {
                if (player != current) return;
                try {
                    current.start();
                    event("audioStarted", playToken);
                } catch (IllegalStateException e) {
                    lessonPlaybackError(playToken);
                }
            });
            player.setOnCompletionListener(current -> {
                if (player != current) return;
                stopPlayer();
                event("audioEnded", playToken);
            });
            player.setOnErrorListener((current, what, extra) -> {
                if (player == current) lessonPlaybackError(playToken);
                return true;
            });
            player.prepareAsync();
        } catch (Exception e) {
            lessonPlaybackError(playToken);
        }
    }

    private void lessonPlaybackError(String token) {
        stopPlayer();
        event("audioError", obj("token", token, "error", "录音播放失败，请重新录一遍。"));
    }

    @Override public void onRequestPermissionsResult(int req,String[] permissions,int[] result){super.onRequestPermissionsResult(req,permissions,result);if(req==ANKI_PERMISSION_REQUEST){ankiPermission(result.length>0&&result[0]==PackageManager.PERMISSION_GRANTED);return;}if(req==LessonRecording.PERMISSION_REQUEST){lessonRecording.permissionResult(result.length>0&&result[0]==PackageManager.PERMISSION_GRANTED);return;}if(req==7){if(result.length>0&&result[0]==PackageManager.PERMISSION_GRANTED)startListening();else event("notice","未获得麦克风权限，仍可使用文字练习。");}}
    private static String readLimited(InputStream in,int max)throws IOException{try(InputStream source=in;ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] buf=new byte[8192];int n,total=0;while((n=source.read(buf))!=-1){total+=n;if(total>max)throw new IOException("内容过大");out.write(buf,0,n);}return out.toString("UTF-8");}}
    private interface NovelTask { JSONObject run() throws Exception; }

    private void phase6(String token,NovelTask task){
        if(destroyed)return;
        try{replyPhase6(token,task.run(),null);}
        catch(IOException error){replyPhase6(token,null,error.getMessage());}
        catch(Exception error){replyPhase6(token,null,"无法完成当前操作。");}
    }

    private void replyPhase6(String token,JSONObject value,String error){
        JSONObject result=value==null?new JSONObject():value;
        MusicCatalog.put(result,"token",token);
        if(error!=null)MusicCatalog.put(result,"error",error);
        event("phase6Result",result);
    }

    private void startAnkiExport(JSONObject input,String token){
        if(input.optString("type").equals("droid")&&checkSelfPermission(AnkiOptionalExport.PERMISSION)!=PackageManager.PERMISSION_GRANTED){
            if(pendingAnkiToken!=null){replyPhase6(token,null,"请先完成 AnkiDroid 授权。");return;}
            if(getPackageManager().resolveContentProvider("com.ichi2.anki.flashcards",0)==null){
                replyPhase6(token,null,"请先安装并打开 AnkiDroid。");return;
            }
            pendingAnkiToken=token;pendingAnki=input;
            requestPermissions(new String[]{AnkiOptionalExport.PERMISSION},ANKI_PERMISSION_REQUEST);
            return;
        }
        if(!submitNetwork(ankiNetwork,()->phase6(token,()->ankiExport.export(input))))
            replyPhase6(token,null,"Anki 导出暂不可用。");
    }

    private void ankiPermission(boolean granted){
        String token=pendingAnkiToken;
        JSONObject request=pendingAnki;
        pendingAnkiToken=null;pendingAnki=null;
        if(token==null)return;
        if(granted)startAnkiExport(request,token);
        else replyPhase6(token,null,"未授权访问 AnkiDroid，词卡已保留在本机。");
    }

    private void runNovel(String token,NovelTask task){
        if(!submitNetwork(novelNetwork,()->{
            try{replyNovel(token,task.run(),null);}
            catch(IOException error){replyNovel(token,null,error.getMessage());}
            catch(Exception error){replyNovel(token,null,"无法读取书源，请检查当前来源。");}
        }))replyNovel(token,null,"书源正在处理其他操作。");
    }

    private void replyNovel(String token,JSONObject result,String error){
        JSONObject data=result==null?new JSONObject():result;
        MusicCatalog.put(data,"token",token);
        if(error!=null)MusicCatalog.put(data,"error",error);
        event("novelResult",data);
    }

    private void pickNovelSource(String token){
        if(novelPicker!=null){replyNovel(token,null,"请先完成文件选择。");return;}
        Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("*/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try{
            startActivityForResult(intent,NOVEL_PICKER);
            novelPicker=token;
        }catch(RuntimeException error){replyNovel(token,null,"无法打开系统文件选择器。");}
    }

    private void novelPicked(int result,Intent data){
        String token=novelPicker;
        novelPicker=null;
        if(token==null)return;
        Uri uri=data==null?null:data.getData();
        if(result!=RESULT_OK||uri==null||!"content".equals(uri.getScheme())){
            replyNovel(token,obj("cancelled","true"),null);
            return;
        }
        runNovel(token,()->novelSources.inspect(uri));
    }

    private void theaterCommand(String action,JSONObject input,String token) {
        switch(action){
            case "layout":{
                int width=Math.max(0,Math.min(6000,input.optInt("width")));
                int height=Math.max(0,Math.min(6000,input.optInt("height")));
                runOnUiThread(()->{
                    setTheaterUnderlay(width>0 && height>0);
                    theater.layout(input.optInt("x"),input.optInt("y"),width,height);
                });
                return;
            }
            case "leave":runOnUiThread(()->{
                anime.cancel();theater.leave();resetCinemaWindow();
                setTheaterUnderlay(false);
            });return;
            case "play":runOnUiThread(()->{if(theater.matches(token)){if(input.optBoolean("value"))prepareAudio(AudioSource.THEATER);theater.play(input.optBoolean("value"));}});return;
            case "cinema":runOnUiThread(()->{if(theater.matches(token))cinemaWindow(input);});return;
            case "cinemaPip":runOnUiThread(()->{if(theater.matches(token))theaterPip();});return;
            case "lookup":runOnUiThread(()->{if(theater.matches(token))theater.lookup(input.optBoolean("value"));});return;
            case "seek":runOnUiThread(()->{if(theater.matches(token))theater.seek(input.optInt("at"),input.optInt("serial"));});return;
            case "rate":runOnUiThread(()->{if(theater.matches(token))theater.rate((float)input.optDouble("rate",1));});return;
            case "loop":runOnUiThread(()->{if(theater.matches(token))theater.singleLoop(input.optInt("start"),input.optInt("end"));});return;
            case "open":runOnUiThread(()->{
                String id=input.optString("id");
                listeningRoom.stopFollower();
                prepareAudio(AudioSource.THEATER);
                anime.cancel();
                if(!id.startsWith("anime-"))resetCinemaWindow();
                theater.open(id,token,input.optInt("at"),()->id.startsWith("anime-")?anime.play(id,input.optBoolean("reuse")):videoSources.play(id));
            });return;
            case "pick":runOnUiThread(()->pickTheater(input.optString("kind"),token));return;
            default:break;
        }
        if(action.startsWith("anime")){
            // A selected show and local commands must not queue behind provider searches.
            boolean local=action.equals("animePrepare")||action.equals("animeRules")||action.startsWith("animeDownload");
            boolean directory=action.equals("animeFetch")&&input.optBoolean("directory");
            if(!submitNetwork(local?videoFiles:directory?animeDirectory:animeNetwork,()->{
                try{theaterReply(action,token,anime.command(action,input),null);}
                catch(java.net.SocketTimeoutException e){theaterReply(action,token,null,"片源连接超时。");}
                catch(IOException e){theaterReply(action,token,null,e.getMessage()==null?"无法连接片源。":e.getMessage());}
                catch(Exception e){theaterReply(action,token,null,"片源数据格式不匹配。");}
            }))theaterReply(action,token,null,"片源正忙。");
            return;
        }
        if(!submitNetwork(videoFiles,()->{
            try{
                JSONObject data;
                switch(action){
                    case "library":data=new JSONObject().put("items",videoSources.library());break;
                    case "remove":
                        videoSources.forget(input.getString("id"));
                        data=new JSONObject().put("items",videoSources.library());break;
                    default:
                        throw new IOException("该来源已停用。");
                }
                theaterReply(action,token,data,null);
            }catch(IOException error){theaterReply(action,token,null,error.getMessage());}
            catch(Exception error){theaterReply(action,token,null,"无法读取这个放映室来源。");}
        }))theaterReply(action,token,null,"放映室暂不可用。");
    }

    private void theaterReply(String action,String token,JSONObject data,String error){
        if(data==null)data=new JSONObject();
        MusicCatalog.put(data,"action",action);
        MusicCatalog.put(data,"token",token);
        if(error!=null)MusicCatalog.put(data,"error",error);
        event("theaterResult",data);
    }

    private void pickTheater(String kind,String token){
        if(theaterPick!=null){theaterReply("pick",token,null,"请先完成上次文件选择。");return;}
        if(!Arrays.asList("video","main","secondary","comments").contains(kind))return;
        Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(kind.equals("video")?"video/*":"*/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        if(kind.equals("video"))intent.addFlags(Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        try{
            startActivityForResult(intent,THEATER_PICKER);
            theaterPick=kind;theaterPickToken=token;
        }catch(RuntimeException error){theaterReply("pick",token,null,"无法打开系统文件选择器。");}
    }

    private void theaterPicked(int result,Intent data){
        String kind=theaterPick, token=theaterPickToken;
        theaterPick=theaterPickToken=null;
        Uri uri=data==null?null:data.getData();
        if(kind==null)return;
        if(result!=RESULT_OK||uri==null||!"content".equals(uri.getScheme())){
            JSONObject cancelled=new JSONObject();
            MusicCatalog.put(cancelled,"cancelled",true);
            theaterReply("pick",token,cancelled,null);return;
        }
        if(!submitNetwork(videoFiles,()->{
            try{
                JSONObject value;
                if(kind.equals("video")){
                    getContentResolver().takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    value=videoSources.addLocal(uri);
                }else value=new JSONObject().put("text",VideoSources.readSubtitle(getContentResolver().openInputStream(uri)));

                theaterReply("pick",token,value,null);
            }catch(IOException error){theaterReply("pick",token,null,error.getMessage());}
            catch(Exception error){theaterReply("pick",token,null,"无法读取选中的文件。");}
        }))theaterReply("pick",token,null,"放映室暂不可用。");
    }

    private MusicCatalog.Song cardSong(String id) throws IOException {
        for(MusicCatalog.Song song:new MusicCatalog(this).list())if(song.id.equals(id))return song;
        throw new IOException("这首歌已不在本机曲库。");
    }

    private interface CardMediaTask { JSONObject run() throws Exception; }

    private boolean validTapeRequest(String token) {
        return !destroyed && token!=null && token.matches("tape-[0-9]{1,12}");
    }

    private void runCardMedia(String token, CardMediaTask task) {
        if (!submitNetwork(backupFiles,()->{
            try { event("tapeMedia",task.run().put("token",token)); }
            catch (IOException error) { event("tapeMedia",obj("token",token,"error",error.getMessage())); }
            catch (Exception error) { event("tapeMedia",obj("token",token,"error","无法处理词卡原声。")); }
        })) event("tapeMedia",obj("token",token,"error","词卡媒体服务暂不可用。"));
    }

    private void openBackupPicker(boolean export, byte[] contents, JSONArray media) {
        if (destroyed) return;
        if (pendingBackupPicker != 0) {
            event("notice","请先完成当前文件选择。");
            return;
        }
        int request = export ? 10 : 11;
        Intent intent = new Intent(export ? Intent.ACTION_CREATE_DOCUMENT : Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(export ? (media==null?"application/json":"application/zip") : "*/*");
        if (export) {
            String date = new java.text.SimpleDateFormat("yyyyMMdd",Locale.ROOT).format(new Date());
            intent.putExtra(Intent.EXTRA_TITLE,"放課後テープ-学习备份-"+date+(media==null?".json":".kotobackup.zip"));
        }
        try {
            startActivityForResult(intent,request);
            pendingBackupPicker=request;
            pendingBackupContents=contents;
            pendingBackupMedia=media;
        } catch (RuntimeException e) {
            event("notice","未找到系统文件选择器。");
        }
    }

    private void backupPicked(int request, int result, Intent data) {
        if (pendingBackupPicker != request) return;
        byte[] contents=pendingBackupContents;
        JSONArray media=pendingBackupMedia;
        pendingBackupMedia=null;
        pendingBackupPicker=0;
        pendingBackupContents=null;
        Uri uri=data==null?null:data.getData();
        if (result!=RESULT_OK || uri==null) return;
        boolean accepted=submitNetwork(backupFiles,()->{
            try {
                if (request==10) {
                    try (OutputStream out=getContentResolver().openOutputStream(uri)) {
                        if (out==null) throw new IOException();
                        if (media==null) out.write(contents); else cardMedia.exportArchive(contents,media,out);
                    }
                    event("notice","学习备份已保存。");
                } else {
                    try (InputStream raw=getContentResolver().openInputStream(uri)) {
                        if (raw==null) throw new IOException("无法读取备份文件。");
                        java.io.BufferedInputStream input=new java.io.BufferedInputStream(raw);
                        input.mark(4);
                        boolean zip=input.read()==0x50&&input.read()==0x4b&&input.read()==0x03&&input.read()==0x04;
                        input.reset();
                        if (zip) event("tapeBackup",cardMedia.prepareArchive(input,BACKUP_SIZE_LIMIT));
                        else event("import",readLimited(input,BACKUP_SIZE_LIMIT));
                    }
                }
            } catch (Exception e) {
                event("notice","文件操作失败，请检查文件大小和存储空间。");
            }
        });
        if (!accepted) event("notice","无法处理备份，请重试。");
    }

    private void openLocalBookPicker(String restoreId) {
        Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("*/*").putExtra(Intent.EXTRA_MIME_TYPES,LocalBooks.supportsPdf()
                        ? new String[]{"text/plain","application/epub+zip","application/pdf","application/octet-stream"}
                        : new String[]{"text/plain","application/epub+zip","application/octet-stream"});
        relinkLocalBook=restoreId;
        try { startActivityForResult(intent,restoreId == null ? LocalBooks.REQUEST : LocalBooks.RELINK_REQUEST); }
        catch (android.content.ActivityNotFoundException error) {
            relinkLocalBook=null;
            event("localBookImported",obj("error","无法打开文件选择器。"));
        }
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putString("relinkLocalBook",relinkLocalBook);
        state.putString("pendingCue", themeCues.pending());
    }

    private static boolean dictionaryToken(String token) {
        return token!=null && token.matches("dictionary-[0-9]{1,12}");
    }

    private void dictionaryPicked(int result, Intent data) {
        Uri uri=data==null?null:data.getData();
        if (result!=RESULT_OK || uri==null) {
            event("userDictionaryChanged",obj("cancelled", "true"));
            return;
        }
        event("userDictionaryChanged",obj("importing","true"));
        if (!submitNetwork(dictionaryWrites,()->{
            try (InputStream input=getContentResolver().openInputStream(uri)) {
                if (input==null) throw new IOException("无法打开词典文件。");
                userDictionaries.importDictionary(input);
                event("userDictionaryChanged",obj("message","词典已导入。"));
            } catch (IOException error) {
                event("userDictionaryChanged",obj("error","无法导入词典，请检查 ZIP 格式和设备空间。"));
            } catch (Exception error) {
                event("userDictionaryChanged",obj("error","词典损坏或格式不受支持。"));
            }
        })) event("userDictionaryChanged",obj("error","暂时无法导入词典，请重试。"));
    }

    private void foodPackDownloadProgress(long bytes) {
        event("foodPack",new JSONObject(Collections.singletonMap("downloaded",bytes)));
    }

    private void foodPackProgress(long bytes) {
        event("foodPack",new JSONObject(Collections.singletonMap("bytes",bytes)));
    }

    @Override protected void onActivityResult(int req,int result,Intent data) {
        super.onActivityResult(req,result,data);
        if (req == ThemeCues.PICK) {
            themeCues.imported(result == RESULT_OK && data != null ? data.getData() : null);
            return;
        }
        if(req==FOOD_PACK_PICKER){
            Uri uri=result==RESULT_OK&&data!=null ? data.getData() : null;
            if (uri==null) { event("foodPack",new JSONObject(Collections.singletonMap("cancelled",true))); return; }
            if (!"content".equals(uri.getScheme())) {
                event("foodPack",obj("error","请通过系统文件选择器重新选择数据包。"));
                return;
            }
            submitNetwork(foodPackFiles,()->{
                foodPackProgress(0);
                try {
                    long count=offlineFoodPack.install(getContentResolver().openInputStream(uri),this::foodPackProgress);
                    event("foodPack",new JSONObject(Collections.singletonMap("total",count)));
                } catch (java.util.zip.ZipException error) {
                    event("foodPack",obj("error","数据包文件格式不对或下载不完整。"));
                } catch (IOException error) {
                    event("foodPack",obj("error","数据包无法安装，请检查下载是否完整和设备剩余空间。"));
                } catch (Exception error) {
                    event("foodPack",obj("error","安装校验未通过，原有食物库仍可使用。"));
                }
            });
            return;
        }
        if(req==THEATER_PICKER){theaterPicked(result,data);return;}
        if(req==NOVEL_PICKER){novelPicked(result,data);return;}
        if (req==DICTIONARY_PICKER) { dictionaryPicked(result,data); return; }
        if (req==LocalBooks.REQUEST || req==LocalBooks.RELINK_REQUEST) {
            String restoreId=req==LocalBooks.RELINK_REQUEST ? relinkLocalBook : null;
            relinkLocalBook=null;
            if(result==RESULT_OK&&data!=null&&data.getData()!=null) {
                if (req==LocalBooks.RELINK_REQUEST && !LocalBooks.validId(restoreId)) {
                    event("localBookImported",obj("error","请重新关联正文。"));
                    return;
                }
                Uri uri=data.getData();
                if(!submitNetwork(bookNetwork,()->{
                    try {
                        JSONObject imported=localBooks.importBook(uri,restoreId);
                        imported.put("relinked",restoreId!=null);
                        event("localBookImported",imported);
                    }
                    catch (IOException error) { event("localBookImported",obj("error",error.getMessage())); }
                    catch (Exception error) { event("localBookImported",obj("error","无法读取所选本地读物。")); }
                })) event("localBookImported",obj("error","正在读取其他书籍，请稍后重试。"));
            }
            return;
        }
        if(music.picked(req,result,data))return;
        if (req==CoverPicker.REQUEST) { coverPicker.picked(result,data); return; }
        if (req==PersonalListening.REQUEST) { personalListening.picked(result,data); return; }
        if (req==10 || req==11) { backupPicked(req,result,data); return; }
        if (req==8 && result==RESULT_OK && data!=null) {
            ArrayList<String> matches=data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (matches!=null&&!matches.isEmpty())
                event("recognition",obj("target",pendingSpeechTarget,"text",matches.get(0)));
        }
    }
    private void request(JSONObject req,String id){
        HttpsURLConnection conn=null;
        try{
            JSONObject settings=new JSONObject(readSettings());JSONArray ps=settings.getJSONArray("providers");JSONObject provider=null;
            for(int i=0;i<ps.length();i++)if(ps.getJSONObject(i).getString("id").equals(req.getString("provider")))provider=ps.getJSONObject(i);
            if(provider==null)throw new IOException("请先在设置中添加并选择 API 服务。");
            String endpoint=provider.getString("url").replaceAll("/+$","");if(!endpoint.endsWith("/chat/completions"))endpoint+="/chat/completions";
            URL url=new URL(endpoint);if(!url.getProtocol().equals("https")||url.getUserInfo()!=null)throw new IOException("API 地址必须使用 HTTPS。");
            conn=(HttpsURLConnection)url.openConnection();conn.setRequestMethod("POST");conn.setInstanceFollowRedirects(false);conn.setConnectTimeout(20000);conn.setReadTimeout(60000);conn.setDoOutput(true);conn.setRequestProperty("Content-Type","application/json; charset=utf-8");conn.setRequestProperty("Authorization","Bearer "+provider.getString("key"));
            JSONObject body=new JSONObject();body.put("model",provider.getString("model"));body.put("messages",req.getJSONArray("messages"));body.put("stream",false);
            try(OutputStream out=conn.getOutputStream()){out.write(body.toString().getBytes(StandardCharsets.UTF_8));}
            int status=conn.getResponseCode();if(status<200||status>=300){String detail=status==401||status==403?"请检查密钥和模型权限。":status==429?"额度不足或请求过快，请稍后再试。":status==404?"请检查 API 地址和模型名。":status>=300&&status<400?"服务返回了重定向，请直接填写最终 HTTPS 接口地址。":"请检查服务状态和配置。";throw new IOException("HTTP "+status+"："+detail);}
            JSONObject result=new JSONObject(readLimited(conn.getInputStream(),1024*1024));String content=result.getJSONArray("choices").getJSONObject(0).getJSONObject("message").optString("content","");if(content.isEmpty())throw new IOException("接口没有返回文字；请使用兼容 Chat Completions 的文本模型。");
            event("api",obj("id",id,"text",content));
        }catch(Exception e){String message=e instanceof java.net.SocketTimeoutException?"请求超时，请重试或切换服务。":e instanceof javax.net.ssl.SSLException?"HTTPS 连接失败，请检查证书、网络或服务地址。":e instanceof java.net.UnknownHostException?"无法解析服务地址，请检查网络和域名。":e instanceof IOException?e.getMessage():"返回格式不兼容，请检查服务是否支持 Chat Completions。";event("api",obj("id",id,"error",message==null?"请求失败，请检查网络。":message));}
        finally{if(conn!=null)conn.disconnect();}
    }
    @Override public void onUserInteraction(){
        super.onUserInteraction();
        if(readerWindow!=null)readerWindow.interacted();
    }
    @Override public boolean dispatchKeyEvent(android.view.KeyEvent event){
        if(readerWindow!=null&&readerWindow.key(event))return true;
        if(event.getKeyCode()==android.view.KeyEvent.KEYCODE_ESCAPE){
            if(event.getAction()==android.view.KeyEvent.ACTION_UP&&!event.isCanceled()) onBackPressed();
            return true;
        }
        return super.dispatchKeyEvent(event);
    }
    @Override public void onBackPressed(){
        if(web==null||destroyed){moveTaskToBack(true);return;}
        web.evaluateJavascript("typeof window.appBack==='function' && (window.appBack(),true)",handled->{
            if(!destroyed&&"false".equals(handled))moveTaskToBack(true);
        });
    }
    @Override protected void onResume(){super.onResume();readerWindow.foreground(true);theater.foreground(true);music.visibility(true);studyForeground=true;event("studyForeground","true");}
    @Override protected void onPause(){mediaExamples.close();readerWindow.foreground(false);theater.foreground(isInPictureInPictureMode());music.visibility(false);studyForeground=false;event("studyForeground","false");super.onPause();}
    @Override protected void onStop(){personalListening.pause();lessonRecording.interrupt();onlineSpeech.stop();stopPlayer();studySpeech.stop();event("audioSuspended","");super.onStop();}
    @Override protected void onDestroy(){destroyed=true;themeCues.close();readerWindow.leave();if(appUpdater!=null)appUpdater.close();listeningRoom.close();syncNetwork.shutdownNow();ankiNetwork.shutdownNow();novelLogin.close();novelNetwork.shutdownNow();anime.close();animeNetwork.shutdownNow();animeDirectory.shutdownNow();theater.close();videoFiles.shutdownNow();music.close();personalListening.close();coverPicker.close();lessonRecording.clear();onlineSpeech.destroy();stopPlayer();studySpeech.close();gameNetwork.shutdownNow();gameScans.shutdownNow();gameCovers.shutdownNow();foodNetwork.shutdownNow();foodPackFiles.shutdownNow();foodPackQueries.shutdownNow();bookNetwork.shutdownNow();bookCatalogNetwork.shutdownNow();bookCatalogRefresh.shutdownNow();chatNetwork.shutdownNow();backupFiles.execute(()->cardMedia.close());backupFiles.shutdown();dictionaryReads.shutdownNow();dictionaryWrites.shutdownNow();web.removeJavascriptInterface("Android");web.destroy();super.onDestroy();}
}
