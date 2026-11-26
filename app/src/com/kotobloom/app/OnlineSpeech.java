package com.kotobloom.app;

import android.app.Activity;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import org.json.*;
import javax.net.ssl.HttpsURLConnection;
import java.net.URL;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

/** One requested clip at a time; no permanent audio library or growing cache. */
final class OnlineSpeech {
    interface Events { void send(String name,Object value); }
    private final Activity activity;
    private final Events events;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final AtomicInteger generation=new AtomicInteger();
    private volatile HttpsURLConnection connection;
    private MediaPlayer player;
    private File currentFile;
    OnlineSpeech(Activity activity,Events events){this.activity=activity;this.events=events;}
    private void release(){if(player!=null){player.release();player=null;}if(currentFile!=null){currentFile.delete();currentFile=null;}}
    void stop(){generation.incrementAndGet();HttpsURLConnection c=connection;if(c!=null)c.disconnect();release();}
    void destroy(){stop();worker.shutdownNow();}
    static JSONObject speechBody(JSONObject request, JSONObject speech) throws JSONException {
        String language = request.getString("lang");
        if (!StudyVoice.isStudyLanguage(language)) throw new JSONException("Unsupported speech language");
        String model = speech.optString("model", "tts-1");
        String voice = speech.optString("voice", "alloy");
        String japaneseVoice = speech.optString("japaneseVoice").trim();
        boolean instructions = model.matches("gpt-4o-mini-tts(?:-[0-9]{4}-[0-9]{2}-[0-9]{2})?");
        if ("ja".equals(language)) {
            if (!japaneseVoice.isEmpty()) voice = japaneseVoice;
            else if (!instructions) throw new JSONException("Japanese voice required");
        }
        JSONObject body = new JSONObject();
        body.put("model", model);
        body.put("voice", voice);
        body.put("input", request.getString("text"));
        body.put("response_format", "mp3");
        body.put("speed", Math.max(.5, Math.min(1.2, request.optDouble("speed", 1))));
        if (instructions) body.put("instructions", "ja".equals(language)
                ? "Read the input as native Japanese (ja-JP). Use Japanese readings for all kanji. Read the text without translating or adding content."
                : "Read the input in English. Read the text without translating or adding content.");
        return body;
    }

    void play(String settingsText,String requestText){
        stop();final int version=generation.get();
        worker.execute(()->{
            String token="";File clip=null;HttpsURLConnection conn=null;
            try{
                JSONObject req=new JSONObject(requestText),settings=new JSONObject(settingsText),voice=settings.getJSONObject("speech");token=req.getString("token");
                JSONObject provider=null;JSONArray providers=settings.getJSONArray("providers");
                for(int i=0;i<providers.length();i++)if(providers.getJSONObject(i).getString("id").equals(voice.optString("provider")))provider=providers.getJSONObject(i);
                if(provider==null)throw new IOException("请在设置中选择支持语音的 API 服务。");
                String base=provider.getString("url").replaceAll("/+$","").replaceAll("/chat/completions$","");
                String endpoint=voice.optString("endpoint","").trim();if(endpoint.isEmpty())endpoint=base+"/audio/speech";
                URL url=new URL(endpoint);if(!url.getProtocol().equals("https")||url.getUserInfo()!=null)throw new IOException("语音接口必须使用 HTTPS。");
                JSONObject body = speechBody(req, voice);
                conn=(HttpsURLConnection)url.openConnection();connection=conn;
                conn.setRequestMethod("POST");conn.setInstanceFollowRedirects(false);conn.setConnectTimeout(15000);conn.setReadTimeout(45000);conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type","application/json");conn.setRequestProperty("Authorization","Bearer "+provider.getString("key"));

                if(generation.get()!=version)return;
                try(OutputStream out=conn.getOutputStream()){out.write(body.toString().getBytes(StandardCharsets.UTF_8));}
                int status=conn.getResponseCode();if(status<200||status>=300)throw new IOException("语音 HTTP "+status+"：请检查语音模型、接口与额度，或切换系统朗读。");
                if(generation.get()!=version)return;
                clip=File.createTempFile("kotobloom-speech-",".mp3",activity.getCacheDir());
                try(InputStream in=conn.getInputStream();OutputStream out=new FileOutputStream(clip)){
                    byte[] buffer=new byte[16384];int count,total=0;
                    while((count=in.read(buffer))!=-1){if(generation.get()!=version)throw new IOException("cancelled");total+=count;if(total>12*1024*1024)throw new IOException("单次语音过大，请选择较短内容。");out.write(buffer,0,count);}
                    if(total==0)throw new IOException("语音服务返回了空音频。");
                }
                final File ready=clip;final String id=token;clip=null;
                activity.runOnUiThread(()->{
                    if(generation.get()!=version){ready.delete();return;}
                    try{
                        release();currentFile=ready;final MediaPlayer mp=new MediaPlayer();player=mp;
                        mp.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());mp.setDataSource(ready.getAbsolutePath());
                        mp.setOnPreparedListener(p->{if(player==p&&generation.get()==version){p.start();events.send("audioStarted",id);}});
                        mp.setOnCompletionListener(p->{if(player==p){release();events.send("audioEnded",id);}});
                        mp.setOnErrorListener((p,a,b)->{if(player==p){release();error(id,"在线音频无法播放，请检查服务返回格式。");}return true;});mp.prepareAsync();
                    }catch(Exception e){release();error(id,"在线音频无法播放。");}
                });
            }catch(Exception e){if(generation.get()==version)error(token,e instanceof IOException?e.getMessage():"语音配置不完整，请检查模型与音色。");}
            finally{if(clip!=null)clip.delete();if(conn!=null){conn.disconnect();if(connection==conn)connection=null;}}
        });
    }
    private void error(String token,String message){JSONObject data=new JSONObject();try{data.put("token",token);data.put("error",message==null?"语音请求失败。":message);}catch(JSONException ignored){}events.send("audioError",data);}
    void clearCache(){stop();File[] files=activity.getCacheDir().listFiles((dir,name)->name.startsWith("kotobloom-speech-")&&name.endsWith(".mp3"));if(files!=null)for(File file:files)file.delete();events.send("notice","临时语音已清理。学习记录和 API 配置保留。");}
}
