package com.kotobloom.app;

import android.content.Context;
import android.net.*;
import android.net.nsd.*;
import android.os.*;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.cert.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.BiConsumer;
import javax.net.ssl.*;
import org.json.*;

final class LanListenTogether {
    private static final String TYPE="_kotobloom._tcp.";
    private static final String KEY="kotobloom.lan.tls";
    private static final String ALPHABET="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final int COVER_LIMIT=1024*1024,LYRIC_LIMIT=250000;
    private final Context context;
    private final NsdManager nsd;
    private final MusicLibraryBridge music;
    private final BiConsumer<String,JSONObject> events;
    private final Handler ui=new Handler(Looper.getMainLooper());
    private final ExecutorService work=Executors.newFixedThreadPool(2);
    private final ThreadPoolExecutor clients=new ThreadPoolExecutor(0,4,20,TimeUnit.SECONDS,new SynchronousQueue<>());
    private final ScheduledExecutorService poll=Executors.newSingleThreadScheduledExecutor();
    private final Map<String,NsdServiceInfo> rooms=new LinkedHashMap<>();
    private NsdManager.DiscoveryListener search;
    private NsdManager.RegistrationListener owner;
    private Hosted host;
    private Peer peer;
    private ScheduledFuture<?> polling;
    private volatile int epoch;
    private boolean closed;
    private String mode="idle",message="";

    LanListenTogether(Context context,MusicLibraryBridge music,BiConsumer<String,JSONObject> events){
        this.context=context.getApplicationContext();this.music=music;this.events=events;
        nsd=context.getSystemService(NsdManager.class);
    }

    JSONObject status(){
        JSONArray discovered=new JSONArray();
        for(String name:rooms.keySet())discovered.put(name);
        JSONObject result=new JSONObject();
        MusicCatalog.put(result,"mode",mode);
        MusicCatalog.put(result,"message",message);
        MusicCatalog.put(result,"rooms",discovered);
        if(host!=null){
            MusicCatalog.put(result,"name",host.name);
            MusicCatalog.put(result,"code",host.pin.substring(0,12).toUpperCase(Locale.ROOT)+"-"+host.secret);
        }
        if(peer!=null)MusicCatalog.put(result,"name",peer.name);
        return result;
    }

    JSONObject command(String action,JSONObject input) throws Exception{
        if(closed)throw new IOException("局域网播放已关闭。");
        switch(action){
            case "status":break;
            case "host":startHost(input.optString("name"));break;
            case "scan":scan();break;
            case "join":join(input.getString("name"),input.getString("code"));break;
            case "leave":leave();emit();break;
            case "stopScan":if(mode.equals("scan")){leave();emit();}break;
            default:throw new IOException("房间操作无效。");
        }
        return status();
    }

    private void emit(){if(!closed)events.accept("lanRoom",status());}

    private void startHost(String input) throws Exception{
        leave();
        if(nsd==null)throw new IOException("设备不支持局域网服务发现。");
        String name=input.trim().replaceAll("[\\p{Cntrl}]","");
        if(name.isEmpty())name="放課後テープ";
        if(name.length()>16)name=name.substring(0,16);
        int generation=epoch;
        String label=name;
        mode="opening";emit();
        work.execute(()->{
            Hosted created=null;
            try{
                created=new Hosted(label,wifiAddress(),serverKey(),code(),new LanAudioRelay(context));
                Hosted socket=created;
                ui.post(()->{
                    if(generation!=epoch||closed){socket.close();return;}
                    try{register(socket);}catch(Exception error){socket.close();fail(generation,"无法发布局域网房间。");}
                });
            }catch(Exception error){
                if(created!=null)created.close();
                String reason=error instanceof IOException?error.getMessage():"无法启动局域网加密连接。";
                ui.post(()->fail(generation,reason));
            }
        });
    }

