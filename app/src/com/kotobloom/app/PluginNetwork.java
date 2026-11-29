package com.kotobloom.app;

import android.util.Base64;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import javax.net.ssl.*;
import org.json.*;

final class PluginNetwork {
    private static final Set<String> BLOCKED=new HashSet<>(Arrays.asList("host","connection","content-length",
            "transfer-encoding","accept-encoding","proxy-authorization","upgrade","range","expect","te","trailer"));

    static boolean matches(String host, Set<String> domains) {
        for(String domain:domains)if(host.equals(domain)||(domain.startsWith("*.")&&host.endsWith(domain.substring(1))))return true;
        return false;
    }

    static boolean publicAddress(InetAddress address) {
        if(address.isAnyLocalAddress()||address.isLoopbackAddress()||address.isSiteLocalAddress()
                ||address.isLinkLocalAddress()||address.isMulticastAddress())return false;
        byte[] b=address.getAddress();
        int first=b[0]&255, second=b[1]&255;
        if(b.length==4)return first!=0&&first<224&&!(first==100&&second>=64&&second<=127)
                &&!(first==198&&(second==18||second==19))&&!(first==192&&second==0);
        return (first&0xe0)==0x20 && !(first==0x20&&second==0x02)
                && !(first==0x20&&second==0x01&&b[2]==0&&b[3]==0);
    }

    private static URL allowed(String raw,Set<String> domains) throws Exception {
        URL url=MusicSource.https(raw,true);
        String host=url.getHost().toLowerCase(Locale.ROOT);
        if(!matches(host,domains)||(url.getPort()!=-1&&url.getPort()!=443))throw new IOException("插件请求超出已授权域名。");
        for(InetAddress ip:InetAddress.getAllByName(host))if(!publicAddress(ip))throw new IOException("插件不能访问本机或内网地址。");
        return url;
    }

    interface Cookies {
        String header(URL url) throws Exception;
        void accept(URL url,List<String> headers) throws Exception;
    }

    static JSONObject request(JSONObject input,MusicPluginPackage plugin) throws Exception {
        return request(input,plugin.domains,plugin.methods,null,8*1024*1024,false);
    }

    static JSONObject novelRequest(JSONObject input,Set<String> domains,Cookies cookies,int limit) throws Exception {
        JSONObject headers=input.optJSONObject("headers");
        if(headers!=null)for(Iterator<String> keys=headers.keys();keys.hasNext();){
            String key=keys.next();
            if(key.equalsIgnoreCase("cookie")||key.equalsIgnoreCase("cookie2"))
                throw new IOException("由书源宿主管理登录会话。");
        }
        return request(input,domains,new HashSet<>(Arrays.asList("GET","POST","HEAD")),
                input.optBoolean("credentials",true)?cookies:null,limit,true);
    }

    private static JSONObject request(JSONObject input,Set<String> domains,Set<String> methods,Cookies jar,
                                      int limit,boolean privateCookies) throws Exception {
        String method=input.optString("method","GET").toUpperCase(Locale.ROOT);
        if(!methods.contains(method))throw new IOException("插件未获此请求方法的授权。");
        String encoding=input.optString("responseType","text");
        if(!Arrays.asList("text","json","bytes").contains(encoding))throw new IOException("插件响应类型不受支持。");
        byte[] body=null;
        if(input.has("bodyBase64"))body=Base64.decode(input.getString("bodyBase64"),Base64.DEFAULT);
        else if(input.has("body")&&!input.isNull("body"))body=input.getString("body").getBytes(StandardCharsets.UTF_8);
        if(body!=null&&(!method.equals("POST")||body.length>65536))throw new IOException("插件请求体无效或过大。");
        HttpsURLConnection link=open(input.getString("url"),domains,methods,method,input.optJSONObject("headers"),body,null,
                Math.max(1000,Math.min(8000,input.optInt("timeoutMs",6500))),jar);
        try {
            int status=link.getResponseCode();
            JSONObject headers=new JSONObject();
            JSONArray cookies=new JSONArray();
            for(Map.Entry<String,List<String>> entry:link.getHeaderFields().entrySet()){
                if(entry.getKey()==null)continue;
                if(entry.getKey().equalsIgnoreCase("Set-Cookie")){
                    if(!privateCookies)for(String cookie:entry.getValue())cookies.put(cookie);
                } else headers.put(entry.getKey().toLowerCase(Locale.ROOT),String.join(", ",entry.getValue()));
            }
            InputStream stream=status>=400?link.getErrorStream():link.getInputStream();
            byte[] bytes=stream==null?new byte[0]:MusicSource.bytes(stream,limit);
            JSONObject result=new JSONObject().put("status",status).put("url",link.getURL().toString())
                    .put("headers",headers).put("setCookies",cookies);
            if(encoding.equals("bytes"))return result.put("bytesBase64",Base64.encodeToString(bytes,Base64.NO_WRAP));
            String text=new String(bytes,StandardCharsets.UTF_8);
            if(encoding.equals("json"))try{return result.put("json",new JSONTokener(text).nextValue());}
            catch(JSONException invalid){result.put("json",JSONObject.NULL);}
            return result.put("text",text);
        } finally {link.disconnect();}
    }

