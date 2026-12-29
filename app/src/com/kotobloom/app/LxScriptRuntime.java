package com.kotobloom.app;

import android.content.Context;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.webkit.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

/** Executes one request in a dedicated WebView, with a bounded network broker. */
final class LxScriptRuntime {
    private static final String ORIGIN = "https://lx-sandbox.invalid/";
    private static final String NOVEL_ORIGIN = "https://lnreader-sandbox.invalid/";
    private static volatile String novelShell;
    private static final String INSECURE_HTTP = "洛雪音源使用 HTTP，无法连接。请选择支持 HTTPS 的音源。";
    private static final Handler UI = new Handler(Looper.getMainLooper());
    private static final Semaphore SLOTS = new Semaphore(2);

    interface Broker { JSONObject call(JSONObject input) throws Exception; }

    static Object execute(Context context, JSONObject input, Set<String> allowedHosts) throws Exception {
        return execute(context,input,allowedHosts,null);
    }

    static Object execute(Context context, JSONObject input, Set<String> allowedHosts, Broker broker) throws Exception {
        if (Looper.myLooper() == Looper.getMainLooper()) throw new IllegalStateException("Music script on UI thread");
        if (!SLOTS.tryAcquire(8, TimeUnit.SECONDS)) throw new IOException("洛雪音源正在处理其他歌曲，请重试。");
        Job job = null;
        boolean novel=input.optString("mode").equals("lnreader");
        try {
            String shell=novel?novelShell(context):new String(MusicSource.bytes(context.getAssets().open("lx-sandbox.html"),48_000),StandardCharsets.UTF_8);
            job = new Job(input, allowedHosts, broker, novel);
            Job running = job;
            UI.post(() -> running.start(context.getApplicationContext(), shell));
            return running.result.get(novel?65:16, TimeUnit.SECONDS);
        } catch (TimeoutException timeout) {
            throw new IOException(novel?"书源响应超时。":"洛雪音源响应超时。");
        } catch (ExecutionException error) {
            if (error.getCause() instanceof IOException) throw (IOException)error.getCause();
            throw new IOException(novel?"书源脚本运行失败。":"洛雪音源脚本运行失败。");
        } finally {
            Job finished = job;
            UI.post(() -> {
                try { if (finished != null) finished.close(); }
                finally { SLOTS.release(); }
            });
        }
    }

    private static String novelShell(Context context) throws IOException {
        String loaded=novelShell;
        if(loaded!=null)return loaded;
        String html=new String(MusicSource.bytes(context.getAssets().open("lnreader-sandbox.html"),48_000),StandardCharsets.UTF_8);
        byte[] vendor=MusicSource.bytes(context.getAssets().open("lnreader-libs.js"),900_000);
        novelShell=html.replace("__LNREADER_VENDOR_BASE64__",android.util.Base64.encodeToString(vendor,android.util.Base64.NO_WRAP));
        return novelShell;
    }

    private static final class Job {
        final CompletableFuture<Object> result = new CompletableFuture<>();
        final ExecutorService io = Executors.newFixedThreadPool(2);
        final Map<Integer, Future<?>> pending = new HashMap<>();
        final JSONObject input;
        final Set<String> allowed;
        final Broker broker;
        final boolean novel;
        final String origin;
        WebView view;
        WebMessagePort port;
        boolean closed;
        int requests;
        String networkHint;

        Job(JSONObject input, Set<String> allowed, Broker broker, boolean novel) {
            this.input=input;this.allowed=allowed;this.broker=broker;this.novel=novel;
            origin=novel?NOVEL_ORIGIN:ORIGIN;
        }