    private void register(Hosted current){
        host=current;
        NsdServiceInfo info=new NsdServiceInfo();
        info.setServiceName(current.name);info.setServiceType(TYPE);info.setPort(current.server.getLocalPort());
        info.setAttribute("pin",current.pin);info.setAttribute("version","1");
        int generation=epoch;
        owner=new NsdManager.RegistrationListener(){
            @Override public void onServiceRegistered(NsdServiceInfo published){
                ui.post(()->{
                    if(epoch!=generation)return;
                    current.name=published.getServiceName();mode="host";emit();
                });
            }
            @Override public void onRegistrationFailed(NsdServiceInfo ignored,int error){ui.post(()->fail(generation,"系统无法发布房间。"));}
            @Override public void onServiceUnregistered(NsdServiceInfo ignored){}
            @Override public void onUnregistrationFailed(NsdServiceInfo ignored,int error){}
        };
        nsd.registerService(info,NsdManager.PROTOCOL_DNS_SD,owner);
        music.observeRoom((song,position,duration,playing,rate,time)->{
            if(epoch!=generation)return;
            Frame previous;
            synchronized(current){
                previous=current.frame;
                current.frame=new Frame(song,position,duration,playing,rate,time,
                        song!=null&&previous.song!=null&&song.id.equals(previous.song.id)?previous.lyrics:null);
            }
            if(song!=null&&(previous.song==null||!previous.song.id.equals(song.id))){
                ui.post(()->{
                    if(epoch==generation)music.roomLyrics(song.id,lyrics->{
                        synchronized(current){
                            Frame latest=current.frame;
                            if(latest.song!=null&&latest.song.id.equals(song.id))latest.lyrics=lyrics==null?"":lyrics;
                        }
                    });
                });
            }
        });
        work.execute(()->accept(current));
    }

    private void scan() throws Exception{
        leave();
        wifiAddress();
        if(nsd==null)throw new IOException("设备不支持局域网服务发现。");
        int generation=epoch;
        mode="scan";
        search=new NsdManager.DiscoveryListener(){
            @Override public void onDiscoveryStarted(String type){}
            @Override public void onStartDiscoveryFailed(String t,int error){ui.post(()->fail(generation,"无法搜索同一 Wi-Fi 的房间。"));}
            @Override public void onStopDiscoveryFailed(String t,int error){}
            @Override public void onDiscoveryStopped(String t){}
            @Override public void onServiceFound(NsdServiceInfo service){
                ui.post(()->{
                    if(generation==epoch&&mode.equals("scan")&&rooms.size()<40){
                        rooms.put(service.getServiceName(),service);
                        emit();
                    }
                });
            }
            @Override public void onServiceLost(NsdServiceInfo service){
                ui.post(()->{if(generation==epoch&&rooms.remove(service.getServiceName())!=null)emit();});
            }
        };
        nsd.discoverServices(TYPE,NsdManager.PROTOCOL_DNS_SD,search);
        emit();
    }

    @SuppressWarnings("deprecation")
    private void join(String name,String input) throws Exception{
        if(!mode.equals("scan"))throw new IOException("请先搜索局域网房间。");
        NsdServiceInfo target=rooms.get(name);
        String pass=input.trim().toUpperCase(Locale.ROOT);
        if(target==null||!pass.matches("[0-9A-F]{12}-[A-Z2-9]{8}"))throw new IOException("请选择房间并输入完整加入码。");
        stopSearch();rooms.clear();
        mode="joining";emit();
        int generation=epoch;
        nsd.resolveService(target,new NsdManager.ResolveListener(){
            @Override public void onResolveFailed(NsdServiceInfo service,int error){
                ui.post(()->fail(generation,"房间解析失败，请重新搜索。"));
            }
            @Override public void onServiceResolved(NsdServiceInfo service){
                ui.post(()->{
                    if(epoch!=generation)return;
                    try{
                        byte[] flag=service.getAttributes().get("pin");
                        String pin=flag==null?"":new String(flag,StandardCharsets.US_ASCII);
                        InetAddress hostname=service.getHost();
                        if(!pin.matches("[0-9a-f]{64}")||!pin.regionMatches(true,0,pass,0,12)||
                                !(hostname instanceof Inet4Address)||!hostname.isSiteLocalAddress())
                            throw new IOException("房间身份与加入码不符。");
                        Peer active=new Peer(service.getServiceName(),hostname.getHostAddress(),service.getPort(),pin,pass.substring(13));
                        peer=active;
                        polling=poll.scheduleWithFixedDelay(()->follow(active,generation),0,700,TimeUnit.MILLISECONDS);
                    }catch(Exception error){fail(generation,error instanceof IOException?error.getMessage():"无法建立局域网连接。");}
                });
            }
        });
    }

