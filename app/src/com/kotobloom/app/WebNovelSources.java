package com.kotobloom.app;

import android.content.Context;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.net.URLEncoder;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONObject;

/** Read anonymous public pages only. Never send a user to a provider page. */
final class WebNovelSources {
    private JSONArray sources;

    private static String read(InputStream in,int limit)throws IOException {
        try(InputStream stream=in; ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] buf=new byte[16384];
            int n;
            while((n=stream.read(buf))!=-1){
                if(out.size()+n>limit)throw new IOException("页面过大");
                out.write(buf,0,n);
            }
            return out.toString("UTF-8");
        }
    }
    private synchronized JSONArray catalog(Context context)throws Exception{
        if(sources==null){
            try{
                sources=new JSONArray(read(context.getAssets().open("web-novel-sources.json"),128000));
            }catch(java.io.FileNotFoundException missing){sources=new JSONArray();}
        }
        return sources;
    }
    JSONObject command(Context context,String action,JSONObject input)throws Exception{
        JSONArray list=catalog(context);
        if("webCatalog".equals(action))return new JSONObject().put("items",list);
        JSONObject source=null;
        for(int i=0;i<list.length();i++){
            JSONObject entry=list.getJSONObject(i);
            if(entry.getString("id").equals(input.optString("id")))source=entry;
        }
        boolean b7=source!=null&&"legado-b7".equals(source.optString("adapter"))&&
                "https://www.biquge7.xyz/".equals(source.optString("base"));
        if(source==null||(!b7&&!source.optBoolean("mobileQidian")))throw new IOException("暂无可用书源");
        boolean search="webSearch".equals(action);
        String url;
        if(search){
            String key=input.getString("query").trim();
            if(key.isEmpty()||key.length()>100)throw new IOException("搜索内容无效");
            String encoded=URLEncoder.encode(key,"UTF-8").replace("+","%20");
            if(b7){
                String rule=source.getString("searchUrl");
                if(!"/search?keyword={{key}}&page={{page}}".equals(rule))throw new IOException("搜索规则不可用");
                url="https://www.biquge7.xyz"+rule.replace("{{key}}",encoded).replace("{{page}}","1");
            }else url="https://m.qidian.com/so/"+encoded+".html";
        }else{
            url=input.getString("url");
            if(b7?!url.matches("https://www\\.biquge7\\.xyz/[0-9]{1,12}(?:/[0-9]{1,5})?"):
                    !url.matches("https://m\\.qidian\\.com/(?:book/[0-9]{1,15}/catalog|chapter/[0-9]{1,15}/[0-9]{1,15})/"))
                throw new IOException("暂不可读");
        }
        URL target=AnimeSources.remote(url);
        HttpsURLConnection c=(HttpsURLConnection)target.openConnection();
        try{
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(4500);c.setReadTimeout(6500);
            c.setUseCaches(false);
            c.setRequestProperty("User-Agent","Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36");
            c.setRequestProperty("Accept-Language","zh-CN,zh;q=0.9");
            if(c.getResponseCode()!=200)throw new IOException("暂不可读");
            String html=read(c.getInputStream(),(url.endsWith("/catalog/")||b7&&!search)?8000000:1100000);
            return new JSONObject().put("url",url).put("text",html);
        }finally{c.disconnect();}
    }
}
