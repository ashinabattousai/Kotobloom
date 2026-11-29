package com.kotobloom.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.net.Uri;
import android.webkit.*;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.ByteArrayInputStream;
import java.util.*;
import org.json.*;

final class LnReaderLogin {
    interface Finish { void done(JSONObject cookies); }
    private AlertDialog active;

    void open(Activity activity,JSONObject target,Finish finish) throws Exception{
        if(active!=null)throw new java.io.IOException("请先完成当前网页登录。");
        JSONArray origins=target.getJSONArray("hosts");
        Set<String> hosts=new LinkedHashSet<>();
        for(int i=0;i<origins.length();i++)hosts.add(origins.getString(i));
        LinearLayout layout=new LinearLayout(activity);
        layout.setOrientation(LinearLayout.VERTICAL);
        TextView address=new TextView(activity);
        int inset=(int)(16*activity.getResources().getDisplayMetrics().density);
        address.setPadding(inset,inset,inset,inset);
        WebView browser=new WebView(activity);
        WebSettings settings=browser.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager cookies=CookieManager.getInstance();
        cookies.setAcceptThirdPartyCookies(browser,false);
        layout.addView(address);
        layout.addView(browser,new LinearLayout.LayoutParams(-1,0,1));
        AlertDialog dialog=new AlertDialog.Builder(activity).setTitle("书源网页登录")
                .setView(layout).setNegativeButton("取消",null).setPositiveButton("保存登录",null).create();
        active=dialog;
        final JSONObject[] selected={null};
        browser.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){
                return !allowed(request.getUrl(),hosts);
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest request){
                if(allowed(request.getUrl(),hosts))return null;
                return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",
                        Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageStarted(WebView view,String raw,android.graphics.Bitmap icon){
                Uri uri=Uri.parse(raw);
                if(!allowed(uri,hosts))view.stopLoading();
                address.setText(allowed(uri,hosts)?uri.getHost():"此网址不在已授权站点范围内");
            }
        });
        dialog.setOnDismissListener(ignored->{
            active=null;
            layout.removeView(browser);
            browser.stopLoading();browser.destroy();
            finish.done(selected[0]);
        });
        dialog.show();
        if(dialog.getWindow()!=null)dialog.getWindow().setLayout(-1,-1);
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{
            JSONObject found=new JSONObject();
            for(String host:hosts){
                String cookie=cookies.getCookie("https://"+host+"/");
                if(cookie!=null&&!cookie.isEmpty())MusicCatalog.put(found,host,cookie);
            }
            if(found.length()==0){address.setText("还未读取到登录会话。请完成网页上的登录。");return;}
            selected[0]=found;
            dialog.dismiss();
        });
        browser.loadUrl(target.getString("site"));
    }

    void close(){if(active!=null)active.dismiss();}

    private static boolean allowed(Uri uri,Set<String> hosts){
        String host=uri.getHost();
        return "https".equalsIgnoreCase(uri.getScheme())&&host!=null&&hosts.contains(host.toLowerCase(Locale.ROOT))
                &&uri.getUserInfo()==null&&(uri.getPort()==-1||uri.getPort()==443);
    }
}