    private void follow(Peer active,int generation){
        if(epoch!=generation)return;
        try{
            long sent=SystemClock.elapsedRealtime();
            JSONObject state=new JSONObject(new String(active.bytes("/state",256*1024),StandardCharsets.UTF_8));
            long received=SystemClock.elapsedRealtime();
            active.clock.sample(sent,received,state.getLong("clock"));
            active.failures=0;
            JSONObject item=state.optJSONObject("song");
            if(item==null){
                active.remoteId="";
                ui.post(()->{
                    if(epoch==generation){
                        music.clearRoomGuest();
                        if(!mode.equals("guest"))music.command("pause","",0);
                        mode="guest";message="正在等待房主播放。";emit();
                    }
                });
                return;
            }
            String id=item.getString("id");
            if(!MusicCatalog.validId(id))throw new IOException("房间曲目无效。");
            boolean switched=!id.equals(active.remoteId);
            if(switched){
                active.remoteId=id;
                String localId=UUID.nameUUIDFromBytes((active.pin+":"+id).getBytes(StandardCharsets.UTF_8)).toString();
                active.song=MusicCatalog.Song.remote(localId,"lan","","","",limited(item.optString("title"),160),
                        limited(item.optString("artist"),160),limited(item.optString("album"),160),Math.max(0,state.optInt("duration")));
                active.lyricsReceived=false;
            }
            boolean getLyrics=state.optBoolean("lyricsReady")&&!active.lyricsReceived;
            if(getLyrics)active.lyricsReceived=true;
            if(switched||getLyrics)fetchAssets(active,id,active.song,generation,switched,getLyrics);
            int at=state.getInt("position"),duration=state.getInt("duration");
            float rate=(float)Math.max(.5,Math.min(2,state.optDouble("rate",1)));
            boolean playing=state.optBoolean("playing");
            long frameTime=state.getLong("frame"),offset=active.clock.offset();
            MusicCatalog.Song song=active.song;
            ui.post(()->{
                if(epoch!=generation)return;
                int aligned=BeatSync.position(at,duration,playing,rate,frameTime,SystemClock.elapsedRealtime()+offset);
                music.followRoom(song,range->active.open("/audio/"+id,range,10000),aligned,playing,rate);
                mode="guest";
                message="由房主控制 · 往返 "+Math.max(0,active.clock.roundTrip())+" ms";
                emit();
            });
        }catch(Exception error){
            if(++active.failures>=4||error instanceof JoinDenied)
                ui.post(()->fail(generation,error instanceof JoinDenied?"加入码无效或房间已关闭。":"与房主的连接已断开。"));
        }
    }

    private void fetchAssets(Peer peer,String id,MusicCatalog.Song song,int generation,boolean loadCover,boolean loadLyrics){
        work.execute(()->{
            byte[] cover=null;String lyrics=null;
            if(loadCover)try{cover=peer.bytes("/cover/"+id,COVER_LIMIT);}catch(Exception ignored){}
            if(loadLyrics)try{lyrics=new String(peer.bytes("/lyrics/"+id,LYRIC_LIMIT),StandardCharsets.UTF_8);}catch(Exception ignored){}
            byte[] art=cover;String lines=lyrics;
            ui.post(()->{if(epoch==generation&&id.equals(peer.remoteId))music.roomAssets(song.id,art,lines);});
        });
    }

    private void accept(Hosted current){
        while(!current.server.isClosed()){
            try{
                SSLSocket socket=(SSLSocket)current.server.accept();
                try{clients.execute(()->serve(current,socket));}
                catch(RejectedExecutionException busy){socket.close();}
            }catch(IOException stopped){break;}
        }
    }

