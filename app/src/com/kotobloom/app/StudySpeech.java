package com.kotobloom.app;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import java.util.Locale;

/** Routes study audio through the preferred engine or the installed offline Japanese voice. */
final class StudySpeech {
    interface Listener {
        void emit(String event, String token, String error);
    }

    static final String GOOGLE_ENGINE = "com.google.android.tts";
    private final Context context;
    private final Listener listener;
    private final Handler main = new Handler(Looper.getMainLooper());
    private TextToSpeech preferred, japanese;
    private boolean preferredInitialized, preferredReady, japaneseOpening, japaneseReady, closed;
    private int utteranceSerial, japaneseAttempt;
    private Request pending;
    private Request active;
    private String activeUtterance;
    private boolean usingOfflineJapanese;
    private final UtteranceProgressListener progress = new UtteranceProgressListener() {
        @Override public void onStart(String id) { send(id,"audioStarted",null); }
        @Override public void onDone(String id) { send(id,"audioEnded",null); }
        @Override public void onError(String id) { onError(id,TextToSpeech.ERROR); }
        @Override public void onError(String id,int code) {
            send(id,"audioError",code==TextToSpeech.ERROR_NOT_INSTALLED_YET
                    ? "语音引擎还在下载该语言的语音包。"
                    : "系统朗读失败，请检查系统语音设置。");
        }
    };

    StudySpeech(Context context, Listener listener) {
        this.context=context;
        this.listener=listener;
    }

    private void openPreferred() {
        if (preferred != null || closed) return;
        preferred=new TextToSpeech(context,status->main.post(()->{
            if(closed)return;
            preferredInitialized=true;
            preferredReady=status==TextToSpeech.SUCCESS;
            if(preferredReady)preferred.setOnUtteranceProgressListener(progress);
            route();
        }));
    }

    void speak(String text, String language, float speed, String token) {
        stop();
        Locale locale=Locale.forLanguageTag(language);
        if(!StudyVoice.isStudyLanguage(locale.getLanguage())) {
            listener.emit("audioError",token,"这段文字的朗读语言未标明。");
            return;
        }
        pending=new Request(text,locale,speed,token);
        openPreferred();
        route();
    }

    private void route() {
        if(closed||pending==null||!preferredInitialized)return;
        Request request=pending;
        if(preferredReady&&StudyVoice.select(preferred,request.locale)) {
            play(preferred,request);
        } else if(!"ja".equals(request.locale.getLanguage())) {
            fail(request,preferredReady?"系统首选引擎没有可用的英语音色。":"系统语音尚未就绪。");
        } else if(japaneseReady&&StudyVoice.select(japanese,request.locale,false)) {
            play(japanese,request);
        } else if(japaneseOpening) {
            return;
        } else if(japaneseReady||!hasGoogleEngine()) {
            missingJapanese(request);
        } else {
            openJapaneseEngine();
        }
    }

    private boolean hasGoogleEngine() {
        for(TextToSpeech.EngineInfo engine:preferred.getEngines()) {
            if(GOOGLE_ENGINE.equals(engine.name))return true;
        }
        return false;
    }

    private void openJapaneseEngine() {
        japaneseOpening=true;
        int attempt=++japaneseAttempt;
        japanese=new TextToSpeech(context,status->main.post(()->{
            if(closed||attempt!=japaneseAttempt)return;
            japaneseOpening=false;
            japaneseReady=status==TextToSpeech.SUCCESS;
            if(japaneseReady) {
                japanese.setOnUtteranceProgressListener(progress);
                route();
            } else {
                closeJapaneseEngine();
                if(pending!=null)missingJapanese(pending);
            }
        }),GOOGLE_ENGINE);
        main.postDelayed(()->{
            if(closed||attempt!=japaneseAttempt||!japaneseOpening)return;
            closeJapaneseEngine();
            if(pending!=null)fail(pending,"离线日语引擎启动超时，请重试。");
        },5000);
    }

    private void missingJapanese(Request request) {
        fail(request,"未找到可用的日语音色。请在「设置 → 语音 → 日语语音包」中检查日语（日本）。");
    }

    private void fail(Request request,String error) {
        pending=null;
        listener.emit("audioError",request.token,error);
    }

    private void play(TextToSpeech engine,Request request) {
        pending=null;
        active=request;
        usingOfflineJapanese=engine==japanese;
        activeUtterance="study-tts-"+(++utteranceSerial);
        engine.setSpeechRate(Math.max(.5f,Math.min(1.2f,request.speed)));
        String text=request.text.substring(0,Math.min(request.text.length(),3500));
        if(engine.speak(text,TextToSpeech.QUEUE_FLUSH,null,activeUtterance)==TextToSpeech.ERROR)
            send(activeUtterance,"audioError","系统朗读失败，请检查语音设置。");
    }

    private void send(String id,String event,String error) {
        main.post(()->{
            if(closed||active==null||!activeUtterance.equals(id))return;
            String token=active.token;
            String message=error;
            if("audioError".equals(event)&&usingOfflineJapanese)
                message="Google 日语音色暂无法合成。请在「设置 → 语音 → 日语语音包」确认下载完成后重试。";
            if(!"audioStarted".equals(event)) {
                active=null;
                activeUtterance=null;
            }
            listener.emit(event,token,message);
        });
    }

    void stop() {
        pending=null;
        active=null;
        activeUtterance=null;
        if(preferredReady)preferred.stop();
        if(japaneseReady)japanese.stop();
    }

    private void closeJapaneseEngine() {
        japaneseAttempt++;
        japaneseOpening=false;
        japaneseReady=false;
        if(japanese!=null) {
            japanese.shutdown();
            japanese=null;
        }
    }

    void close() {
        closed=true;
        stop();
        if (preferred != null) preferred.shutdown();
        closeJapaneseEngine();
        main.removeCallbacksAndMessages(null);
    }

    private static final class Request {
        final String text;
        final Locale locale;
        final float speed;
        final String token;

        Request(String text,Locale locale,float speed,String token) {
            this.text=text;
            this.locale=locale;
            this.speed=speed;
            this.token=token;
        }
    }
}
