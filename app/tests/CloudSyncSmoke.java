package com.kotobloom.app;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.cert.Certificate;
import java.util.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

public final class CloudSyncSmoke {
    private static final String STATE="kotobloom-state.json.gz";
    private static final Map<String,byte[]> dav=new HashMap<>(),github=new HashMap<>();
    private static int davRev=0,gitRev=0,mediaWrites=0;
    private static boolean weak=false,publicRepo=false;
    private static int gitMediaWrites=0,gitMediaReads=0;
    private static String gitImage;
    private static final String IMAGE_SHA="0000000000000000000000000000000000000200";

    public static void main(String[] args) throws Exception{
        URL.setURLStreamHandlerFactory(protocol->protocol.equals("https")?new URLStreamHandler(){
            @Override protected URLConnection openConnection(URL url){return new Mock(url);}
        }:null);
        File temp=new File(args[0]);
        CardMediaStore source=new CardMediaStore(new File(temp,"device-a"),temp);
        CloudSync a=new CloudSync(new Vault(),source);
        JSONObject profile=new JSONObject().put("type","webdav").put("url","https://dav.example.test/root").put("user","demo").put("secret","pass");
        a.execute("setup",profile);
        JSONObject base=new JSONObject().put("version",1).put("data",new JSONObject().put("example","你好"));
        check(a.execute("read",new JSONObject()).isNull("manifest"),"initial missing manifest");
        check(!write(a,"",base),"initial If-None-Match creation");
        check(write(a,"",base),"concurrent creation conflict");
        JSONObject first=a.execute("read",new JSONObject());
        check(first.getString("revision").equals("revision-1"),"unquoted ETag unchanged");
        check(first.getJSONObject("manifest").getJSONObject("data").getString("example").equals("你好"),"GZIP round trip");
        check(!write(a,"revision-1",base),"current If-Match accepted");
        check(write(a,"revision-1",base),"stale If-Match receives HTTP 412");
        weak=true;
        boolean weakRejected=false;
        try{a.execute("read",new JSONObject());}catch(IOException expected){weakRejected=true;}finally{weak=false;}
        check(weakRejected,"weak ETag rejected");

        byte[] picture=new byte[]{12,41,42,43};
        String image=source.put(picture,"webp");
        JSONObject refs=new JSONObject().put("names",new JSONArray().put(image));
        a.execute("media",refs);a.execute("media",refs);
        check(mediaWrites==1,"known hash skipped on upload");
        CardMediaStore target=new CardMediaStore(new File(temp,"device-b"),temp);
        CloudSync b=new CloudSync(new Vault(),target);
        b.execute("setup",profile);
        b.execute("media",refs);
        check(Arrays.equals(target.open(image).readAllBytes(),picture),"download preserves media bytes");
        String other=source.put(new byte[]{9,1},"m4a");
        dav.put("/root/kotobloom-"+other,new byte[]{99});
        boolean hashRejected=false;
        try{b.execute("media",new JSONObject().put("names",new JSONArray().put(other)));}
        catch(IOException expected){hashRejected=true;}
        check(hashRejected,"wrong media checksum rejected");

        JSONObject config=new JSONObject().put("type","github").put("owner","demo").put("repo","kotobloom-sync")
                .put("secret","fixture_TOKEN_123456789012");
        a.execute("setup",config);
        check(!write(a,"",base),"GitHub creates content");
        String sha=a.execute("read",new JSONObject()).getString("revision");
        check(!write(a,sha,base),"GitHub updates using SHA");
        check(write(a,sha,base),"GitHub stale SHA conflict");
        gitImage=image;
        a.execute("media",refs);a.execute("media",refs);
        check(gitMediaWrites==1&&gitMediaReads==0,"GitHub lists hashes without transferring existing media");
        File thirdDir=new File(temp,"device-c");
        CloudSync c=new CloudSync(new Vault(),new CardMediaStore(thirdDir,temp));
        c.execute("setup",config);
        c.execute("media",refs);
        check(gitMediaReads==1&&Arrays.equals(new CardMediaStore(thirdDir,temp).open(image).readAllBytes(),picture),
                "GitHub downloads a missing media blob once");
        publicRepo=true;
        boolean rejected=false;
        try{a.execute("read",new JSONObject());}catch(IOException expected){rejected=true;}
        check(rejected,"public repository rejected");

        BeatSync clock=new BeatSync();
        clock.sample(1000,1100,5130);
        clock.sample(2000,2008,6034);
        clock.sample(3000,3070,7040);
        check(clock.roundTrip()==8&&clock.offset()==4030,"minimum RTT calibrates host clock");
        check(BeatSync.position(3000,10000,true,1.2f,6000,6250)==3300,"seek correction includes rate");
        check(BeatSync.position(3000,10000,false,1f,6000,6500)==3000,"paused timeline does not advance");
        anki(source,image,picture);
        System.out.println("PASS: DAV ETag and 412, GitHub SHA, privacy and blob deltas, media hash, BeatSync and loopback AnkiConnect.");
    }