    private void serve(Hosted current,SSLSocket socket){
        try(SSLSocket connection=socket){
            connection.setSoTimeout(3500);
            BufferedInputStream input=new BufferedInputStream(connection.getInputStream());
            OutputStream output=new BufferedOutputStream(connection.getOutputStream());
            String[] request=line(input).split(" ");
            if(request.length!=3||!request[0].equals("GET")){respond(output,405,"text/plain",new byte[0],null);return;}
            String auth="",range=null;
            boolean ended=false;
            for(int i=0;i<30;i++){
                String header=line(input);
                if(header.isEmpty()){ended=true;break;}
                int separator=header.indexOf(':');
                if(separator<0)throw new IOException("Header malformed");
                String key=header.substring(0,separator).trim(),value=header.substring(separator+1).trim();
                if(key.equalsIgnoreCase("Authorization"))auth=value;
                if(key.equalsIgnoreCase("Range"))range=value;
            }
            if(!ended)throw new IOException("Too many headers");
            if(!MessageDigest.isEqual(("Bearer "+current.secret).getBytes(StandardCharsets.US_ASCII),auth.getBytes(StandardCharsets.US_ASCII))){
                respond(output,403,"text/plain",new byte[0],null);return;
            }
            Frame frame=current.frame;
            String path=request[1];
            if(path.equals("/state")){
                JSONObject data=new JSONObject().put("clock",SystemClock.elapsedRealtime()).put("frame",frame.time)
                        .put("position",frame.position).put("duration",frame.duration).put("playing",frame.playing).put("rate",frame.rate);
                data.put("song",frame.song==null?JSONObject.NULL:frame.song.json());
                data.put("lyricsReady",frame.lyrics!=null);
                respond(output,200,"application/json",data.toString().getBytes(StandardCharsets.UTF_8),null);
                return;
            }
            if(frame.song!=null){
                String id=frame.song.id;
                try{
                    if(path.equals("/audio/"+id)){
                        LanAudioRelay.Segment chunk=current.audio.read(frame.song,range);
                        String contentRange="bytes "+chunk.start+"-"+(chunk.start+chunk.bytes.length-1)+"/"+chunk.size;
                        respond(output,206,"application/octet-stream",chunk.bytes,contentRange);return;
                    }
                    if(path.equals("/cover/"+id)){
                        byte[] cover=MusicSource.bytes(music.openCover(id),COVER_LIMIT);
                        respond(output,200,"image/jpeg",cover,null);return;
                    }
                    if(path.equals("/lyrics/"+id)&&frame.lyrics!=null){
                        byte[] text=frame.lyrics.getBytes(StandardCharsets.UTF_8);
                        if(text.length<=LYRIC_LIMIT){respond(output,200,"text/plain",text,null);return;}
                    }
                }catch(Exception ignored){}
            }
            respond(output,404,"text/plain",new byte[0],null);
        }catch(Exception ignored){}
    }

    private static String line(InputStream input) throws IOException{
        ByteArrayOutputStream bytes=new ByteArrayOutputStream();
        while(bytes.size()<2048){
            int value=input.read();
            if(value<0)throw new EOFException();
            if(value=='\n')return bytes.toString("US-ASCII");
            if(value!='\r')bytes.write(value);
        }
        throw new IOException("Request line too long");
    }

    private static void respond(OutputStream out,int status,String type,byte[] data,String range) throws IOException{
        String name=status==200?"OK":status==206?"Partial Content":status==403?"Forbidden":status==405?"Method Not Allowed":"Not Found";
        String headers="HTTP/1.1 "+status+" "+name+"\r\nContent-Type: "+type+"\r\nConnection: close\r\nCache-Control: no-store\r\n"
                +"Content-Length: "+data.length+"\r\n"+(range==null?"":"Accept-Ranges: bytes\r\nContent-Range: "+range+"\r\n")+"\r\n";
        out.write(headers.getBytes(StandardCharsets.US_ASCII));out.write(data);out.flush();
    }