        void start(Context context, String shell) {
            if (closed) return;
            try {
                view = new WebView(context);
                WebSettings settings = view.getSettings();
                settings.setJavaScriptEnabled(true);
                settings.setBlockNetworkLoads(true);
                settings.setAllowFileAccess(false);
                settings.setAllowContentAccess(false);
                settings.setDomStorageEnabled(false);
                settings.setMediaPlaybackRequiresUserGesture(true);
                view.setWebViewClient(new WebViewClient() {
                    @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                        return true;
                    }
                    @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                        return new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
                    }
                    @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
                        fail("洛雪音源运行环境已退出。"); close(); return true;
                    }
                    @Override public void onPageFinished(WebView v, String url) {
                        if (closed || port != null || !origin.equals(url)) return;
                        try {
                            WebMessagePort[] channel = v.createWebMessageChannel();
                            port = channel[0];
                            port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
                                @Override public void onMessage(WebMessagePort p, WebMessage message) {
                                    receive(message.getData());
                                }
                            }, UI);
                            v.postWebMessage(new WebMessage("lx-connect", new WebMessagePort[]{channel[1]}), Uri.parse(origin));
                            port.postMessage(new WebMessage(input.toString()));
                        } catch (RuntimeException error) { fail("无法启动洛雪音源运行环境。"); }
                    }
                });
                view.loadDataWithBaseURL(origin, shell, "text/html", "UTF-8", null);
            } catch (RuntimeException error) { fail("无法启动洛雪音源运行环境。"); }
        }

        void receive(String raw) {
            if (closed || result.isDone() || raw == null || raw.length() > (novel?1_600_000:300_000)) return;
            try {
                JSONObject message = new JSONObject(raw);
                String type = message.optString("type");
                int id = message.optInt("id", -1);
                if (type.equals("result")) {
                    switch (message.optString("error", "")) {
                        case "platform": fail("当前洛雪脚本不支持这首歌的平台。"); break;
                        case "auth": fail("书源需要登录，或服务器拒绝访问。"); break;
                        case "unsupported": if(novel)fail("此书源使用了当前版本不支持的插件接口。");
                                            else result.complete(null); break;
                        case "result": fail("洛雪音源没有返回可用播放地址。"); break;
                        case "init": fail(networkHint != null ? networkHint : "当前洛雪音源初始化失败，请在在线音源中检查或切换音源。"); break;
                        case "script": fail(novel?"书源未能返回有效内容。":broker!=null?"音乐插件未能完成操作。":networkHint != null ? networkHint : "脚本运行失败，可能需要尚未实现的洛雪接口。"); break;
                        default: result.complete(message.opt("value")); break;
                    }
                    return;
                }
                if (id < 0) return;
                if (type.equals("cancel")) {
                    Future<?> task = pending.remove(id);
                    if (task != null) task.cancel(true);
                    return;
                }
                if ((broker==null&&!type.equals("http")) || pending.containsKey(id)) return;
                if (++requests > (novel?64:16) || pending.size() >= 4) {
                    reply(id, new JSONObject().put("error", "请求次数已达上限。"));
                    return;
                }
                pending.put(id, io.submit(() -> {
                    JSONObject response;
                    try { response = broker==null?request(message, allowed):broker.call(message); }
                    catch (Exception failure) {
                        response = new JSONObject();
                        if(broker!=null)MusicCatalog.put(response,"error","插件宿主拒绝请求或请求失败。");
                        else MusicCatalog.put(response, "error", failure.getClass() == IOException.class &&
                                failure.getMessage() != null && failure.getMessage().startsWith("洛雪")
                                ? failure.getMessage() : "洛雪音源请求失败。");
                    }
                    JSONObject answer = response;
                    UI.post(() -> {
                        if (pending.remove(id) == null) return;
                        String messageText = answer.optString("error");
                        if (messageText.startsWith("洛雪音源需要你允许") ||
                                (networkHint == null && messageText.equals(INSECURE_HTTP)))
                            networkHint = messageText;
                        reply(id, answer);
                    });
                }));
            } catch (JSONException ignored) { }
        }

        void reply(int id, JSONObject response) {
            if (closed || result.isDone() || port == null) return;
            MusicCatalog.put(response, "id", id);
            MusicCatalog.put(response, "type", "response");
            try { port.postMessage(new WebMessage(response.toString())); }
            catch (RuntimeException error) { fail("洛雪音源连接已关闭。"); }
        }

        void fail(String message) { result.completeExceptionally(new IOException(message)); }

        void close() {
            if (closed) return;
            closed = true;
            for (Future<?> request : pending.values()) request.cancel(true);
            pending.clear();
            io.shutdownNow();
            if (port != null) {
                try { port.close(); } catch (RuntimeException ignored) { }
            }
            if (view != null) view.destroy();
        }
    }

    static URL allowedUrl(String raw, Set<String> domains) throws Exception {
        if (raw != null && raw.regionMatches(true, 0, "http://", 0, 7)) throw new IOException(INSECURE_HTTP);
        URL url = MusicSource.https(raw, true);
        String host = url.getHost().toLowerCase(Locale.ROOT);
        if (!domains.contains(host) || (url.getPort() != -1 && url.getPort() != 443))
            throw new IOException("洛雪音源需要你允许 HTTPS 域名 " + host + "。");
        for (InetAddress address : InetAddress.getAllByName(host)) {
            byte[] bytes = address.getAddress();
            boolean special = address.isAnyLocalAddress() || address.isLoopbackAddress()
                    || address.isSiteLocalAddress() || address.isLinkLocalAddress()
                    || address.isMulticastAddress();
            if (bytes.length == 4) {
                int a = bytes[0] & 255, b = bytes[1] & 255;
                special |= a == 0 || a >= 224 || a == 100 && b >= 64 && b <= 127;
            } else {
                special |= (bytes[0] & 254) == 252;
            }
            if (special) throw new IOException("洛雪脚本不能访问本机或内网地址。");
        }
        return url;
    }

    // A provider can hand the player a legacy address even when the CDN
    // supports TLS. Use the same strict HTTPS check for its HEAD probe and
    // final playback. Never contact the HTTP endpoint or grant a new host.
    static URL mediaUrl(String address, Set<String> domains) throws Exception {
        if (address != null && address.regionMatches(true, 0, "http://", 0, 7))
            address = "https" + address.substring(4);
        return allowedUrl(address, domains);
    }

    private static JSONObject request(JSONObject input, Set<String> allowed) throws Exception {
        String method = input.optString("method", "GET").toUpperCase(Locale.ROOT);
        if (!method.equals("GET") && !method.equals("POST") && !method.equals("HEAD"))
            throw new IOException("洛雪脚本仅支持 GET、POST 和 HEAD。");
        String address = input.optString("url");
        boolean head = method.equals("HEAD");
        URL url = head ? mediaUrl(address, allowed) : allowedUrl(address, allowed);
        HttpsURLConnection link = MusicSource.connect(url);
        try {
            link.setConnectTimeout(6000);
            link.setReadTimeout(7000);
            link.setRequestMethod(method);
            JSONObject headers = input.optJSONObject("headers");
            if (headers != null) {
                Iterator<String> names = headers.keys();
                int count = 0;
                while (names.hasNext() && count++ < 20) {
                    String name = names.next(), key = name.toLowerCase(Locale.ROOT), value = headers.optString(name);
                    if (name.matches("[A-Za-z0-9-]{1,40}") && value.length() <= 2048
                            && !value.matches("(?s).*[\\r\\n].*")
                            && !Arrays.asList("host","cookie","connection","content-length","transfer-encoding",
                                    "accept-encoding","proxy-authorization","upgrade","range").contains(key))
                        link.setRequestProperty(name, value);
                }
            }
            if (method.equals("POST") && !input.isNull("body")) {
                byte[] data = input.optString("body").getBytes(StandardCharsets.UTF_8);
                if (data.length > 65_536) throw new IOException("洛雪音源请求过大。");
                link.setDoOutput(true);
                try (OutputStream output = link.getOutputStream()) { output.write(data); }
            }
            int status = link.getResponseCode();
            if (status >= 300 && status < 400) {
                // Do not follow redirects in the connection, or forward
                // headers. A HEAD probe can ask for the validated target in a
                // separate request, under the same host and request limits.
                String location = link.getHeaderField("Location");
                if (!head || location == null || location.length() > 2048 ||
                        !(status == 301 || status == 302 || status == 303 || status == 307 || status == 308))
                    throw new IOException("洛雪音源脚本请求不能自动跳转。");
                URL target = mediaUrl(url.toURI().resolve(location).toString(), allowed);
                return new JSONObject().put("status", status).put("body", "")
                        .put("headers", new JSONObject().put("location", target.toString()));
            }
            JSONObject metadata = new JSONObject();
            for (String name : Arrays.asList("content-type", "content-length", "content-range", "cache-control", "date")) {
                String value = link.getHeaderField(name);
                if (value != null) metadata.put(name, value);
            }
            if (head) return new JSONObject().put("status", status).put("headers", metadata).put("body", "");
            InputStream stream = status >= 400 ? link.getErrorStream() : link.getInputStream();
            String body = stream == null ? "" : new String(MusicSource.bytes(stream, 512_000), StandardCharsets.UTF_8);
            return new JSONObject().put("status", status).put("headers", metadata).put("body", body);
        } finally { link.disconnect(); }
    }
}