    private static void anki(CardMediaStore source,String image,byte[] picture) throws Exception{
        List<String> calls=new ArrayList<>();
        com.sun.net.httpserver.HttpServer server=com.sun.net.httpserver.HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/",exchange->{
            try{
                JSONObject request=new JSONObject(new String(exchange.getRequestBody().readAllBytes(),StandardCharsets.UTF_8));
                String action=request.getString("action");
                JSONObject params=request.getJSONObject("params");
                check(request.getInt("version")==6,"AnkiConnect protocol version");
                calls.add(action);
                Object result=JSONObject.NULL;
                switch(action){
                    case "version":result=6;break;
                    case "modelNames":result=new JSONArray().put("Basic");break;
                    case "modelFieldNames":result=new JSONArray().put("Front").put("Back");break;
                    case "createDeck":result=1;break;
                    case "findNotes":result=new JSONArray();break;
                    case "storeMediaFile":
                        check(Arrays.equals(Base64.getDecoder().decode(params.getString("data")),picture),"Anki media bytes");
                        result=params.getString("filename");break;
                    case "addNote":
                        JSONObject note=params.getJSONObject("note");
                        check(note.getString("deckName").equals("Study")&&note.getJSONObject("fields").getString("Back").contains(image),"Anki fields and deck");
                        result=11;break;
                    default:throw new AssertionError(action);
                }
                byte[] answer=new JSONObject().put("error",JSONObject.NULL).put("result",result).toString().getBytes(StandardCharsets.UTF_8);
                exchange.sendResponseHeaders(200,answer.length);
                try(OutputStream output=exchange.getResponseBody()){output.write(answer);}
            }catch(Exception invalid){exchange.sendResponseHeaders(400,-1);}
            finally{exchange.close();}
        });
        server.start();
        try{
            AnkiOptionalExport export=new AnkiOptionalExport(null,source);
            Class<?> type=Class.forName("com.kotobloom.app.AnkiOptionalExport$Connect");
            java.lang.reflect.Constructor<?> ctor=type.getDeclaredConstructor(AnkiOptionalExport.class,JSONObject.class,String.class);
            ctor.setAccessible(true);
            Object target=ctor.newInstance(export,new JSONObject().put("url","http://127.0.0.1:"+server.getAddress().getPort()).put("model","Basic"),"Study");
            java.lang.reflect.Method media=type.getDeclaredMethod("media",String.class);
            media.setAccessible(true);
            check(media.invoke(target,image).equals(image),"Anki media filename");
            java.lang.reflect.Method add=type.getDeclaredMethod("add",String.class,String.class,String.class);
            add.setAccessible(true);
            add.invoke(target,"Front","<img src=\""+image+"\">","kotobloom_fixture");
            check(calls.equals(Arrays.asList("version","modelNames","modelFieldNames","createDeck","storeMediaFile","addNote")),"Anki request sequence");
        }finally{server.stop(0);}
    }

    private static boolean write(CloudSync client,String tag,JSONObject state) throws Exception{
        return client.execute("write",new JSONObject().put("revision",tag).put("manifest",state)).getBoolean("conflict");
    }

    private static void check(boolean pass,String message){if(!pass)throw new AssertionError(message);}
    private static final class Vault implements CloudSync.Vault{
        private String saved="{}";
        public String read(){return saved;}
        public void write(String value){saved=value;}
    }

    private static final class Mock extends HttpsURLConnection{
        private final ByteArrayOutputStream posted=new ByteArrayOutputStream();
        private String tag;
        private byte[] body=new byte[0];
        Mock(URL url){super(url);}
        @Override public void connect(){}
        @Override public void disconnect(){}
        @Override public boolean usingProxy(){return false;}
        @Override public String getCipherSuite(){return "fixture";}
        @Override public Certificate[] getLocalCertificates(){return null;}
        @Override public Certificate[] getServerCertificates(){return null;}
        @Override public OutputStream getOutputStream(){return posted;}
        @Override public InputStream getInputStream() throws IOException{getResponseCode();return new ByteArrayInputStream(body);}
        @Override public String getHeaderField(String name){return name.equalsIgnoreCase("etag")?tag:null;}

        @Override public int getResponseCode() throws IOException{
            if(responseCode!=-1)return responseCode;
            try{
                check("identity".equals(getRequestProperty("Accept-Encoding")),"stable encoding header");
                responseCode=url.getHost().equals("api.github.com")?git():dav();
                return responseCode;
            }catch(JSONException error){throw new IOException(error);}
        }

        private int dav(){
            String address=url.getPath();
            boolean state=address.endsWith(STATE);
            byte[] previous=CloudSyncSmoke.dav.get(address);
            if(method.equals("PUT")){
                if(previous==null){
                    if(!"*".equals(getRequestProperty("If-None-Match")))return 412;
                }else if(!state||!("revision-"+davRev).equals(getRequestProperty("If-Match")))return 412;
                CloudSyncSmoke.dav.put(address,posted.toByteArray());
                if(state)davRev++;else mediaWrites++;
                return previous==null?201:204;
            }
            if(previous==null)return 404;
            body=previous;
            if(state)tag=weak?"W/\"weak\"":"revision-"+davRev;
            return 200;
        }

        private int git() throws JSONException{
            String path=url.getPath(),root="/repos/demo/kotobloom-sync";
            if(path.equals(root)){
                json(new JSONObject().put("private",!publicRepo).put("default_branch","main"));
                return 200;
            }
            String sha=String.format(Locale.ROOT,"%040x",gitRev);
            if(path.equals(root+"/contents/"+STATE)){
                if(method.equals("PUT")){
                    JSONObject request=new JSONObject(new String(posted.toByteArray(),StandardCharsets.UTF_8));
                    if(!request.optString("sha").equals(gitRev==0?"":sha))return 409;
                    byte[] bytes=Base64.getDecoder().decode(request.getString("content"));
                    github.put(STATE,bytes);
                    gitRev++;
                    return gitRev==1?201:200;
                }
                if(gitRev==0)return 404;
                json(new JSONObject().put("sha",sha).put("type","file").put("size",github.get(STATE).length));
                return 200;
            }
            if(gitImage!=null){
                String prefix=root+"/contents/card-media/"+gitImage.substring(5,7);
                if(path.equals(prefix)){
                    byte[] existing=github.get(gitImage);
                    if(existing==null)return 404;
                    check("application/vnd.github.object+json".equals(getRequestProperty("Accept")),"directory object media type");
                    json(new JSONObject().put("entries",new JSONArray().put(new JSONObject().put("type","file")
                            .put("name",gitImage).put("size",existing.length).put("sha",IMAGE_SHA))));
                    return 200;
                }
                if(path.equals(prefix+"/"+gitImage)&&method.equals("PUT")){
                    github.put(gitImage,Base64.getDecoder().decode(new JSONObject(new String(posted.toByteArray(),StandardCharsets.UTF_8)).getString("content")));
                    gitMediaWrites++;
                    return 201;
                }
                if(path.equals(root+"/git/blobs/"+IMAGE_SHA)){
                    json(new JSONObject().put("encoding","base64")
                            .put("content",Base64.getEncoder().encodeToString(github.get(gitImage))));
                    gitMediaReads++;
                    return 200;
                }
            }
            if(path.equals(root+"/git/blobs/"+sha)){
                json(new JSONObject().put("encoding","base64").put("content",Base64.getEncoder().encodeToString(github.get(STATE))));
                return 200;
            }
            return 404;
        }

        private void json(JSONObject value){body=value.toString().getBytes(StandardCharsets.UTF_8);}
    }
}
