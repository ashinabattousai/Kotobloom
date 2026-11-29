package com.kotobloom.app;

import java.net.HttpCookie;
import java.net.URL;
import java.util.*;
import org.json.JSONArray;
import org.json.JSONObject;

/** Per-plugin HTTPS cookies. Host-only cookies never leave their origin. */
final class LnReaderCookieJar implements PluginNetwork.Cookies {
    interface Persistence { void save(JSONArray rows) throws Exception; }

    private final Set<String> hosts;
    private final Persistence persistence;
    private final Map<String,JSONObject> entries=new LinkedHashMap<>();

    LnReaderCookieJar(Set<String> hosts,JSONArray saved,Persistence persistence){
        this.hosts=hosts;
        this.persistence=persistence;
        for(int i=0;saved!=null&&i<saved.length()&&i<120;i++){
            JSONObject row=saved.optJSONObject(i);
            if(row!=null&&hosts.contains(row.optString("domain")))entries.put(key(row),row);
        }
    }

    @Override public synchronized String header(URL url){
        String host=url.getHost().toLowerCase(Locale.ROOT),path=url.getPath();
        if(!hosts.contains(host))return "";
        if(path.isEmpty())path="/";
        final String requestPath=path;
        List<JSONObject> matched=new ArrayList<>();
        long now=System.currentTimeMillis();
        for(JSONObject row:entries.values()){
            String domain=row.optString("domain"),cookiePath=row.optString("path");
            boolean fits=host.equals(domain)||!row.optBoolean("hostOnly")&&host.endsWith("."+domain);
            if(fits&&(requestPath.equals(cookiePath)||requestPath.startsWith(cookiePath.endsWith("/")?cookiePath:cookiePath+"/"))
                    &&row.optLong("expires",Long.MAX_VALUE)>now)matched.add(row);
        }
        matched.sort(Comparator.comparingInt((JSONObject row)->row.optString("path").length()).reversed());
        StringJoiner result=new StringJoiner("; ");
        int length=0;
        for(JSONObject row:matched){
            String pair=row.optString("name")+"="+row.optString("value");
            if(length+pair.length()+2>8192)break;
            result.add(pair);length+=pair.length()+2;
        }
        return result.toString();
    }

    @Override public synchronized void accept(URL url,List<String> headers) throws Exception {
        String host=url.getHost().toLowerCase(Locale.ROOT);
        if(!hosts.contains(host))return;
        boolean changed=false;
        for(String header:headers){
            if(header==null||header.length()>4096)continue;
            try{
                for(HttpCookie cookie:HttpCookie.parse(header)){
                    String declared=cookie.getDomain(), domain=declared==null?host:declared.replaceFirst("^\\.","").toLowerCase(Locale.ROOT);
                    if(!hosts.contains(domain)||!host.equals(domain)&&!host.endsWith("."+domain))continue;
                    String path=cookie.getPath();
                    if(path==null||!path.startsWith("/")){
                        String source=url.getPath();
                        path=source.lastIndexOf('/')<=0?"/":source.substring(0,source.lastIndexOf('/'));
                    }
                    long age=cookie.getMaxAge();
                    long expires=age<0?Long.MAX_VALUE:System.currentTimeMillis()+Math.min(age,31536000L)*1000;
                    changed|=put(cookie.getName(),cookie.getValue(),domain,path,declared==null,expires);
                }
            }catch(IllegalArgumentException ignored){}
        }
        if(changed)persist();
    }

    synchronized void importBrowser(JSONObject values) throws Exception {
        boolean changed=false;
        for(Iterator<String> keys=values.keys();keys.hasNext();){
            String host=keys.next();
            if(!hosts.contains(host))continue;
            String line=values.optString(host);
            if(line.length()>12000)continue;
            for(String pair:line.split(";")){
                int separator=pair.indexOf('=');
                if(separator<=0)continue;
                changed|=put(pair.substring(0,separator).trim(),pair.substring(separator+1).trim(),host,"/",true,Long.MAX_VALUE);
            }
        }
        if(changed)persist();
    }

    private boolean put(String name,String value,String domain,String path,boolean hostOnly,long expires) throws Exception{
        if(!name.matches("[!#$%&'*+.^_~0-9a-zA-Z-]{1,100}")||value.length()>3000
                ||value.matches("(?s).*[\\x00-\\x20\\x7f;].*")||path.length()>512)return false;
        JSONObject row=new JSONObject().put("name",name).put("value",value).put("domain",domain)
                .put("path",path).put("hostOnly",hostOnly).put("expires",expires);
        String key=key(row);
        JSONObject old=entries.remove(key);
        if(expires<=System.currentTimeMillis())return old!=null;
        entries.put(key,row);
        return old==null||!old.toString().equals(row.toString());
    }

    private void persist() throws Exception {
        long now=System.currentTimeMillis();
        entries.values().removeIf(row->row.optLong("expires")<=now);
        while(entries.size()>120)entries.remove(entries.keySet().iterator().next());
        persistence.save(new JSONArray(entries.values()));
    }

    private static String key(JSONObject row){
        return row.optString("domain")+'\n'+row.optString("path")+'\n'+row.optString("name");
    }
}
