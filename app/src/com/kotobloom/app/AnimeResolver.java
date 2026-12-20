package com.kotobloom.app;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.URI;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.json.JSONObject;
import org.json.JSONTokener;

/** Resolves one public episode page at a time, outside the app's privileged WebView. */
final class AnimeResolver {
    private final Activity activity;
    private final Handler ui=new Handler(Looper.getMainLooper());
    private volatile boolean closed;
    private volatile int generation;
    private Session active;

    AnimeResolver(Activity activity){this.activity=activity;}

    // Called by StudyVideoHost's preparation worker, never by the main looper.
    VideoSources.Playable resolve(String episodeUrl,JSONObject rule) throws IOException {
        int start=generation;
        if(closed||Looper.myLooper()==Looper.getMainLooper())throw new IOException("播放器暂不可用。");
        if(!https(episodeUrl))throw new IOException("播放页地址无效。");
        AnimeSources.remote(episodeUrl);
        Session session=new Session(episodeUrl,rule);
        ui.post(()->{
            if(closed||start!=generation||activity.isFinishing()||activity.isDestroyed()){
                session.fail("已取消播放。");
                return;
            }
            active=session;
            try{session.start();}
            catch(RuntimeException e){session.fail("无法启动视频网页，请检查系统 WebView。");}
        });
        try{
            String url=session.result.get(18,TimeUnit.SECONDS);
            if(!episodeUrl.equals(url))AnimeSources.remote(url);
            if(start!=generation)throw new IOException("已取消播放。");
            return new VideoSources.Playable(url,session.headers);
        }catch(InterruptedException e){
            Thread.currentThread().interrupt();
            throw new IOException("已取消播放。");
        }catch(ExecutionException e){
            throw new IOException(e.getCause().getMessage());
        }catch(TimeoutException e){
            throw new IOException("未找到可直接播放的视频，请切换线路或番剧源。");
        }finally{
            ui.post(session::dispose);
        }
    }

    void cancel(){
        generation++;
        if(active!=null){
            active.fail("已取消播放。");
            active.dispose();
        }
    }

    void close(){closed=true;cancel();}

    private static boolean https(String url){
        if(url==null||url.length()>8192)return false;
        try{
            URI u=URI.create(url);
            String host=u.getHost();
            return "https".equalsIgnoreCase(u.getScheme())&&u.getRawUserInfo()==null&&host!=null
                    &&!"appassets.androidplatform.net".equalsIgnoreCase(host)
                    &&!"localhost".equalsIgnoreCase(host);
        }catch(IllegalArgumentException e){return false;}
    }

    private static boolean media(String url){
        if(!https(url))return false;
        String path=URI.create(url).getPath().toLowerCase(Locale.ROOT);
        return path.endsWith(".m3u8")||path.endsWith(".mp4")||path.endsWith(".m4v");
    }

    // Read only public video elements and iframe parameters, including dynamically inserted players.
    private static final String INSPECT=
            "(()=>{for(const v of document.querySelectorAll('video,video source')){"
            +"const s=v.currentSrc||v.src;if(s&&s.startsWith('https://'))return s;}"
            +"for(const f of document.querySelectorAll('iframe[src]')){try{"
            +"for(const s of new URL(f.src).searchParams.values())"
            +"if(/^https:\\/\\//i.test(s)&&/\\.(m3u8|mp4|m4v)$/i.test(new URL(s).pathname))return s;"
            +"}catch(e){}}return null})()";

    private final class Session extends WebViewClient {
        final String episode;
        final String agent,referer;
        final Map<String,String> headers=new HashMap<>();
        final CompletableFuture<String> result=new CompletableFuture<>();
        final Runnable scan=this::scan;
        WebView view;

        Session(String episode,JSONObject rule){
            this.episode=episode;
            String ua=rule.optString("userAgent","").trim();
            agent=ua.length()<=512&&ua.matches("[ -~]*")?ua:"";
            String ref=rule.optString("referer","").trim();
            referer=https(ref)?ref:"";
        }

        void start(){
            headers.put("User-Agent",agent.isEmpty()?WebSettings.getDefaultUserAgent(activity):agent);
            if(!referer.isEmpty())headers.put("Referer",referer);
            if(media(episode)){result.complete(episode);return;}
            view=new WebView(activity);
            WebSettings settings=view.getSettings();
            settings.setAllowContentAccess(false);
            settings.setAllowFileAccess(false);
            settings.setGeolocationEnabled(false);
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            settings.setMediaPlaybackRequiresUserGesture(true);
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setUserAgentString(headers.get("User-Agent"));
            settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
            CookieManager.getInstance().setAcceptThirdPartyCookies(view,false);
            view.setWebViewClient(this);
            view.loadUrl(episode,new HashMap<>(headers));
            ui.postDelayed(scan,450);
        }

        void scan(){
            if(view==null||result.isDone())return;
            view.evaluateJavascript(INSPECT,raw->{
                if(view==null||result.isDone())return;
                if(raw!=null)try{
                    Object found=new JSONTokener(raw).nextValue();
                    if(found instanceof String&&https((String)found))accept((String)found,null);
                }catch(org.json.JSONException ignored){}
                if(!result.isDone())ui.postDelayed(scan,600);
            });
        }

        void accept(String url,String requestReferer){
            if(view==null||result.isDone())return;
            if(referer.isEmpty())headers.put("Referer",https(requestReferer)?requestReferer:episode);
            result.complete(url);
        }

        @Override public boolean shouldOverrideUrlLoading(WebView browser,WebResourceRequest request){
            return !https(request.getUrl().toString());
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView browser,WebResourceRequest request){
            // Chromium invokes this callback on a worker thread.
            String url=request.getUrl().toString();
            if(!result.isDone()&&https(url))try{
                AnimeSources.remote(url);
                Map<String,String> fields=request.getRequestHeaders();
                boolean video="video".equalsIgnoreCase(fields.get("Sec-Fetch-Dest"));
                if(!"GET".equals(request.getMethod())||(!video&&!media(url)))return null;
                String ref=fields.get("Referer");
                ui.post(()->accept(url,ref));
            }catch(IOException ignored){}
            return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",
                    Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
        }

        @Override public void onReceivedError(WebView browser,WebResourceRequest request,WebResourceError error){
            if(request.isForMainFrame())fail("无法打开播放页，请检查网络或切换线路。");
        }

        @Override public void onReceivedHttpError(WebView browser,WebResourceRequest request,WebResourceResponse response){
            if(request.isForMainFrame())fail("播放页返回 HTTP "+response.getStatusCode()+"，请切换线路。");
        }

        @Override public boolean onRenderProcessGone(WebView browser,RenderProcessGoneDetail detail){
            fail("播放网页已退出，请重新选集。");
            dispose();
            return true;
        }

        void fail(String message){result.completeExceptionally(new IOException(message));}

        void dispose(){
            ui.removeCallbacks(scan);
            if(active==this)active=null;
            if(view!=null){
                view.destroy();
                view=null;
            }
        }
    }
}