    private InetAddress wifiAddress() throws IOException{
        ConnectivityManager connection=context.getSystemService(ConnectivityManager.class);
        for(Network network:connection.getAllNetworks()){
            NetworkCapabilities capabilities=connection.getNetworkCapabilities(network);
            LinkProperties properties=connection.getLinkProperties(network);
            if(capabilities==null||properties==null||!capabilities.hasTransport(NetworkCapabilities.TRANSPORT_WIFI))continue;
            for(LinkAddress link:properties.getLinkAddresses()){
                InetAddress address=link.getAddress();
                if(address instanceof Inet4Address&&address.isSiteLocalAddress())return address;
            }
        }
        throw new IOException("请连接有本地 IPv4 地址的 Wi-Fi 后再使用一起听。");
    }

    private static final class ServerKey{
        final SSLContext ssl;
        final String pin;
        ServerKey(SSLContext ssl,String pin){this.ssl=ssl;this.pin=pin;}
    }

    private static synchronized ServerKey serverKey() throws Exception{
        KeyStore vault=KeyStore.getInstance("AndroidKeyStore");vault.load(null);
        if(!vault.containsAlias(KEY)){
            KeyPairGenerator generator=KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_RSA,"AndroidKeyStore");
            generator.initialize(new KeyGenParameterSpec.Builder(KEY,KeyProperties.PURPOSE_SIGN|KeyProperties.PURPOSE_DECRYPT)
                    .setKeySize(2048).setDigests(KeyProperties.DIGEST_SHA256,KeyProperties.DIGEST_SHA512)
                    .setSignaturePaddings(KeyProperties.SIGNATURE_PADDING_RSA_PKCS1,KeyProperties.SIGNATURE_PADDING_RSA_PSS)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_RSA_PKCS1)
                    .setCertificateSubject(new javax.security.auth.x500.X500Principal("CN=Kotobloom Listening Room"))
                    .build());
            generator.generateKeyPair();
        }
        X509Certificate certificate=(X509Certificate)vault.getCertificate(KEY);
        PrivateKey key=(PrivateKey)vault.getKey(KEY,null);
        X509ExtendedKeyManager manager=new X509ExtendedKeyManager(){
            @Override public String chooseServerAlias(String type,Principal[] issuers,Socket socket){return type.equals("RSA")?KEY:null;}
            @Override public String chooseEngineServerAlias(String type,Principal[] issuers,SSLEngine engine){return type.equals("RSA")?KEY:null;}
            @Override public String[] getServerAliases(String type,Principal[] issuers){return type.equals("RSA")?new String[]{KEY}:null;}
            @Override public String[] getClientAliases(String type,Principal[] issuers){return null;}
            @Override public String chooseClientAlias(String[] types,Principal[] issuers,Socket socket){return null;}
            @Override public X509Certificate[] getCertificateChain(String alias){return KEY.equals(alias)?new X509Certificate[]{certificate}:null;}
            @Override public PrivateKey getPrivateKey(String alias){return KEY.equals(alias)?key:null;}
        };
        SSLContext ssl=SSLContext.getInstance("TLS");
        ssl.init(new KeyManager[]{manager},null,null);
        return new ServerKey(ssl,fingerprint(certificate));
    }

    private static String fingerprint(X509Certificate certificate) throws CertificateEncodingException,NoSuchAlgorithmException{
        byte[] hash=MessageDigest.getInstance("SHA-256").digest(certificate.getEncoded());
        StringBuilder hex=new StringBuilder(64);
        for(byte value:hash)hex.append(String.format(Locale.ROOT,"%02x",value&255));
        return hex.toString();
    }

    private static String code(){
        SecureRandom random=new SecureRandom();
        StringBuilder code=new StringBuilder(8);
        for(int i=0;i<8;i++)code.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
        return code.toString();
    }

    private static final class Frame{
        final MusicCatalog.Song song;
        final int position,duration;
        final boolean playing;
        final float rate;
        final long time;
        volatile String lyrics;
        Frame(MusicCatalog.Song song,int position,int duration,boolean playing,float rate,long time,String lyrics){
            this.song=song;this.position=position;this.duration=duration;this.playing=playing;
            this.rate=rate;this.time=time;this.lyrics=lyrics;
        }
    }

    private static final class Hosted{
        volatile String name;
        final String pin,secret;
        final SSLServerSocket server;
        final LanAudioRelay audio;
        volatile Frame frame=new Frame(null,0,0,false,1,0,"");
        Hosted(String name,InetAddress address,ServerKey key,String secret,LanAudioRelay audio) throws IOException{
            this.name=name;this.pin=key.pin;this.secret=secret;this.audio=audio;
            server=(SSLServerSocket)key.ssl.getServerSocketFactory().createServerSocket(0,8,address);
            server.setEnabledProtocols(Arrays.stream(server.getEnabledProtocols()).filter(p->p.equals("TLSv1.2")||p.equals("TLSv1.3")).toArray(String[]::new));
        }
        void close(){
            try{server.close();}catch(IOException ignored){}
            audio.close();
        }
    }

    private static final class JoinDenied extends IOException {}

    private static final class Peer{
        final String name,address,pin,secret;
        final int port;
        final SSLSocketFactory sockets;
        final BeatSync clock=new BeatSync();
        volatile String remoteId="";
        MusicCatalog.Song song;
        int failures;
        boolean lyricsReceived;

        Peer(String name,String address,int port,String pin,String secret) throws Exception{
            if(port<1||port>65535)throw new IOException("房间端口无效。");
            this.name=name;this.address=address;this.port=port;this.pin=pin;this.secret=secret;
            X509TrustManager trust=new X509TrustManager(){
                @Override public X509Certificate[] getAcceptedIssuers(){return new X509Certificate[0];}
                @Override public void checkClientTrusted(X509Certificate[] chain,String auth) throws CertificateException {throw new CertificateException();}
                @Override public void checkServerTrusted(X509Certificate[] chain,String auth) throws CertificateException{
                    try{
                        if(chain.length!=1||!fingerprint(chain[0]).equals(pin))throw new CertificateException("Room identity mismatch");
                    }catch(GeneralSecurityException error){throw new CertificateException(error);}
                }
            };
            SSLContext ssl=SSLContext.getInstance("TLS");
            ssl.init(null,new TrustManager[]{trust},null);
            sockets=ssl.getSocketFactory();
        }

        HttpsURLConnection open(String path,String range,int timeout) throws IOException{
            HttpsURLConnection result=(HttpsURLConnection)new URL("https",address,port,path).openConnection(java.net.Proxy.NO_PROXY);
            result.setInstanceFollowRedirects(false);
            result.setUseCaches(false);result.setConnectTimeout(timeout);result.setReadTimeout(timeout);
            result.setSSLSocketFactory(sockets);
            result.setHostnameVerifier((name,session)->name.equals(address));
            result.setRequestProperty("Authorization","Bearer "+secret);
            result.setRequestProperty("Accept-Encoding","identity");
            if(range!=null)result.setRequestProperty("Range",range);
            return result;
        }

        byte[] bytes(String path,int limit) throws Exception{
            HttpsURLConnection response=open(path,null,path.equals("/state")?2200:5500);
            try{
                int status=response.getResponseCode();
                if(status==403)throw new JoinDenied();
                if(status!=200)throw new IOException("Room HTTP "+status);
                return MusicSource.bytes(response.getInputStream(),limit);
            }finally{response.disconnect();}
        }
    }

    private void stopSearch(){
        if(search!=null){
            try{nsd.stopServiceDiscovery(search);}catch(RuntimeException ignored){}
            search=null;
        }
    }

    private void leave(){
        epoch++;stopSearch();rooms.clear();
        if(owner!=null){try{nsd.unregisterService(owner);}catch(RuntimeException ignored){}owner=null;}
        if(host!=null){
            Hosted previous=host;host=null;
            music.observeRoom(null);
            work.execute(previous::close);
        }
        if(polling!=null){polling.cancel(true);polling=null;}
        if(peer!=null){peer=null;music.clearRoomGuest();}
        mode="idle";message="";
    }

    private void fail(int generation,String reason){
        if(generation!=epoch||closed)return;
        leave();message=reason;emit();
    }

    void stopFollower(){
        if(peer!=null||mode.equals("joining")){leave();emit();}
    }

    void close(){
        if(closed)return;
        leave();closed=true;
        work.shutdown();clients.shutdownNow();poll.shutdownNow();
    }
    private static String limited(String text,int length){return text.substring(0,Math.min(length,text.length()));}
}