    static HttpsURLConnection stream(String url,MusicPluginPackage plugin,JSONObject headers,String method,String range) throws Exception {
        if(!plugin.methods.contains("GET"))throw new IOException("插件未获取流授权。");
        return open(url,plugin.domains,plugin.methods,method,headers,null,range,8000,null);
    }

    private static HttpsURLConnection open(String raw,Set<String> domains,Set<String> methods,String method,JSONObject headers,
                                          byte[] body,String range,int timeout,Cookies jar) throws Exception {
        URL url=allowed(raw,domains);
        boolean includeHeaders=true;
        for(int hops=0;;hops++){
            HttpsURLConnection link=(HttpsURLConnection)url.openConnection(Proxy.NO_PROXY);
            boolean keep=false;
            try{
                link.setSSLSocketFactory(new PublicSockets((SSLSocketFactory)SSLSocketFactory.getDefault()));
                link.setInstanceFollowRedirects(false);
                link.setUseCaches(false);
                link.setConnectTimeout(timeout);link.setReadTimeout(timeout);
                link.setRequestMethod(method);
                link.setRequestProperty("Accept-Encoding","identity");
                if(range!=null)link.setRequestProperty("Range",range);
                if(includeHeaders&&headers!=null){
                    if(headers.length()>24)throw new IOException("插件请求头过多。");
                    for(Iterator<String> keys=headers.keys();keys.hasNext();){
                        String key=keys.next(),value=headers.getString(key);
                        if(!key.matches("[A-Za-z0-9-]{1,40}")||value.length()>4096||value.matches("(?s).*[\\x00-\\x1f\\x7f].*")
                                ||BLOCKED.contains(key.toLowerCase(Locale.ROOT)))throw new IOException("插件请求头无效。");
                        link.setRequestProperty(key,value);
                    }
                }
                if(jar!=null){
                    String cookies=jar.header(url);
                    if(!cookies.isEmpty())link.setRequestProperty("Cookie",cookies);
                }
                if(body!=null){
                    link.setDoOutput(true);link.setFixedLengthStreamingMode(body.length);
                    try(OutputStream out=link.getOutputStream()){out.write(body);}
                }
                int status=link.getResponseCode();
                if(jar!=null)for(Map.Entry<String,List<String>> header:link.getHeaderFields().entrySet())
                    if("set-cookie".equalsIgnoreCase(header.getKey()))jar.accept(url,header.getValue());
                if(!Arrays.asList(301,302,303,307,308).contains(status)){keep=true;return link;}
                String next=link.getHeaderField("Location");
                if(hops==5||next==null)throw new IOException("插件重定向无效或次数过多。");
                URL target=allowed(new URL(url,next).toString(),domains);
                if(!url.getHost().equalsIgnoreCase(target.getHost())){
                    includeHeaders=false;
                    if(body!=null&&status!=303)throw new IOException("插件不能跨域重定向请求体。");
                }
                if(status==303&&!method.equals("HEAD") || (status==301||status==302)&&method.equals("POST")){
                    if(!methods.contains("GET"))throw new IOException("插件未获重定向请求方法授权。");
                    method="GET";body=null;
                }
                url=target;
            }finally{if(!keep)link.disconnect();}
        }
    }

    private static final class PublicSockets extends SSLSocketFactory {
        private final SSLSocketFactory base;
        PublicSockets(SSLSocketFactory base){this.base=base;}
        @Override public String[] getDefaultCipherSuites(){return base.getDefaultCipherSuites();}
        @Override public String[] getSupportedCipherSuites(){return base.getSupportedCipherSuites();}
        @Override public Socket createSocket(Socket socket,String host,int port,boolean close) throws IOException {
            checked(socket);
            return base.createSocket(socket,host,port,close);
        }
        @Override public Socket createSocket(String host,int port) throws IOException {return checked(base.createSocket(host,port));}
        @Override public Socket createSocket(String host,int port,InetAddress local,int source) throws IOException {
            return checked(base.createSocket(host,port,local,source));
        }
        @Override public Socket createSocket(InetAddress host,int port) throws IOException {
            if(!publicAddress(host))throw new IOException("插件连接地址被拒绝。");
            return checked(base.createSocket(host,port));
        }
        @Override public Socket createSocket(InetAddress host,int port,InetAddress local,int source) throws IOException {
            if(!publicAddress(host))throw new IOException("插件连接地址被拒绝。");
            return checked(base.createSocket(host,port,local,source));
        }
        private static Socket checked(Socket socket) throws IOException {
            if(socket.getInetAddress()==null||!publicAddress(socket.getInetAddress())){
                socket.close();throw new IOException("插件连接地址被拒绝。");
            }
            return socket;
        }
    }
}
